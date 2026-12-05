const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

const BG_URL = "https://files.catbox.moe/qxovn9.jpg";
const FB_TOKEN = "6628568379|c1e620fa708a1d5696fb991c1bde5662";

async function fetchImageBuffer(src) {
  const res = await axios.get(String(src), {
    responseType: "arraybuffer",
    timeout: 12000,
    maxRedirects: 5,
    headers: { "User-Agent": "Mozilla/5.0" }
  });
  return Buffer.from(res.data);
}

async function loadImageSafe(src) {
  if (!src) return null;
  try {
    return await loadImage(src);
  } catch (_) {
    try {
      const buf = await fetchImageBuffer(src);
      return await loadImage(buf);
    } catch (_) {
      return null;
    }
  }
}

async function loadAvatarSafe(uid, usersData, fallbackColor) {
  const candidates = [];
  const cleanUid = uid ? String(uid).trim() : "";

  if (cleanUid && typeof usersData?.getAvatarUrl === "function") {
    try {
      const url = await usersData.getAvatarUrl(cleanUid);
      if (url) candidates.push(url);
    } catch (_) {}
  }

  if (cleanUid) {
    candidates.push(
      `https://graph.facebook.com/${cleanUid}/picture?width=512&height=512&access_token=${encodeURIComponent(FB_TOKEN)}`
    );
  }

  for (const src of candidates) {
    const img = await loadImageSafe(src);
    if (img) return img;
  }

  const placeholder = createCanvas(170, 170);
  const pctx = placeholder.getContext("2d");
  pctx.fillStyle = fallbackColor || "#38bdf8";
  pctx.fillRect(0, 0, 170, 170);
  pctx.fillStyle = "#ffffff";
  pctx.font = "bold 56px Sans";
  pctx.textAlign = "center";
  pctx.textBaseline = "middle";
  pctx.fillText("?", 85, 88);
  return placeholder;
}

module.exports = {
  config: {
    name: "hug",
    version: "1.3.0",
    author: "Rakib Adil",
    countDown: 5,
    role: 0,
    longDescription: "{p}hug @mention someone you want to hug that person 🫂",
    category: "funny",
    guide: "{p}hug and mention someone you want to hug 🥴",
    usePrefix: true,
    premium: false
  },

  onStart: async function ({ api, message, event, usersData }) {
    const one = event?.senderID ? String(event.senderID).trim() : "";
    let two = "";

    const mentions = event?.mentions && typeof event.mentions === "object"
      ? Object.keys(event.mentions)
      : [];

    if (mentions.length > 0) {
      two = String(mentions[0]).trim();
    } else if (event?.messageReply?.senderID) {
      two = String(event.messageReply.senderID).trim();
    } else {
      return api.sendMessage(
        "⚠️ Mentionne ou réponds au message d'une personne pour lui faire un câlin.",
        event.threadID,
        event.messageID
      );
    }

    if (!one || !two) {
      return api.sendMessage(
        "⚠️ Impossible d'identifier les utilisateurs.",
        event.threadID,
        event.messageID
      );
    }

    const tmpDir = path.join(__dirname, "tmp");
    const outputPath = path.join(
      tmpDir,
      `hug_${Date.now()}_${one}_${two}.png`
    );

    try {
      await fs.ensureDir(tmpDir);

      const canvas = createCanvas(800, 750);
      const ctx = canvas.getContext("2d");

      const background = await loadImageSafe(BG_URL);
      if (background) {
        ctx.drawImage(background, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      const [avatar1, avatar2] = await Promise.all([
        loadAvatarSafe(one, usersData, "#0284c7"),
        loadAvatarSafe(two, usersData, "#e11d48")
      ]);

      // Avatar 1 (droite)
      ctx.save();
      ctx.beginPath();
      ctx.arc(610, 340, 85, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(avatar1, 525, 255, 170, 170);
      ctx.restore();

      // Avatar 2 (gauche)
      ctx.save();
      ctx.beginPath();
      ctx.arc(230, 350, 85, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(avatar2, 145, 265, 170, 170);
      ctx.restore();

      const buffer = canvas.toBuffer("image/png");
      await fs.writeFile(outputPath, buffer);

      const sendFn = typeof message?.reply === "function"
        ? (payload, cb) => message.reply(payload, cb)
        : (payload, cb) => api.sendMessage(payload, event.threadID, cb, event.messageID);

      return sendFn(
        {
          body: "🫂 A warm hug 💞",
          attachment: fs.createReadStream(outputPath)
        },
        () => {
          setTimeout(() => {
            fs.remove(outputPath).catch(() => {});
          }, 3000);
        }
      );
    } catch (error) {
      await fs.remove(outputPath).catch(() => {});
      console.error("HUG COMMAND ERROR:", error);
      return api.sendMessage(
        "⚠️ Une erreur est survenue lors de la génération de l'image, réessaie plus tard.",
        event.threadID,
        event.messageID
      );
    }
  }
};
                    
