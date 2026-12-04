const MIN_BET = 1;
const MAX_BET = 1_000_000_000;
const HOURLY_LIMIT = 10;
const ONE_HOUR_MS = 60 * 60 * 1000;
const MIN_SPIN_GAP_MS = 2_500;

const activeSpins = new Set();
const lastSpinAtByUser = new Map();

function formatMoney(amount) {
  if (isNaN(amount) || amount === null || amount === undefined) return "0$";
  amount = Number(amount);
  if (!isFinite(amount)) return amount > 0 ? "∞$" : "-∞$";

  const scales = [
    { value: 1e18, suffix: "Qi" },
    { value: 1e15, suffix: "Qa" },
    { value: 1e12, suffix: "T" },
    { value: 1e9, suffix: "B" },
    { value: 1e6, suffix: "M" },
    { value: 1e3, suffix: "K" }
  ];

  const scale = scales.find((s) => Math.abs(amount) >= s.value);
  if (scale) {
    const scaled = (amount / scale.value).toFixed(2);
    const clean = scaled.endsWith(".00") ? scaled.slice(0, -3) : scaled;
    return `${amount < 0 ? "-" : ""}${clean}${scale.suffix}$`;
  }

  return `${Math.floor(amount).toLocaleString("en-US")}$`;
}

function parseBetAmount(input, balance) {
  if (!input) return NaN;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");

  if (["all", "tout", "max"].includes(cleaned)) {
    return Math.min(Math.floor(balance), MAX_BET);
  }
  if (["half", "moitie", "moitié", "demi"].includes(cleaned)) {
    return Math.floor(balance / 2);
  }

  const match = cleaned.match(/^(\d+(?:\.\d+)?)([kmbtq]?)$/);
  if (!match) return NaN;

  let value = parseFloat(match[1]);
  const multipliers = {
    k: 1e3,
    m: 1e6,
    b: 1e9,
    t: 1e12,
    q: 1e15
  };

  if (match[2] && multipliers[match[2]]) {
    value *= multipliers[match[2]];
  }

  return Number.isFinite(value) ? Math.floor(value) : NaN;
}

const SYMBOL_TABLE = [
  { emoji: "🍎", name: "Pomme", pairMult: 1.5, tripleMult: 4, weight: 22 },
  { emoji: "🍌", name: "Banane", pairMult: 1.5, tripleMult: 4, weight: 20 },
  { emoji: "🍊", name: "Orange", pairMult: 2, tripleMult: 5, weight: 18 },
  { emoji: "🍇", name: "Raisin", pairMult: 2, tripleMult: 6, weight: 14 },
  { emoji: "🍍", name: "Ananas", pairMult: 2.5, tripleMult: 7, weight: 10 },
  { emoji: "⭐", name: "Étoile", pairMult: 3, tripleMult: 10, weight: 7 },
  { emoji: "🔥", name: "Flamme", pairMult: 3.5, tripleMult: 12, weight: 5 },
  { emoji: "💎", name: "Diamant", pairMult: 5, tripleMult: 20, weight: 2.5 },
  { emoji: "7️⃣", name: "Lucky 7", pairMult: 7, tripleMult: 35, weight: 1.5 }
];

const SPIN_ICONS = ["🍎", "🍌", "🍊", "🍇", "🍍", "⭐", "🔥", "💎", "7️⃣"];

