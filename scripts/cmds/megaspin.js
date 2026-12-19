const { createCanvas } = require("canvas");
const fs = require("fs");
const path = require("path");

const MIN_BET = 1;
const MAX_BET = 1e93; // 1Tg (10^93)
const DEFAULT_BET = 100;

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
  if (isNaN(amount) || amount === null || amount === undefined) return "0$";
  amount = Number(amount);
  if (!isFinite(amount)) return amount > 0 ? "∞$" : "-∞$";

  if (typeof global.formatMoney === "function") {
    const formatted = global.formatMoney(amount);
    return String(formatted).endsWith("$") ? String(formatted) : `${formatted}$`;
  }

  const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
    ? global.ECONOMY_UNITS.map((u) => ({ value: u.value, suffix: u.suffix || u.symbol }))
    : ECONOMY_UNITS;

  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const scale = units.find((s) => abs >= s.value);
  if (scale) {
    const scaled = (abs / scale.value).toFixed(2).replace(/\.?0+$/, "");
    return `${sign}${scaled}${scale.suffix}$`;
  }

  return `${sign}${Math.floor(abs).toLocaleString("en-US")}$`;
}

function parseBet(input, balance) {
  if (!input) return DEFAULT_BET;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");

  if (["all", "tout", "max"].includes(cleaned)) {
    return Math.min(Math.floor(balance), MAX_BET);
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

  let value = parseFloat(match[1]);
  const suffix = (match[2] || "").toLowerCase();

  const suffixMap = global.ECONOMY_SUFFIX_MAP && typeof global.ECONOMY_SUFFIX_MAP === "object"
    ? { ...ECONOMY_SUFFIX_MAP, ...global.ECONOMY_SUFFIX_MAP }
    : ECONOMY_SUFFIX_MAP;

  if (suffix && suffixMap[suffix]) {
    value *= suffixMap[suffix];
  }

  return Number.isFinite(value) ? Math.floor(value) : NaN;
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
function renderMegaSpinCanvas({
  userName,
  betAmount,
  finalReels,
  isWin,
  winType,
  multiplier,
  payout,
  netDelta,
  newBalance
}) {
  const width = 1280;
  const height = 780;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  // 1. Fond radial profond + rayons néon discrets
  const bgGradient = ctx.createRadialGradient(width / 2, height * 0.44, 50, width / 2, height / 2, 780);
  bgGradient.addColorStop(0, "#29074e");
  bgGradient.addColorStop(0.55, "#110424");
  bgGradient.addColorStop(1, "#05010c");
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, width, height);

  const rayColors = ["#ff2a6d", "#ffd700", "#00f5d4", "#9d4edd", "#00bbff"];
  ctx.save();
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI * 2) / 6 + 0.25;
    ctx.strokeStyle = rayColors[i % rayColors.length];
    ctx.lineWidth = 90;
    ctx.beginPath();
    ctx.moveTo(width / 2, height * 0.46);
    ctx.lineTo(
      width / 2 + Math.cos(angle) * width,
      height * 0.46 + Math.sin(angle) * height
    );
    ctx.stroke();
  }
  ctx.restore();

  // 2. Titre principal LED
  const titleBoxW = 680;
  const titleBoxH = 68;
  const titleBoxX = (width - titleBoxW) / 2;
  const titleBoxY = 26;

  ctx.save();
  drawRoundedRect(ctx, titleBoxX, titleBoxY, titleBoxW, titleBoxH, 18);
  ctx.fillStyle = "rgba(18, 12, 38, 0.92)";
  ctx.fill();
  ctx.strokeStyle = "#00f5d4";
  ctx.lineWidth = 3;
  ctx.shadowColor = "#00f5d4";
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "#ffd700";
  ctx.shadowColor = "rgba(255, 215, 0, 0.65)";
  ctx.shadowBlur = 16;
  ctx.font = "bold 34px Sans";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("🎰  MEGA SPIN ROYAL  •  5 REELS  🎰", width / 2, titleBoxY + titleBoxH / 2 + 1);
  ctx.restore();

  // 3. Cartes infos Joueur / Mise / Solde
  ctx.textBaseline = "alphabetic";
  const infoY = 114;
  const infoH = 54;

  drawRoundedRect(ctx, 84, infoY, 340, infoH, 12);
  ctx.fillStyle = "rgba(0, 245, 212, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(0, 245, 212, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 11px Sans";
  ctx.textAlign = "left";
  ctx.fillText("JOUEUR", 102, infoY + 18);
  ctx.fillStyle = "#00f5d4";
  ctx.font = "bold 20px Sans";
  ctx.fillText(`@${String(userName || "Player").slice(0, 18)}`, 102, infoY + 42);

  drawRoundedRect(ctx, 450, infoY, 380, infoH, 12);
  ctx.fillStyle = "rgba(255, 215, 0, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 215, 0, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 11px Sans";
  ctx.textAlign = "center";
  ctx.fillText("MISE ENGAGÉE", 640, infoY + 18);
  ctx.fillStyle = "#ffd700";
  ctx.font = "bold 21px Sans";
  ctx.fillText(formatMoney(betAmount), 640, infoY + 42);

  drawRoundedRect(ctx, 856, infoY, 340, infoH, 12);
  ctx.fillStyle = "rgba(157, 78, 221, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(157, 78, 221, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 11px Sans";
  ctx.textAlign = "right";
  ctx.fillText("NOUVEAU SOLDE", 1178, infoY + 18);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 20px Sans";
  ctx.fillText(formatMoney(newBalance), 1178, infoY + 42);

  // 4. Boîtier principal des 5 rouleaux
  const reelCount = 5;
  const reelW = 196;
  const reelH = 310;
  const reelSpacing = 22;
  const totalReelsW = reelW * reelCount + reelSpacing * (reelCount - 1);
  const startX = (width - totalReelsW) / 2;
  const reelY = 200;

  drawRoundedRect(ctx, startX - 24, reelY - 20, totalReelsW + 48, reelH + 40, 22);
  ctx.fillStyle = "rgba(22, 13, 42, 0.92)";
  ctx.fill();
  ctx.strokeStyle = isWin ? "#00ff88" : "rgba(255, 215, 0, 0.45)";
  ctx.lineWidth = 3;
  ctx.stroke();

  for (let i = 0; i < reelCount; i++) {
    const rx = startX + i * (reelW + reelSpacing);
    const sym = finalReels[i];

    const reelGrad = ctx.createLinearGradient(rx, reelY, rx, reelY + reelH);
    reelGrad.addColorStop(0, "#120c26");
    reelGrad.addColorStop(0.5, "#211642");
    reelGrad.addColorStop(1, "#100a21");

    ctx.save();
    if (isWin) {
      ctx.shadowColor = sym.color;
      ctx.shadowBlur = 18;
    }
    drawRoundedRect(ctx, rx, reelY, reelW, reelH, 16);
    ctx.fillStyle = reelGrad;
    ctx.fill();
    ctx.strokeStyle = isWin ? sym.color : "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = isWin ? 3.5 : 2;
    ctx.stroke();
    ctx.restore();

    // Badge du symbole en haut du rouleau
    drawRoundedRect(ctx, rx + 14, reelY + 14, reelW - 28, 28, 8);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();

    ctx.fillStyle = sym.color;
    ctx.font = "bold 13px Sans";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${sym.name.toUpperCase()}  •  x${sym.value}`, rx + reelW / 2, reelY + 28);

    // Emoji central
    ctx.font = "86px Sans";
    ctx.fillText(sym.emoji, rx + reelW / 2, reelY + reelH / 2 + 12);

    // Reflet vitré subtil
    ctx.save();
    drawRoundedRect(ctx, rx, reelY, reelW, reelH, 16);
    ctx.clip();
    const glassGrad = ctx.createLinearGradient(rx, reelY, rx + reelW, reelY + reelH);
    glassGrad.addColorStop(0, "rgba(255, 255, 255, 0.12)");
    glassGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.0)");
    glassGrad.addColorStop(1, "rgba(0, 0, 0, 0.18)");
    ctx.fillStyle = glassGrad;
    ctx.fillRect(rx, reelY, reelW, reelH);
    ctx.restore();
  }

  // Ligne de paiement centrale
  const paylineY = reelY + reelH / 2 + 12;
  ctx.save();
  ctx.strokeStyle = isWin ? "rgba(0, 255, 136, 0.65)" : "rgba(255, 51, 102, 0.35)";
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(startX - 14, paylineY);
  ctx.lineTo(startX + totalReelsW + 14, paylineY);
  ctx.stroke();
  ctx.restore();

  // 5. Panneau résultat en bas
  const panelX = 84;
  const panelY = 556;
  const panelW = width - 168;
  const panelH = 148;

  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 18);
  ctx.fillStyle = isWin ? "rgba(0, 255, 136, 0.12)" : "rgba(255, 71, 87, 0.12)";
  ctx.fill();
  ctx.strokeStyle = isWin ? "#00ff88" : "#ff4757";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  if (isWin) {
    ctx.fillStyle = "#00ff88";
    ctx.font = "bold 32px Sans";
    ctx.fillText(`🎉  ${winType.toUpperCase()}  (${multiplier}x)  🎉`, width / 2, panelY + 46);

    ctx.fillStyle = "#ffd700";
    ctx.font = "bold 25px Sans";
    ctx.fillText(
      `GAIN BRUT : +${formatMoney(payout)}   •   BILAN NET : +${formatMoney(netDelta)}`,
      width / 2,
      panelY + 88
    );
  } else {
    ctx.fillStyle = "#ff5c77";
    ctx.font = "bold 30px Sans";
    ctx.fillText("😔  AUCUNE COMBINAISON GAGNANTE", width / 2, panelY + 46);

    ctx.fillStyle = "#fca5a5";
    ctx.font = "bold 23px Sans";
    ctx.fillText(`PERTE : -${formatMoney(betAmount)}`, width / 2, panelY + 88);
  }

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 17px Sans";
  ctx.fillText(`NOUVEAU SOLDE : ${formatMoney(newBalance)}`, width / 2, panelY + 126);

  // 6. Pied de page
  ctx.fillStyle = "#94a3b8";
  ctx.font = "15px Sans";
  ctx.fillText("🎰  Mega Spin Royal • Canvas HD Edition  •  Mise : 1$ à 1Tg  🎰", width / 2, height - 24);

  return canvas.toBuffer("image/png");
}
module.exports = {
  config: {
    name: "megaspin",
    aliases: [],
    version: "3.1.0",
    author: "ST | Sheikh Tamim",
    description: "Professional 5-reel slot machine with Canvas HD design (1$ to 1Tg)",
    usage: "megaspin [bet|all|half]",
    category: "game",
    role: 0,
    countDown: 5
  },

  ST: async function ({ api, event, message, args, usersData }) {
    const { threadID, senderID } = event;

    const userData = await usersData.get(senderID);
    const userMoney = Number(userData?.money || 0);
    const betAmount = parseBet(args[0], userMoney);

    if (isNaN(betAmount)) {
      return message.reply("❌ Montant invalide ! Exemples : `megaspin 500`, `megaspin 50k`, `megaspin 10qa`, `megaspin 1tg`, `megaspin all`");
    }

    if (betAmount < MIN_BET) {
      return message.reply(`❌ Mise minimum : **${formatMoney(MIN_BET)}** !`);
    }

    if (betAmount > MAX_BET) {
      return message.reply(`❌ Mise maximum : **${formatMoney(MAX_BET)}** !`);
    }

    if (userMoney < betAmount) {
      return message.reply(
        `❌ Solde insuffisant !\n` +
        `💰 Solde : **${formatMoney(userMoney)}**\n` +
        `🎰 Mise : **${formatMoney(betAmount)}**`
      );
    }

    const userName = userData?.name || "Player";
    const loadingMsg = await message.reply("🎰 MEGA SPIN LOADING...\n✨ Génération du tirage...");

    const fileName = `megaspin_${senderID}_${Date.now()}.png`;
    const filePath = path.join(__dirname, fileName);

    const cleanupFile = () => {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (_) {}
    };

    try {
      const symbols = [
        { emoji: "🍒", name: "Cherry", value: 2, color: "#ff3366", rarity: 0.25 },
        { emoji: "🍋", name: "Lemon", value: 3, color: "#ffeb3b", rarity: 0.20 },
        { emoji: "🍊", name: "Orange", value: 4, color: "#ff9800", rarity: 0.18 },
        { emoji: "🍇", name: "Grape", value: 5, color: "#9c27b0", rarity: 0.15 },
        { emoji: "🔔", name: "Bell", value: 10, color: "#ffd700", rarity: 0.10 },
        { emoji: "💎", name: "Diamond", value: 20, color: "#00bcd4", rarity: 0.07 },
        { emoji: "⭐", name: "Star", value: 50, color: "#ffeb3b", rarity: 0.04 },
        { emoji: "7️⃣", name: "Lucky 7", value: 100, color: "#f44336", rarity: 0.01 }
      ];

      const getRandomSymbol = () => {
        const rand = Math.random();
        let cumulative = 0;
        for (const symbol of symbols) {
          cumulative += symbol.rarity;
          if (rand <= cumulative) return symbol;
        }
        return symbols[0];
      };

      const isWin = Math.random() < 0.28;
      let finalReels = [];
      let winType = "";
      let multiplier = 0;

      if (isWin) {
        const winChance = Math.random();
        if (winChance < 0.6) {
          const winSymbol = getRandomSymbol();
          finalReels = [
            getRandomSymbol(),
            winSymbol,
            winSymbol,
            winSymbol,
            getRandomSymbol()
          ];
          multiplier = winSymbol.value;
          winType = `${winSymbol.name} x3`;
        } else if (winChance < 0.9) {
          const winSymbol = getRandomSymbol();
          finalReels = [
            winSymbol,
            winSymbol,
            winSymbol,
            winSymbol,
            getRandomSymbol()
          ];
          multiplier = winSymbol.value * 3;
          winType = `${winSymbol.name} x4`;
        } else {
          const winSymbol = symbols[Math.floor(Math.random() * 5) + 3];
          finalReels = [winSymbol, winSymbol, winSymbol, winSymbol, winSymbol];
          multiplier = winSymbol.value * 10;
          winType = `MEGA ${winSymbol.name} x5`;
        }
      } else {
        finalReels = [
          getRandomSymbol(),
          getRandomSymbol(),
          getRandomSymbol(),
          getRandomSymbol(),
          getRandomSymbol()
        ];
        for (let i = 0; i < 3; i++) {
          if (
            finalReels[i].emoji === finalReels[i + 1].emoji &&
            finalReels[i + 1].emoji === finalReels[i + 2].emoji
          ) {
            finalReels[i + 2] = getRandomSymbol();
          }
        }
      }

      const payout = isWin ? betAmount * multiplier : 0;
      const netDelta = isWin ? payout - betAmount : -betAmount;
      const newBalance = userMoney + netDelta;

      const pngBuffer = renderMegaSpinCanvas({
        userName,
        betAmount,
        finalReels,
        isWin,
        winType,
        multiplier,
        payout,
        netDelta,
        newBalance
      });

      await fs.promises.writeFile(filePath, pngBuffer);

      await usersData.set(senderID, {
        money: newBalance,
        data: userData?.data || {}
      });

      try {
        if (loadingMsg?.messageID && typeof api?.unsendMessage === "function") {
          await api.unsendMessage(loadingMsg.messageID);
        }
      } catch (_) {}

      const bodyText =
        `🎰 **MEGA SPIN CASINO** 🎰\n` +
        `${"═".repeat(34)}\n\n` +
        `👤 **Joueur :** @${userName}\n` +
        `💰 **Mise :** ${formatMoney(betAmount)}\n\n` +
        `🎲 **Résultat :** ${finalReels.map((r) => r.emoji).join(" | ")}\n\n` +
        (isWin
          ? `🎉 **${winType}** (${multiplier}x)\n💵 **Gain brut :** +${formatMoney(payout)}\n📈 **Bilan net :** +${formatMoney(netDelta)}`
          : `😔 **Aucune combinaison gagnante**\n💸 **Perte :** -${formatMoney(betAmount)}`) +
        `\n\n💳 **Nouveau solde :** ${formatMoney(newBalance)}\n` +
        `${"═".repeat(34)}\n` +
        `✨ Rejouez : \`megaspin [montant|all|half]\``;

      await api.sendMessage(
        {
          body: bodyText,
          attachment: fs.createReadStream(filePath)
        },
        threadID,
        () => cleanupFile()
      );
    } catch (err) {
      cleanupFile();
      console.error("megaspin error:", err);
      try {
        if (loadingMsg?.messageID && typeof api?.unsendMessage === "function") {
          await api.unsendMessage(loadingMsg.messageID);
        }
      } catch (_) {}
      message.reply("❌ Erreur lors de la génération de la machine à sous.");
    }
  }
};
