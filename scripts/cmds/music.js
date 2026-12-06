const axios = require("axios");
const yts = require("yt-search");
const fs = require("fs");
const path = require("path");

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

/**
 * Liste de sources ordonnées :
 * 1) STBotApis / variable d'env si disponible
 * 2) Endpoints / APIs de secours (tu peux ajouter ou remplacer des URLs ici)
 */
function buildVideoSources() {
  const sources = [];
  const primaryBase = resolveStClient();

  if (primaryBase) {
    sources.push({
      name: "STBotApis",
      baseURL: primaryBase,
      endpoints: ["/st/ytviddl", "/ytviddl", "/st/ytmp4", "/ytmp4"]
    });
  }

  const fallbackBases = [
    {
      name: "STRenderPrimary",
      baseURL: "https://stbotapis.onrender.com",
      endpoints: ["/st/ytviddl", "/ytviddl", "/st/ytmp4"]
    },
    {
      name: "FallbackApi1",
      baseURL: safeStr(process.env.YT_VIDEO_API_1),
      endpoints: ["/ytviddl", "/ytmp4", "/api/ytmp4", "/download"]
    },
    {
      name: "FallbackApi2",
      baseURL: safeStr(process.env.YT_VIDEO_API_2),
      endpoints: ["/ytviddl", "/ytmp4", "/api/video", "/v1/video"]
    }
  ];

  for (const src of fallbackBases) {
    const cleanUrl = safeStr(src.baseURL).replace(/\/+$/, "");
    if (!cleanUrl) continue;
    const alreadyAdded = sources.some((s) => s.baseURL === cleanUrl);
    if (!alreadyAdded) {
      sources.push({
        name: src.name,
        baseURL: cleanUrl,
        endpoints: src.endpoints
      });
    }
  }

  return sources;
}

function pickVideoFormat(formats = []) {
  if (!Array.isArray(formats) || formats.length === 0) return null;

  const usable = formats.filter((f) => {
    const url = safeStr(f?.url);
    if (!url) return false;
    const ext = safeStr(f?.ext).toLowerCase();
    const mime = safeStr(f?.mimeType || f?.type).toLowerCase();
    return (
      ext === "mp4" ||
      ext === "webm" ||
      mime.includes("video") ||
      Boolean(f?.hasVideo)
    );
  });

  if (!usable.length) return null;

  const mp4WithAudio = usable.find(
    (f) =>
      safeStr(f?.ext).toLowerCase() === "mp4" &&
      (f?.hasAudio === true ||
        f?.audio === true ||
        /mp4a|aac|audio/i.test(safeStr(f?.mimeType)))
  );
  if (mp4WithAudio) return mp4WithAudio;

  const anyMp4 = usable.find((f) => safeStr(f?.ext).toLowerCase() === "mp4");
  if (anyMp4) return anyMp4;

  return usable[0];
}

function extractVideoUrlFromPayload(data) {
  if (!data) return "";
  if (typeof data === "string") {
    return /^https?:\/\//i.test(data.trim()) ? data.trim() : "";
  }

  const direct = safeStr(
    data?.downloadUrl ||
      data?.video ||
      data?.mp4 ||
      data?.videoUrl ||
      data?.url ||
      data?.result?.downloadUrl ||
      data?.result?.video ||
      data?.result?.mp4 ||
      data?.result?.url ||
      data?.data?.downloadUrl ||
      data?.data?.video ||
      data?.data?.mp4 ||
      data?.data?.url
  );
  if (direct) return direct;

  const formats =
    (Array.isArray(data?.formats) && data.formats) ||
    (Array.isArray(data?.result?.formats) && data.result.formats) ||
    (Array.isArray(data?.data?.formats) && data.data.formats) ||
    [];

  const selected = pickVideoFormat(formats);
  return safeStr(selected?.url);
}

async function fetchFromSingleSource(source, video) {
  const videoUrl = safeStr(video?.url || `https://www.youtube.com/watch?v=${video?.videoId}`);
  if (!videoUrl) return null;

  for (const ep of source.endpoints) {
    const endpointUrl = `${source.baseURL}${ep}`;
    try {
      let res;
      try {
        res = await axios.post(
          endpointUrl,
          { url: videoUrl, link: videoUrl, type: "video" },
          { timeout: 30000, headers: { "Content-Type": "application/json" } }
        );
      } catch (postErr) {
        const status = postErr?.response?.status;
        if (status === 404 || status === 405) {
          res = await axios.get(endpointUrl, {
            params: { url: videoUrl, link: videoUrl, type: "video" },
            timeout: 30000
          });
        } else {
          throw postErr;
        }
      }

      const payload = res?.data;
      if (!payload) continue;

      let downloadUrl = extractVideoUrlFromPayload(payload);
      const formats = Array.isArray(payload?.formats) ? payload.formats : [];
      const selected = pickVideoFormat(formats);

      if (selected?.url) {
        try {
          const step2 = await axios.post(
            endpointUrl,
            {
              url: videoUrl,
              type: "video",
              formatUrl: selected.url,
              quality: selected.quality || selected.resolution || undefined
            },
            { timeout: 30000, headers: { "Content-Type": "application/json" } }
          );
          downloadUrl = extractVideoUrlFromPayload(step2?.data) || downloadUrl || safeStr(selected.url);
        } catch (_) {
          downloadUrl = downloadUrl || safeStr(selected.url);
        }
      }

      if (downloadUrl) {
        const ext =
          safeStr(selected?.ext).toLowerCase() === "webm" ? "webm" : "mp4";
        return {
          sourceName: source.name,
          downloadUrl,
          ext
        };
      }
    } catch (_) {
      // Passe à l'endpoint suivant de la même source
    }
  }

  return null;
}

