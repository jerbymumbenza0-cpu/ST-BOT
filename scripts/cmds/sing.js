const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");

const PER_QUERY_LIMIT = 10;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const PREFERRED_MIN_DURATION = 45;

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

function buildSingQuery(rawQuery) {
  const cleaned = safeString(rawQuery).replace(/\s+/g, " ");
  if (/\b(song|audio|sound|music|lyrics|full\s*song|instrumental)\b/i.test(cleaned)) {
    return cleaned;
  }
  return `${cleaned} song audio`;
}

function getMediaKey(item) {
  const audioUrl = safeString(item?.audio_url || item?.music_url || item?.sound_url);
  const videoUrl = safeString(item?.video_url);
  if (audioUrl || videoUrl) return `${audioUrl}__${videoUrl}`;
  return `${safeString(item?.title)}__${safeString(item?.author)}`.toLowerCase();
}

function getQueryHistory(queryKey) {
  if (!seenByQuery.has(queryKey)) {
    seenByQuery.set(queryKey, new Set());
  }
  return seenByQuery.get(queryKey);
}

function rememberForQuery(queryKey, mediaKey) {
  if (!queryKey || !mediaKey) return;
  const history = getQueryHistory(queryKey);

  if (history.has(mediaKey)) {
    history.delete(mediaKey);
  }
  history.add(mediaKey);

  if (history.size > PER_QUERY_LIMIT) {
    const oldest = history.values().next().value;
    history.delete(oldest);
  }
}

function getItemDuration(item) {
  return Number(
    item?.duration ||
      item?.video_duration ||
      item?.music_duration ||
      item?.audio_duration ||
      0
  );
}

function extractAudioUrl(item) {
  const raw =
    item?.audio_url ||
    item?.music_url ||
    item?.sound_url ||
    item?.music?.play_url ||
    item?.music?.playUrl ||
    item?.music?.url ||
    "";
  return safeString(raw).replace(/^\[|\]$/g, "");
}

function extractVideoUrl(item) {
  return safeString(item?.video_url).replace(/^\[|\]$/g, "");
}

function isMusicTitleMatch(item) {
  const title = safeString(item?.title || item?.music_title || item?.music?.title);
  return /\b(song|audio|sound|music|lyrics|paroles|full|official|officiel)\b/i.test(title);
}

