const fs = require("fs-extra");
const path = require("path");

let fonts;
try {
  fonts = require('../../func/font.js');
} catch (error) {
  fonts = { bold: (t) => t, sansSerif: (t) => t, monospace: (t) => t };
}

function toBigInt(value, fallback = 0n) {
  if (typeof value === "bigint") return value;
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return fallback;
    if (Number.isInteger(value)) return BigInt(value);
    return BigInt(Math.trunc(value));
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "");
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

function multiplyBigIntByFactor(amount, factor) {
  const bigAmount = toBigInt(amount, 0n);
  const numFactor = Number(factor);
  if (!Number.isFinite(numFactor) || numFactor === 0) return 0n;
  const fixedStr = numFactor.toFixed(6).replace(/\.?0+$/, "");
  const parts = fixedStr.split(".");
  const scale = parts[1] ? parts[1].length : 0;
  const numerator = BigInt(`${parts[0]}${parts[1] || ""}`);
  const denominator = 10n ** BigInt(scale);
  return (bigAmount * numerator) / denominator;
}

const WHEEL_SCALES = [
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

function formatMoney(amount) {
  if (amount === null || amount === undefined) return "0$";
  if (typeof amount === "number") {
    if (amount === Infinity) return "∞$";
    if (amount === -Infinity) return "-∞$";
    if (!Number.isFinite(amount)) return "NaN$";
  }

  const big = toBigInt(amount, null);
  if (big === null) return "0$";

  const isNeg = big < 0n;
  const absBig = isNeg ? -big : big;
  const absStr = absBig.toString();
  const len = absStr.length;

  const scale = WHEEL_SCALES.find(s => len >= s.minDigits);
  if (scale) {
    const hundredths = (absBig * 100n) / scale.divisor;
    const whole = hundredths / 100n;
    const rem = hundredths % 100n;
    const decStr = rem.toString().padStart(2, "0");
    const formatted = rem === 0n ? `${whole}` : `${whole}.${decStr}`;
    return `${isNeg ? "-" : ""}${formatted}${scale.suffix}$`;
  }

  return `${isNeg ? "-" : ""}${absStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}$`;
}

function parseAmount(input) {
  if (!input || typeof input !== "string") return null;
  const cleaned = input.trim().toLowerCase().replace(/\s+/g, "");
  const match = cleaned.match(
    /^([\d,.]+)(tg|nov|ocv|spv|sxv|qiv|qav|tv|dv|uv|vg|nod|ocd|spd|sxd|qid|qad|td|dd|ud|dc|no|oc|sp|sx|qi|qa|k|m|b|t|q)?$/i
  );
  if (!match) return null;

  const rawNum = match[1].replace(/,/g, ".");
  const suffix = (match[2] || "").toLowerCase();
  const suffixExp = {
    "": 0,
    k: 3,   m: 6,   b: 9,   t: 12,
    q: 15,  qa: 15, qi: 18,
    sx: 21, sp: 24, oc: 27, no: 30, dc: 33,
    ud: 36, dd: 39, td: 42, qad: 45, qid: 48,
    sxd: 51, spd: 54, ocd: 57, nod: 60, vg: 63,
    uv: 66, dv: 69, tv: 72, qav: 75, qiv: 78,
    sxv: 81, spv: 84, ocv: 87, nov: 90, tg: 93
  };

  if (!(suffix in suffixExp)) return null;
  const parts = rawNum.split(".");
  if (parts.length > 2) return null;

  const intPart = parts[0] || "0";
  const fracPart = parts[1] || "";
  if (!/^\d+$/.test(intPart) || (fracPart && !/^\d+$/.test(fracPart))) {
    return null;
  }

  const totalExp = suffixExp[suffix] - fracPart.length;
  const digits = `${intPart}${fracPart}`.replace(/^0+(?=\d)/, "") || "0";

  if (totalExp >= 0) {
    return BigInt(`${digits}${"0".repeat(totalExp)}`);
  }

  const keepLen = digits.length + totalExp;
  return keepLen > 0 ? BigInt(digits.slice(0, keepLen)) : 0n;
}

const LIMIT_INTERVAL_HOURS = 1;
const MAX_PLAYS = 50;
const MAX_BET = 10n ** 93n; // 1Tg
const MIN_BET = 1n;        // 1$

const WHEEL_SEGMENTS = [
  { label: "🏆 JACKPOT", multiplier: 25, probability: 0.015, type: "jackpot", emoji: "🏆", color: "#FFD700" },
  { label: "💎 DIAMOND", multiplier: 10, probability: 0.025, type: "premium", emoji: "💎", color: "#B9F2FF" },
  { label: "🔥 MEGA WIN", multiplier: 7, probability: 0.04, type: "big", emoji: "🔥", color: "#FF7F00" },
  { label: "⭐ GOLD", multiplier: 5, probability: 0.06, type: "medium", emoji: "⭐", color: "#FFD700" },
  { label: "💰 SILVER", multiplier: 3, probability: 0.10, type: "small", emoji: "💰", color: "#C0C0C0" },
  { label: "🔔 BRONZE", multiplier: 2, probability: 0.15, type: "tiny", emoji: "🔔", color: "#CD7F32" },
  { label: "🍀 LUCKY", multiplier: 1.5, probability: 0.20, type: "mini", emoji: "🍀", color: "#00FF00" },
  { label: "➖ BREAK EVEN", multiplier: 1, probability: 0.15, type: "even", emoji: "➖", color: "#808080" },
  { label: "😢 HALF LOSS", multiplier: 0.5, probability: 0.10, type: "loss", emoji: "😢", color: "#FF6B6B" },
  { label: "💸 TOTAL LOSS", multiplier: 0, probability: 0.08, type: "loss", emoji: "💸", color: "#FF0000" },
  { label: "⚡ BANKRUPT", multiplier: 0, probability: 0.07, type: "bankrupt", emoji: "⚡", color: "#800080", fee: 0.15 }
];

const SPECIAL_EVENTS = [
  { name: "DOUBLE TROUBLE", trigger: 0.02, effect: (m) => m * 2 },
  { name: "TRIPLE THREAT", trigger: 0.005, effect: (m) => m * 3 },
  { name: "LUCKY CLOVER", trigger: 0.03, effect: (m) => m + 0.5 },
  { name: "GOLDEN SPIN", trigger: 0.01, effect: (m) => m * 1.5 }
];

function serializeUserData(data) {
  return {
    ...data,
    progressiveJackpot: toBigInt(data.progressiveJackpot, 0n).toString()
  };
}
module.exports = {
  config: {
    name: "wheel",
    aliases: ["roue", "fortune"],
    version: "5.2",
    author: "Pedro",
    countDown: 5,
    role: 0,
    description: {
      fr: "🎡 Roue de la fortune : tournez et gagnez des multiplicateurs, jackpot progressif et événements spéciaux !"
    },
    category: "game",
    guide: {
      fr: `${fonts.sansSerif("✨ WHEEL OF FORTUNE ✨")}\n` +
           `${fonts.bold("{pn} <mise>")} : tourner la roue\n` +
           `${fonts.bold("{pn} info")} : voir les infos\n` +
           `${fonts.bold("{pn} stats")} : vos statistiques\n` +
           `${fonts.bold("{pn} top")} : classement\n` +
           `${fonts.bold("{pn} jackpot")} : montant du jackpot\n\n` +
           `💸 Mise min : ${formatMoney(MIN_BET)} | max : ${formatMoney(MAX_BET)}\n` +
           `🎯 Limite : ${MAX_PLAYS} parties toutes les ${LIMIT_INTERVAL_HOURS} heures`
    }
  },

  onStart: async function ({ message, event, args, usersData, api }) {
    const { senderID } = event;
    const sub = args[0]?.toLowerCase();

    if (sub === "info") {
      const infoMsg = `${fonts.bold("🎡 ROUE DE LA FORTUNE v5.2")}\n━━━━━━━━━━━━━━━━━━━━\n` +
        `💰 Mise : ${formatMoney(MIN_BET)} → ${formatMoney(MAX_BET)}\n` +
        `🎯 Limite : ${MAX_PLAYS} tours / ${LIMIT_INTERVAL_HOURS}h\n` +
        `🏆 Jackpot progressif (2% des mises)\n\n` +
        `${fonts.bold("🎯 SEGMENTS")}\n` +
        WHEEL_SEGMENTS.map(s => `   ${s.emoji} ${s.label} x${s.multiplier} (${(s.probability * 100).toFixed(1)}%)`).join("\n") +
        `\n\n${fonts.bold("✨ ÉVÉNEMENTS SPÉCIAUX")}\n` +
        `• Multiplicateurs aléatoires (x2-x3)\n` +
        `• Bonus de série\n` +
        `• Jackpot progressif\n\n` +
        `${fonts.bold("📋 COMMANDES")}\n` +
        `• ${fonts.monospace("wheel <mise>")}\n` +
        `• ${fonts.monospace("wheel info")}\n` +
        `• ${fonts.monospace("wheel stats")}\n` +
        `• ${fonts.monospace("wheel top")}\n` +
        `• ${fonts.monospace("wheel jackpot")}`;
      return message.reply(infoMsg);
    }

    if (sub === "stats") {
      let user = await usersData.get(senderID);
      if (!user) user = { money: 0n, exp: 0, data: {} };
      const stats = user.data?.wheelStats || {
        totalSpins: 0, totalWon: 0n, totalWagered: 0n, biggestWin: 0n,
        currentStreak: 0, highestStreak: 0, jackpotsWon: 0, lastSpins: []
      };
      const totalWonBig = toBigInt(stats.totalWon, 0n);
      const totalWageredBig = toBigInt(stats.totalWagered, 0n);
      const biggestWinBig = toBigInt(stats.biggestWin, 0n);
      const winRate = totalWageredBig > 0n
        ? Number((totalWonBig * 10000n) / totalWageredBig) / 100
        : 0;

      const statsMsg = `${fonts.bold("📊 VOS STATISTIQUES")}\n━━━━━━━━━━━━━━━━━━━━\n` +
        `🎡 Tours : ${stats.totalSpins || 0}\n` +
        `💰 Gains totaux : ${formatMoney(totalWonBig)}\n` +
        `🎯 Mises totales : ${formatMoney(totalWageredBig)}\n` +
        `📈 Taux de gain : ${winRate.toFixed(2)}%\n` +
        `🏆 Plus gros gain : ${formatMoney(biggestWinBig)}\n` +
        `🔥 Série actuelle : ${stats.currentStreak || 0}\n` +
        `⚡ Meilleure série : ${stats.highestStreak || 0}\n` +
        `🎰 Jackpots : ${stats.jackpotsWon || 0}`;
      return message.reply(statsMsg);
    }

    if (sub === "top" || sub === "leaderboard") {
      const allUsers = await usersData.getAll();
      const leaderboard = [];
      for (const uid of Object.keys(allUsers)) {
        const u = allUsers[uid];
        const stats = u.data?.wheelStats;
        if (stats && stats.totalSpins > 0) {
          const totalWonBig = toBigInt(stats.totalWon, 0n);
          const totalWageredBig = toBigInt(stats.totalWagered, 0n);
          const netProfit = totalWonBig - totalWageredBig;
          leaderboard.push({
            name: u.name || "Inconnu",
            netProfit,
            totalWon: totalWonBig,
            totalSpins: stats.totalSpins,
            jackpots: stats.jackpotsWon || 0
          });
        }
      }
      leaderboard.sort((a, b) => (b.netProfit > a.netProfit ? 1 : b.netProfit < a.netProfit ? -1 : 0));
      const top10 = leaderboard.slice(0, 10);
      let topMsg = `${fonts.bold("🏆 TOP 10 WHEEL")}\n━━━━━━━━━━━━━━━━━━━━\n`;
      top10.forEach((p, i) => {
        const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : "▫️";
        topMsg += `${medal} ${p.name}\n   💰 Profit net : ${formatMoney(p.netProfit)}\n   🎡 Tours : ${p.totalSpins}\n   🏆 Jackpots : ${p.jackpots}\n\n`;
      });
      if (top10.length === 0) topMsg = "📭 Aucun joueur n'a encore tourné la roue.";
      return message.reply(topMsg);
    }

    if (sub === "jackpot") {
      const allUsers = await usersData.getAll();
      let totalJackpot = 0n;
      for (const uid of Object.keys(allUsers)) {
        totalJackpot += toBigInt(allUsers[uid].data?.progressiveJackpot, 0n);
      }
      const minJackpot = (totalJackpot * 50n) / 100n;
      const maxJackpot = (totalJackpot * 200n) / 100n;
      const jackMsg = `${fonts.bold("🏆 JACKPOT PROGRESSIF")}\n━━━━━━━━━━━━━━━━━━━━\n` +
        `💰 Montant actuel : ${formatMoney(totalJackpot)}\n` +
        `💎 Minimum gagnable : ${formatMoney(minJackpot)}\n` +
        `🎯 Maximum gagnable : ${formatMoney(maxJackpot)}\n\n` +
        `🔹 2% de chaque mise est ajouté au jackpot.\n` +
        `🔹 Atterrissez sur 🏆 JACKPOT pour tout rafler !`;
      return message.reply(jackMsg);
    }

    if (!args[0]) {
      return message.reply(fonts.bold(`🎡 Utilisation : ${fonts.monospace("wheel <mise>")}\nMise min : ${formatMoney(MIN_BET)}\nMise max : ${formatMoney(MAX_BET)}\nTapez ${fonts.monospace("wheel info")} pour plus d'infos.`));
    }

    const bet = parseAmount(args[0]);
    if (bet === null || bet < MIN_BET) return message.reply(fonts.bold(`❌ Mise minimum : ${formatMoney(MIN_BET)}`));
    if (bet > MAX_BET) return message.reply(fonts.bold(`❌ Mise maximum : ${formatMoney(MAX_BET)}`));

    let user = await usersData.get(senderID);
    if (!user) user = { money: 0n, exp: 0, data: {} };
    if (!user.data) user.data = {};

    const currentMoney = toBigInt(user.money, 0n);
    if (currentMoney < bet) return message.reply(fonts.bold(`❌ Solde insuffisant. Vous avez ${formatMoney(currentMoney)}.`));

    const now = Date.now();
    const rawStats = user.data.wheelStats || {};
    let wheelStats = {
      totalSpins: rawStats.totalSpins || 0,
      totalWon: toBigInt(rawStats.totalWon, 0n),
      totalWagered: toBigInt(rawStats.totalWagered, 0n),
      biggestWin: toBigInt(rawStats.biggestWin, 0n),
      currentStreak: rawStats.currentStreak || 0,
      highestStreak: rawStats.highestStreak || 0,
      jackpotsWon: rawStats.jackpotsWon || 0,
      lastSpins: rawStats.lastSpins || []
    };

    let validSpins = wheelStats.lastSpins.filter(t => now - t < LIMIT_INTERVAL_HOURS * 3600 * 1000);
    if (validSpins.length >= MAX_PLAYS) {
      const nextTime = new Date(validSpins[0] + LIMIT_INTERVAL_HOURS * 3600 * 1000);
      return message.reply(fonts.bold(`⏰ Limite atteinte ! ${MAX_PLAYS} tours en ${LIMIT_INTERVAL_HOURS}h.\nProchain tour disponible : ${nextTime.toLocaleTimeString()}`));
    }

    validSpins.push(now);
    wheelStats.totalSpins++;
    wheelStats.totalWagered += bet;
    wheelStats.lastSpins = validSpins.slice(-MAX_PLAYS);

    const jackpotContribution = (bet * 2n) / 100n;
    let currentJackpot = toBigInt(user.data.progressiveJackpot, 0n) + jackpotContribution;

    await usersData.set(senderID, {
      money: (currentMoney - bet).toString(),
      data: serializeUserData({
        ...user.data,
        wheelStats: {
          ...wheelStats,
          totalWon: wheelStats.totalWon.toString(),
          totalWagered: wheelStats.totalWagered.toString(),
          biggestWin: wheelStats.biggestWin.toString()
        },
        progressiveJackpot: currentJackpot
      })
    });

    const animMsg = await message.reply(fonts.sansSerif("🎡 Lancement de la roue..."));
    await new Promise(r => setTimeout(r, 500));
    await api.editMessage(fonts.sansSerif("🌀 La roue tourne..."), animMsg.messageID);
    await new Promise(r => setTimeout(r, 500));
    await api.editMessage(fonts.sansSerif("⚡ Détermination du résultat..."), animMsg.messageID);
    await new Promise(r => setTimeout(r, 500));

    let rand = Math.random();
    let cumul = 0;
    let result = WHEEL_SEGMENTS[WHEEL_SEGMENTS.length - 1];
    for (const seg of WHEEL_SEGMENTS) {
      cumul += seg.probability;
      if (rand < cumul) { result = { ...seg }; break; }
    }

    let specialEvent = null;
    for (const ev of SPECIAL_EVENTS) {
      if (Math.random() < ev.trigger) {
        specialEvent = ev;
        result.multiplier = ev.effect(result.multiplier);
        result.label += ` ✨ ${ev.name}`;
        break;
      }
    }

    let baseWinnings = multiplyBigIntByFactor(bet, result.multiplier);
    let jackpotWin = 0n;
    let specialBonus = 0n;
    let bankruptcyFee = 0n;

    if (result.type === "jackpot") {
      const jackFactor = 0.5 + Math.random() * 1.5;
      jackpotWin = multiplyBigIntByFactor(currentJackpot, jackFactor);
      currentJackpot = 0n;
    }

    if (result.type === "bankrupt") {
      const feeFactor = result.fee || 0.15;
      bankruptcyFee = multiplyBigIntByFactor(bet, feeFactor);
      baseWinnings = -bankruptcyFee;
    }

    const newStreak = result.multiplier > 1 ? wheelStats.currentStreak + 1 : 0;
    if (newStreak >= 3) {
      const streakFactor = (newStreak - 2) * 0.25;
      specialBonus = multiplyBigIntByFactor(bet, streakFactor);
    }
    const highestStreak = Math.max(wheelStats.highestStreak, newStreak);
    const positiveBase = baseWinnings > 0n ? baseWinnings : 0n;
    const totalWinnings = positiveBase + jackpotWin + specialBonus;
    const finalBalance = currentMoney - bet + totalWinnings;

    wheelStats.totalWon += totalWinnings;
    if (totalWinnings > wheelStats.biggestWin) {
      wheelStats.biggestWin = totalWinnings;
    }
    wheelStats.currentStreak = newStreak;
    wheelStats.highestStreak = highestStreak;
    if (result.type === "jackpot") wheelStats.jackpotsWon++;

    await usersData.set(senderID, {
      money: finalBalance.toString(),
      data: serializeUserData({
        ...user.data,
        wheelStats: {
          ...wheelStats,
          totalWon: wheelStats.totalWon.toString(),
          totalWagered: wheelStats.totalWagered.toString(),
          biggestWin: wheelStats.biggestWin.toString()
        },
        progressiveJackpot: currentJackpot
      })
    });

    let resultMsg = `${fonts.bold("🎡 RÉSULTAT DE LA ROUE")}\n━━━━━━━━━━━━━━━━━━━━\n` +
      `🎯 Segment : ${result.emoji} ${result.label}\n` +
      `💰 Mise : ${formatMoney(bet)}\n` +
      `📈 Multiplicateur : ${result.multiplier.toFixed(2)}x\n`;

    if (baseWinnings > 0n) resultMsg += `🎉 Gain de base : +${formatMoney(baseWinnings)}\n`;
    if (jackpotWin > 0n) resultMsg += `🏆 JACKPOT : +${formatMoney(jackpotWin)} !\n`;
    if (specialEvent) resultMsg += `✨ Événement spécial : ${specialEvent.name} !\n`;
    if (specialBonus > 0n) resultMsg += `🔥 Bonus série (${newStreak}) : +${formatMoney(specialBonus)}\n`;
    if (result.type === "bankrupt") resultMsg += `💸 Frais de faillite : -${formatMoney(bankruptcyFee)}\n`;

    resultMsg += `━━━━━━━━━━━━━━━━━━━━\n` +
      `💵 Gain total : ${totalWinnings > 0n ? "+" : ""}${formatMoney(totalWinnings)}\n` +
      `💰 Nouveau solde : ${formatMoney(finalBalance)}\n` +
      `🎡 Tours restants : ${MAX_PLAYS - validSpins.length}/${MAX_PLAYS}\n` +
      (newStreak > 1 ? `🔥 Série : ${newStreak}\n` : "");

    await api.editMessage(resultMsg, animMsg.messageID);

    if (result.type === "jackpot") {
      await new Promise(r => setTimeout(r, 1000));
      await message.reply(fonts.bold(`🎊 🎊 🎊 JACKPOT GÉANT ! ${formatMoney(jackpotWin)} gagnés ! 🎊 🎊 🎊`));
    } else if (totalWinnings > bet * 3n) {
      await new Promise(r => setTimeout(r, 800));
      await message.reply(fonts.bold("🎉 VICTOIRE ÉCLATANTE ! LA ROUE VOUS SOURIT ! 🎉"));
    }
  }
};
