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
  const width = 780;
  const height = 360;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#070B14");
  bgGrad.addColorStop(0.55, "#111827");
  bgGrad.addColorStop(1, "#1F1325");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const glowLeft = ctx.createRadialGradient(140, 120, 10, 140, 120, 260);
  glowLeft.addColorStop(0, "rgba(244, 63, 94, 0.24)");
  glowLeft.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, width, height);

  const glowRight = ctx.createRadialGradient(640, 250, 10, 640, 250, 250);
  glowRight.addColorStop(0, "rgba(251, 146, 60, 0.18)");
  glowRight.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, width, height);

  drawRoundedRect(ctx, 22, 22, width - 44, height - 44, 24);
  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(244, 63, 94, 0.75)";
  ctx.stroke();

  drawRoundedRect(ctx, 52, 50, 210, 36, 18);
  ctx.fillStyle = "rgba(244, 63, 94, 0.16)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#FB7185";
  ctx.stroke();

  ctx.fillStyle = "#FDA4AF";
  ctx.font = "bold 14px Sans";
  ctx.fillText("● SESSION TERMINÉE", 70, 73);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "bold 15px Sans";
  ctx.fillText("DEPARTURE PROTOCOL", 52, 124);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "bold 36px Sans";
  ctx.fillText("Clap de fin sur ce salon", 52, 168);

  const safeGroupName =
    String(groupName || "").length > 34
      ? `${String(groupName).slice(0, 34)}…`
      : String(groupName || `Groupe ${threadID}`);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "bold 22px Sans";
  ctx.fillText(`Salon : ${safeGroupName}`, 52, 216);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "18px Sans";
  ctx.fillText(`TID : ${threadID}`, 52, 250);

  drawRoundedRect(ctx, 52, 274, width - 104, 42, 12);
  ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
  ctx.fill();

  ctx.fillStyle = "#FBBF24";
  ctx.font = "bold 16px Sans";
  ctx.fillText("✦ Retrait automatique du bot en cours • À la prochaine aventure", 72, 300);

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
    version: "2.0.0",
    author: "Sandy",
    countDown: 5,
    role: 2,
    shortDescription: {
      en: "Bot sends a farewell card and leaves the group",
      fr: "Le bot envoie une carte d'adieu et quitte le groupe"
    },
    longDescription: {
      en: "Sends a custom Canvas farewell image before leaving a group chat",
      fr: "Envoie une image Canvas personnalisée avant de quitter un groupe"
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
                                                          
