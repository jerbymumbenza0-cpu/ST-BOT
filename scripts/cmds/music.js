const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");

const PER_QUERY_LIMIT = 10;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const PREFERRED_MIN_DURATION = 60;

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

function formatDuration(sec) {
  const s = Number(sec);
  if (!Number.isFinite(s) || s <= 0) return null;
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function normalizeQuery(query) {
  return safeString(query).toLowerCase().replace(/\s+/g, " ");
}

function buildMusicQuery(rawQuery) {
  const cleaned = safeString(rawQuery).replace(/\s+/g, " ");
  if (/\b(full\s*song|full\s*music|clip\s*officiel|official\s*video|music\s*video|mv|audio\s*complet)\b/i.test(cleaned)) {
    return cleaned;
  }
  return `${cleaned} full song music video`;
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

function getVideoDuration(video) {
  return Number(video?.duration || video?.video_duration || 0);
}

function isFullTitleMatch(video) {
  const title = safeString(video?.title);
  return /\b(full|complet|official|officiel|lyrics|paroles|mv|music\s*video)\b/i.test(title);
}

function pickBestMusicVideos(queryKey, videos) {
  const history = getQueryHistory(queryKey);
  const unseen = videos.filter((v) => !history.has(getVideoKey(v)));
  const candidates = unseen.length > 0 ? unseen : videos;

  const longOnes = candidates.filter((v) => getVideoDuration(v) >= PREFERRED_MIN_DURATION);
  const pool = longOnes.length > 0 ? longOnes : candidates;

  return [...pool].sort((a, b) => {
    const durDiff = getVideoDuration(b) - getVideoDuration(a);
    if (durDiff !== 0) return durDiff;
    return Number(isFullTitleMatch(b)) - Number(isFullTitleMatch(a));
  });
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

async function downloadWithinLimit(videoUrl, destPath, maxBytes) {
  const response = await axios({
    url: videoUrl,
    method: "GET",
    responseType: "stream",
    timeout: 45000,
    headers: { "User-Agent": "Mozilla/5.0" },
  });

  const contentLength = Number(response.headers?.["content-length"] || 0);
  if (contentLength > maxBytes) {
    if (typeof response.data?.destroy === "function") {
      response.data.destroy();
    }
    return { ok: false, reason: "TOO_LARGE" };
  }

  let downloaded = 0;
  response.data.on("data", (chunk) => {
    downloaded += chunk.length;
    if (downloaded > maxBytes) {
      response.data.destroy(new Error("MAX_BYTES_EXCEEDED"));
    }
  });

  const writer = fs.createWriteStream(destPath);
  try {
    await pipeline(response.data, writer);
    return { ok: true, size: downloaded };
  } catch (err) {
    removeFileSafe(destPath);
    if (err?.message === "MAX_BYTES_EXCEEDED") {
      return { ok: false, reason: "TOO_LARGE" };
    }
    throw err;
  }
}

async function handleMusic({ message, args, event }) {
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
      return await message.reply("🎵 Ajoute un titre ou artiste ! Exemple : music tiakola");
    }

    const searchQuery = buildMusicQuery(rawQuery);
    await message.reply(`🎶 Recherche TikTok (Musique complète) pour « ${rawQuery} »...`);

    const queryKey = normalizeQuery(searchQuery);
    const apiUrl = `https://azadx69x-all-apis-top.vercel.app/api/tiktok?query=${encodeURIComponent(searchQuery)}`;
    const { data } = await axios.get(apiUrl, { timeout: 20000 });

    if (!data?.data || !Array.isArray(data.data) || !data.data.length) {
      return await message.reply("🌑 Aucune musique trouvée sur TikTok pour cette recherche.");
    }

    const videos = data.data.slice(0, 20);
    const rankedVideos = pickBestMusicVideos(queryKey, videos);

    let selectedVideo = null;

    for (const candidate of rankedVideos) {
      const videoUrl = safeString(candidate.video_url).replace(/^\[|\]$/g, "");
      if (!videoUrl) continue;

      const tempPath = path.join(
        __dirname,
        `pedri_music_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.mp4`
      );

      const dl = await downloadWithinLimit(videoUrl, tempPath, MAX_VIDEO_BYTES);
      if (dl.ok) {
        filePath = tempPath;
        selectedVideo = candidate;
        break;
      }
      removeFileSafe(tempPath);
    }

    if (!selectedVideo || !filePath) {
      return await message.reply(
        `📦 Toutes les vidéos trouvées dépassent la limite de ${Math.round(MAX_VIDEO_BYTES / (1024 * 1024))} Mo.`
      );
    }

    rememberForQuery(queryKey, getVideoKey(selectedVideo));

    const rawTitle = safeString(selectedVideo.title) || "Sans titre";
    const hashtags = rawTitle.match(/#[\w\u00C0-\u017F]+/g);
    const cleanTitle =
      rawTitle.replace(/#[\w\u00C0-\u017F]+/g, "").replace(/\s{2,}/g, " ").trim() || "Sans titre";
    const tagsText = hashtags ? hashtags.join(" ") : "Aucun";
    const durationText = formatDuration(getVideoDuration(selectedVideo));

    const likes = formatStat(selectedVideo.stats?.likes);
    const comments = formatStat(selectedVideo.stats?.comments);
    const shares = formatStat(selectedVideo.stats?.shares);

    const bodyLines = [
      "────────────────────",
      "🎵 TIKTOK MUSIC 🎵",
      "────────────────────",
      "",
      `🎶 Titre : ${cleanTitle}`,
      `👤 Créateur : @${safeString(selectedVideo.author) || "inconnu"}`,
    ];

    if (durationText) {
      bodyLines.push(`⏱️ Durée : ${durationText}`);
    }

    bodyLines.push(
      `🏷️ Tags : ${tagsText}`,
      "",
      `♡ ${likes}   •   💬 ${comments}   •   ⇄ ${shares}`,
      "────────────────────",
      "⚡ Powered by PEDRI",
      "────────────────────"
    );

    const readStream = fs.createReadStream(filePath);
    try {
      await message.reply({
        body: bodyLines.join("\n"),
        attachment: readStream,
      });
    } finally {
      if (typeof readStream.destroy === "function") {
        readStream.destroy();
      }
    }
  } catch (err) {
    console.error("Music error:", err);
    return await message.reply("🛑 Impossible de récupérer la musique pour l'instant.");
  } finally {
    removeFileSafe(filePath);
    if (lockKey !== ":") {
      activeLocks.delete(lockKey);
    }
  }
}

module.exports = {
  config: {
    name: "music",
    aliases: ["song", "musicvid"],
    version: "1.0",
    author: "国︱PEDRI ぐ條",
    role: 0,
    shortDescription: "Cherche et envoie une musique vidéo complète depuis TikTok",
    longDescription: "Priorise les vidéos longues/complètes sur TikTok avec bascule automatique si un fichier est trop lourd",
    category: "media",
  },

  onStart: async function ({ message, args, event }) {
    return handleMusic({ message, args, event });
  },

  onChat: async function ({ message, event }) {
    const rawBody = safeString(event?.body);
    if (!rawBody) return;

    const match = rawBody.match(/^(?:music|mus|zik)\s+([\s\S]+)$/i);
    if (!match) return;

    const args = safeString(match[1]).split(/\s+/);
    return handleMusic({ message, args, event });
  },
};
        
