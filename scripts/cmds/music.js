const fs = require("fs-extra");
const ytdl = require("@distube/ytdl-core");
const ytSearch = require("yt-search");
const path = require("path");

module.exports = {
  config: {
    name: "music",
    aliases: ["sing", "audio", "song", "media"],
    version: "1.2",
    author: "GoatBot Custom",
    countDown: 10,
    role: 0,
    shortDescription: {
      fr: "Envoyer une musique audio ou une vidéo MP4",
      en: "Send an audio song or MP4 video"
    },
    longDescription: {
      fr: "Recherche sur YouTube et envoie le résultat en audio (.mp3) ou en vidéo (.mp4) avec l'option -v / video.",
      en: "Search YouTube and send the result as audio (.mp3) or video (.mp4) using -v / video."
    },
    category: "media",
    guide: {
      fr: "{pn} <titre ou lien> -> envoie l'audio\n{pn} -v <titre ou lien> -> envoie la vidéo MP4",
      en: "{pn} <title or url> -> sends audio\n{pn} -v <title or url> -> sends MP4 video"
    }
  },

  onStart: async function ({ api, event, args, message }) {
    if (!args.length) {
      return message.reply(
        "⚠️ Indique un titre ou un lien YouTube.\n" +
        "• Audio : /music Fally Ipupa - Eloko Oyo\n" +
        "• Vidéo : /music -v Fally Ipupa - Eloko Oyo"
      );
    }

    let isVideo = false;
    const firstArg = args[0].toLowerCase();

    if (firstArg === "-v" || firstArg === "--video" || firstArg === "video") {
      isVideo = true;
      args.shift();
    }

    const query = args.join(" ").trim();
    if (!query) {
      return message.reply("⚠️ Ajoute un titre ou un lien YouTube après l'option vidéo.");
    }

    const formatLabel = isVideo ? "vidéo (MP4)" : "audio (MP3)";
    const ext = isVideo ? "mp4" : "mp3";
    const waitMsg = await message.reply(`🔍 Recherche ${formatLabel} de "${query}"...`);

    const cacheDir = path.join(__dirname, "cache");
    await fs.ensureDir(cacheDir);
    const filePath = path.join(cacheDir, `${event.senderID}_${Date.now()}.${ext}`);

    const cleanup = () => {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    };

    try {
      let videoUrl = query;
      let videoTitle = isVideo ? "Vidéo" : "Audio";

      const isUrl = /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(query);

      if (!isUrl) {
        const res = await ytSearch(query);
        if (!res || !res.videos || !res.videos.length) {
          cleanup();
          return message.reply("❌ Aucun résultat trouvé sur YouTube.");
        }

        const track = res.videos[0];
        if (track.seconds > 600) {
          cleanup();
          return message.reply("⚠️ Contenu trop long (plus de 10 minutes). Choisis un titre plus court.");
        }

        videoUrl = track.url;
        videoTitle = track.title;
      } else {
        const info = await ytdl.getInfo(videoUrl);
        videoTitle = info.videoDetails.title;
        const lengthSec = Number(info.videoDetails.lengthSeconds || 0);
        if (lengthSec > 600) {
          cleanup();
          return message.reply("⚠️ Vidéo trop longue (plus de 10 minutes).");
        }
      }

      // Options de téléchargement selon audio ou vidéo MP4
      // Note : audioandvideo avec container "mp4" évite d'avoir besoin de ffmpeg pour muxer
      const ytdlOptions = isVideo
        ? {
            filter: (format) => format.hasAudio && format.hasVideo && format.container === "mp4",
            quality: "highest"
          }
        : {
            filter: "audioonly",
            quality: "highestaudio"
          };

      let stream;
      try {
        stream = ytdl(videoUrl, ytdlOptions);
      } catch (_) {
        // Repli si aucun format mp4 progressif avec audio n'est trouvé directement
        stream = ytdl(videoUrl, isVideo ? { quality: "18" } : { filter: "audioonly", quality: "highestaudio" });
      }

      const writeStream = fs.createWriteStream(filePath);
      stream.pipe(writeStream);

      stream.on("error", (err) => {
        console.error("ytdl stream error:", err);
        cleanup();
        message.reply(`❌ Impossible de télécharger le flux ${formatLabel} depuis YouTube.`);
      });

      writeStream.on("finish", async () => {
        try {
          const stats = fs.statSync(filePath);
          const sizeMB = stats.size / (1024 * 1024);

          if (stats.size === 0) {
            cleanup();
            return message.reply("❌ Le fichier téléchargé est vide.");
          }

          if (sizeMB > 24.5) {
            cleanup();
            return message.reply(
              `❌ Le fichier ${formatLabel} (${sizeMB.toFixed(1)} Mo) dépasse la limite de 25 Mo de Messenger.`
            );
          }

          await message.reply({
            body: `${isVideo ? "🎬" : "🎵"} ${videoTitle}`,
            attachment: fs.createReadStream(filePath)
          });

          if (waitMsg && waitMsg.messageID) {
            api.unsendMessage(waitMsg.messageID).catch(() => {});
          }
        } catch (sendErr) {
          console.error("Send error:", sendErr);
          message.reply(`❌ Erreur lors de l'envoi du fichier ${formatLabel} sur Messenger.`);
        } finally {
          cleanup();
        }
      });

      writeStream.on("error", (writeErr) => {
        console.error("Write error:", writeErr);
        cleanup();
        message.reply("❌ Erreur d'écriture sur le disque.");
      });
    } catch (error) {
      console.error("Command music error:", error);
      cleanup();
      message.reply("❌ Une erreur est survenue pendant le traitement.");
    }
  }
};
        
