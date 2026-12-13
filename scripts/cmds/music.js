const fs = require("fs-extra");
const ytSearch = require("yt-search");
const path = require("path");

let ytdl = null;
try {
  const raw = require("@distube/ytdl-core");
  ytdl = typeof raw === "function" ? raw : raw?.default || null;
} catch (_) {
  ytdl = null;
}

let ytDlpExec = null;
try {
  const rawDlp = require("yt-dlp-exec");
  ytDlpExec = typeof rawDlp === "function" ? rawDlp : rawDlp?.default || null;
} catch (_) {
  ytDlpExec = null;
}

module.exports = {
  config: {
    name: "music",
    aliases: ["audio", "song", "media", "play"],
    version: "2.0",
    author: "GoatBot Custom",
    countDown: 10,
    role: 0,
    shortDescription: {
      fr: "Envoyer une musique audio ou une vidéo MP4",
      en: "Send an audio song or MP4 video"
    },
    longDescription: {
      fr: "Recherche sur YouTube et envoie en audio ou vidéo MP4 (avec -v / video).",
      en: "Search YouTube and send as audio or MP4 video (with -v / video)."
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

    const ext = isVideo ? "mp4" : "mp3";
    const label = isVideo ? "vidéo (MP4)" : "audio (MP3)";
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

      let downloaded = false;

      // Méthode 1 : yt-dlp-exec (le plus fiable sur Codespaces / serveurs)
      if (typeof ytDlpExec === "function") {
        try {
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

          await ytDlpExec(videoUrl, dlOptions);
          if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) {
            downloaded = true;
          }
        } catch (dlpErr) {
          console.warn("yt-dlp failed, trying ytdl fallback:", dlpErr.message);
        }
      }

      // Méthode 2 : repli sur @distube/ytdl-core uniquement s'il est bien une fonction
      if (!downloaded && typeof ytdl === "function") {
        const streamOpts = isVideo
          ? {
              filter: (f) => f.hasAudio && f.hasVideo && f.container === "mp4",
              quality: "highest"
            }
          : {
              filter: "audioonly",
              quality: "highestaudio"
            };

        const stream = ytdl(videoUrl, streamOpts);
        const writeStream = fs.createWriteStream(filePath);

        await new Promise((resolve, reject) => {
          let done = false;
          const onErr = (err) => {
            if (!done) {
              done = true;
              stream.destroy();
              writeStream.destroy();
              reject(err);
            }
          };
          stream.on("error", onErr);
          writeStream.on("error", onErr);
          writeStream.on("finish", () => {
            if (!done) {
              done = true;
              resolve();
            }
          });
          stream.pipe(writeStream);
        });

        if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) {
          downloaded = true;
        }
      }

      if (!downloaded) {
        cleanup();
        return message.reply(
          "❌ Échec du téléchargement (installe `yt-dlp-exec` avec `npm install yt-dlp-exec` ou vérifie les logs)."
        );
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
      return message.reply(`❌ Erreur : ${error?.message || String(error)}`);
    }
  }
};
    
