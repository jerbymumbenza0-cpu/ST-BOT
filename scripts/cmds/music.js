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

async function downloadAudioToCache({ stapi, video }) {
  if (!stapi || !stapi.baseURL) {
    throw new Error("STBotApis indisponible ou baseURL manquant");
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
    downloadUrl = safeStr(step2?.data?.downloadUrl || step2?.data?.url) || downloadUrl;
  }

  if (!downloadUrl) {
    throw new Error("Lien de téléchargement audio introuvable");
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

  const ext = safeStr(selected?.ext).toLowerCase() === "m4a" ? "m4a" : "mp3";
  const filePath = path.join(
    __dirname,
    "cache",
    `audio_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`
  );

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

async function executeMusicCommand({ message, args, event, usersData }) {
  const safeArgs = Array.isArray(args) ? [...args] : [];
  if (!safeArgs.length) {
    return message.reply("🎵 Entre le nom d'une chanson !\nExemple : `music Believer` ou `music -s Believer`");
  }

  let showList = false;
  if (safeStr(safeArgs[0]).toLowerCase() === "-s") {
    showList = true;
    safeArgs.shift();
  }

  const query = safeStr(safeArgs.join(" "));
  if (!query) {
    return message.reply("❌ Entre le nom d'une chanson.");
  }

  if (!global?.utils?.STBotApis) {
    return message.reply("❌ Le module `STBotApis` est introuvable dans `global.utils`.");
  }

  const processing = await message.reply(`🌐Recherche encours (${query})`);

  try {
    const search = await yts(query);
    const videos = Array.isArray(search?.videos) ? search.videos : [];

    if (!videos.length) {
      unsendSafe(message, processing?.messageID);
      return message.reply("❌ Aucun résultat trouvé.");
    }

    // Mode téléchargement direct du 1er résultat
    if (!showList) {
      const v = videos[0];
      unsendSafe(message, processing?.messageID);
      const dlMsg = await message.reply(`⬇️ Téléchargement en cours : ${v.title}`);

      let filePath = "";
      try {
        filePath = await downloadAudioToCache({
          stapi: new global.utils.STBotApis(),
          video: v
        });

        unsendSafe(message, dlMsg?.messageID);

        const stream = fs.createReadStream(filePath);
        try {
          await message.reply({
            body:
              `🎶 **${v.title}**\n` +
              `👤 ${v.author?.name || "Inconnu"}\n` +
              `⏱ ${v.timestamp || "N/A"}`,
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

    // Mode liste numérotée (-s)
    const top = videos.slice(0, 6);
    let msg = `🔍 Résultats pour « ${query} »\n\n`;
    top.forEach((v, i) => {
      msg += `${i + 1}. ${v.title}\n⏱ ${v.timestamp || "N/A"}\n\n`;
    });
    msg += "👉 Réponds à ce message avec un numéro (1 à 6).";

    unsendSafe(message, processing?.messageID);

    return message.reply(msg, (err, info) => {
      if (err || !info?.messageID) return;
      global.GoatBot?.onReply?.set(info.messageID, {
        commandName: module.exports.config.name,
        author: event?.senderID,
        videos: top
      });
    });
  } catch (e) {
    console.error("MUSIC ERROR:", e?.response?.data || e?.message || e);
    unsendSafe(message, processing?.messageID);
    return message.reply("❌ Erreur : " + (e?.message || "Impossible de traiter la requête"));
  }
}

module.exports = {
  config: {
    name: "music",
    aliases: ["play", "song"],
    version: "2.5.1",
    author: "ST | Sheikh Tamim",
    role: 0,
    category: "music"
  },

  onStart: async function ({ message, args, event, usersData }) {
    return executeMusicCommand({ message, args, event, usersData });
  },

  ST: async function ({ message, args, event, usersData }) {
    return executeMusicCommand({ message, args, event, usersData });
  },

  onReply: async function ({ message, event, Reply, usersData }) {
    if (!Reply || String(event?.senderID) !== String(Reply.author)) {
      return message.reply("⚠️ Ce n'est pas ta demande.");
    }

    const choice = parseInt(safeStr(event?.body), 10);
    if (!Number.isInteger(choice) || choice < 1 || choice > Reply.videos.length) {
      return message.reply(`❌ Choisis un numéro entre 1 et ${Reply.videos.length}.`);
    }

    if (!global?.utils?.STBotApis) {
      return message.reply("❌ Le module `STBotApis` est introuvable dans `global.utils`.");
    }

    const video = Reply.videos[choice - 1];
    const userName =
      usersData && typeof usersData.getName === "function"
        ? await usersData.getName(event.senderID)
        : "Utilisateur";

    const dlMsg = await message.reply(`⬇️ Téléchargement en cours : ${video.title}`);
    let filePath = "";

    try {
      filePath = await downloadAudioToCache({
        stapi: new global.utils.STBotApis(),
        video
      });

      unsendSafe(message, dlMsg?.messageID);

      const stream = fs.createReadStream(filePath);
      try {
        await message.reply({
          body:
            `🎶 **${video.title}**\n` +
            `👤 Demandé par : ${userName}`,
          attachment: stream
        });
      } finally {
        if (typeof stream.destroy === "function") {
          stream.destroy();
        }
      }
    } catch (err) {
      console.error("MUSIC ONREPLY ERROR:", err?.response?.data || err?.message || err);
      unsendSafe(message, dlMsg?.messageID);
      return message.reply("❌ Erreur lors du téléchargement audio.");
    } finally {
      removeFileSafe(filePath);
    }
  }
};
    
