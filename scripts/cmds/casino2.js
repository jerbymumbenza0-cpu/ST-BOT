const { createCanvas } = require("canvas");
const fs = require("fs");
const path = require("path");

const MIN_BET = 50;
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

function formatMoney(amount, withSymbol = true) {
  const num = Number(amount);
  const unitLabel = withSymbol ? " $" : "";
  if (!Number.isFinite(num)) return num > 0 ? `∞${unitLabel}` : `0${unitLabel}`;

  if (typeof global.formatMoney === "function") {
    const formatted = String(global.formatMoney(num));
    if (withSymbol) {
      return formatted.endsWith("$") ? formatted : `${formatted} $`;
    }
    return formatted.replace(/\s*\$$/, "");
  }

  const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
    ? global.ECONOMY_UNITS.map((u) => ({ value: u.value, suffix: u.suffix || u.symbol }))
    : ECONOMY_UNITS;

  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const scale = units.find((s) => abs >= s.value);
  if (scale) {
    const scaled = (abs / scale.value).toFixed(2).replace(/\.?0+$/, "");
    return `${sign}${scaled}${scale.suffix}${unitLabel}`;
  }

  return `${sign}${Math.floor(abs).toLocaleString("en-US")}${unitLabel}`;
}

function parseBetAmount(input, balance = 0) {
  if (!input || !String(input).trim()) return DEFAULT_BET;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");

  if (["all", "tout", "max"].includes(cleaned)) {
    return Math.min(Math.floor(balance), MAX_BET);
  }
  if (["half", "moitie", "moitié", "demi"].includes(cleaned)) {
    return Math.floor(balance / 2);
  }

  if (typeof global.parseAmount === "function") {
    const parsedGlobal = global.parseAmount(cleaned);
    if (Number.isFinite(parsedGlobal)) return Math.floor(parsedGlobal);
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

function drawStarBadge(ctx, cx, cy, spikes, outerR, innerR, color) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function renderSlotCanvasBuffer({ userName, userMoney, betAmount, isWin, isJackpot, winAmount, finalReels }) {
  const width = 720;
  const height = 500;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createRadialGradient(width / 2, height * 0.42, 40, width / 2, height / 2, 480);
  bgGrad.addColorStop(0, "#240944");
  bgGrad.addColorStop(0.55, "#120526");
  bgGrad.addColorStop(1, "#070212");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < width; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy < height; gy += 36) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }
  ctx.restore();

  const headerGrad = ctx.createLinearGradient(60, 16, width - 60, 68);
  headerGrad.addColorStop(0, "#ff2a6d");
  headerGrad.addColorStop(0.5, "#f9c80e");
  headerGrad.addColorStop(1, "#05d9e8");

  ctx.save();
  drawRoundedRect(ctx, 90, 16, width - 180, 50, 25);
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.fill();
  ctx.strokeStyle = headerGrad;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = "bold 26px Sans";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("🎰  CASINO ROYALE  •  VIP EDITION  🎰", width / 2, 41);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = isJackpot
    ? "rgba(255, 215, 0, 0.35)"
    : isWin
    ? "rgba(0, 255, 136, 0.25)"
    : "rgba(138, 109, 177, 0.25)";
  ctx.shadowBlur = 28;
  drawRoundedRect(ctx, 28, 82, width - 56, 368, 22);
  ctx.fillStyle = "rgba(24, 13, 42, 0.92)";
  ctx.fill();
  ctx.restore();

  const cabinetBorder = ctx.createLinearGradient(28, 82, width - 56, 450);
  cabinetBorder.addColorStop(0, "#ffd700");
  cabinetBorder.addColorStop(0.5, "#9d4edd");
  cabinetBorder.addColorStop(1, "#00f5d4");
  ctx.strokeStyle = cabinetBorder;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 28, 82, width - 56, 368, 22);
  ctx.stroke();

  const bulbColors = ["#ff4d6d", "#ffd166", "#06d6a0", "#4cc9f0"];
  for (let b = 0; b < 11; b++) {
    const bx = 76 + b * 56.8;
    const by = 98;
    ctx.beginPath();
    ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = bulbColors[b % bulbColors.length];
    ctx.fill();
  }

  ctx.textBaseline = "alphabetic";
  drawRoundedRect(ctx, 48, 114, 215, 42, 10);
  ctx.fillStyle = "rgba(0, 245, 212, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(0, 245, 212, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 10px Sans";
  ctx.textAlign = "left";
  ctx.fillText("JOUEUR", 60, 129);
  ctx.fillStyle = "#00f5d4";
  ctx.font = "bold 15px Sans";
  ctx.fillText(String(userName || "Player").slice(0, 15).toUpperCase(), 60, 147);

  drawRoundedRect(ctx, 275, 114, 170, 42, 10);
  ctx.fillStyle = "rgba(255, 215, 0, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 215, 0, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 10px Sans";
  ctx.textAlign = "center";
  ctx.fillText("MISE", 360, 129);
  ctx.fillStyle = "#ffd700";
  ctx.font = "bold 15px Sans";
  ctx.fillText(formatMoney(betAmount), 360, 147);

  drawRoundedRect(ctx, 457, 114, 215, 42, 10);
  ctx.fillStyle = "rgba(157, 78, 221, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(157, 78, 221, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 10px Sans";
  ctx.textAlign = "right";
  ctx.fillText("SOLDE ACTUEL", 660, 129);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 15px Sans";
  ctx.fillText(formatMoney(userMoney), 660, 147);

  const reelW = 186;
  const reelH = 178;
  const spacing = 22;
  const totalReelsW = reelW * 3 + spacing * 2;
  const startX = (width - totalReelsW) / 2;
  const reelY = 172;

  for (let i = 0; i < 3; i++) {
    const reelX = startX + i * (reelW + spacing);
    const sym = finalReels[i];

    const reelBg = ctx.createLinearGradient(reelX, reelY, reelX, reelY + reelH);
    reelBg.addColorStop(0, "#120c24");
    reelBg.addColorStop(0.5, "#1f153b");
    reelBg.addColorStop(1, "#100a20");

    ctx.save();
    if (isWin) {
      ctx.shadowColor = sym.color;
      ctx.shadowBlur = 18;
    }
    drawRoundedRect(ctx, reelX, reelY, reelW, reelH, 16);
    ctx.fillStyle = reelBg;
    ctx.fill();
    ctx.strokeStyle = isWin ? sym.color : "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = isWin ? 3.5 : 2;
    ctx.stroke();
    ctx.restore();

    drawRoundedRect(ctx, reelX + 12, reelY + 12, reelW - 24, 26, 8);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();

    ctx.fillStyle = sym.color;
    ctx.font = "bold 12px Sans";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${sym.name.toUpperCase()}  •  x${sym.value}`, reelX + reelW / 2, reelY + 25);

    ctx.font = "78px Sans";
    ctx.fillText(sym.emoji, reelX + reelW / 2, reelY + reelH / 2 + 14);

    ctx.save();
    drawRoundedRect(ctx, reelX, reelY, reelW, reelH, 16);
    ctx.clip();
    const glassGrad = ctx.createLinearGradient(reelX, reelY, reelX + reelW, reelY + reelH);
    glassGrad.addColorStop(0, "rgba(255, 255, 255, 0.12)");
    glassGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.0)");
    glassGrad.addColorStop(1, "rgba(0, 0, 0, 0.18)");
    ctx.fillStyle = glassGrad;
    ctx.fillRect(reelX, reelY, reelW, reelH);
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = isWin ? "rgba(255, 215, 0, 0.55)" : "rgba(255, 255, 255, 0.12)";
  ctx.setLineDash([7, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, reelY + reelH / 2 + 12);
  ctx.lineTo(width - 36, reelY + reelH / 2 + 12);
  ctx.stroke();
  ctx.restore();

  const newBalance = Math.max(0, userMoney + winAmount);
  const bannerColor = isJackpot
    ? "rgba(255, 215, 0, 0.16)"
    : isWin
    ? "rgba(0, 255, 136, 0.14)"
    : "rgba(255, 71, 87, 0.14)";
  const bannerStroke = isJackpot ? "#ffd700" : isWin ? "#00ff88" : "#ff4757";

  drawRoundedRect(ctx, 48, 366, width - 96, 68, 14);
  ctx.fillStyle = bannerColor;
  ctx.fill();
  ctx.strokeStyle = bannerStroke;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (isWin) {
    ctx.fillStyle = isJackpot ? "#ffd700" : "#00ff88";
    ctx.font = "bold 23px Sans";
    ctx.fillText(
      isJackpot
        ? `💰  JACKPOT ROYAL ! +${formatMoney(winAmount)}`
        : `🎉  VICTOIRE ! +${formatMoney(winAmount)}`,
      width / 2,
      395
    );
    drawStarBadge(ctx, 76, 400, 5, 11, 5, "#ffd700");
    drawStarBadge(ctx, width - 76, 400, 5, 11, 5, "#ffd700");
  } else {
    ctx.fillStyle = "#ff5c77";
    ctx.font = "bold 21px Sans";
    ctx.fillText(`😔  AUCUN ALIGNEMENT  (-${formatMoney(betAmount)})`, width / 2, 395);
  }

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 14px Sans";
  ctx.fillText(`NOUVEAU SOLDE : ${formatMoney(newBalance)}`, width / 2, 421);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "12px Sans";
  ctx.fillText("Casino Royale  •  Rendu Canvas Haute Définition  •  Mise : 50 à 1Tg", width / 2, height - 16);

  return canvas.toBuffer("image/png");
}
module.exports = {
  config: {
    name: "casino2",
    aliases: [],
    version: "3.2.0",
    author: "ST | Sheikh Tamim",
    description: "3-reel casino slot machine image (Canvas, up to 1Tg)",
    usage: "casino2 [bet|all|half]",
    category: "game",
    role: 0,
    countDown: 5
  },

  onStart: async function ({ api, event, message, args, usersData }) {
    return runCasino({ api, event, message, args, usersData });
  },

  ST: async function ({ api, event, message, args, usersData }) {
    return runCasino({ api, event, message, args, usersData });
  }
};

async function runCasino({ api, event, message, args, usersData }) {
  const { threadID, senderID } = event || {};
  if (!threadID || !senderID) return;

  const userData = (await usersData?.get?.(senderID)) || {};
  const userMoney = Number(userData.money) || 0;
  const betAmount = parseBetAmount(args?.[0], userMoney);

  if (Number.isNaN(betAmount)) {
    return message.reply("❌ Montant invalide ! Exemples : `casino2 500`, `casino2 50k`, `casino2 10qa`, `casino2 1tg`, `casino2 all`");
  }

  if (betAmount < MIN_BET || betAmount > MAX_BET) {
    return message.reply(`❌ Mise autorisée : ${formatMoney(MIN_BET, false)} à ${formatMoney(MAX_BET, false)} coins.`);
  }

  if (userMoney < betAmount) {
    return message.reply(`❌ Solde insuffisant : ${formatMoney(userMoney, false)} coins.`);
  }

  const userName = userData.name || "Player";
  let loadingMsg = null;

  try {
    loadingMsg = await message.reply("🎰 Tirage en cours...");
  } catch (_) {}

  const tempFilePath = path.join(__dirname, `casinoslot_${senderID}_${Date.now()}.png`);

  try {
    const symbols = [
      { emoji: "🍒", name: "Cherry", value: 3, color: "#ff3366" },
      { emoji: "🍋", name: "Lemon", value: 5, color: "#ffeb3b" },
      { emoji: "🍊", name: "Orange", value: 8, color: "#ff9800" },
      { emoji: "🔔", name: "Bell", value: 15, color: "#ffd700" },
      { emoji: "💎", name: "Diamond", value: 25, color: "#00bcd4" },
      { emoji: "⭐", name: "Star", value: 50, color: "#ffeb3b" },
      { emoji: "7️⃣", name: "Lucky 7", value: 100, color: "#f44336" }
    ];

    const getRandomSymbol = () => symbols[Math.floor(Math.random() * symbols.length)];
    const isWin = Math.random() < 0.3;

    let finalReels;
    let winAmount;
    let isJackpot = false;

    if (isWin) {
      const winSymbol = getRandomSymbol();
      finalReels = [winSymbol, winSymbol, winSymbol];
      winAmount = betAmount * winSymbol.value;
      isJackpot = winSymbol.emoji === "7️⃣";
    } else {
      finalReels = [getRandomSymbol(), getRandomSymbol(), getRandomSymbol()];
      while (
        finalReels[0].emoji === finalReels[1].emoji &&
        finalReels[1].emoji === finalReels[2].emoji
      ) {
        finalReels[2] = getRandomSymbol();
      }
      winAmount = -betAmount;
    }

    const pngBuffer = renderSlotCanvasBuffer({
      userName,
      userMoney,
      betAmount,
      isWin,
      isJackpot,
      winAmount,
      finalReels
    });

    await fs.promises.writeFile(tempFilePath, pngBuffer);

    const newBalance = Math.max(0, userMoney + winAmount);
    if (usersData?.set) {
      await usersData.set(senderID, { ...userData, money: newBalance });
    }

    if (loadingMsg?.messageID && api?.unsendMessage) {
      try {
        api.unsendMessage(loadingMsg.messageID);
      } catch (_) {}
    }

    await message.reply({
      body: isWin
        ? `${isJackpot ? "💰 JACKPOT" : "🎉 WIN"}! +${formatMoney(winAmount, false)} coins (Solde : ${formatMoney(newBalance, false)})`
        : `😔 Perdu -${formatMoney(betAmount, false)} coins (Solde : ${formatMoney(newBalance, false)})`,
      attachment: fs.createReadStream(tempFilePath)
    });
  } catch (err) {
    console.error("casino2 error:", err);
    if (loadingMsg?.messageID && api?.unsendMessage) {
      try {
        api.unsendMessage(loadingMsg.messageID);
      } catch (_) {}
    }
    await message.reply("❌ Impossible de générer l'image de la machine à sous pour le moment.");
  } finally {
    fs.promises.unlink(tempFilePath).catch(() => {});
  }
}
