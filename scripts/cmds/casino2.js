const { createCanvas } = require("canvas");
const fs = require("fs");
const path = require("path");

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

  // 1. Fond radial sombre + grille cyber-casino discrète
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

  // 2. Bannière supérieure stylée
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

  // 3. Boîtier principal de la machine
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

  // Petites ampoules décoratives sur le haut du boîtier
  const bulbColors = ["#ff4d6d", "#ffd166", "#06d6a0", "#4cc9f0"];
  for (let b = 0; b < 11; b++) {
    const bx = 76 + b * 56.8;
    const by = 98;
    ctx.beginPath();
    ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = bulbColors[b % bulbColors.length];
    ctx.fill();
  }

  // 4. Cartes infos Joueur / Mise / Solde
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
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 10px Sans";
  ctx.textAlign = "center";
  ctx.fillText("MISE", 360, 129);
  ctx.fillStyle = "#ffd700";
  ctx.font = "bold 15px Sans";
  ctx.fillText(`${betAmount.toLocaleString()} $`, 360, 147);

  drawRoundedRect(ctx, 457, 114, 215, 42, 10);
  ctx.fillStyle = "rgba(157, 78, 221, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(157, 78, 221, 0.45)";
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 10px Sans";
  ctx.textAlign = "right";
  ctx.fillText("SOLDE ACTUEL", 660, 129);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 15px Sans";
  ctx.fillText(`${userMoney.toLocaleString()} $`, 660, 147);

  // 5. Les 3 Rouleaux avec effet vitrine & lueur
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

    // Bandeau du symbole en haut du rouleau
    drawRoundedRect(ctx, reelX + 12, reelY + 12, reelW - 24, 26, 8);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();

    ctx.fillStyle = sym.color;
    ctx.font = "bold 12px Sans";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${sym.name.toUpperCase()}  •  x${sym.value}`, reelX + reelW / 2, reelY + 25);

    // Emoji central
    ctx.font = "78px Sans";
    ctx.fillText(sym.emoji, reelX + reelW / 2, reelY + reelH / 2 + 14);

    // Reflet vitré diagonal subtil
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

  // Ligne de paiement horizontale subtile
  ctx.save();
  ctx.strokeStyle = isWin ? "rgba(255, 215, 0, 0.55)" : "rgba(255, 255, 255, 0.12)";
  ctx.setLineDash([7, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, reelY + reelH / 2 + 12);
  ctx.lineTo(width - 36, reelY + reelH / 2 + 12);
  ctx.stroke();
  ctx.restore();

  // 6. Panneau résultat en bas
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
        ? `💰  JACKPOT ROYAL ! +${winAmount.toLocaleString()} $`
        : `🎉  VICTOIRE ! +${winAmount.toLocaleString()} $`,
      width / 2,
      395
    );
    drawStarBadge(ctx, 76, 400, 5, 11, 5, "#ffd700");
    drawStarBadge(ctx, width - 76, 400, 5, 11, 5, "#ffd700");
  } else {
    ctx.fillStyle = "#ff5c77";
    ctx.font = "bold 21px Sans";
    ctx.fillText(`😔  AUCUN ALIGNEMENT  (-${betAmount.toLocaleString()} $)`, width / 2, 395);
  }

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 14px Sans";
  ctx.fillText(`NOUVEAU SOLDE : ${newBalance.toLocaleString()} $`, width / 2, 421);

  // 7. Pied de page
  ctx.fillStyle = "#94a3b8";
  ctx.font = "12px Sans";
  ctx.fillText("Casino Royale  •  Rendu Canvas Haute Définition", width / 2, height - 16);

  return canvas.toBuffer("image/png");
}

module.exports = {
  config: {
    name: "casino2",
    aliases: [],
    version: "3.1.0",
    author: "ST | Sheikh Tamim",
    description: "3-reel casino slot machine image (Canvas)",
    usage: "casino2 [bet]",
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

  const betAmount = parseInt(args?.[0], 10) || 100;
  if (betAmount < 50 || betAmount > 50000) {
    return message.reply("❌ Mise autorisée : 50 à 50,000 coins.");
  }

  const userData = (await usersData?.get?.(senderID)) || {};
  const userMoney = Number(userData.money) || 0;

  if (userMoney < betAmount) {
    return message.reply(`❌ Solde insuffisant : ${userMoney.toLocaleString()} coins.`);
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
        ? `${isJackpot ? "💰 JACKPOT" : "🎉 WIN"}! +${winAmount.toLocaleString()} coins (Solde : ${newBalance.toLocaleString()})`
        : `😔 Perdu -${betAmount.toLocaleString()} coins (Solde : ${newBalance.toLocaleString()})`,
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
  