function pickSymbol(excludeEmoji = null) {
  const pool = excludeEmoji
    ? SYMBOL_TABLE.filter((s) => s.emoji !== excludeEmoji)
    : SYMBOL_TABLE;
  const totalWeight = pool.reduce((sum, s) => sum + s.weight, 0);
  let roll = Math.random() * totalWeight;

  for (const sym of pool) {
    roll -= sym.weight;
    if (roll <= 0) return sym;
  }

  return pool[0];
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function humanDelay(baseMs, jitterMs = 220) {
  const offset = Math.floor(Math.random() * jitterMs);
  return new Promise((resolve) => setTimeout(resolve, baseMs + offset));
}

async function safeEditMessage(api, text, messageID) {
  if (!api?.editMessage || !messageID) return false;
  try {
    await api.editMessage(text, messageID);
    return true;
  } catch (_) {
    return false;
  }
}

function buildSpinFrame(statusText, lockedReels, stepIndex, playerName, bet) {
  const slots = [0, 1, 2].map((idx) => {
    if (lockedReels[idx]) return lockedReels[idx];
    return SPIN_ICONS[(stepIndex * 3 + idx * 2) % SPIN_ICONS.length];
  });

  return (
    `🎰 **SLOT MACHINE ROYALE**\n` +
    `╔════════════════════╗\n` +
    `   [ ${slots[0]} | ${slots[1]} | ${slots[2]} ]\n` +
    `╚════════════════════╝\n` +
    `✨ *${statusText}*\n` +
    `👤 **Joueur :** ${playerName}  •  💰 **Mise :** ${formatMoney(bet)}`
  );
}

module.exports = {
  config: {
    name: "slot",
    version: "7.3",
    author: "Aryan Chauhan",
    countDown: 3,
    role: 0,
    shortDescription: "🎰 Slot Machine (1$ - 1B)",
    longDescription: "Play an upgraded slot machine with weighted symbols, streak bonuses, and bets from 1$ to 1B",
    category: "game",
    guide: "{pn} <amount|all|half>\nMin: 1$ | Max: 1B"
  },

  onStart: async function ({ args, event, usersData, api, message }) {
    const { senderID, threadID } = event;
    const userKey = `${threadID}:${senderID}`;

    const sendAlert = async (text) => {
      if (api?.shareContact) {
        return api.shareContact(text, senderID, threadID);
      }
      return message ? message.reply(text) : api.sendMessage(text, threadID);
    };

    if (activeSpins.has(userKey)) {
      return sendAlert("⏳ **Un tirage est déjà en cours !** Patiente un instant.");
    }

    const now = Date.now();
    const prevSpinAt = lastSpinAtByUser.get(userKey) || 0;
    if (now - prevSpinAt < MIN_SPIN_GAP_MS) {
      const waitSec = Math.ceil((MIN_SPIN_GAP_MS - (now - prevSpinAt)) / 1000);
      return sendAlert(`🛡️ **Pause anti-spam :** réessaie dans **${waitSec}s**.`);
    }

    const user = (await usersData.get(senderID)) || { money: 0, data: {}, name: "Player" };
    const currentBalance = user.money || 0;

    const bet = parseBetAmount(args[0], currentBalance);
    if (isNaN(bet)) {
      return sendAlert(
        "❌ **Montant invalide !**\n" +
        "▸ Exemples : `slot 100`, `slot 25k`, `slot 5m`, `slot 1b`, `slot half`, `slot all`"
      );
    }

    const isSlotAdmin = (global.AryanChauhan?.config?.adminBot || [])
      .map(String)
      .includes(String(senderID));

    if (bet < MIN_BET) {
      return sendAlert(`❌ **Mise minimum :** **${formatMoney(MIN_BET)}**.`);
    }

    if (!isSlotAdmin && bet > MAX_BET) {
      return sendAlert(`❌ **Mise maximum :** **${formatMoney(MAX_BET)}**.`);
    }

    if (!isSlotAdmin && bet > currentBalance) {
      return sendAlert(
        `💸 **Solde insuffisant !**\n` +
        `▸ Solde : **${formatMoney(currentBalance)}**\n` +
        `▸ Mise : **${formatMoney(bet)}**`
      );
    }

    const userData = { ...(user.data || {}) };
    const slotData = { ...(userData.slotData || { lastPlay: 0, count: 0, streak: 0, bestStreak: 0 }) };

    if (now - (slotData.lastPlay || 0) > ONE_HOUR_MS) {
      slotData.count = 0;
      slotData.lastPlay = now;
    }

    if (!isSlotAdmin && slotData.count >= HOURLY_LIMIT) {
      const remainingMin = Math.max(1, Math.ceil((ONE_HOUR_MS - (now - slotData.lastPlay)) / 60000));
      return sendAlert(
        `⏳ **Limite horaire atteinte (${HOURLY_LIMIT} parties/h) !**\n` +
        `▸ Réessayez dans **${remainingMin} minute(s)**.`
      );
    }

    activeSpins.add(userKey);
    lastSpinAtByUser.set(userKey, now);

    try {
      slotData.count = (slotData.count || 0) + 1;
      if (!slotData.lastPlay) slotData.lastPlay = now;

      const isWin = Math.random() < 0.55;
      let reels = [];
      let matchedSymbol = null;
      let matchCount = 0;

      if (!isWin) {
        const first = pickSymbol();
        const second = pickSymbol(first.emoji);
        const third = pickSymbol(second.emoji);
        reels = [first, second, third];
        matchCount = 1;
      } else {
        const isTriple = Math.random() < 0.14;
        matchedSymbol = pickSymbol();

        if (isTriple) {
          reels = [matchedSymbol, matchedSymbol, matchedSymbol];
          matchCount = 3;
        } else {
          const kicker = pickSymbol(matchedSymbol.emoji);
          reels = shuffleArray([matchedSymbol, matchedSymbol, kicker]);
          matchCount = 2;
        }
      }

      const balanceAfterBet = isSlotAdmin ? currentBalance : currentBalance - bet;
      userData.slotData = slotData;
      await usersData.set(senderID, {
        money: balanceAfterBet,
        data: userData
      });

      const playerName = user.name || "Player";
      let animMsg = null;
      let canEdit = Boolean(message?.reply && api?.editMessage);

      if (canEdit) {
        try {
          animMsg = await message.reply(
            buildSpinFrame("Les rouleaux tournent...", [null, null, null], 0, playerName, bet)
          );
        } catch (_) {
          canEdit = false;
        }
      }

      if (canEdit && animMsg?.messageID) {
        await humanDelay(900);
        canEdit = await safeEditMessage(
          api,
          buildSpinFrame("Premier rouleau calé...", [reels[0].emoji, null, null], 1, playerName, bet),
          animMsg.messageID
        );
      }

      if (canEdit && animMsg?.messageID) {
        await humanDelay(950);
        canEdit = await safeEditMessage(
          api,
          buildSpinFrame("Deuxième rouleau calé...", [reels[0].emoji, reels[1].emoji, null], 2, playerName, bet),
          animMsg.messageID
        );
      }

      if (canEdit && animMsg?.messageID) {
        await humanDelay(850);
      }

      const baseMultiplier =
        matchCount === 3 ? matchedSymbol.tripleMult : matchCount === 2 ? matchedSymbol.pairMult : 0;

      const isWinningSpin = matchCount >= 2;
      const newStreak = isWinningSpin ? (slotData.streak || 0) + 1 : 0;
      const bestStreak = Math.max(slotData.bestStreak || 0, newStreak);

      const streakMultBonus =
        isWinningSpin && newStreak >= 3 ? Math.min((newStreak - 2) * 0.25, 1.0) : 0;

      const finalMultiplier = baseMultiplier + streakMultBonus;
      const grossPayout = isWinningSpin ? Math.floor(bet * finalMultiplier) : 0;
      const netDelta = isSlotAdmin ? grossPayout : grossPayout - bet;
      const newBalance = balanceAfterBet + grossPayout;

      slotData.streak = newStreak;
      slotData.bestStreak = bestStreak;
      userData.slotData = slotData;

      await usersData.set(senderID, {
        money: newBalance,
        data: userData
      });

      const reelLine = `[ ${reels[0].emoji} | ${reels[1].emoji} | ${reels[2].emoji} ]`;
      const isJackpot = matchCount === 3;
      const netSign = netDelta > 0 ? "+" : "";

      let msg = `🎰 **SLOT MACHINE ROYALE**\n`;
      msg += `╔════════════════════╗\n`;
      msg += `   ${reelLine}\n`;
      msg += `╚════════════════════╝\n`;
      msg += `👤 **Joueur :** ${playerName}\n`;
      msg += `💰 **Mise :** ${formatMoney(bet)}\n`;

      if (isJackpot) {
        msg += `\n🏆 **TRIPLE JACKPOT (${matchedSymbol.name}) !** (${finalMultiplier}x)\n`;
        msg += `▸ **Gain brut :** +${formatMoney(grossPayout)}\n`;
        msg += `▸ **Bilan net :** ${netSign}${formatMoney(netDelta)}\n`;
      } else if (isWinningSpin) {
        msg += `\n🎊 **PAIRE GAGNANTE (${matchedSymbol.name}) !** (${finalMultiplier}x)\n`;
        msg += `▸ **Gain brut :** +${formatMoney(grossPayout)}\n`;
        msg += `▸ **Bilan net :** ${netSign}${formatMoney(netDelta)}\n`;
      } else {
        msg += `\n💔 **Aucune combinaison — Retentez votre chance !**\n`;
        msg += `▸ **Bilan net :** ${netSign}${formatMoney(netDelta)}\n`;
      }

      if (streakMultBonus > 0) {
        msg += `🔥 **Bonus série (${newStreak}) :** +${streakMultBonus}x\n`;
      }

      msg += `────────────────────\n`;
      msg += `🔥 **Série :** ${newStreak} *(Record : ${bestStreak})*\n`;
      msg += `🎯 **Parties restantes (1h) :** ${Math.max(0, HOURLY_LIMIT - slotData.count)}/${HOURLY_LIMIT}\n`;
      msg += `💳 **Solde :** ${formatMoney(newBalance)}`;

      if (canEdit && animMsg?.messageID) {
        const edited = await safeEditMessage(api, msg, animMsg.messageID);
        if (edited) return;
      }

      return sendAlert(msg);
    } finally {
      activeSpins.delete(userKey);
    }
  }
};
    