function pickBestAudioCandidates(queryKey, items) {
  const history = getQueryHistory(queryKey);
  const unseen = items.filter((v) => !history.has(getMediaKey(v)));
  const candidates = unseen.length > 0 ? unseen : items;

  const longOnes = candidates.filter((v) => getItemDuration(v) >= PREFERRED_MIN_DURATION);
  const pool = longOnes.length > 0 ? longOnes : candidates;

  return [...pool].sort((a, b) => {
    const durDiff = getItemDuration(b) - getItemDuration(a);
    if (durDiff !== 0) return durDiff;
    return Number(isMusicTitleMatch(b)) - Number(isMusicTitleMatch(a));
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

function guessAudioExtension(url, contentType) {
  const lowerUrl = safeString(url).toLowerCase();
  const lowerType = safeString(contentType).toLowerCase();

  if (lowerType.includes("mpeg") || lowerType.includes("mp3") || lowerUrl.includes(".mp3")) {
    return ".mp3";
  }
  if (lowerType.includes("ogg") || lowerUrl.includes(".ogg")) {
    return ".ogg";
  }
  if (lowerType.includes("wav") || lowerUrl.includes(".wav")) {
    return ".wav";
  }
  return ".m4a";
}

async function downloadWithinLimit(mediaUrl, destPath, maxBytes) {
  const response = await axios({
    url: mediaUrl,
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
    return {
      ok: true,
      size: downloaded,
      contentType: safeString(response.headers?.["content-type"]),
    };
  } catch (err) {
    removeFileSafe(destPath);
    if (err?.message === "MAX_BYTES_EXCEEDED") {
      return { ok: false, reason: "TOO_LARGE" };
    }
    throw err;
  }
}

async function handleSing({ message, args, event }) {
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
      return await message.reply("🎤 Ajoute un titre ou artiste ! Exemple : sing tiakola");
    }

    const searchQuery = buildSingQuery(rawQuery);
    await message.reply(`🎧 Recherche audio TikTok pour « ${rawQuery} »...`);

    const queryKey = normalizeQuery(searchQuery);
    const apiUrl = `https://azadx69x-all-apis-top.vercel.app/api/tiktok?query=${encodeURIComponent(searchQuery)}`;
    const { data } = await axios.get(apiUrl, { timeout: 20000 });

    if (!data?.data || !Array.isArray(data.data) || !data.data.length) {
      return await message.reply("🌑 Aucun audio trouvé sur TikTok pour cette recherche.");
    }

    const items = data.data.slice(0, 20);
    const ranked = pickBestAudioCandidates(queryKey, items);

    let selectedItem = null;
    let isAudioFile = false;

    // 1. Tente d'abord d'extraire et télécharger une piste audio directe si l'API la fournit
    for (const candidate of ranked) {
      const audioUrl = extractAudioUrl(candidate);
      if (!audioUrl) continue;

      const baseTemp = path.join(
        __dirname,
        `pedri_sing_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
      );
      const rawTempPath = `${baseTemp}.tmp`;

      try {
        const dl = await downloadWithinLimit(audioUrl, rawTempPath, MAX_AUDIO_BYTES);
        if (dl.ok && fs.statSync(rawTempPath).size > 1024) {
          const ext = guessAudioExtension(audioUrl, dl.contentType);
          const finalAudioPath = `${baseTemp}${ext}`;
          fs.renameSync(rawTempPath, finalAudioPath);
          filePath = finalAudioPath;
          selectedItem = candidate;
          isAudioFile = true;
          break;
        }
      } catch (_) {}
      removeFileSafe(rawTempPath);
    }

    // 2. Repli sur la vidéo si l'API ne renvoie pas d'URL audio exploitable
    if (!selectedItem || !filePath) {
      for (const candidate of ranked) {
        const videoUrl = extractVideoUrl(candidate);
        if (!videoUrl) continue;

        const tempVidPath = path.join(
          __dirname,
          `pedri_sing_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.mp4`
        );

        try {
          const dl = await downloadWithinLimit(videoUrl, tempVidPath, MAX_AUDIO_BYTES);
          if (dl.ok && fs.statSync(tempVidPath).size > 1024) {
            filePath = tempVidPath;
            selectedItem = candidate;
            isAudioFile = false;
            break;
          }
        } catch (_) {}
        removeFileSafe(tempVidPath);
      }
    }

    if (!selectedItem || !filePath) {
      return await message.reply(
        `📦 Impossible de récupérer un fichier audio sous ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} Mo.`
      );
    }

    rememberForQuery(queryKey, getMediaKey(selectedItem));

    const rawTitle =
      safeString(selectedItem.music_title || selectedItem.music?.title || selectedItem.title) ||
      "Sans titre";
    const cleanTitle =
      rawTitle.replace(/#[\w\u00C0-\u017F]+/g, "").replace(/\s{2,}/g, " ").trim() || "Sans titre";
    const durationText = formatDuration(getItemDuration(selectedItem));

    const likes = formatStat(selectedItem.stats?.likes);
    const comments = formatStat(selectedItem.stats?.comments);
    const shares = formatStat(selectedItem.stats?.shares);

    const bodyLines = [
      "────────────────────",
      isAudioFile ? "🎧 TIKTOK AUDIO 🎧" : "🎵 TIKTOK SON (MP4) 🎵",
      "────────────────────",
      "",
      `🎶 Titre : ${cleanTitle}`,
      `👤 Créateur : @${safeString(selectedItem.author || selectedItem.music?.author) || "inconnu"}`,
    ];

    if (durationText) {
      bodyLines.push(`⏱️ Durée : ${durationText}`);
    }

    bodyLines.push(
      `📦 Format : ${isAudioFile ? path.extname(filePath).slice(1).toUpperCase() : "MP4 (repli)"}`,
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
    console.error("Sing error:", err);
    return await message.reply("🛑 Impossible de récupérer l'audio pour l'instant.");
  } finally {
    removeFileSafe(filePath);
    if (lockKey !== ":") {
      activeLocks.delete(lockKey);
    }
  }
}

module.exports = {
  config: {
    name: "sing",
    aliases: ["audio", "song"],
    version: "1.0",
    author: "国︱PEDRI ぐ條",
    role: 0,
    shortDescription: "Cherche et envoie une musique au format audio depuis TikTok",
    longDescription: "Extrait l'URL audio si disponible sur l'API TikTok, avec repli sur le fichier média si nécessaire",
    category: "media",
  },

  onStart: async function ({ message, args, event }) {
    return handleSing({ message, args, event });
  },

  onChat: async function ({ message, event }) {
    const rawBody = safeString(event?.body);
    if (!rawBody) return;

    const match = rawBody.match(/^(?:sing|audio|song)\s+([\s\S]+)$/i);
    if (!match) return;

    const args = safeString(match[1]).split(/\s+/);
    return handleSing({ message, args, event });
  },
};
      
