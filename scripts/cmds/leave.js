const { createCanvas } = require("canvas");
const fs = require("fs-extra");
const os = require("os");
const path = require("path");

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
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

function fitText(ctx, text, maxWidth, initialSize, minSize, fontWeight = "bold") {
  let size = initialSize;
  ctx.font = `${fontWeight} ${size}px Sans`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `${fontWeight} ${size}px Sans`;
  }
  if (ctx.measureText(text).width > maxWidth) {
    let trimmed = text;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return `${trimmed}…`;
  }
  return text;
}

function drawAmbientAura(ctx, width, height) {
  const auraCrimson = ctx.createRadialGradient(210, 140, 15, 210, 140, 340);
  auraCrimson.addColorStop(0, "rgba(244, 63, 94, 0.34)");
  auraCrimson.addColorStop(0.55, "rgba(190, 24, 93, 0.14)");
  auraCrimson.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = auraCrimson;
  ctx.fillRect(0, 0, width, height);

  const auraViolet = ctx.createRadialGradient(730, 290, 20, 730, 290, 360);
  auraViolet.addColorStop(0, "rgba(168, 85, 247, 0.28)");
  auraViolet.addColorStop(0.6, "rgba(251, 146, 60, 0.10)");
  auraViolet.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = auraViolet;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 24; i++) {
    const px = 60 + ((i * 97) % (width - 120));
    const py = 45 + ((i * 61) % (height - 90));
    const r = 1.8 + (i % 3) * 1.3;

    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle =
      i % 3 === 0
        ? "rgba(251, 113, 133, 0.75)"
        : i % 2 === 0
          ? "rgba(192, 132, 252, 0.72)"
          : "rgba(251, 191, 36, 0.65)";
    ctx.shadowColor = i % 2 === 0 ? "#fb7185" : "#c084fc";
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.restore();
  }
}

async function getThreadDisplayName(api, threadID) {
  try {
    if (typeof api?.getThreadInfo === "function") {
      const info = await new Promise((resolve) => {
        api.getThreadInfo(threadID, (err, res) => resolve(err ? null : res));
      });
      if (info?.threadName) return String(info.threadName);
      if (info?.name) return String(info.name);
    }
  } catch (_) {}
  return `Groupe ${threadID}`;
}

async function generateLeaveCardBuffer({ threadID, groupName }) {
  const width = 920;
  const height = 420;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#050811");
  bgGrad.addColorStop(0.52, "#0E1324");
  bgGrad.addColorStop(1, "#1B0F29");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  drawAmbientAura(ctx, width, height);

  const cardX = 28;
  const cardY = 28;
  const cardW = width - 56;
  const cardH = height - 56;

  ctx.save();
  ctx.shadowColor = "rgba(244, 63, 94, 0.25)";
  ctx.shadowBlur = 28;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 26);
  ctx.fillStyle = "rgba(9, 13, 26, 0.84)";
  ctx.fill();

  const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  borderGrad.addColorStop(0, "rgba(251, 113, 133, 0.85)");
  borderGrad.addColorStop(0.5, "rgba(192, 132, 252, 0.55)");
  borderGrad.addColorStop(1, "rgba(251, 191, 36, 0.7)");
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = borderGrad;
  ctx.stroke();
  ctx.restore();

  const leftX = 64;
  drawRoundedRect(ctx, leftX, 58, 226, 38, 19);
  ctx.fillStyle = "rgba(244, 63, 94, 0.16)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#FB7185";
  ctx.stroke();

  ctx.fillStyle = "#FDA4AF";
  ctx.font = "bold 14px Sans";
  ctx.fillText("● EXIT PROTOCOL ACTIVE", leftX + 20, 82);

  ctx.fillStyle = "#F472B6";
  ctx.font = "bold 14px Sans";
  ctx.fillText("SHADOW DISCONNECT", leftX, 130);

  ctx.save();
  ctx.shadowColor = "rgba(244, 63, 94, 0.45)";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#FFFFFF";
  const titleText = fitText(ctx, "Départ du groupe confirmé", 520, 38, 28, "bold");
  ctx.fillText(titleText, leftX, 174);
  ctx.restore();

  ctx.fillStyle = "#94A3B8";
  ctx.font = "17px Sans";
  ctx.fillText("Le bot boucle son passage dans ce salon et se retire proprement.", leftX, 212);

  drawRoundedRect(ctx, leftX, 238, 510, 62, 14);
  ctx.fillStyle = "rgba(30, 41, 59, 0.65)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.stroke();

  ctx.fillStyle = "#94A3B8";
  ctx.font = "bold 12px Sans";
  ctx.fillText("GROUPE CIBLE", leftX + 18, 258);

  ctx.fillStyle = "#F8FAFC";
  const safeGroup = fitText(ctx, groupName || `Groupe ${threadID}`, 474, 21, 15, "bold");
  ctx.fillText(safeGroup, leftX + 18, 284);

  const badgeX = 602;
  const badgeY = 120;
  const badgeW = 252;
  const badgeH = 180;

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 20);
  ctx.fillStyle = "rgba(24, 18, 43, 0.78)";
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = "rgba(192, 132, 252, 0.5)";
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(badgeX + badgeW / 2, badgeY + 64, 34, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(244, 63, 94, 0.18)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#FB7185";
  ctx.stroke();

  ctx.fillStyle = "#FDA4AF";
  ctx.font = "bold 26px Sans";
  ctx.textAlign = "center";
  ctx.fillText("⚡", badgeX + badgeW / 2, badgeY + 73);
  ctx.restore();

  ctx.textAlign = "center";
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "bold 18px Sans";
  ctx.fillText("BOT OFFLINE", badgeX + badgeW / 2, badgeY + 124);

  ctx.fillStyle = "#CBD5E1";
  const tidLabel = fitText(ctx, `TID • ${threadID}`, badgeW - 24, 15, 12, "normal");
  ctx.fillText(tidLabel, badgeX + badgeW / 2, badgeY + 152);

  ctx.textAlign = "left";
  drawRoundedRect(ctx, leftX, 318, width - 128, 44, 12);
  ctx.fillStyle = "rgba(244, 63, 94, 0.12)";
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(251, 113, 133, 0.45)";
  ctx.stroke();

  ctx.fillStyle = "#FBBF24";
  ctx.font = "bold 16px Sans";
  ctx.fillText("✦ Retrait automatique en cours • Merci pour ces moments partagés", leftX + 20, 345);

  return canvas.toBuffer("image/png");
}

