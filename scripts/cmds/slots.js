const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const path = require("path");
const twemoji = require("twemoji");
const fetch = require("node-fetch");

const DEFAULT_MIN_BET = 1;
const DEFAULT_MAX_BET = 1_000_000_000;
const DEFAULT_BET = 10_000;

// --- Game Configuration ---
const symbols = ["🍒", "🍋", "🍊", "🍉", "⭐", "🔔", "💎", "7️⃣"];

const payouts = {
  "7️⃣7️⃣7️⃣": 500,
  "💎💎💎": 250,
  "🔔🔔🔔": 120,
  "⭐⭐⭐": 75,
  "🍉🍉🍉": 50,
  "🍊🍊🍊": 35,
  "🍋🍋🍋": 25,
  "🍒🍒🍒": 15,
  "🍒🍒": 5,
  "🍋🍋": 5,
  "🍊🍊": 5,
  "🍉🍉": 5,
  "⭐⭐": 6,
  "🔔🔔": 8,
  "💎💎": 12,
  "7️⃣7️⃣": 20,
};

// --- Weighted Reels ---
function generateWeightedReelStrip() {
  const weights = {
    "🍒": 10,
    "🍋": 9,
    "🍊": 8,
    "🍉": 7,
    "⭐": 6,
    "🔔": 5,
    "💎": 4,
    "7️⃣": 3,
  };
  const weightedStrip = [];
  for (const [symbol, weight] of Object.entries(weights)) {
    for (let i = 0; i < weight; i++) weightedStrip.push(symbol);
  }
  for (let i = weightedStrip.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [weightedStrip[i], weightedStrip[j]] = [weightedStrip[j], weightedStrip[i]];
  }
  return weightedStrip;
}

const weightedReelStrips = [
  generateWeightedReelStrip(),
  generateWeightedReelStrip(),
  generateWeightedReelStrip(),
];

// --- Colored Emoji Loader using Twemoji CDN ---
const emojiCache = {};

