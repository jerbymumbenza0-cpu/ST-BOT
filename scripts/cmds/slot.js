const MIN_BET = 10n;
const MAX_BET = 1000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000n; // 1Tg (10^93)
const HIGH_BET_THRESHOLD = 10000n;
const HIGH_BET_BONUS = 2500n;
const JACKPOT_MULTIPLIER = 10n;
const PAIR_NUMERATOR = 25n;   // 2.5x = 25 / 10
const PAIR_DENOMINATOR = 10n;
const HOURLY_LIMIT = 10;

const BET_SUFFIX_EXP = {
  "": 0,
  k: 3,
  m: 6,
  b: 9,
  t: 12,
  q: 15,
  qa: 15,
  qi: 18,
  sx: 21,
  sp: 24,
  oc: 27,
  no: 30,
  dc: 33,
  ud: 36,
  dd: 39,
  td: 42,
  qad: 45,
  qid: 48,
  sxd: 51,
  spd: 54,
  ocd: 57,
  nod: 60,
  vg: 63,
  uv: 66,
  dv: 69,
  tv: 72,
  qav: 75,
  qiv: 78,
  sxv: 81,
  spv: 84,
  ocv: 87,
  nov: 90,
  tg: 93
};

const BIG_MONEY_SCALES = [
  { minDigits: 94, divisor: 10n ** 93n, suffix: "Tg" },
  { minDigits: 91, divisor: 10n ** 90n, suffix: "Nov" },
  { minDigits: 88, divisor: 10n ** 87n, suffix: "Ocv" },
  { minDigits: 85, divisor: 10n ** 84n, suffix: "Spv" },
  { minDigits: 82, divisor: 10n ** 81n, suffix: "Sxv" },
  { minDigits: 79, divisor: 10n ** 78n, suffix: "Qiv" },
  { minDigits: 76, divisor: 10n ** 75n, suffix: "Qav" },
  { minDigits: 73, divisor: 10n ** 72n, suffix: "Tv" },
  { minDigits: 70, divisor: 10n ** 69n, suffix: "Dv" },
  { minDigits: 67, divisor: 10n ** 66n, suffix: "Uv" },
  { minDigits: 64, divisor: 10n ** 63n, suffix: "Vg" },
  { minDigits: 61, divisor: 10n ** 60n, suffix: "Nod" },
  { minDigits: 58, divisor: 10n ** 57n, suffix: "Ocd" },
  { minDigits: 55, divisor: 10n ** 54n, suffix: "Spd" },
  { minDigits: 52, divisor: 10n ** 51n, suffix: "Sxd" },
  { minDigits: 49, divisor: 10n ** 48n, suffix: "Qid" },
  { minDigits: 46, divisor: 10n ** 45n, suffix: "Qad" },
  { minDigits: 43, divisor: 10n ** 42n, suffix: "Td" },
  { minDigits: 40, divisor: 10n ** 39n, suffix: "Dd" },
  { minDigits: 37, divisor: 10n ** 36n, suffix: "Ud" },
  { minDigits: 34, divisor: 10n ** 33n, suffix: "Dc" },
  { minDigits: 31, divisor: 10n ** 30n, suffix: "No" },
  { minDigits: 28, divisor: 10n ** 27n, suffix: "Oc" },
  { minDigits: 25, divisor: 10n ** 24n, suffix: "Sp" },
  { minDigits: 22, divisor: 10n ** 21n, suffix: "Sx" },
  { minDigits: 19, divisor: 10n ** 18n, suffix: "Qi" },
  { minDigits: 16, divisor: 10n ** 15n, suffix: "Qa" },
  { minDigits: 13, divisor: 10n ** 12n, suffix: "T" },
  { minDigits: 10, divisor: 10n ** 9n,  suffix: "B" },
  { minDigits: 7,  divisor: 10n ** 6n,  suffix: "M" },
  { minDigits: 4,  divisor: 10n ** 3n,  suffix: "K" }
];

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
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "");
  const match = cleaned.match(/^([\d,.]+)(tg|nov|ocv|spv|sxv|qiv|qav|qad|qid|sxd|spd|ocd|nod|qa|qi|sx|sp|oc|no|dc|ud|dd|td|vg|uv|dv|tv|k|m|b|t|q)?$/i);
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

  if (len > 96) {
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
    version: "6.6",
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
    await usersData.set(senderID, { money: newBalance.toString() });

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
