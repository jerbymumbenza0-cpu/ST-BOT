const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

const PER_QUERY_LIMIT = 10;
const MAX_AUDIO_BYTES = 60 * 1024 * 1024; // 60 Mo
const MIN_VALID_BYTES = 15 * 1024; // 15 Ko minimum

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

function getQueryTokens(rawQuery) {
  return normalizeQuery(rawQuery)
    .split(/[^a-z0-9\u00C0-\u017F]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function normalizeApiItems(payload) {
  const raw = payload?.data ?? payload;
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    for (const key of ["videos", "aweme_list", "items", "list", "results", "data"]) {
      if (Array.isArray(raw[key])) return raw[key];
    }
    if (raw.music || raw.music_info || raw.audio_url || raw.music_url || raw.play || raw.video) {
      return [raw];
    }
  }
  return [];
}

function looksLikeAudioUrl(urlStr) {
  if (!/^https?:\/\//i.test(urlStr)) return false;
  if (/\.(mp3|m4a|aac|ogg|opus|wav|flac)(\?|$)/i.test(urlStr)) return true;
  if (/(music|audio|sound|song|stream|play)/i.test(urlStr)) return true;
  return false;
}

function findUrlDeep(obj, predicate, depth = 0) {
  if (!obj || depth > 5) return "";
  if (typeof obj === "string") {
    const cleaned = obj.replace(/^\[|\]$/g, "").trim();
    return predicate(cleaned) ? cleaned : "";
  }
  if (Array.isArray(obj)) {
    for (const entry of obj) {
      const found = findUrlDeep(entry, predicate, depth + 1);
      if (found) return found;
    }
    return "";
  }
  if (typeof obj === "object") {
    const priorityKeys = [
      "audio_url",
      "music_url",
      "sound_url",
      "play_url",
      "playUrl",
      "music",
      "music_info",
      "play",
      "url",
      "url_list",
    ];
    for (const key of priorityKeys) {
      if (key in obj) {
        const found = findUrlDeep(obj[key], predicate, depth + 1);
        if (found) return found;
      }
    }
    for (const val of Object.values(obj)) {
      const found = findUrlDeep(val, predicate, depth + 1);
      if (found) return found;
    }
  }
  return "";
}

function extractAudioUrl(item) {
  if (!item || typeof item !== "object") return "";
  if (item._audioUrl && /^https?:\/\//i.test(safeString(item._audioUrl))) {
    return safeString(item._audioUrl);
  }

  const directCandidates = [
    item.audio_url,
    item.music_url,
    item.sound_url,
    item.music?.play_url,
    item.music?.playUrl,
    item.music?.url,
    item.music?.play,
    item.music?.play_url?.url,
    Array.isArray(item.music?.play_url?.url_list) ? item.music.play_url.url_list[0] : "",
    Array.isArray(item.music?.playUrl?.url_list) ? item.music.playUrl.url_list[0] : "",
    item.music_info?.play_url,
    item.music_info?.playUrl,
    item.music_info?.url,
    item.music_info?.play,
    item.play,
  ];

  for (const val of directCandidates) {
    const cleaned = safeString(val).replace(/^\[|\]$/g, "");
    if (cleaned && /^https?:\/\//i.test(cleaned)) {
      return cleaned;
    }
  }

  return findUrlDeep(item, looksLikeAudioUrl);
}

function normalizeTrackEntry(item, sourceLabel) {
  const audioUrl = extractAudioUrl(item);
  const title =
    safeString(
      item?.music_title ||
        item?.music?.title ||
        item?.music_info?.title ||
        item?.title ||
        item?.desc
    ) || "Sans titre";

  const author =
    safeString(
      item?.author?.unique_id ||
        item?.author?.nickname ||
        (typeof item?.author === "string" ? item.author : "") ||
        item?.music?.author ||
        item?.music_info?.author
    ) || "inconnu";

  const duration = Number(
    item?.duration ||
      item?.music_duration ||
      item?.audio_duration ||
      item?.music?.duration ||
      item?.music_info?.duration ||
      0
  );

  return {
    ...item,
    _sourceLabel: sourceLabel,
    _audioUrl: audioUrl,
    _title: title,
    _author: author,
    _duration: Number.isFinite(duration) ? duration : 0,
    _likes: Number(item?.stats?.likes ?? item?.digg_count ?? 0),
    _comments: Number(item?.stats?.comments ?? item?.comment_count ?? 0),
    _shares: Number(item?.stats?.shares ?? item?.share_count ?? 0),
  };
}

const AUDIO_SOURCES = [
  {
    name: "TikTok API",
    fetchItems: async (query) => {
      const apiUrl = `https://azadx69x-all-apis-top.vercel.app/api/tiktok?query=${encodeURIComponent(query)}`;
      const { data } = await axios.get(apiUrl, {
        timeout: 25000,
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      return normalizeApiItems(data).map((item) => normalizeTrackEntry(item, "TikTok"));
    },
  },
  {
    name: "TikTok Search API",
    fetchItems: async (query) => {
      const apiUrl = `https://azadx69x-all-apis-top.vercel.app/api/tiktok/search?query=${encodeURIComponent(query)}`;
      const { data } = await axios.get(apiUrl, {
        timeout: 25000,
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      return normalizeApiItems(data).map((item) => normalizeTrackEntry(item, "TikTok Search"));
    },
  },
  {
    name: "TikWM Secours",
    fetchItems: async (query) => {
      const apiUrl = `https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(query)}&count=15`;
      const { data } = await axios.get(apiUrl, {
        timeout: 25000,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Accept: "application/json, text/plain, */*",
        },
      });
      const list = Array.isArray(data?.data?.videos) ? data.data.videos : normalizeApiItems(data);
      return list.map((item) => normalizeTrackEntry(item, "Secours"));
    },
  },
];

function getItemTextBlob(item) {
  return [
    item?._title,
    item?._author,
    item?.title,
    item?.desc,
    item?.music_title,
    item?.music?.title,
    item?.music?.author,
  ]
    .map(safeString)
    .join(" ")
    .toLowerCase();
}

function scoreCandidateMatch(item, queryTokens) {
  if (!queryTokens.length) return 0;
  const blob = getItemTextBlob(item);
  let score = 0;
  for (const token of queryTokens) {
    if (blob.includes(token)) {
      score += 10;
    }
  }
  return score;
}

function getMediaKey(item) {
  const audioUrl = extractAudioUrl(item);
  if (audioUrl) return audioUrl.toLowerCase();
  return `${safeString(item?._title)}__${safeString(item?._author)}`.toLowerCase();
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
  return Number(item?._duration || item?.duration || 0);
}

function pickBestAudioCandidates(queryKey, rawQuery, items) {
  const withAudio = items.filter((item) => Boolean(extractAudioUrl(item)));
  const baseList = withAudio.length > 0 ? withAudio : items;

  const queryTokens = getQueryTokens(rawQuery);
  const scored = baseList.map((item) => ({
    item,
    score: scoreCandidateMatch(item, queryTokens),
  }));

  const matching = scored.filter((entry) => entry.score > 0);
  const pool = matching.length > 0 ? matching : scored;

  const history = getQueryHistory(queryKey);
  const unseen = pool.filter((entry) => !history.has(getMediaKey(entry.item)));
  const candidates = unseen.length > 0 ? unseen : pool;

  return [...candidates]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return getItemDuration(b.item) - getItemDuration(a.item);
    })
    .map((entry) => entry.item);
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

function resolveAudioExtension(url, contentType) {
  const lowerUrl = safeString(url).toLowerCase();
  const lowerType = safeString(contentType).toLowerCase();

  if (lowerType.includes("text/html") || lowerType.includes("application/json")) {
    return null;
  }
  if (lowerType.includes("mpeg") || lowerType.includes("mp3") || lowerUrl.includes(".mp3")) {
    return ".mp3";
  }
  if (lowerType.includes("ogg") || lowerUrl.includes(".ogg")) {
    return ".ogg";
  }
  if (lowerType.includes("wav") || lowerUrl.includes(".wav")) {
    return ".wav";
  }
  if (lowerType.includes("aac") || lowerType.includes("m4a") || lowerUrl.includes(".m4a")) {
    return ".m4a";
  }
  return ".mp3";
}

async function probeAudioDurationSeconds(filePath) {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        filePath,
      ],
      { timeout: 15000 }
    );
    const sec = Number(safeString(stdout));
    return Number.isFinite(sec) ? sec : 0;
  } catch (_) {
    return -1;
  }
}

async function convertToCleanMp3(inputPath, outputMp3Path) {
  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        inputPath,
        "-vn",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-b:a",
        "128k",
        "-f",
        "mp3",
        outputMp3Path,
      ],
      { timeout: 60000 }
    );
    if (fs.existsSync(outputMp3Path) && fs.statSync(outputMp3Path).size >= MIN_VALID_BYTES) {
      return outputMp3Path;
    }
  } catch (_) {}
  return null;
}

