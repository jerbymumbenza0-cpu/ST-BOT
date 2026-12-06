const axios = require("axios");
const yts = require("yt-search");
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // ~25 Mo max pour Messenger
const processedEvents = new Set();

function safeStr(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function unsendSafe(message, messageID) {
  if (!messageID || typeof message?.unsend !== "function") return;
  try {
    message.unsend(messageID);
  } catch (_) {}
}

function removeFileSafe(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (_) {}
}

function resolveStClient() {
  const utils = global?.utils || {};
  const candidates = [
    utils.STBotApis,
    utils.stbotapis,
    utils.STBotAPI,
    utils.stBotApis
  ];

  for (const Ctor of candidates) {
    if (typeof Ctor === "function") {
      try {
        const instance = new Ctor();
        if (instance && instance.baseURL) {
          return safeStr(instance.baseURL).replace(/\/+$/, "");
        }
      } catch (_) {}
    } else if (Ctor && typeof Ctor === "object" && Ctor.baseURL) {
      return safeStr(Ctor.baseURL).replace(/\/+$/, "");
    }
  }

  for (const modName of ["stbotapis", "st-bot-apis"]) {
    try {
      const loaded = require(modName);
      const Ctor = typeof loaded === "function" ? loaded : loaded?.STBotApis;
      if (typeof Ctor === "function") {
        const instance = new Ctor();
        if (instance && instance.baseURL) {
          return safeStr(instance.baseURL).replace(/\/+$/, "");
        }
      }
    } catch (_) {}
  }

  return safeStr(process.env.STBOT_API_URL).replace(/\/+$/, "");
}

function buildAudioApiSources() {
  const sources = [];
  const primary = resolveStClient();

  const rawList = [
    {
      name: "STBotClient",
      baseURL: primary,
      endpoints: ["/st/ytmp3", "/st/ytaudio", "/st/ytviddl", "/ytmp3", "/ytaudio", "/ytviddl"]
    },
    {
      name: "STBotRender",
      baseURL: "https://stbotapis.onrender.com",
      endpoints: ["/st/ytmp3", "/st/ytaudio", "/st/ytviddl", "/ytmp3", "/ytaudio", "/ytviddl"]
    },
    {
      name: "CustomAudioApi1",
      baseURL: safeStr(process.env.YT_AUDIO_API_1 || process.env.YT_API_URL_1),
      endpoints: ["/ytmp3", "/ytaudio", "/api/ytmp3", "/api/audio", "/download"]
    },
    {
      name: "CustomAudioApi2",
      baseURL: safeStr(process.env.YT_AUDIO_API_2 || process.env.YT_API_URL_2),
      endpoints: ["/ytmp3", "/ytaudio", "/api/mp3", "/v1/audio", "/download"]
    }
  ];

  for (const src of rawList) {
    const cleanBase = safeStr(src.baseURL).replace(/\/+$/, "");
    if (!cleanBase) continue;
    const exists = sources.some((s) => s.baseURL === cleanBase);
    if (!exists) {
      sources.push({
        name: src.name,
        baseURL: cleanBase,
        endpoints: src.endpoints
      });
    }
  }

  return sources;
}

function isDuplicateEvent(event) {
  const safeEvent = event && typeof event === "object" ? event : {};
  const msgId = safeStr(safeEvent.messageID || safeEvent.messageId);
  const fallbackKey = `${safeStr(safeEvent.threadID)}:${safeStr(safeEvent.senderID)}:${safeStr(safeEvent.body)}:${safeStr(safeEvent.timestamp || "")}`;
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

function pickAudioFormat(formats = []) {
  if (!Array.isArray(formats) || formats.length === 0) return null;

  const candidates = formats.filter((f) => {
    if (!safeStr(f?.url)) return false;
    const ext = safeStr(f?.ext).toLowerCase();
    const type = safeStr(f?.type).toLowerCase();
    const mime = safeStr(f?.mimeType).toLowerCase();
    const isVideoOnly =
      (type === "video" || mime.startsWith("video/")) && !f?.hasAudio;

    if (isVideoOnly) return false;
    return (
      type === "audio" ||
      mime.startsWith("audio/") ||
      ["mp3", "m4a", "aac", "opus", "ogg", "wav"].includes(ext) ||
      Boolean(f?.hasAudio)
    );
  });

  if (!candidates.length) return null;

  return (
    candidates.find((f) => safeStr(f?.ext).toLowerCase() === "mp3") ||
    candidates.find((f) => safeStr(f?.ext).toLowerCase() === "m4a") ||
    candidates.find((f) => safeStr(f?.type).toLowerCase() === "audio") ||
    candidates[0]
  );
}

function extractAudioUrl(data) {
  if (!data) return "";
  if (typeof data === "string") {
    return /^https?:\/\//i.test(data.trim()) ? data.trim() : "";
  }

  return safeStr(
    data?.audio ||
      data?.mp3 ||
      data?.m4a ||
      data?.audioUrl ||
      data?.downloadUrl ||
      data?.url ||
      data?.link ||
      data?.result?.audio ||
      data?.result?.mp3 ||
      data?.result?.audioUrl ||
      data?.result?.downloadUrl ||
      data?.result?.url ||
      data?.data?.audio ||
      data?.data?.mp3 ||
      data?.data?.audioUrl ||
      data?.data?.downloadUrl ||
      data?.data?.url
  );
}

function formatSongCaption(video, extraLine = "") {
  const title = safeStr(video?.title) || "Sans titre";
  const artist = safeStr(video?.author?.name) || "Inconnu";
  const duration = safeStr(video?.timestamp) || "N/A";

  const lines = [
    `🎤 **${title}**`,
    `👤 ${artist}`,
    `⏱ ${duration}`
  ];

  if (extraLine) {
    lines.push(extraLine);
  }

  return lines.join("\n");
}

function makeCacheFilePath(ext = "mp3") {
  const cleanExt = safeStr(ext).replace(/[^a-z0-9]/gi, "").toLowerCase() || "mp3";
  const filePath = path.join(
    __dirname,
    "cache",
    `sing_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${cleanExt}`
  );
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  return filePath;
}

async function downloadAudioBufferToCache(downloadUrl, ext = "mp3") {
  const res = await axios.get(downloadUrl, {
    responseType: "arraybuffer",
    timeout: 60000,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    }
  });

  const buffer = Buffer.from(res.data);
  if (!buffer.length) {
    throw new Error("Fichier audio téléchargé vide");
  }

  if (buffer.length > MAX_AUDIO_BYTES) {
    throw new Error("Fichier audio trop lourd (> 25 Mo)");
  }

  const filePath = makeCacheFilePath(ext);
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

async function tryAudioApiSource(source, videoUrl) {
  for (const ep of source.endpoints) {
    const endpoint = `${source.baseURL}${ep}`;
    try {
      let resp;
      try {
        resp = await axios.post(
          endpoint,
          { url: videoUrl, link: videoUrl, type: "audio" },
          { timeout: 25000, headers: { "Content-Type": "application/json" } }
        );
      } catch (postErr) {
        const status = postErr?.response?.status;
        if (status === 404 || status === 405) {
          resp = await axios.get(endpoint, {
            params: { url: videoUrl, link: videoUrl, type: "audio" },
            timeout: 25000
          });
        } else {
          throw postErr;
        }
      }

      const payload = resp?.data;
      if (!payload) continue;

      const formats =
        (Array.isArray(payload?.formats) && payload.formats) ||
        (Array.isArray(payload?.result?.formats) && payload.result.formats) ||
        (Array.isArray(payload?.data?.formats) && payload.data.formats) ||
        [];

      const selected = pickAudioFormat(formats);
      let downloadUrl = selected?.url ? safeStr(selected.url) : extractAudioUrl(payload);

      if (selected?.url) {
        try {
          const step2 = await axios.post(
            endpoint,
            { url: videoUrl, type: "audio", formatUrl: selected.url },
            { timeout: 25000, headers: { "Content-Type": "application/json" } }
          );
          downloadUrl = extractAudioUrl(step2?.data) || downloadUrl;
        } catch (_) {
          downloadUrl = safeStr(selected.url);
        }
      }

      if (downloadUrl) {
        const rawExt = safeStr(selected?.ext).toLowerCase();
        const ext = ["mp3", "m4a", "aac", "opus", "ogg"].includes(rawExt)
          ? rawExt
          : "mp3";
        const filePath = await downloadAudioBufferToCache(downloadUrl, ext);
        return { filePath, sourceName: `${source.name}${ep}` };
      }
    } catch (_) {
      // Essaie l'endpoint suivant
    }
  }

  return null;
}

async function tryAudioYtdlPackage(videoUrl) {
  for (const pkgName of ["@distube/ytdl-core", "ytdl-core"]) {
    try {
      const ytdl = require(pkgName);
      if (typeof ytdl !== "function" && typeof ytdl?.getInfo !== "function") {
        continue;
      }

      const info = await ytdl.getInfo(videoUrl);
      const format =
        ytdl.chooseFormat(info.formats, {
          filter: "audioonly",
          quality: "highestaudio"
        }) ||
        ytdl.chooseFormat(info.formats, {
          filter: (f) => Boolean(f.hasAudio) && !f.hasVideo
        });

      if (!format?.url) continue;

      const ext = safeStr(format.container).toLowerCase() === "mp4" ? "m4a" : "mp3";
      const filePath = await downloadAudioBufferToCache(format.url, ext);
      return { filePath, sourceName: pkgName };
    } catch (_) {
      // Essaie le package suivant
    }
  }

  return null;
}

function tryAudioYtDlpCli(videoUrl) {
  return new Promise((resolve) => {
    const filePath = makeCacheFilePath("mp3");
    const args = [
      "--no-playlist",
      "--no-warnings",
      "-f",
      "bestaudio[ext=m4a]/bestaudio/best[acodec!=none]",
      "-o",
      filePath,
      videoUrl
    ];

    execFile("yt-dlp", args, { timeout: 60000 }, (err) => {
      if (err || !fs.existsSync(filePath)) {
        removeFileSafe(filePath);
        return resolve(null);
      }

      try {
        const stats = fs.statSync(filePath);
        if (!stats.size || stats.size > MAX_AUDIO_BYTES) {
          removeFileSafe(filePath);
          return resolve(null);
        }
        return resolve({ filePath, sourceName: "yt-dlp-audio" });
      } catch (_) {
        removeFileSafe(filePath);
        return resolve(null);
      }
    });
  });
}

async function downloadAudioFromSources(video) {
  const videoUrl = safeStr(
    video?.url || (video?.videoId ? `https://www.youtube.com/watch?v=${video.videoId}` : "")
  );
  if (!videoUrl) {
    throw new Error("URL YouTube introuvable");
  }

  const sources = buildAudioApiSources();
  for (const src of sources) {
    const res = await tryAudioApiSource(src, videoUrl);
    if (res?.filePath) return res;
  }

  const ytdlRes = await tryAudioYtdlPackage(videoUrl);
  if (ytdlRes?.filePath) return ytdlRes;

  const cliRes = await tryAudioYtDlpCli(videoUrl);
  if (cliRes?.filePath) return cliRes;

  throw new Error(
    "Aucune source audio disponible ou fichier trop lourd (> 25 Mo)."
  );
}

async function sendAudioAttachment({ message, video, filePath, extraLine = "" }) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error("Fichier audio introuvable avant l'envoi");
  }

  const stats = fs.statSync(filePath);
  if (!stats.size || stats.size <= 0) {
    throw new Error("Fichier audio vide avant l'envoi");
  }

  const stream = fs.createReadStream(filePath);
  try {
    await message.reply({
      body: formatSongCaption(video, extraLine),
      attachment: stream
    });
  } finally {
    if (typeof stream.destroy === "function") {
      stream.destroy();
    }
  }
}

