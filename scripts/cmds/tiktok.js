const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");

const PER_QUERY_LIMIT = 10;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // ~25 Mo

const seenByQuery = new Map();
const processedEvents = new Set();
const activeLocks = new Set();

function safeString(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function formatStat(num) {
  const n = Number(num);
  return Number.isFinite(n) ? n.toLocaleString("fr-FR") : "0";
}

function normalizeQuery(query) {
  return safeString(query).toLowerCase().replace(/\s+/g, " ");
}

function getVideoKey(video) {
  const url = safeString(video?.video_url);
  if (url) return url;
  return `${safeString(video?.title)}__${safeString(video?.author)}`.toLowerCase();
}

function getQueryHistory(queryKey) {
  if (!seenByQuery.has(queryKey)) {
    seenByQuery.set(queryKey, new Set());
  }
  return seenByQuery.get(queryKey);
}

function rememberForQuery(queryKey, videoKey) {
  if (!queryKey || !videoKey) return;
  const history = getQueryHistory(queryKey);

  if (history.has(videoKey)) {
    history.delete(videoKey);
  }
  history.add(videoKey);

  if (history.size > PER_QUERY_LIMIT) {
    const oldest = history.values().next().value;
    history.delete(oldest);
  }
}

function pickVideoForQuery(queryKey, videos) {
  const history = getQueryHistory(queryKey);
  const unseen = videos.filter((v) => !history.has(getVideoKey(v)));
  const pool = unseen.length > 0 ? unseen : videos;
  return pool[Math.floor(Math.random() * pool.length)];
}

function isDuplicateEvent(event) {
  const safeEvent = event && typeof event === "object" ? event : {};
  const msgId = safeString(safeEvent.messageID || safeEvent.messageId);
  const fallbackKey = `${safeString(safeEvent.threadID)}:${safeString(safeEvent.senderID)}:${safeString(safeEvent.body)}:${safeString(safeEvent.timestamp || "")}`;
  const key = msgId || fallbackKey;

  if (!key) return false;
  if (processedEvents.has(key)) return true;

  processedEvents.add(key);
  if (processedEvents.size > 500) {
    const oldest = processedEvents.values().next().value;
    processedEvents.delete(oldest);
  }
  return false;
}

function removeFileSafe(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (_) {}
}

async function handleTikTok({ message, args, event }) {
  const safeEvent = event && typeof event === "object" ? event : {};
  if (isDuplicateEvent(safeEvent)) return;

  const lockKey = `${safeString(safeEvent.threadID)}:${safeString(safeEvent.senderID)}`;
  if (lockKey !== ":" && activeLocks.has(lockKey)) {
    return;
  }
  if (lockKey !== ":") {
    activeLocks.add(lockKey);
  }

  let filePath = "";

  try {
    const rawQuery = Array.isArray(args) ? args.join(" ").trim() : "";
    if (!rawQuery) {
      return await message.reply("⚡ Ajoute un mot-clé ! Exemple : tt pedri edit");
    }

    await message.reply(`🌐 Recherche TikTok pour « ${rawQuery} »...`);

    const queryKey = normalizeQuery(rawQuery);
    const apiUrl = `https://azadx69x-all-apis-top.vercel.app/api/tiktok?query=${encodeURIComponent(rawQuery)}`;
    const { data } = await axios.get(apiUrl, { timeout: 20000 });

    if (!data?.data || !Array.isArray(data.data) || !data.data.length) {
      return await message.reply("🌑 Aucune vidéo trouvée pour cette recherche.");
    }

    const videos = data.data.slice(0, 15);
    const video = pickVideoForQuery(queryKey, videos);
    rememberForQuery(queryKey, getVideoKey(video));

    const videoUrl = safeString(video.video_url).replace(/^\[|\]$/g, "");
    if (!videoUrl) {
      return await message.reply("⚠️ Lien vidéo introuvable.");
    }

    filePath = path.join(__dirname, `pedri_tt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.mp4`);

    const response = await axios({
      url: videoUrl,
      method: "GET",
      responseType: "stream",
      timeout: 30000,
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    const writer = fs.createWriteStream(filePath);
    await pipeline(response.data, writer);

    const statsSize = fs.statSync(filePath).size;
    if (statsSize > MAX_VIDEO_BYTES) {
      return await message.reply("📦 Vidéo trop lourde pour être envoyée ici.");
    }

    const rawTitle = safeString(video.title) || "Sans titre";
    const hashtags = rawTitle.match(/#[\w\u00C0-\u017F]+/g);
    const cleanTitle =
      rawTitle.replace(/#[\w\u00C0-\u017F]+/g, "").replace(/\s{2,}/g, " ").trim() || "Sans titre";
    const tagsText = hashtags ? hashtags.join(" ") : "Aucun";

    const likes = formatStat(video.stats?.likes);
    const comments = formatStat(video.stats?.comments);
    const shares = formatStat(video.stats?.shares);

    const body = [
      "────────────────────",
      "⚡ VIDÉO SUCCÈS ⚡",
      "────────────────────",
      "",
      `🎬 Titre : ${cleanTitle}`,
      `👤 Créateur : @${safeString(video.author) || "inconnu"}`,
      `🏷️ Tags : ${tagsText}`,
      "",
      `♡ ${likes}   •   💬 ${comments}   •   ⇄ ${shares}`,
      "────────────────────",
      "⚡ Powered by PEDRI",
      "────────────────────",
    ].join("\n");

    const readStream = fs.createReadStream(filePath);
    try {
      await message.reply({
        body,
        attachment: readStream,
      });
    } finally {
      if (typeof readStream.destroy === "function") {
        readStream.destroy();
      }
    }
  } catch (err) {
    console.error("TikTok error:", err);
    return await message.reply("🛑 Impossible de récupérer la vidéo pour l'instant.");
  } finally {
    removeFileSafe(filePath);
    if (lockKey !== ":") {
      activeLocks.delete(lockKey);
    }
  }
}

module.exports = {
  config: {
    name: "tiktok",
    aliases: ["tt"],
    version: "3.0",
    author: "国︱PEDRI ぐ條",
    role: 0,
    shortDescription: "Envoie une vidéo TikTok variée par recherche avec statistiques",
    longDescription: "Évite de renvoyer la même vidéo lorsqu'une même recherche est relancée",
    category: "media",
  },

  onStart: async function ({ message, args, event }) {
    return handleTikTok({ message, args, event });
  },

  onChat: async function ({ message, event }) {
    const rawBody = safeString(event?.body);
    if (!rawBody) return;

    const match = rawBody.match(/^(?:tt|tiktok)\s+([\s\S]+)$/i);
    if (!match) return;

    const args = safeString(match[1]).split(/\s+/);
    return handleTikTok({ message, args, event });
  },
};
    