async function downloadWithinLimit(mediaUrl, destPath, maxBytes) {
  const response = await axios({
    url: mediaUrl,
    method: "GET",
    responseType: "stream",
    timeout: 60000,
    maxRedirects: 5,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Referer: "https://www.tiktok.com/",
      Accept: "*/*",
    },
  });

  const contentType = safeString(response.headers?.["content-type"]);
  const ext = resolveAudioExtension(mediaUrl, contentType);
  if (!ext) {
    if (typeof response.data?.destroy === "function") {
      response.data.destroy();
    }
    return { ok: false, reason: `INVALID_TYPE(${contentType || "unknown"})` };
  }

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
      contentType,
      ext,
    };
  } catch (err) {
    removeFileSafe(destPath);
    if (err?.message === "MAX_BYTES_EXCEEDED") {
      return { ok: false, reason: "TOO_LARGE" };
    }
    throw err;
  }
}

async function tryDownloadCandidateFromList(candidates) {
  let lastErrorReason = "NO_AUDIO_URL";

  for (const candidate of candidates) {
    const audioUrl = extractAudioUrl(candidate);
    if (!audioUrl) continue;

    const baseTemp = path.join(
      __dirname,
      `pedri_sing_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    );
    const rawTempPath = `${baseTemp}.tmp`;
    const mp3TempPath = `${baseTemp}_clean.mp3`;

    let filePath = "";
    let convertedPath = "";

    try {
      const dl = await downloadWithinLimit(audioUrl, rawTempPath, MAX_AUDIO_BYTES);
      if (!dl.ok || fs.statSync(rawTempPath).size < MIN_VALID_BYTES) {
        lastErrorReason = dl.ok ? `TOO_SMALL(${fs.statSync(rawTempPath).size}B)` : dl.reason;
        removeFileSafe(rawTempPath);
        continue;
      }

      const finalAudioPath = `${baseTemp}${dl.ext}`;
      fs.renameSync(rawTempPath, finalAudioPath);
      filePath = finalAudioPath;

      let realDurationSec = 0;
      const maybeMp3 = await convertToCleanMp3(filePath, mp3TempPath);
      if (maybeMp3) {
        convertedPath = maybeMp3;
        const probed = await probeAudioDurationSeconds(convertedPath);
        realDurationSec = probed > 0 ? probed : getItemDuration(candidate);
      } else {
        const probedRaw = await probeAudioDurationSeconds(filePath);
        realDurationSec = probedRaw > 0 ? probedRaw : getItemDuration(candidate);
      }

      return {
        ok: true,
        selectedItem: candidate,
        filePath,
        convertedPath,
        sendPath: convertedPath || filePath,
        realDurationSec,
      };
    } catch (err) {
      lastErrorReason = err?.response?.status
        ? `HTTP_${err.response.status}`
        : err?.code || err?.message || "DOWNLOAD_ERROR";
      removeFileSafe(rawTempPath);
      removeFileSafe(convertedPath);
      removeFileSafe(filePath);
    }
  }

  return { ok: false, reason: lastErrorReason };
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
  let convertedPath = "";

  try {
    const rawQuery = Array.isArray(args) ? args.join(" ").trim() : "";
    if (!rawQuery) {
      return await message.reply("🎤 Ajoute un titre ou artiste ! Exemple : sing tiakola roro");
    }

    await message.reply(`🎧 Recherche audio pour « ${rawQuery} »...`);

    const queryKey = normalizeQuery(rawQuery);
    let win = null;
    let lastErrorReason = "NO_RESULTS";
    let anyResultsFound = false;

    for (const source of AUDIO_SOURCES) {
      let items = [];
      try {
        items = await source.fetchItems(rawQuery);
      } catch (err) {
        lastErrorReason = err?.response?.status
          ? `${source.name}:HTTP_${err.response.status}`
          : `${source.name}:${err?.code || err?.message || "API_ERROR"}`;
        continue;
      }

      if (!Array.isArray(items) || !items.length) {
        lastErrorReason = `${source.name}:EMPTY`;
        continue;
      }

      anyResultsFound = true;
      const ranked = pickBestAudioCandidates(queryKey, rawQuery, items.slice(0, 20));
      const attempt = await tryDownloadCandidateFromList(ranked);

      if (attempt.ok) {
        win = attempt;
        break;
      }

      lastErrorReason = `${source.name}:${attempt.reason}`;
    }

    if (!win) {
      if (!anyResultsFound) {
        return await message.reply("🌑 Aucun audio trouvé pour cette recherche.");
      }
      console.log("[SING DEBUG] Échec toutes sources:", lastErrorReason);
      return await message.reply(
        `📦 Aucun fichier audio valide trouvé (raison : ${lastErrorReason} • limite : ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} Mo).`
      );
    }

    filePath = win.filePath;
    convertedPath = win.convertedPath;
    const selectedItem = win.selectedItem;
    const sendPath = win.sendPath;

    rememberForQuery(queryKey, getMediaKey(selectedItem));

    const rawTitle = safeString(selectedItem._title) || "Sans titre";
    const cleanTitle =
      rawTitle.replace(/#[\w\u00C0-\u017F]+/g, "").replace(/\s{2,}/g, " ").trim() || "Sans titre";
    const durationText = formatDuration(win.realDurationSec || getItemDuration(selectedItem));

    const likes = formatStat(selectedItem._likes);
    const comments = formatStat(selectedItem._comments);
    const shares = formatStat(selectedItem._shares);
    const creator = safeString(selectedItem._author) || "inconnu";

    const bodyLines = [
      "────────────────────",
      `🎧 ${safeString(selectedItem._sourceLabel).toUpperCase() || "AUDIO"} 🎧`,
      "────────────────────",
      "",
      `🎶 Titre : ${cleanTitle}`,
      `👤 Créateur : @${creator}`,
    ];

    if (durationText) {
      bodyLines.push(`⏱️ Durée : ${durationText}`);
    }

    bodyLines.push(
      `📦 Format : ${path.extname(sendPath).slice(1).toUpperCase()}`,
      "",
      `♡ ${likes}   •   💬 ${comments}   •   ⇄ ${shares}`,
      "────────────────────",
      "⚡ Powered by PEDRI",
      "────────────────────"
    );

    const readStream = fs.createReadStream(sendPath);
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
    removeFileSafe(convertedPath);
    removeFileSafe(filePath);
    if (lockKey !== ":") {
      activeLocks.delete(lockKey);
    }
  }
}

module.exports = {
  config: {
    name: "sing",
    aliases: ["audio"],
    version: "1.7",
    author: "国︱PEDRI ぐ條",
    role: 0,
    shortDescription: "Cherche et envoie uniquement un fichier audio avec API de secours",
    longDescription: "Extrait et envoie l'URL audio depuis l'API TikTok avec bascule automatique sur des APIs de secours",
    category: "media",
  },

  onStart: async function ({ message, args, event }) {
    return handleSing({ message, args, event });
  },
};
                                