async function preloadEmojis() {
  for (const emoji of symbols) {
    if (emojiCache[emoji]) continue;

    try {
      const codePoint = twemoji.convert.toCodePoint(emoji);
      const emojiUrl = `https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/72x72/${codePoint}.png`;

      const response = await fetch(emojiUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch emoji: ${response.statusText}`);
      }

      const buffer = await response.buffer();
      emojiCache[emoji] = await loadImage(buffer);
    } catch (error) {
      console.warn(`Failed to load emoji ${emoji}: ${error.message}`);
      const tempCanvas = createCanvas(72, 72);
      const tempCtx = tempCanvas.getContext("2d");

      const colors = {
        "🍒": "#FF0000", "🍋": "#FFFF00", "🍊": "#FFA500", "🍉": "#008000",
        "⭐": "#FFD700", "🔔": "#FFD700", "💎": "#4169E1", "7️⃣": "#FFFFFF"
      };

      tempCtx.fillStyle = colors[emoji] || "#FFFFFF";
      tempCtx.font = "bold 50px Arial";
      tempCtx.textAlign = "center";
      tempCtx.textBaseline = "middle";
      tempCtx.fillText(emoji, 36, 36);

      emojiCache[emoji] = await loadImage(tempCanvas.toBuffer());
    }
  }
}

function drawEmoji(ctx, x, y, emoji, size = 76) {
  const img = emojiCache[emoji];
  if (!img) {
    const colors = {
      "🍒": "#FF0000", "🍋": "#FFFF00", "🍊": "#FFA500", "🍉": "#008000",
      "⭐": "#FFD700", "🔔": "#FFD700", "💎": "#4169E1", "7️⃣": "#FFFFFF"
    };

    ctx.font = `bold ${Math.floor(size * 0.9)}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = colors[emoji] || "#FFFFFF";
    ctx.fillText(emoji, x, y);
    return;
  }
  ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}

function drawRoundedRect(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

// --- Money Formatting & Parsing ---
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

function parseBetInput(input, balance, maxBet) {
  if (!input) return DEFAULT_BET;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");

  if (["all", "tout", "max"].includes(cleaned)) {
    return Math.min(Math.floor(balance), maxBet);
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

// --- Game Functions ---
function getResult() {
  const reel1 = weightedReelStrips[0][Math.floor(Math.random() * weightedReelStrips[0].length)];
  let reel2, reel3;
  const rand = Math.random();
  if (rand < 0.59) {
    reel2 = reel1;
    reel3 = Math.random() < 0.2 ? reel1 : symbols[Math.floor(Math.random() * symbols.length)];
  } else {
    reel2 = weightedReelStrips[1][Math.floor(Math.random() * weightedReelStrips[1].length)];
    reel3 = weightedReelStrips[2][Math.floor(Math.random() * weightedReelStrips[2].length)];
  }
  return [reel1, reel2, reel3];
}

function calculateWinnings(result, bet, streak = 0, baseBonus = 5000, jackpotBonus = 250000, maxBonusCap = 250_000_000) {
  const joined = result.join("");
  const streakBonusRate = streak >= 3 ? Math.min((streak - 2) * 0.1, 0.5) : 0;
  const streakBonus = Math.min(Math.floor(bet * streakBonusRate), maxBonusCap);

  if (payouts[joined]) {
    const mult = payouts[joined];
    const scaledBonus = Math.min(Math.floor(bet * 0.1), maxBonusCap);
    const fixedBonus = baseBonus + (mult >= 100 ? jackpotBonus : baseBonus * 2);
    const bonus = Math.min(Math.max(fixedBonus, scaledBonus) + streakBonus, maxBonusCap);
    return { amount: Math.floor(bet * mult) + bonus, bonus, streakBonus, mult, winType: "JACKPOT" };
  }

  const two01 = result[0] + result[1];
  const two12 = result[1] + result[2];
  const matchedPairKey = payouts[two01] ? two01 : payouts[two12] ? two12 : null;

  if (matchedPairKey) {
    const mult = payouts[matchedPairKey];
    const scaledBonus = Math.min(Math.floor(bet * 0.05), maxBonusCap);
    const bonus = Math.min(Math.max(baseBonus, scaledBonus) + streakBonus, maxBonusCap);
    return { amount: Math.floor(bet * mult) + bonus, bonus, streakBonus, mult, winType: "DOUBLE" };
  }

  return { amount: 0, bonus: 0, streakBonus: 0, mult: 0, winType: "LOSS" };
}

function winTypePreview(result) {
  const joined = result.join("");
  if (payouts[joined]) return true;
  if (payouts[result[0] + result[1]] || payouts[result[1] + result[2]]) return true;
  return false;
}

function renderSlotCanvas({ result, betAmount, winnings, bonus, mult, winType, nextStreak, newBalance }) {
  const canvasWidth = 680;
  const canvasHeight = 460;
  const canvas = createCanvas(canvasWidth, canvasHeight);
  const ctx = canvas.getContext("2d");

  // Fond dégradé stylé
  const gradient = ctx.createRadialGradient(canvasWidth / 2, 190, 40, canvasWidth / 2, canvasHeight / 2, 460);
  gradient.addColorStop(0, "#271b4c");
  gradient.addColorStop(0.6, "#161936");
  gradient.addColorStop(1, "#0b1021");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // Titre
  ctx.fillStyle = "#ffcc00";
  ctx.shadowColor = "rgba(255, 204, 0, 0.65)";
  ctx.shadowBlur = 14;
  ctx.font = "bold 38px Sans";
  ctx.textAlign = "center";
  ctx.fillText("SLOT MACHINE ROYALE", canvasWidth / 2, 54);
  ctx.shadowBlur = 0;

  // Sous-barre infos
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "bold 15px Sans";
  ctx.fillText(
    `Mise : ${formatMoney(betAmount)}   •   Série : ${nextStreak}   •   Solde : ${formatMoney(newBalance)}`,
    canvasWidth / 2,
    86
  );

  // Boîtier des rouleaux
  const boxX = 65;
  const boxY = 108;
  const boxW = canvasWidth - 130;
  const boxH = 186;

  ctx.fillStyle = "rgba(20, 24, 54, 0.92)";
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 18);
  ctx.fill();
  ctx.strokeStyle = "#ffcc00";
  ctx.lineWidth = 3;
  ctx.stroke();

  const reelWidth = 128;
  const reelHeight = 136;
  const reelPositionsX = [175, 340, 505];
  const reelWindowY = boxY + boxH / 2;

  const isWinningReel = (idx) => {
    if (winType === "JACKPOT") return true;
    if (winType === "DOUBLE") {
      return (result[0] === result[1] && (idx === 0 || idx === 1)) ||
             (result[1] === result[2] && (idx === 1 || idx === 2));
    }
    return false;
  };

  for (let r = 0; r < 3; r++) {
    const winReel = isWinningReel(r);
    const rx = reelPositionsX[r] - reelWidth / 2;
    const ry = reelWindowY - reelHeight / 2;

    ctx.save();
    if (winReel) {
      ctx.shadowColor = "#00ff88";
      ctx.shadowBlur = 18;
    }
    ctx.fillStyle = "#0f1429";
    drawRoundedRect(ctx, rx, ry, reelWidth, reelHeight, 14);
    ctx.fill();
    ctx.strokeStyle = winReel ? "#00ff88" : "#475569";
    ctx.lineWidth = winReel ? 3.5 : 2;
    ctx.stroke();
    ctx.restore();

    drawEmoji(ctx, reelPositionsX[r], reelWindowY, result[r], 84);
  }

  // Ligne de paiement horizontale
  ctx.save();
  ctx.strokeStyle = winnings > 0 ? "rgba(0, 255, 136, 0.45)" : "rgba(255, 255, 255, 0.14)";
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(boxX + 12, reelWindowY);
  ctx.lineTo(boxX + boxW - 12, reelWindowY);
  ctx.stroke();
  ctx.restore();

  // Panneau résultat en bas
  const panelX = 65;
  const panelY = 314;
  const panelW = canvasWidth - 130;
  const panelH = 116;

  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 16);
  ctx.fillStyle = winnings > 0 ? "rgba(16, 185, 129, 0.14)" : "rgba(239, 68, 68, 0.14)";
  ctx.fill();
  ctx.strokeStyle = winnings > 0 ? "#4ade80" : "#f87171";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = "center";
  if (winnings > 0) {
    ctx.fillStyle = "#4ade80";
    ctx.font = "bold 26px Sans";
    ctx.fillText(`${winType} !  ${result.join(" ")}  (${mult}x)`, canvasWidth / 2, panelY + 38);

    ctx.fillStyle = "#ffcc00";
    ctx.font = "bold 19px Sans";
    ctx.fillText(`Gain : +${formatMoney(winnings)}  (Bonus : +${formatMoney(bonus)})`, canvasWidth / 2, panelY + 70);
  } else {
    ctx.fillStyle = "#f87171";
    ctx.font = "bold 26px Sans";
    ctx.fillText("AUCUN GAIN", canvasWidth / 2, panelY + 38);

    ctx.fillStyle = "#fca5a5";
    ctx.font = "bold 19px Sans";
    ctx.fillText(`Perte : -${formatMoney(betAmount)}`, canvasWidth / 2, panelY + 70);
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 17px Sans";
  ctx.fillText(`Nouveau solde : ${formatMoney(newBalance)}`, canvasWidth / 2, panelY + 100);

  return canvas.toBuffer("image/png");
}

// --- Module Export ---
module.exports = {
  config: {
    name: "slots",
    aliases: ["slots"],
    version: "4.0.0",
    author: "TawsiN | Updated by ST",
    role: 0,
    shortDescription: { en: "Play the slot machine (1$ - 1B)" },
    longDescription: { en: "Slot machine game with Canvas PNG, streak bonuses, and colored Twemoji rendering." },
    category: "economy",
    guide: { en: "{pn} [bet_amount|all|half] (Default: 10,000$ | Min: 1$ | Max: 1B)" },
    envConfig: {
      defaultBet: DEFAULT_BET,
      minBet: DEFAULT_MIN_BET,
      maxBet: DEFAULT_MAX_BET,
      baseBonus: 5000,
      jackpotBonus: 250000,
      maxBonusCap: 250_000_000
    }
  },

  ST: async function ({ api, event, message, usersData, args, envCommands, commandName }) {
    const cfg = envCommands?.[commandName] || this.config.envConfig;
    const minBet = cfg.minBet ?? DEFAULT_MIN_BET;
    const maxBet = cfg.maxBet ?? DEFAULT_MAX_BET;
    const baseBonus = cfg.baseBonus ?? 5000;
    const jackpotBonus = cfg.jackpotBonus ?? 250000;
    const maxBonusCap = cfg.maxBonusCap ?? 250_000_000;

    const senderID = event.senderID;

    if (!usersData || typeof usersData.get !== "function" || typeof usersData.set !== "function") {
      return message.reply("Internal error: user data store not available.");
    }

    let userData = await usersData.get(senderID);
    if (!userData) {
      userData = { money: 500, name: "Player", data: {} };
    }

    const currentBalance = typeof userData.money === "number" ? userData.money : 0;
    const betAmount = parseBetInput(args[0], currentBalance, maxBet);

    if (isNaN(betAmount)) {
      return message.reply("❌ Montant invalide ! Exemples : `slots 100`, `slots 25k`, `slots 5m`, `slots 1b`, `slots half`, `slots all`");
    }

    if (betAmount < minBet) {
      return message.reply(`❌ Mise minimum : **${formatMoney(minBet)}**.`);
    }

    if (betAmount > maxBet) {
      return message.reply(`❌ Mise maximum : **${formatMoney(maxBet)}**.`);
    }

    if (currentBalance < betAmount) {
      return message.reply(
        `❌ Solde insuffisant !\n` +
        `💰 Solde : **${formatMoney(currentBalance)}**\n` +
        `🎰 Mise : **${formatMoney(betAmount)}**`
      );
    }

    const processingMessage = await message.reply("🎰 Génération du tirage en cours...");
    const cacheDir = path.join(__dirname, "cache");
    const pngPath = path.join(cacheDir, `slot_${senderID}_${Date.now()}.png`);

    const cleanupPng = async () => {
      try {
        if (await fs.pathExists(pngPath)) {
          await fs.unlink(pngPath);
        }
      } catch (_) {}
    };

    const unsendLoading = () => {
      try {
        if (processingMessage?.messageID && typeof message.unsend === "function") {
          message.unsend(processingMessage.messageID).catch(() => {});
        }
      } catch (_) {}
    };

    try {
      await preloadEmojis();

      const prevData = { ...(userData.data || {}) };
      const prevStats = {
        ...(prevData.slotsStats || { spins: 0, wins: 0, streak: 0, bestStreak: 0 })
      };

      const balanceAfterBet = currentBalance - betAmount;
      await usersData.set(senderID, {
        ...userData,
        money: balanceAfterBet,
        data: prevData
      });

      const result = getResult();
      const previewWin = winTypePreview(result);
      const nextStreak = previewWin ? (prevStats.streak || 0) + 1 : 0;
      const bestStreak = Math.max(prevStats.bestStreak || 0, nextStreak);

      const { amount: winnings, bonus, streakBonus, mult, winType } = calculateWinnings(
        result,
        betAmount,
        nextStreak,
        baseBonus,
        jackpotBonus,
        maxBonusCap
      );

      const newBalance = balanceAfterBet + winnings;
      const netDelta = winnings - betAmount;

      const updatedStats = {
        spins: (prevStats.spins || 0) + 1,
        wins: (prevStats.wins || 0) + (winnings > 0 ? 1 : 0),
        streak: nextStreak,
        bestStreak
      };

      await usersData.set(senderID, {
        ...userData,
        money: newBalance,
        data: {
          ...prevData,
          slotsStats: updatedStats
        }
      });

      await fs.ensureDir(cacheDir);

      const pngBuffer = renderSlotCanvas({
        result,
        betAmount,
        winnings,
        bonus,
        mult,
        winType,
        nextStreak,
        newBalance
      });

      await fs.writeFile(pngPath, pngBuffer);

      const netSign = netDelta > 0 ? "+" : "";
      let resultMessage = "🎰 **RÉSULTAT DES SLOTS** 🎰\n";
      resultMessage += `━━━━━━━━━━━━━━━━━━━━\n`;
      resultMessage += `🎲 **Tirage :** ${result.join(" | ")}\n`;
      resultMessage += `💰 **Mise :** ${formatMoney(betAmount)}\n`;

      if (winType === "JACKPOT") {
        resultMessage += `\n🏆 **JACKPOT !** (${mult}x)\n`;
        resultMessage += `🎁 **Bonus :** +${formatMoney(bonus)}${streakBonus > 0 ? ` (dont série +${formatMoney(streakBonus)})` : ""}\n`;
        resultMessage += `💵 **Gain brut :** +${formatMoney(winnings)}\n`;
        resultMessage += `📈 **Bilan net :** ${netSign}${formatMoney(netDelta)}\n`;
      } else if (winType === "DOUBLE") {
        resultMessage += `\n🎊 **DOUBLE !** (${mult}x)\n`;
        resultMessage += `🎁 **Bonus :** +${formatMoney(bonus)}${streakBonus > 0 ? ` (dont série +${formatMoney(streakBonus)})` : ""}\n`;
        resultMessage += `💵 **Gain brut :** +${formatMoney(winnings)}\n`;
        resultMessage += `📈 **Bilan net :** ${netSign}${formatMoney(netDelta)}\n`;
      } else {
        resultMessage += `\n💔 **Aucune combinaison gagnante.**\n`;
        resultMessage += `📉 **Bilan net :** ${netSign}${formatMoney(netDelta)}\n`;
      }

      resultMessage += `━━━━━━━━━━━━━━━━━━━━\n`;
      resultMessage += `🔥 **Série :** ${nextStreak} (Record : ${bestStreak})\n`;
      resultMessage += `💳 **Nouveau solde :** ${formatMoney(newBalance)}`;

      await message.reply({
        body: resultMessage,
        attachment: fs.createReadStream(pngPath),
      });

      await cleanupPng();
      unsendLoading();
    } catch (error) {
      console.error("Slot machine error:", error);
      await cleanupPng();
      unsendLoading();
      return message.reply("❌ Désolé, une erreur est survenue avec la machine à sous.");
    }
  },
};
                       
