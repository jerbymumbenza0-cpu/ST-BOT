const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");
const { createCanvas, loadImage } = require("canvas");

const aspectRatioMap = {
  "1:1": { width: 1024, height: 1024 },
  "9:7": { width: 1152, height: 896 },
  "7:9": { width: 896, height: 1152 },
  "19:13": { width: 1216, height: 832 },
  "13:19": { width: 832, height: 1216 },
  "7:4": { width: 1344, height: 768 },
  "4:7": { width: 768, height: 1344 },
  "12:5": { width: 1500, height: 625 },
  "5:12": { width: 640, height: 1530 },
  "16:9": { width: 1344, height: 756 },
  "9:16": { width: 756, height: 1344 },
  "2:3": { width: 768, height: 1152 },
  "3:2": { width: 1152, height: 768 }
};

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (_) {}
}

function parsePromptAndRatio(args = []) {
  let ratio = "1:1";
  const promptParts = [];

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if ((token === "--ar" || token === "-ar") && args[i + 1]) {
      const candidate = args[i + 1].trim();
      if (Object.prototype.hasOwnProperty.call(aspectRatioMap, candidate)) {
        ratio = candidate;
      }
      i++;
    } else {
      promptParts.push(token);
    }
  }

  return {
    prompt: promptParts.join(" ").trim(),
    ratio
  };
}

async function downloadToFile(url, destPath, timeout = 30000) {
  const writer = fs.createWriteStream(destPath);
  const response = await axios({
    url,
    method: "GET",
    responseType: "stream",
    timeout
  });

  response.data.pipe(writer);
  await new Promise((resolve, reject) => {
    writer.on("finish", resolve);
    writer.on("error", reject);
    response.data.on("error", reject);
  });
}

module.exports = {
  config: {
    name: "fastx",
    aliases: ["generate","img4"],
    author: "Chitron Bhattacharjee",
    version: "1.4",
    countDown: 5,
    role: 0,
    shortDescription: {
      fr: "Générer des images IA en grille",
      en: "Generate AI images"
    },
    longDescription: {
      fr: "Génère 4 images à partir d'un prompt et les assemble en grille 2x2.",
      en: "Generates 4 images from a prompt and combines them in a grid."
    },
    category: "AI & GPT",
    guide: {
      fr: "{pn} <prompt> [--ar <ratio>]\nExemples de ratios : 1:1, 16:9, 9:16, 4:7, 7:4",
      en: "{pn} <prompt> [--ar <ratio>]"
    }
  },

  onStart: async function ({ message, args, api, event }) {
    const startTime = Date.now();
    const { prompt, ratio } = parsePromptAndRatio(args);

    if (!prompt) {
      return message.reply("❌ | Donne un prompt. Exemple : `fastx chat cyberpunk --ar 16:9`");
    }

    const jobId = `${event.senderID}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const cacheFolderPath = path.join(__dirname, "tmp");
    fs.mkdirSync(cacheFolderPath, { recursive: true });

    const waitingMessage = await message.reply("⏳ | Génération de tes 4 images en cours...");
    const tempFiles = [];

    try {
      const apiUrl =
        `https://www.ai4chat.co/api/image/generate?prompt=${encodeURIComponent(prompt)}` +
        `&aspect_ratio=${encodeURIComponent(ratio)}`;

      const imagePaths = await Promise.all(
        [0, 1, 2, 3].map(async (index) => {
          const { data } = await axios.get(apiUrl, { timeout: 25000 });
          const imageUrl = data?.image_link || data?.url || data?.image;
          if (!imageUrl || typeof imageUrl !== "string") {
            throw new Error(`Réponse API invalide à l'index ${index}`);
          }

          const imagePath = path.join(cacheFolderPath, `${jobId}_${index + 1}.jpg`);
          await downloadToFile(imageUrl, imagePath);
          tempFiles.push(imagePath);
          return imagePath;
        })
      );

      const loadedImages = await Promise.all(imagePaths.map((img) => loadImage(img)));
      const fallbackSize = aspectRatioMap[ratio] || aspectRatioMap["1:1"];
      const tileWidth = loadedImages[0]?.width || fallbackSize.width;
      const tileHeight = loadedImages[0]?.height || fallbackSize.height;

      const canvas = createCanvas(tileWidth * 2, tileHeight * 2);
      const ctx = canvas.getContext("2d");

      const coords = [
        [0, 0],
        [tileWidth, 0],
        [0, tileHeight],
        [tileWidth, tileHeight]
      ];

      loadedImages.forEach((img, idx) => {
        const [x, y] = coords[idx];
        ctx.drawImage(img, x, y, tileWidth, tileHeight);
      });

      const combinedImagePath = path.join(cacheFolderPath, `${jobId}_combined.jpg`);
      fs.writeFileSync(combinedImagePath, canvas.toBuffer("image/jpeg", { quality: 0.92 }));
      tempFiles.push(combinedImagePath);

      if (waitingMessage?.messageID && api?.unsendMessage) {
        await api.unsendMessage(waitingMessage.messageID).catch(() => {});
      }

      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      const reply = await message.reply({
        body: `❏ U1, U2, U3, U4 (${ratio})\n⏱️ Temps : ${duration}s\nRéponds avec U1, U2, U3 ou U4 pour recevoir l'image.`,
        attachment: fs.createReadStream(combinedImagePath)
      });

      if (global.GoatBot?.onReply && reply?.messageID) {
        global.GoatBot.onReply.set(reply.messageID, {
          commandName: this.config.name,
          messageID: reply.messageID,
          images: imagePaths,
          combinedImagePath,
          author: String(event.senderID),
          expiresAt: Date.now() + 5 * 60 * 1000
        });

        setTimeout(() => {
          const entry = global.GoatBot?.onReply?.get(reply.messageID);
          if (entry) {
            (entry.images || []).forEach(safeUnlink);
            safeUnlink(entry.combinedImagePath);
            global.GoatBot.onReply.delete(reply.messageID);
          }
        }, 5 * 60 * 1000).unref?.();
      }
    } catch (error) {
      console.error("Error generating image:", error?.message || error);
      if (waitingMessage?.messageID && api?.unsendMessage) {
        await api.unsendMessage(waitingMessage.messageID).catch(() => {});
      }
      tempFiles.forEach(safeUnlink);
      return message.reply("❌ | Échec de la génération d'images (API indisponible ou ratio rejeté).");
    }
  },

  onReply: async function ({ event, Reply, args, message }) {
    const author = String(Reply?.author || "");
    if (String(event.senderID) !== author) return;

    if (Reply?.expiresAt && Date.now() > Reply.expiresAt) {
      return message.reply("⚠️ | Cette sélection a expiré. Relance `fastx`.");
    }

    const choice = String(args?.[0] || "").trim().toLowerCase();
    const validIndexes = { u1: 0, u2: 1, u3: 2, u4: 3 };

    if (!Object.prototype.hasOwnProperty.call(validIndexes, choice)) {
      return message.reply("❌ | Choix invalide. Réponds avec U1, U2, U3 ou U4.");
    }

    const selectedPath = Reply?.images?.[validIndexes[choice]];
    if (!selectedPath || !fs.existsSync(selectedPath)) {
      return message.reply("❌ | Image introuvable ou déjà nettoyée.");
    }

    try {
      return await message.reply({
        attachment: fs.createReadStream(selectedPath)
      });
    } catch (err) {
      console.error("Reply error:", err?.message || err);
      return message.reply("❌ | Impossible d'envoyer l'image sélectionnée.");
    }
  }
};
