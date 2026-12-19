const { GoatWrapper } = require("fca-liane-utils");
const fs = require("fs-extra");
const path = require("path");

const DEFAULT_MIN_BET = 1;
const DEFAULT_MAX_BET = 1e93; // 1Tg (10^93)
const DEFAULT_BET = 10_000;
const DEFAULT_MAX_BONUS_CAP = 1e90; // 1Nov (10^90)

const ECONOMY_SUFFIX_MAP = {
  k: 1e3,   m: 1e6,   b: 1e9,   t: 1e12,
  q: 1e15,  qa: 1e15, qi: 1e18, sx: 1e21, sp: 1e24,
  oc: 1e27, no: 1e30, dc: 1e33, ud: 1e36,
  dd: 1e39, td: 1e42, qad: 1e45, qid: 1e48,
  sxd: 1e51, spd: 1e54, ocd: 1e57, nod: 1e60,
  vg: 1e63, uv: 1e66, dv: 1e69, tv: 1e72,
  qav: 1e75, qiv: 1e78, sxv: 1e81, spv: 1e84,
  ocv: 1e87, nov: 1e90, tg: 1e93
};

const ECONOMY_UNITS = [
  { value: 1e93, suffix: "Tg" },
  { value: 1e90, suffix: "Nov" },
  { value: 1e87, suffix: "Ocv" },
  { value: 1e84, suffix: "Spv" },
  { value: 1e81, suffix: "Sxv" },
  { value: 1e78, suffix: "Qiv" },
  { value: 1e75, suffix: "Qav" },
  { value: 1e72, suffix: "Tv" },
  { value: 1e69, suffix: "Dv" },
  { value: 1e66, suffix: "Uv" },
  { value: 1e63, suffix: "Vg" },
  { value: 1e60, suffix: "Nod" },
  { value: 1e57, suffix: "Ocd" },
  { value: 1e54, suffix: "Spd" },
  { value: 1e51, suffix: "Sxd" },
  { value: 1e48, suffix: "Qid" },
  { value: 1e45, suffix: "Qad" },
  { value: 1e42, suffix: "Td" },
  { value: 1e39, suffix: "Dd" },
  { value: 1e36, suffix: "Ud" },
  { value: 1e33, suffix: "Dc" },
  { value: 1e30, suffix: "No" },
  { value: 1e27, suffix: "Oc" },
  { value: 1e24, suffix: "Sp" },
  { value: 1e21, suffix: "Sx" },
  { value: 1e18, suffix: "Qi" },
  { value: 1e15, suffix: "Qa" },
  { value: 1e12, suffix: "T" },
  { value: 1e9,  suffix: "B" },
  { value: 1e6,  suffix: "M" },
  { value: 1e3,  suffix: "K" }
];

function formatMoney(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return "0$";
  const num = Number(amount);
  if (!Number.isFinite(num)) return num > 0 ? "∞$" : "-∞$";

  if (typeof global.formatMoney === "function") {
    const formatted = global.formatMoney(num);
    return String(formatted).endsWith("$") ? String(formatted) : `${formatted}$`;
  }

  const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
    ? global.ECONOMY_UNITS.map((u) => ({ value: u.value, suffix: u.suffix || u.symbol }))
    : ECONOMY_UNITS;

  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const scale = units.find((s) => abs >= s.value);
  if (scale) {
    const scaled = (abs / scale.value).toFixed(2).replace(/\.?0+$/, "");
    return `${sign}${scaled}${scale.suffix}$`;
  }

  return `${sign}${Math.floor(abs).toLocaleString("en-US")}$`;
}

function parseBetAmount(input, balance, maxBet) {
  if (!input) return NaN;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");

  if (["all", "tout", "max"].includes(cleaned)) {
    return Math.min(Math.floor(balance), maxBet);
  }
  if (["half", "moitie", "moitié", "demi"].includes(cleaned)) {
    return Math.floor(balance / 2);
  }

  if (typeof global.parseAmount === "function") {
    const parsedGlobal = global.parseAmount(cleaned);
    if (Number.isFinite(parsedGlobal)) {
      return Math.floor(parsedGlobal);
    }
  }

  const match = cleaned.match(/^(\d+(?:\.\d+)?)(tg|nov|ocv|spv|sxv|qiv|qav|qad|qid|sxd|spd|ocd|nod|qa|qi|sx|sp|oc|no|dc|ud|dd|td|vg|uv|dv|tv|k|m|b|t|q)?$/i);
  if (!match) return NaN;

  let num = parseFloat(match[1]);
  const suffix = (match[2] || "").toLowerCase();

  const suffixMap = global.ECONOMY_SUFFIX_MAP && typeof global.ECONOMY_SUFFIX_MAP === "object"
    ? { ...ECONOMY_SUFFIX_MAP, ...global.ECONOMY_SUFFIX_MAP }
    : ECONOMY_SUFFIX_MAP;

  if (suffix && suffixMap[suffix]) {
    num *= suffixMap[suffix];
  }

  return Number.isFinite(num) ? Math.floor(num) : NaN;
}