async function runSing({ message, args, event }) {
  const safeEvent = event && typeof event === "object" ? event : {};
  if (isDuplicateEvent(safeEvent)) return;

  const safeArgs = Array.isArray(args) ? [...args] : [];
  let showList = false;

  if (safeStr(safeArgs[0]).toLowerCase() === "-s") {
    showList = true;
    safeArgs.shift();
  }

  const query =
    safeStr(safeArgs.join(" ")) || safeStr(safeEvent.messageReply?.body);
  if (!query) {
    return message.reply(
      "🎤 **Utilisation de `sing`**\n" +
        "━━━━━━━━━━━━━━\n" +
        "• `sing <titre ou artiste>` : télécharge et envoie uniquement l'audio\n" +
        "• `sing -s <titre>` : affiche une liste de choix (1 à 6)\n" +
        "• Réponds à un message avec `sing` pour chercher son titre"
    );
  }

  const processing = await message.reply(`🌐 Recherche de la chanson (${query})...`);

  try {
    const search = await yts(query);
    const videos = Array.isArray(search?.videos) ? search.videos : [];

    unsendSafe(message, processing?.messageID);

    if (!videos.length) {
      return message.reply(`❌ Aucune chanson trouvée pour « ${query} ».`);
    }

    if (!showList) {
      const video = videos[0];
      const dlMsg = await message.reply(`⬇️ Téléchargement de l'audio : ${video.title}`);

      let filePath = "";
      try {
        const downloaded = await downloadAudioFromSources(video);
        filePath = downloaded.filePath;
        unsendSafe(message, dlMsg?.messageID);
        await sendAudioAttachment({ message, video, filePath });
      } catch (dlErr) {
        unsendSafe(message, dlMsg?.messageID);
        throw dlErr;
      } finally {
        removeFileSafe(filePath);
      }
      return;
    }

    const top = videos.slice(0, 6);
    let listText = `🔍 Résultats audio pour « ${query} »\n\n`;
    top.forEach((v, idx) => {
      listText += `${idx + 1}. ${v.title}\n⏱ ${v.timestamp || "N/A"}\n\n`;
    });
    listText += "👉 Réponds à ce message avec un numéro (1 à 6).";

    return message.reply(listText, (err, info) => {
      if (err || !info?.messageID) return;
      global.GoatBot?.onReply?.set(info.messageID, {
        commandName: module.exports.config.name,
        author: safeEvent.senderID,
        videos: top
      });
    });
  } catch (err) {
    console.error("SING AUDIO ERROR:", err?.response?.data || err?.message || err);
    unsendSafe(message, processing?.messageID);
    return message.reply(
      `❌ Impossible de récupérer l'audio : ${err?.message || "erreur"}`
    );
  }
}

