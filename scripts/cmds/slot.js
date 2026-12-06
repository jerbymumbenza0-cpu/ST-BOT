const MIN_BET = 10;
const MAX_BET = 1000000;
const HIGH_BET_THRESHOLD = 10000;
const HIGH_BET_BONUS = 2500;
const JACKPOT_MULTIPLIER = 10;
const PAIR_MULTIPLIER = 2.5;
const HOURLY_LIMIT = 10;

async function sendResult(api, message, threadID, senderID, payload) {
  if (typeof api.shareContact === "function") {
    try {
      return await api.shareContact(payload, senderID, threadID);
    } catch (_) {
      // Repli vers message.reply si shareContact n'est pas supporté sur le thread/FCA
    }
  }
  return message.reply(payload);
}

module.exports = {
  config: {
    name: "slot",
    version: "6.3",
    author: "Aryan Chauhan",
    countDown: 0,
    role: 0,
    shortDescription: "🎰 Slot Machine",
    longDescription: "Play a simple slot machine game and win coins",
    category: "game",
    guide: `{pn} <${MIN_BET}-${MAX_BET}>`
  },

  onStart: async function ({ args, event, usersData, api, message }) {
    const { senderID, threadID } = event;
    const user = await usersData.get(senderID);
    const currentMoney = Number(user?.money || 0);

    const rawBet = args[0];
    const bet = Number(rawBet);

    if (!rawBet || !Number.isInteger(bet) || bet < MIN_BET) {
      return sendResult(
        api,
        message,
        threadID,
        senderID,
        `❌ Enter a valid bet amount between $${MIN_BET.toLocaleString()} and $${MAX_BET.toLocaleString()}.\nUsage: slot <amount>`
      );
    }

    const isSlotAdmin = [
      ...(global.AryanChauhan?.config?.adminBot || []),
      ...(global.GoatBot?.config?.adminBot || [])
    ].map(String).includes(String(senderID));

    if (!isSlotAdmin && bet > MAX_BET) {
      return sendResult(
        api,
        message,
        threadID,
        senderID,
        `❌ Maximum bet is $${MAX_BET.toLocaleString()}.`
      );
    }

    if (!isSlotAdmin && bet > currentMoney) {
      return sendResult(
        api,
        message,
        threadID,
        senderID,
        `💸 Not enough balance!\nYour balance: $${currentMoney.toLocaleString()}`
      );
    }

    const now = Date.now();
    const oneHour = 60 * 60 * 1000;
    const slotData = {
      lastPlay: Number(user?.data?.slotData?.lastPlay || 0),
      count: Number(user?.data?.slotData?.count || 0)
    };

    if (now - slotData.lastPlay > oneHour) {
      slotData.count = 0;
      slotData.lastPlay = now;
    }

    if (!isSlotAdmin && slotData.count >= HOURLY_LIMIT) {
      const remaining = Math.max(1, Math.ceil((oneHour - (now - slotData.lastPlay)) / 60000));
      return sendResult(
        api,
        message,
        threadID,
        senderID,
        `⏳ Hourly limit reached (${HOURLY_LIMIT}/h)!\nTry again in ${remaining} minute(s).`
      );
    }

    slotData.count += 1;
    if (!slotData.lastPlay) slotData.lastPlay = now;
    const nextData = { ...(user?.data || {}), slotData };
    await usersData.set(senderID, { data: nextData });

    const symbols = ["🍎", "🍍", "🍇", "🍊", "🍌", "⭐", "🔥", "💎", "7️⃣"];

    const lose = Math.random() < 0.40;
    let reels;

    if (lose) {
      do {
        reels = Array.from({ length: 3 }, () => symbols[Math.floor(Math.random() * symbols.length)]);
      } while (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]);
    } else {
      const jackpot = Math.random() < 0.08;
      const sym = symbols[Math.floor(Math.random() * symbols.length)];
      if (jackpot) {
        reels = [sym, sym, sym];
      } else {
        let other;
        do {
          other = symbols[Math.floor(Math.random() * symbols.length)];
        } while (other === sym);
        reels = [sym, sym, other].sort(() => Math.random() - 0.5);
      }
    }

    const counts = reels.reduce((acc, item) => {
      acc[item] = (acc[item] || 0) + 1;
      return acc;
    }, {});
    const maxMatch = Math.max(...Object.values(counts));
    const isJackpot = maxMatch === 3;
    const isPair = maxMatch === 2;

    const highBetBonus = bet >= HIGH_BET_THRESHOLD ? HIGH_BET_BONUS : 0;
    let totalPayout = 0;
    let bonusAmount = 0;
    let cashbackAmount = 0;
    let balanceDelta = 0;

    let statusBlock = "";

    if (isJackpot) {
      const baseWin = Math.round(bet * JACKPOT_MULTIPLIER);
      bonusAmount = highBetBonus > 0 ? highBetBonus : 100;
      totalPayout = baseWin + bonusAmount;
      balanceDelta = isSlotAdmin ? totalPayout : (totalPayout - bet);

      statusBlock =
        `\n🎉 MEGA JACKPOT! x${JACKPOT_MULTIPLIER} WIN!\n` +
        `🎁 Bonus Prime: +$${bonusAmount.toLocaleString()}\n` +
        `✅ Total Won: +$${totalPayout.toLocaleString()}\n`;
    } else if (isPair) {
      const baseWin = Math.round(bet * PAIR_MULTIPLIER);
      bonusAmount = highBetBonus;
      totalPayout = baseWin + bonusAmount;
      balanceDelta = isSlotAdmin ? totalPayout : (totalPayout - bet);

      statusBlock =
        `\n🎊 PAIR! x${PAIR_MULTIPLIER} WIN!\n` +
        (bonusAmount > 0 ? `🎁 High-Roller Bonus: +$${bonusAmount.toLocaleString()}\n` : "") +
        `✅ Won: +$${totalPayout.toLocaleString()}\n`;
    } else {
      cashbackAmount = bet >= HIGH_BET_THRESHOLD ? Math.round(bet * 0.10) : 0;
      const netLoss = Math.max(0, bet - cashbackAmount);
      balanceDelta = isSlotAdmin ? 0 : -netLoss;

      statusBlock =
        `\n💔 No match — Better luck next time!\n` +
        (cashbackAmount > 0 ? `🛡️ Cashback Bonus (10%): +$${cashbackAmount.toLocaleString()}\n` : "") +
        `❌ Lost: -$${netLoss.toLocaleString()}\n`;
    }

    const newBalance = Math.max(0, currentMoney + balanceDelta);
    await usersData.set(senderID, { money: newBalance });

    const playerName = user?.name || String(senderID);
    const msg =
      `🎰 SLOT MACHINE\n` +
      `━━━━━━━━━\n` +
      `[ ${reels[0]} | ${reels[1]} | ${reels[2]} ]\n` +
      `━━━━━━━━━\n` +
      `👤 Player: ${playerName}\n` +
      `💰 Bet: $${bet.toLocaleString()}\n` +
      statusBlock +
      `💳 Balance: $${newBalance.toLocaleString()}`;

    return sendResult(api, message, threadID, senderID, msg);
  }
};
      