async function downloadBufferFromUrl(downloadUrl) {
  const response = await axios.get(downloadUrl, {
    responseType: "arraybuffer",
    timeout: 90000,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    }
  });

  const buffer = Buffer.from(response.data);
  if (!buffer || buffer.length < 1024) {
    throw new Error("Fichier vidéo vide ou trop petit");
  }
  return buffer;
}

async function downloadVideoFromMultipleSources(video) {
  const sources = buildVideoSources();
  const errors = [];

  for (const source of sources) {
    try {
      const candidate = await fetchFromSingleSource(source, video);
      if (!candidate?.downloadUrl) {
        errors.push(`${source.name}: aucun lien vidéo`);
        continue;
      }

      const buffer = await downloadBufferFromUrl(candidate.downloadUrl);
      const filePath = path.join(
        __dirname,
        "cache",
        `video_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${candidate.ext || "mp4"}`
      );

      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, buffer);

      return {
        filePath,
        sourceName: candidate.sourceName
      };
    } catch (err) {
      errors.push(`${source.name}: ${err?.message || "échec"}`);
    }
  }

  throw new Error(
    `Toutes les sources ont échoué (${errors.slice(0, 3).join(" | ")})`
  );
}

async function sendVideoAttachment({ message, video, filePath, extraLines = "" }) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error("Fichier vidéo introuvable avant l'envoi");
  }

  const stats = fs.statSync(filePath);
  if (!stats.size || stats.size <= 0) {
    throw new Error("Fichier vidéo vide avant l'envoi");
  }

  const stream = fs.createReadStream(filePath);
  try {
    const sent = await message.reply({
      body:
        `🎬 **${video.title}**\n` +
        `👤 ${video.author?.name || "Inconnu"}\n` +
        `⏱ ${video.timestamp || "N/A"}` +
        (extraLines ? `\n${extraLines}` : ""),
      attachment: stream
    });
    return sent;
  } finally {
    if (typeof stream.destroy === "function") {
      stream.destroy();
    }
  }
}

async function executeMusicVideoCommand({ message, args, event }) {
  const safeArgs = Array.isArray(args) ? [...args] : [];
  if (!safeArgs.length) {
    return message.reply(
      "🎬 Entre le nom d'une chanson ou vidéo !\nExemple : `music Believer` ou `music -s Believer`"
    );
  }

  let showList = false;
  if (safeStr(safeArgs[0]).toLowerCase() === "-s") {
    showList = true;
    safeArgs.shift();
  }

  const query = safeStr(safeArgs.join(" "));
  if (!query) {
    return message.reply("❌ Entre le nom d'une chanson ou vidéo.");
  }

  // Message de recherche conservé
  const processing = await message.reply(`🌐 Recherche en cours (${query})...`);

  try {
    const search = await yts(query);
    const videos = Array.isArray(search?.videos) ? search.videos : [];

    unsendSafe(message, processing?.messageID);

    if (!videos.length) {
      return message.reply("❌ Aucun résultat trouvé.");
    }

    if (!showList) {
      const v = videos[0];
      const dlMsg = await message.reply(`⬇️ Téléchargement de la vidéo : ${v.title}`);

      let filePath = "";
      try {
        const downloaded = await downloadVideoFromMultipleSources(v);
        filePath = downloaded.filePath;
        unsendSafe(message, dlMsg?.messageID);
        await sendVideoAttachment({ message, video: v, filePath });
      } catch (dlErr) {
        unsendSafe(message, dlMsg?.messageID);
        throw dlErr;
      } finally {
        removeFileSafe(filePath);
      }
      return;
    }

    const top = videos.slice(0, 6);
    let msg = `🔍 Résultats vidéo pour « ${query} »\n\n`;
    top.forEach((v, i) => {
      msg += `${i + 1}. ${v.title}\n⏱ ${v.timestamp || "N/A"}\n\n`;
    });
    msg += "👉 Réponds à ce message avec un numéro (1 à 6).";

    return message.reply(msg, (err, info) => {
      if (err || !info?.messageID) return;
      global.GoatBot?.onReply?.set(info.messageID, {
        commandName: module.exports.config.name,
        author: event?.senderID,
        videos: top
      });
    });
  } catch (e) {
    console.error("MUSIC VIDEO ERROR:", e?.response?.data || e?.message || e);
    unsendSafe(message, processing?.messageID);
    return message.reply(
      "❌ Erreur : " + (e?.message || "Impossible de traiter la requête")
    );
  }
}

module.exports = {
  config: {
    name: "music",
    aliases: ["play", "song", "ytv"],
    version: "2.7.0",
    author: "ST | Sheikh Tamim",
    role: 0,
    category: "music"
  },

  onStart: async function ({ message, args, event, usersData }) {
    return executeMusicVideoCommand({ message, args, event, usersData });
  },

  ST: async function ({ message, args, event, usersData }) {
    return executeMusicVideoCommand({ message, args, event, usersData });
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

    const dlMsg = await message.reply(`⬇️ Téléchargement de la vidéo : ${video.title}`);
    let filePath = "";

    try {
      const downloaded = await downloadVideoFromMultipleSources(video);
      filePath = downloaded.filePath;
      unsendSafe(message, dlMsg?.messageID);

      await sendVideoAttachment({
        message,
        video,
        filePath,
        extraLines: `🙋 Demandé par : ${userName}`
      });
    } catch (err) {
      console.error("MUSIC VIDEO ONREPLY ERROR:", err?.response?.data || err?.message || err);
      unsendSafe(message, dlMsg?.messageID);
      return message.reply(
        "❌ Erreur lors du téléchargement ou de l'envoi de la vidéo."
      );
    } finally {
      removeFileSafe(filePath);
    }
  }
};
    