function removeBotFromGroup(api, targetID) {
  const botID =
    typeof api?.getCurrentUserID === "function"
      ? api.getCurrentUserID()
      : global?.GoatBot?.botID;

  if (!botID || typeof api?.removeUserFromGroup !== "function") return;
  try {
    api.removeUserFromGroup(botID, String(targetID), () => {});
  } catch (_) {}
}

module.exports = {
  config: {
    name: "leave",
    aliases: ["out"],
    version: "3.0.0",
    author: "Sandy",
    countDown: 5,
    role: 2,
    shortDescription: {
      en: "Bot sends a farewell card and leaves the group",
      fr: "Le bot envoie une carte d'adieu et quitte le groupe"
    },
    longDescription: {
      en: "Sends a custom Canvas farewell image with aura before leaving a group chat",
      fr: "Envoie une image Canvas avec aura avant de quitter un groupe"
    },
    category: "owner",
    guide: {
      vi: "{pn} [tid,blank]",
      en: "{pn} [tid,blank]",
      fr: "{pn} [tid ou vide pour le groupe actuel]"
    }
  },

  onStart: async function ({ api, event, args, message }) {
    const rawArg = (args || []).join(" ").trim();
    const targetID = rawArg ? rawArg : String(event.threadID);

    if (!targetID || !/^-?\d+$/.test(targetID)) {
      return message.reply("❌ ID de groupe invalide.");
    }

    const groupName = await getThreadDisplayName(api, targetID);
    const farewellBody =
      `╭━━━〔 ⚡ 𝑺𝒀𝑺𝑻𝑬𝑴 〕━━━╮\n\n` +
      `🥷 𝑴𝒀 𝑳𝑶𝑹𝑫,\n` +
      `I've left this group.\n\n` +
      `👑 Thanks for your trust!\n` +
      `🖤 It was a pleasure serving you.\n\n` +
      `╰━━〔 𝑩𝑶𝑻 𝑶𝑭𝑭𝑳𝑰𝑵𝑬 〕━━╯`;

    let tempPath = null;

    try {
      const buffer = await generateLeaveCardBuffer({
        threadID: targetID,
        groupName
      });

      tempPath = path.join(
        os.tmpdir(),
        `leave_${targetID}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.png`
      );
      await fs.writeFile(tempPath, buffer);

      await new Promise((resolve) => {
        const stream = fs.createReadStream(tempPath);
        stream.on("close", () => {
          if (tempPath) fs.remove(tempPath).catch(() => {});
        });
        stream.on("error", () => {
          if (tempPath) fs.remove(tempPath).catch(() => {});
        });

        api.sendMessage(
          {
            body: farewellBody,
            attachment: stream
          },
          targetID,
          () => resolve()
        );
      });
    } catch (_) {
      await new Promise((resolve) => {
        api.sendMessage(farewellBody, targetID, () => resolve());
      });
    } finally {
      if (tempPath) {
        fs.remove(tempPath).catch(() => {});
      }
      removeBotFromGroup(api, targetID);
    }
  }
};
      
