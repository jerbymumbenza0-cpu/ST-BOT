const fs = require("fs-extra");
const ytSearch = require("yt-search");
const path = require("path");
const ytDlpExec = require("yt-dlp-exec");

const runYtDlp = typeof ytDlpExec === "function" ? ytDlpExec : ytDlpExec?.default;

module.exports = {
  config: {
    name: "music",
    aliases: ["sing", "audio", "song", "media", "play"],
    version: "2.2",
    author: "GoatBot Custom",
    countDown: 10,
    role: 0,
    shortDescription: {
      fr: "Envoyer une musique audio ou une vidéo MP4",
      en: "Send an audio song or MP4 video"
    },
    longDescription: {
      fr: "Recherche sur YouTube et envoie le résultat en audio ou en vidéo MP4 (avec -v).",
      en: "Search YouTube and send the result as audio or MP4 video (with -v)."
    },
    category: "media",
    guide: {
      fr: "{pn} <titre ou lien>\n{pn} -v <titre ou lien>",
      en: "{pn} <title or url>\n{pn} -v <title or url>"
    }
  },

  onStart: async function ({ api, event, args, message }) {
    const list = Array.isArray(args) ? [...args] : [];
    if (!list.length) {
      return message.reply(
        "⚠️ Indique un titre ou un lien YouTube.\n" +
        "• Audio : /music Fally Ipupa - Eloko Oyo\n" +
        "• Vidéo : /music -v Fally Ipupa - Eloko Oyo"
      );
    }

    let isVideo = false;
    const first = String(list[0]).toLowerCase();
    if (first === "-v" || first === "--video" || first === "video") {
      isVideo = true;
      list.shift();
    }

    const query = list.join(" ").trim();
    if (!query) {
      return message.reply("⚠️ Ajoute un titre ou un lien YouTube.");
    }

    if (typeof runYtDlp !== "function") {
      return message.reply("❌ `yt-dlp-exec` n'est pas utilisable. Vérifie `npm install yt-dlp-exec`.");
    }

    const ext = isVideo ? "mp4" : "m4a";
    const label = isVideo ? "vidéo (MP4)" : "audio";
    const waitMsg = await message.reply(`🔍 Recherche ${label} de "${query}"...`);

    const cacheDir = path.join(__dirname, "cache");
    await fs.ensureDir(cacheDir);
    const filePath = path.join(cacheDir, `${event.senderID}_${Date.now()}.${ext}`);

    const cleanup = () => {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (_) {}
    };

    try {
      let videoUrl = query;
      let videoTitle = isVideo ? "Vidéo" : "Audio";

      const isUrl = /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(query);

      if (!isUrl) {
        const res = await ytSearch(query);
        if (!res || !Array.isArray(res.videos) || !res.videos.length) {
          cleanup();
          return message.reply("❌ Aucun résultat trouvé sur YouTube.");
        }

        const track = res.videos[0];
        if (Number(track.seconds || 0) > 600) {
          cleanup();
          return message.reply("⚠️ Contenu trop long (plus de 10 minutes).");
        }

        videoUrl = track.url;
        videoTitle = track.title || videoTitle;
      }

      const dlOptions = isVideo
        ? {
            output: filePath,
            format: "best[ext=mp4][filesize<25M]/best[ext=mp4]/best",
            noPlaylist: true,
            noWarnings: true
          }
        : {
            output: filePath,
            format: "bestaudio[ext=m4a]/bestaudio/best",
            noPlaylist: true,
            noWarnings: true
          };

      await runYtDlp(videoUrl, dlOptions);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).size === 0) {
        cleanup();
        return message.reply("❌ Le fichier téléchargé est vide ou introuvable.");
      }

      const sizeMB = fs.statSync(filePath).size / (1024 * 1024);
      if (sizeMB > 24.5) {
        cleanup();
        return message.reply(
          `❌ Le fichier (${sizeMB.toFixed(1)} Mo) dépasse la limite de 25 Mo de Messenger.`
        );
      }

      await message.reply({
        body: `${isVideo ? "🎬" : "🎵"} ${videoTitle}`,
        attachment: fs.createReadStream(filePath)
      });

      if (waitMsg?.messageID) {
        api.unsendMessage(waitMsg.messageID).catch(() => {});
      }

      cleanup();
    } catch (error) {
      cleanup();
      console.error("Music cmd error:", error);
      const detail = error?.stderr?.trim() || error?.shortMessage || error?.message || String(error);
      return message.reply(`❌ Erreur : ${detail.slice(0, 500)}`);
    }
  }
};
    