const SPIN_OUTCOMES = [
  {
    id: "jackpot",
    label: "💎 MÉGA JACKPOT",
    multiplier: 20,
    bonusRate: 0.25,
    weight: 1.5,
    isWin: true,
    flavor: "Les étoiles se sont alignées sur le cylindre d'or !"
  },
  {
    id: "triple",
    label: "🔥 TRIPLE FRAPPE",
    multiplier: 8,
    bonusRate: 0.15,
    weight: 4.5,
    isWin: true,
    flavor: "Une décharge de gains s'abat sur la table !"
  },
  {
    id: "quad",
    label: "⚡ QUAD MULTIPLICATEUR",
    multiplier: 4,
    bonusRate: 0.1,
    weight: 9,
    isWin: true,
    flavor: "La roue s'emballe et propulse votre mise !"
  },
  {
    id: "lucky",
    label: "🍀 CHANCE ÉCLAIR",
    multiplier: 2.5,
    bonusRate: 0.05,
    weight: 18,
    isWin: true,
    flavor: "Un petit coup de pouce du destin !"
  },
  {
    id: "refund_bonus",
    label: "🎁 REMBOURSEMENT + PRIME",
    multiplier: 1.5,
    bonusRate: 0.05,
    weight: 22,
    isWin: true,
    flavor: "Vous repartez avec le sourire et un bonus !"
  },
  {
    id: "partial_loss",
    label: "😢 PETITE PERTE (-25%)",
    multiplier: 0.75,
    bonusRate: 0,
    weight: 25,
    isWin: false,
    flavor: "La maison garde une petite part cette fois-ci."
  },
  {
    id: "crash",
    label: "💥 CRASH TOTAL",
    multiplier: 0,
    bonusRate: 0,
    weight: 20,
    isWin: false,
    flavor: "La roue s'arrête à sec... retentez votre chance !"
  }
];

function pickWeightedOutcome() {
  const totalWeight = SPIN_OUTCOMES.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * totalWeight;

  for (const outcome of SPIN_OUTCOMES) {
    roll -= outcome.weight;
    if (roll <= 0) return outcome;
  }

  return SPIN_OUTCOMES[SPIN_OUTCOMES.length - 1];
}

