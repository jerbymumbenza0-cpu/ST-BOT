const fs = require("fs-extra");
const axios = require("axios");
const path = require("path");

const API_BASE = "https://aminul-rest-api-three.vercel.app/downloader/alldownloader";

function cleanDetectedUrl(rawUrl) {
  if (!rawUrl) return null;
  return String(rawUrl).trim().replace(/[)\],.>"']+$/, "");
}

function extractVideoInfo(payload) {
  const candidates = [
    payload?.data?.data,
    payload?.data,
    payload
  ].filter((item) => item && typeof item === "object");

  for (const obj of candidates) {
    const videoURL =
      obj.high ||
      obj.hd ||
      obj.low ||
      obj.sd ||
      obj.video ||
      obj.url ||
      obj.download_url ||
      obj.play ||
      (Array.isArray(obj.medias) && obj.medias.find((m) => m.url)?.url) ||
      null;

    if (videoURL && typeof videoURL === "string" && /^https?:\/\//i.test(videoURL)) {
      return {
        title: obj.title || obj.caption || obj.desc || "Vidéo téléchargée",
        videoURL
      };
    }
  }

  return null;
}

async function downloadVideoToFile(videoURL, filePath) {
  await fs.ensureDir(path.dirname(filePath));
  const response = await axios({
    method: "GET",
    url: videoURL,
    responseType: "stream",
    timeout: 45000,
    maxRedirects: 5,
    headers: {
      "User-Agent": "Mozilla/5.0"
    }
  });

  const writer = fs.createWriteStream(filePath);
  response.data.pipe(writer);

  await new Promise((resolve, reject) => {
    writer.on("finish", resolve);
    writer.on("error", reject);
    response.data.on("error", reject);
  });

  const stat = await fs.stat(filePath);
  if (!stat.size || stat.size < 1024) {
    throw new Error("Fichier vidéo vide ou incomplet.");
  }
}

async function safeRemoveFile(filePath) {
  try {
    if (filePath && await fs.pathExists(filePath)) {
      await fs.unlink(filePath);
    }
  } catch (_) {}
}

module.exports = {
  config: {
    name: "autolink",
    version: "2.0.0",
    author: "Aminul Sardar",
    countDown: 5,
    role: 0,
    shortDescription: {
      en: "Auto download video from links in chat",
      fr: "Téléchargement auto des liens vidéo dans le chat"
    },
    longDescription: {
      en: "Detects video URLs in group/chat messages and downloads them automatically when enabled.",
      fr: "Détecte automatiquement les liens vidéo dans un groupe ou une discussion et envoie la vidéo si activé."
    },
    category: "media",
    guide: {
      fr:
        "▸ Détection automatique dès qu'un lien est posté\n" +
        "▸ `{pn} on` — Active l'autolink dans ce groupe\n" +
        "▸ `{pn} off` — Désactive l'autolink dans ce groupe\n" +
        "▸ `{pn} status` — Affiche l'état actuel"
    }
  },

  onStart: async function ({ message, event, args, threadsData }) {
    const { threadID } = event || {};
    const sub = (args[0] || "status").toLowerCase();

    let threadInfo = null;
    try {
      threadInfo = threadsData?.get ? await threadsData.get(threadID) : null;
    } catch (_) {}

    const safeThread = threadInfo && typeof threadInfo === "object" ? threadInfo : { data: {} };
    const nextData = safeThread.data && typeof safeThread.data === "object" ? { ...safeThread.data } : {};
    const currentEnabled = nextData.autolinkEnabled !== false;

    if (sub === "on" || sub === "enable") {
      nextData.autolinkEnabled = true;
      if (threadsData?.set) {
        await threadsData.set(threadID, { ...safeThread, data: nextData });
      }
      return message.reply("✅ **Autolink activé** dans cette discussion.");
    }

    if (sub === "off" || sub === "disable") {
      nextData.autolinkEnabled = false;
      if (threadsData?.set) {
        await threadsData.set(threadID, { ...safeThread, data: nextData });
      }
      return message.reply("⏸️ **Autolink désactivé** dans cette discussion.");
    }

    return message.reply(
      `🎬 **AUTOLINK**\n` +
      `▸ État : **${currentEnabled ? "ACTIVÉ ✅" : "DÉSACTIVÉ ⏸️"}**\n` +
      `▸ Commandes : \`autolink on\` | \`autolink off\``
    );
  },

  onChat: async function ({ api, event, threadsData }) {
    let filePath = null;
    try {
      const { threadID, messageID, body, senderID } = event || {};
      if (!body || !threadID || !messageID) return;

      const botID = api?.getCurrentUserID ? String(api.getCurrentUserID()) : null;
      if (botID && String(senderID) === botID) return;

      // Évite de boucler sur les commandes explicites autolink
      if (/^[!/#.]?autolink(\s|$)/i.test(body.trim())) return;

      let isEnabled = true;
      try {
        if (threadsData?.get) {
          const threadInfo = await threadsData.get(threadID);
          if (threadInfo?.data && threadInfo.data.autolinkEnabled === false) {
            isEnabled = false;
          }
        }
      } catch (_) {}

      if (!isEnabled) return;

      const match = body.match(/https?:\/\/[^\s]+/i);
      if (!match) return;

      const url = cleanDetectedUrl(match[0]);
      if (!url) return;

      try {
        if (typeof api.setMessageReaction === "function") {
          api.setMessageReaction("⏳", messageID, () => {}, true);
        }
      } catch (_) {}

      const apiURL = `${API_BASE}?url=${encodeURIComponent(url)}`;
      const res = await axios.get(apiURL, {
        timeout: 20000,
        headers: { "User-Agent": "Mozilla/5.0" }
      });

      const videoInfo = extractVideoInfo(res?.data);
      if (!videoInfo?.videoURL) {
        try {
          if (typeof api.setMessageReaction === "function") {
            api.setMessageReaction("❌", messageID, () => {}, true);
          }
        } catch (_) {}
        return;
      }

      filePath = path.join(__dirname, "cache", `autolink_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.mp4`);
      await downloadVideoToFile(videoInfo.videoURL, filePath);

      try {
        if (typeof api.setMessageReaction === "function") {
          api.setMessageReaction("✅", messageID, () => {}, true);
        }
      } catch (_) {}

      await new Promise((resolve, reject) => {
        api.sendMessage(
          {
            body: `🎬 **TITRE :**\n${videoInfo.title}`,
            attachment: fs.createReadStream(filePath)
          },
          threadID,
          (err) => {
            if (err) reject(err);
            else resolve();
          },
          messageID
        );
      });
    } catch (err) {
      console.error("[AUTOLINK ERROR]", err?.message || err);
      try {
        if (typeof api.setMessageReaction === "function" && event?.messageID) {
          api.setMessageReaction("⚠️", event.messageID, () => {}, true);
        }
      } catch (_) {}
    } finally {
      await safeRemoveFile(filePath);
    }
  }
};