module.exports = {
  config: {
    name: "sing",
    aliases: ["chant", "audio"],
    version: "1.3.0",
    author: "国︱PEDRI ぐ條",
    countDown: 4,
    role: 0,
    noPrefix: true,
    description: {
      en: "Search and download a song audio from YouTube",
      fr: "Chercher et télécharger uniquement l'audio d'une chanson depuis YouTube"
    },
    category: "music",
    guide: {
      en: "{pn} <song name> | {pn} -s <song name>",
      fr: "{pn} <nom de chanson> | {pn} -s <nom de chanson>"
    }
  },

  onStart: async function ({ message, args, event, usersData }) {
    return runSing({ message, args, event, usersData });
  },

  ST: async function ({ message, args, event, usersData }) {
    return runSing({ message, args, event, usersData });
  },

  onChat: async function ({ message, event, usersData }) {
    const rawBody = safeStr(event?.body);
    if (!rawBody) return;

    const match = rawBody.match(/^[!/.#?]*sing(?:\s+([\s\S]+))?$/i);
    if (!match) return;

    const rest = safeStr(match[1] || "");
    const args = rest ? rest.split(/\s+/) : [];
    return runSing({ message, args, event, usersData });
  },

  onReply: async function ({ message, event, Reply, usersData }) {
    if (!Reply || String(event?.senderID) !== String(Reply.author)) {
      return message.reply("⚠️ Ce n'est pas ta demande.");
    }

    const choice = parseInt(safeStr(event?.body), 10);
    if (!Number.isInteger(choice) || choice < 1 || choice > Reply.videos.length) {
      return message.reply(
        `❌ Choisis un numéro entre 1 et ${Reply.videos.length}.`
      );
    }

    const video = Reply.videos[choice - 1];
    const userName =
      usersData && typeof usersData.getName === "function"
        ? await usersData.getName(event.senderID)
        : "Utilisateur";

    const dlMsg = await message.reply(`⬇️ Téléchargement de l'audio : ${video.title}`);
    let filePath = "";

    try {
      const downloaded = await downloadAudioFromSources(video);
      filePath = downloaded.filePath;
      unsendSafe(message, dlMsg?.messageID);

      await sendAudioAttachment({
        message,
        video,
        filePath,
        extraLine: `🎧 Demandé par : ${userName}`
      });
    } catch (err) {
      console.error("SING AUDIO ONREPLY ERROR:", err?.response?.data || err?.message || err);
      unsendSafe(message, dlMsg?.messageID);
      return message.reply("❌ Erreur lors du téléchargement de l'audio.");
    } finally {
      removeFileSafe(filePath);
    }
  }
};
      