module.exports = {
  config: {
    name: "spin",
    aliases: ["spinwheel", "roulette"],
    version: "2.1",
    author: "Nisanxnx",
    countDown: 5,
    role: 0,
    shortDescription: {
      en: "Spin the wheel from 1$ to 1Tg",
      fr: "Faites tourner la roue de 1$ à 1Tg"
    },
    longDescription: {
      en: "Spin a high-stakes wheel with streak bonuses, jackpots, and bets from 1$ to 1Tg.",
      fr: "Faites tourner une roue dynamique avec bonus de série, jackpots et mises de 1$ à 1Tg."
    },
    category: "game",
    guide: {
      en: "{p}spin [amount|all|half] (Default: 10,000$)\nMin: 1$ | Max: 1Tg",
      fr: "{p}spin [montant|all|half] (Défaut : 10,000$)\nMise min : 1$ | Mise max : 1Tg"
    },
    envConfig: {
      defaultBet: DEFAULT_BET,
      minBet: DEFAULT_MIN_BET,
      maxBet: DEFAULT_MAX_BET,
      maxBonusCap: DEFAULT_MAX_BONUS_CAP
    }
  },

  onStart: async function ({ message, event, args, usersData, envCommands, commandName, api }) {
    const cfg = envCommands?.[commandName] || this.config.envConfig;
    const defaultBet = cfg.defaultBet ?? DEFAULT_BET;
    const minBet = cfg.minBet ?? DEFAULT_MIN_BET;
    const maxBet = cfg.maxBet ?? DEFAULT_MAX_BET;
    const maxBonusCap = cfg.maxBonusCap ?? DEFAULT_MAX_BONUS_CAP;

    const userData = await usersData.get(event.senderID);
    const balance = Number(userData?.money || 0);

    let bet = defaultBet;
    if (args[0]) {
      bet = parseBetAmount(args[0], balance, maxBet);
      if (isNaN(bet)) {
        return message.reply(
          `❌ Montant invalide !\n` +
          `📌 Exemples : ${commandName} 500, ${commandName} 25k, ${commandName} 10qa, ${commandName} 1tg, ${commandName} half, ${commandName} all`
        );
      }
    }

    if (bet < minBet) {
      return message.reply(`❌ La mise minimum est de ${formatMoney(minBet)} !`);
    }

    if (bet > maxBet) {
      return message.reply(`❌ La mise maximum est de ${formatMoney(maxBet)} !`);
    }

    if (balance < bet) {
      return message.reply(
        `❌ Solde insuffisant !\n` +
        `💰 Votre solde : ${formatMoney(balance)}\n` +
        `💸 Mise demandée : ${formatMoney(bet)}`
      );
    }

    const prevData = userData?.data || {};
    const prevSpinStats = prevData.spinStats || {
      spins: 0,
      wins: 0,
      streak: 0,
      bestStreak: 0,
      totalProfit: 0
    };

    // Débit immédiat de la mise avant le tirage
    const balanceAfterBet = balance - bet;
    await usersData.set(event.senderID, {
      money: balanceAfterBet,
      data: prevData
    });

    let animMsg = null;
    if (api?.editMessage) {
      animMsg = await message.reply("🎡 *La roue est lancée...*");
      await new Promise((r) => setTimeout(r, 450));
      await api.editMessage("🌀 *Les multiplicateurs défilent... [ 💎 | 🔥 | ⚡ | 🍀 ]*", animMsg.messageID);
      await new Promise((r) => setTimeout(r, 450));
    }

    const outcome = pickWeightedOutcome();

    // Calcul du bonus proportionnel (plafonné pour garder l'économie équilibrée)
    const rawBonus = Math.floor(bet * outcome.bonusRate);
    const bonusAmount = outcome.isWin ? Math.min(rawBonus, maxBonusCap) : 0;

    // Mise à jour de la série de victoires (streak)
    const newStreak = outcome.isWin ? (prevSpinStats.streak || 0) + 1 : 0;
    const bestStreak = Math.max(prevSpinStats.bestStreak || 0, newStreak);

    // Bonus de série à partir de 3 victoires consécutives (+5% par niveau au-delà de 2, max +25%)
    const streakBoostRate = newStreak >= 3 ? Math.min((newStreak - 2) * 0.05, 0.25) : 0;
    const streakBonus = outcome.isWin ? Math.floor(bet * streakBoostRate) : 0;

    const baseReturn = Math.floor(bet * outcome.multiplier);
    const wonAmount = baseReturn + bonusAmount + streakBonus;
    const netProfit = wonAmount - bet;
    const newBalance = balanceAfterBet + wonAmount;

    const updatedSpinStats = {
      spins: (prevSpinStats.spins || 0) + 1,
      wins: (prevSpinStats.wins || 0) + (outcome.isWin ? 1 : 0),
      streak: newStreak,
      bestStreak,
      totalProfit: (prevSpinStats.totalProfit || 0) + netProfit
    };

    await usersData.set(event.senderID, {
      money: newBalance,
      data: {
        ...prevData,
        spinStats: updatedSpinStats
      }
    });

    const profitSign = netProfit > 0 ? "+" : "";
    const resultText =
      `🎡 **RÉSULTAT DU SPIN** — ${outcome.label}\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `💬 *${outcome.flavor}*\n\n` +
      `💸 **Mise :** ${formatMoney(bet)}\n` +
      `📈 **Multiplicateur :** ${outcome.multiplier}x\n` +
      `🎁 **Prime :** +${formatMoney(bonusAmount)}\n` +
      (streakBonus > 0 ? `🔥 **Bonus série (x${newStreak}) :** +${formatMoney(streakBonus)}\n` : "") +
      `💰 **Retour total :** ${formatMoney(wonAmount)}\n` +
      `📊 **Bilan net :** ${profitSign}${formatMoney(netProfit)}\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `💳 **Nouveau solde :** ${formatMoney(newBalance)}\n` +
      `🔥 **Série actuelle :** ${newStreak} (Record : ${bestStreak})`;

    if (animMsg && api?.editMessage) {
      await api.editMessage(resultText, animMsg.messageID);
    } else {
      await message.reply(resultText);
    }
  }
};
