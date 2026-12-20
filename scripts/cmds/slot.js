const MIN_BET = 1n;                  // 1$
const MAX_BET = 10n ** 60n;         // 1NoDc (20e rang)
const HIGH_BET_THRESHOLD = 10000n;
const HIGH_BET_BONUS = 2500n;
const JACKPOT_MULTIPLIER = 10n;
const PAIR_NUMERATOR = 25n;   // 2.5x = 25 / 10
const PAIR_DENOMINATOR = 10n;
const HOURLY_LIMIT = 10;

const ECONOMY_SUFFIX_LIST = [
  "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No",               // 1 - 10
  "Dc", "UDc", "DDc", "TDc", "QaDc", "QiDc", "SxDc", "SpDc", "OcDc", "NoDc", // 11 - 20
  "Vg", "UVg", "DVg", "TVg", "QaVg", "QiVg", "SxVg", "SpVg", "OcVg", "NoVg", // 21 - 30
  "Tg", "UTg", "DTg", "TTg", "QaTg", "QiTg", "SxTg", "SpTg", "OcTg", "NoTg"  // 31 - 40
];

const ECONOMY_SUFFIX_ALIASES = {
  sa: "sx",
  q: "qa"
};

const BET_SUFFIX_EXP = (() => {
  const map = { "": 0 };
  ECONOMY_SUFFIX_LIST.forEach((symbol, idx) => {
    map[symbol.toLowerCase()] = (idx + 1) * 3;
  });
  for (const [alias, target] of Object.entries(ECONOMY_SUFFIX_ALIASES)) {
    if (target in map) map[alias] = map[target];
  }
  return map;
})();

const BIG_MONEY_SCALES = ECONOMY_SUFFIX_LIST
  .map((suffix, idx) => {
    const exp = (idx + 1) * 3;
    return { minDigits: exp + 1, divisor: 10n ** BigInt(exp), suffix };
  })
  .reverse();

const SUFFIX_PATTERN = ECONOMY_SUFFIX_LIST
  .slice()
  .sort((a, b) => b.length - a.length)
  .join("|");

const BET_REGEX = new RegExp(
  `^([\\d,.]+)(${SUFFIX_PATTERN}|sa|q)?$`,
  "i"
);
function toBigInt(value, fallback = 0n) {
  if (typeof value === "bigint") return value;
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return fallback;
    return BigInt(Math.trunc(value));
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "").replace(/\s+/g, "");
    if (!cleaned) return fallback;
    const sciMatch = cleaned.match(/^([+-]?)(\d+)(?:\.(\d+))?e([+-]?\d+)$/i);
    if (sciMatch) {
      const sign = sciMatch[1] === "-" ? "-" : "";
      const intPart = sciMatch[2];
      const fracPart = sciMatch[3] || "";
      const exp = parseInt(sciMatch[4], 10);
      const digits = intPart + fracPart;
      const shift = exp - fracPart.length;
      if (shift >= 0) {
        return BigInt(`${sign}${digits}${"0".repeat(shift)}`);
      }
      const keepLen = digits.length + shift;
      return keepLen > 0 ? BigInt(`${sign}${digits.slice(0, keepLen)}`) : 0n;
    }
    const intPart = cleaned.split(".")[0];
    if (/^[+-]?\d+$/.test(intPart)) {
      return BigInt(intPart);
    }
  }
  return fallback;
}

function parseBetInput(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase().replace(/[$€£\s]/g, "");
  const match = cleaned.match(BET_REGEX);
  if (!match) return null;

  const rawNum = match[1].replace(/,/g, ".");
  const suffix = (match[2] || "").toLowerCase();

  if (!(suffix in BET_SUFFIX_EXP)) return null;
  const parts = rawNum.split(".");
  if (parts.length > 2) return null;

  const intPart = parts[0] || "0";
  const fracPart = parts[1] || "";
  if (!/^\d+$/.test(intPart) || (fracPart && !/^\d+$/.test(fracPart))) {
    return null;
  }

  const totalExp = BET_SUFFIX_EXP[suffix] - fracPart.length;
  const digits = `${intPart}${fracPart}`.replace(/^0+(?=\d)/, "") || "0";

  if (totalExp >= 0) {
    return BigInt(`${digits}${"0".repeat(totalExp)}`);
  }

  const keepLen = digits.length + totalExp;
  return keepLen > 0 ? BigInt(digits.slice(0, keepLen)) : 0n;
}

