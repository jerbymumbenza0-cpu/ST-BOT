const { GoatWrapper } = require("fca-liane-utils");
const fs = require("fs-extra");
const path = require("path");

const DEFAULT_MIN_BET = 1;
const DEFAULT_MAX_BET = 1_000_000_000;
const DEFAULT_BET = 10_000;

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

function parseBetAmount(input, balance, maxBet) {
  if (!input) return NaN;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");

  if (["all", "tout", "max"].includes(cleaned)) {
    return Math.min(Math.floor(balance), maxBet);
  }
  if (["half", "moitie", "moitié", "demi"].includes(cleaned)) {
    return Math.floor(balance / 2);
  }

  const match = cleaned.match(/^(\d+(?:\.\d+)?)([kmbtq]?)$/);
  if (!match) return NaN;

  let num = parseFloat(match[1]);
  const multipliers = {
    k: 1e3,
    m: 1e6,
    b: 1e9,
    t: 1e12,
    q: 1e15
  };

  if (match[2] && multipliers[match[2]]) {
    num *= multipliers[match[2]];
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
    version: "2.0",
    author: "Nisanxnx",
    countDown: 5,
    role: 0,
    shortDescription: {
      en: "Spin the wheel from 1$ to 1B",
      fr: "Faites tourner la roue de 1$ à 1B"
    },
    longDescription: {
      en: "Spin a high-stakes wheel with streak bonuses, jackpots, and bets from 1$ to 1B.",
      fr: "Faites tourner une roue dynamique avec bonus de série, jackpots et mises de 1$ à 1B."
    },
    category: "game",
    guide: {
      en: "{p}spin [amount|all|half] (Default: 10,000$)\nMin: 1$ | Max: 1B",
      fr: "{p}spin [montant|all|half] (Défaut : 10,000$)\nMise min : 1$ | Mise max : 1B"
    },
    envConfig: {
      defaultBet: DEFAULT_BET,
      minBet: DEFAULT_MIN_BET,
      maxBet: DEFAULT_MAX_BET,
      maxBonusCap: 250_000_000
    }
  },

  onStart: async function ({ message, event, args, usersData, envCommands, commandName, api }) {
    const cfg = envCommands?.[commandName] || this.config.envConfig;
    const defaultBet = cfg.defaultBet ?? DEFAULT_BET;
    const minBet = cfg.minBet ?? DEFAULT_MIN_BET;
    const maxBet = cfg.maxBet ?? DEFAULT_MAX_BET;
    const maxBonusCap = cfg.maxBonusCap ?? 250_000_000;

    const userData = await usersData.get(event.senderID);
    const balance = userData?.money || 0;

    let bet = defaultBet;
    if (args[0]) {
      bet = parseBetAmount(args[0], balance, maxBet);
      if (isNaN(bet)) {
        return message.reply(
          `❌ Montant invalide !\n` +
          `📌 Exemples : ${commandName} 500, ${commandName} 25k, ${commandName} 10m, ${commandName} half, ${commandName} all`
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
                               
