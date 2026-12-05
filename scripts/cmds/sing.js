const axios = require("axios");
const yts = require("yt-search");
const fs = require("fs");
const path = require("path");

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // ~25 Mo max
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
          return { baseURL: safeStr(instance.baseURL).replace(/\/+$/, "") };
        }
      } catch (_) {}
    } else if (Ctor && typeof Ctor === "object" && Ctor.baseURL) {
      return { baseURL: safeStr(Ctor.baseURL).replace(/\/+$/, "") };
    }
  }

  for (const modName of ["stbotapis", "st-bot-apis"]) {
    try {
      const loaded = require(modName);
      const Ctor = typeof loaded === "function" ? loaded : loaded?.STBotApis;
      if (typeof Ctor === "function") {
        const instance = new Ctor();
        if (instance && instance.baseURL) {
          return { baseURL: safeStr(instance.baseURL).replace(/\/+$/, "") };
        }
      }
    } catch (_) {}
  }

  const fallbackBase =
    safeStr(process.env.STBOT_API_URL) || "https://stbotapis.onrender.com";
  return { baseURL: fallbackBase.replace(/\/+$/, "") };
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

  return (
    formats.find((f) => safeStr(f?.ext).toUpperCase() === "MP3" && f?.url) ||
    formats.find((f) => safeStr(f?.ext).toUpperCase() === "M4A" && f?.url) ||
    formats.find(
      (f) =>
        (safeStr(f?.type).toLowerCase() === "audio" ||
          Boolean(f?.hasAudio) ||
          /audio|mp3|m4a|opus|webm/i.test(safeStr(f?.mimeType || f?.ext))) &&
        f?.url
    ) ||
    null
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

async function downloadAudioToCache({ stapi, video }) {
  if (!stapi || !stapi.baseURL) {
    throw new Error("URL de l'API de téléchargement indisponible");
  }

  const step1 = await axios.post(
    `${stapi.baseURL}/st/ytviddl`,
    { url: video.url },
    { timeout: 25000, headers: { "Content-Type": "application/json" } }
  );

  const formats = Array.isArray(step1?.data?.formats) ? step1.data.formats : [];
  const selected = pickAudioFormat(formats);

  let downloadUrl = safeStr(step1?.data?.downloadUrl || step1?.data?.url);

  if (selected?.url) {
    const step2 = await axios.post(
      `${stapi.baseURL}/st/ytviddl`,
      { url: video.url, formatUrl: selected.url },
      { timeout: 25000, headers: { "Content-Type": "application/json" } }
    );
    downloadUrl =
      safeStr(step2?.data?.downloadUrl || step2?.data?.url) || downloadUrl;
  }

  if (!downloadUrl) {
    throw new Error("Lien audio introuvable");
  }

  const audioRes = await axios.get(downloadUrl, {
    responseType: "arraybuffer",
    timeout: 45000,
    headers: { "User-Agent": "Mozilla/5.0" }
  });

  const buffer = Buffer.from(audioRes.data);
  if (!buffer.length) {
    throw new Error("Fichier audio vide");
  }

  if (buffer.length > MAX_AUDIO_BYTES) {
    throw new Error("Fichier audio trop lourd (> 25 Mo)");
  }

  const ext = safeStr(selected?.ext).toLowerCase() === "m4a" ? "m4a" : "mp3";
  const filePath = path.join(
    __dirname,
    "cache",
    `sing_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`
  );

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

async function runSing({ message, args, event, usersData }) {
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
        "• `sing <titre ou artiste>` : télécharge directement la chanson\n" +
        "• `sing -s <titre>` : affiche une liste de choix (1 à 6)\n" +
        "• Réponds à un message avec `sing` pour chercher son titre"
    );
  }

  const stapi = resolveStClient();
  const processing = await message.reply(`🌐 Recherche de la chanson (${query})...`);

  try {
    const search = await yts(query);
    const videos = Array.isArray(search?.videos) ? search.videos : [];

    if (!videos.length) {
      unsendSafe(message, processing?.messageID);
      return message.reply(`❌ Aucune chanson trouvée pour « ${query} ».`);
    }

    if (!showList) {
      const video = videos[0];
      unsendSafe(message, processing?.messageID);
      const dlMsg = await message.reply(`⬇️ Téléchargement en cours : ${video.title}`);

      let filePath = "";
      try {
        filePath = await downloadAudioToCache({ stapi, video });
        unsendSafe(message, dlMsg?.messageID);

        const stream = fs.createReadStream(filePath);
        try {
          await message.reply({
            body: formatSongCaption(video),
            attachment: stream
          });
        } finally {
          if (typeof stream.destroy === "function") {
            stream.destroy();
          }
        }
      } finally {
        removeFileSafe(filePath);
      }
      return;
    }

    const top = videos.slice(0, 6);
    let listText = `🔍 Résultats pour « ${query} »\n\n`;
    top.forEach((v, idx) => {
      listText += `${idx + 1}. ${v.title}\n⏱ ${v.timestamp || "N/A"}\n\n`;
    });
    listText += "👉 Réponds à ce message avec un numéro (1 à 6).";

    unsendSafe(message, processing?.messageID);

    return message.reply(listText, (err, info) => {
      if (err || !info?.messageID) return;
      global.GoatBot?.onReply?.set(info.messageID, {
        commandName: module.exports.config.name,
        author: safeEvent.senderID,
        videos: top
      });
    });
  } catch (err) {
    console.error("SING ERROR:", err?.response?.data || err?.message || err);
    unsendSafe(message, processing?.messageID);
    return message.reply(
      `❌ Impossible de récupérer la chanson : ${err?.message || "erreur"}`
    );
  }
}

module.exports = {
  config: {
    name: "sing",
    aliases: ["chant", "audio"],
    version: "1.0.3",
    author: "国︱PEDRI ぐ條",
    countDown: 4,
    role: 0,
    noPrefix: true,
    description: {
      en: "Search and download a song audio from YouTube",
      fr: "Chercher et télécharger l'audio d'une chanson depuis YouTube"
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

    const stapi = resolveStClient();
    const video = Reply.videos[choice - 1];
    const userName =
      usersData && typeof usersData.getName === "function"
        ? await usersData.getName(event.senderID)
        : "Utilisateur";

    const dlMsg = await message.reply(`⬇️ Téléchargement en cours : ${video.title}`);
    let filePath = "";

    try {
      filePath = await downloadAudioToCache({ stapi, video });
      unsendSafe(message, dlMsg?.messageID);

      const stream = fs.createReadStream(filePath);
      try {
        await message.reply({
          body: formatSongCaption(video, `🎧 Demandé par : ${userName}`),
          attachment: stream
        });
      } finally {
        if (typeof stream.destroy === "function") {
          stream.destroy();
        }
      }
    } catch (err) {
      console.error("SING ONREPLY ERROR:", err?.response?.data || err?.message || err);
      unsendSafe(message, dlMsg?.messageID);
      return message.reply("❌ Erreur lors du téléchargement de la chanson.");
    } finally {
      removeFileSafe(filePath);
    }
  }
};
      