function formatBigMoney(amount) {
  if (amount === null || amount === undefined) return "$0";
  if (typeof amount === "number") {
    if (amount === Infinity) return "$∞";
    if (amount === -Infinity) return "-$∞";
    if (!Number.isFinite(amount)) return "$NaN";
  }

  const big = toBigInt(amount, 0n);
  const isNeg = big < 0n;
  const absBig = isNeg ? -big : big;
  const absStr = absBig.toString();
  const len = absStr.length;

  if (len > 126) {
    const lead = absStr[0];
    const decimals = absStr.slice(1, 3).padEnd(2, "0");
    return `${isNeg ? "-" : ""}$${lead}.${decimals}e+${len - 1}`;
  }

  const scale = BIG_MONEY_SCALES.find(s => len >= s.minDigits);
  if (scale) {
    const hundredths = (absBig * 100n) / scale.divisor;
    const whole = hundredths / 100n;
    const rem = hundredths % 100n;
    const decStr = rem.toString().padStart(2, "0");
    const formatted = rem === 0n ? `${whole}` : `${whole}.${decStr}`;
    return `${isNeg ? "-" : ""}$${formatted}${scale.suffix}`;
  }

  const grouped = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${isNeg ? "-" : ""}$${grouped}`;
}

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
    version: "6.7",
    author: "Aryan Chauhan",
    countDown: 0,
    role: 0,
    shortDescription: "🎰 Slot Machine",
    longDescription: "Play a simple slot machine game and win coins",
    category: "game",
    guide: `{pn} <${formatBigMoney(MIN_BET)}-${formatBigMoney(MAX_BET)}>`
  },

  onStart: async function ({ args, event, usersData, api, message }) {
    const { senderID, threadID } = event;
    const user = await usersData.get(senderID);
    const currentMoney = toBigInt(user?.money, 0n);

    const bet = parseBetInput(args[0]);

    if (bet === null || bet < MIN_BET) {
      return sendResult(
        api,
        message,
        threadID,
        senderID,
        `❌ Enter a valid bet amount between ${formatBigMoney(MIN_BET)} and ${formatBigMoney(MAX_BET)}.\nUsage: slot <amount>`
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
        `❌ Maximum bet is ${formatBigMoney(MAX_BET)}.`
      );
    }

    if (!isSlotAdmin && bet > currentMoney) {
      return sendResult(
        api,
        message,
        threadID,
        senderID,
        `💸 Not enough balance!\nYour balance: ${formatBigMoney(currentMoney)}`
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

    const highBetBonus = bet >= HIGH_BET_THRESHOLD ? HIGH_BET_BONUS : 0n;
    let totalPayout = 0n;
    let bonusAmount = 0n;
    let cashbackAmount = 0n;
    let balanceDelta = 0n;

    let statusBlock = "";

    if (isJackpot) {
      const baseWin = bet * JACKPOT_MULTIPLIER;
      bonusAmount = highBetBonus > 0n ? highBetBonus : 100n;
      totalPayout = baseWin + bonusAmount;
      balanceDelta = isSlotAdmin ? totalPayout : (totalPayout - bet);

      statusBlock =
        `\n🎉 MEGA JACKPOT! x${JACKPOT_MULTIPLIER.toString()} WIN!\n` +
        `🎁 Bonus Prime: +${formatBigMoney(bonusAmount)}\n` +
        `✅ Total Won: +${formatBigMoney(totalPayout)}\n`;
    } else if (isPair) {
      const baseWin = (bet * PAIR_NUMERATOR) / PAIR_DENOMINATOR;
      bonusAmount = highBetBonus;
      totalPayout = baseWin + bonusAmount;
      balanceDelta = isSlotAdmin ? totalPayout : (totalPayout - bet);

      statusBlock =
        `\n🎊 PAIR! x2.5 WIN!\n` +
        (bonusAmount > 0n ? `🎁 High-Roller Bonus: +${formatBigMoney(bonusAmount)}\n` : "") +
        `✅ Won: +${formatBigMoney(totalPayout)}\n`;
    } else {
      cashbackAmount = bet >= HIGH_BET_THRESHOLD ? (bet * 10n) / 100n : 0n;
      const netLoss = bet > cashbackAmount ? bet - cashbackAmount : 0n;
      balanceDelta = isSlotAdmin ? 0n : -netLoss;

      statusBlock =
        `\n💔 No match — Better luck next time!\n` +
        (cashbackAmount > 0n ? `🛡️ Cashback Bonus (10%): +${formatBigMoney(cashbackAmount)}\n` : "") +
        `❌ Lost: -${formatBigMoney(netLoss)}\n`;
    }

    const rawNewBalance = currentMoney + balanceDelta;
    const newBalance = rawNewBalance > 0n ? rawNewBalance : 0n;
    await usersData.set(senderID, { money: newBalance.toString(), data: nextData });

    const playerName = user?.name || String(senderID);
    const msg =
      `🎰 SLOT MACHINE\n` +
      `━━━━━━━━━\n` +
      `[ ${reels[0]} | ${reels[1]} | ${reels[2]} ]\n` +
      `━━━━━━━━━\n` +
      `👤 Player: ${playerName}\n` +
      `💰 Bet: ${formatBigMoney(bet)}\n` +
      statusBlock +
      `💳 Balance: ${formatBigMoney(newBalance)}`;

    return sendResult(api, message, threadID, senderID, msg);
  }
};
