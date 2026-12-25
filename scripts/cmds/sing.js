const yts = require("yt-search");
const ytdl = require("@distube/ytdl-core");
const fs = require("fs");
const path = require("path");

const REPLY_TIMEOUT_MS = 60 * 1000; // 60 secondes

async function downloadAndSendAudio({ event, message, video }) {
  const filePath = path.join(
    __dirname,
    "cache",
    `sing_${event.senderID}_${Date.now()}.mp3`
  );

  // Limite de durée (10 minutes max pour éviter les erreurs de taille sur Messenger)
  if (video.seconds > 600) {
    message.reaction("❌", event.messageID);
    return message.reply("La chanson est trop longue (maximum 10 minutes).");
  }

  const cacheDir = path.dirname(filePath);
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true });
  }

  const audioStream = ytdl(video.url, {
    filter: "audioonly",
    quality: "lowestaudio"
  });

  const writeStream = fs.createWriteStream(filePath);
  audioStream.pipe(writeStream);

  writeStream.on("finish", async () => {
    try {
      const stats = fs.statSync(filePath);
      const fileSizeMB = stats.size / (1024 * 1024);

      if (fileSizeMB > 24) {
        message.reaction("❌", event.messageID);
        return message.reply(
          "Le fichier audio dépasse la limite de 25 Mo autorisée par Messenger."
        );
      }

      await message.reply({
        body:
          `🎵 Titre : ${video.title}\n` +
          `👤 Artiste : ${video.author}\n` +
          `⏱️ Durée : ${video.timestamp}`,
        attachment: fs.createReadStream(filePath)
      });

      message.reaction("✅", event.messageID);
    } catch (sendError) {
      console.error(sendError);
      message.reaction("❌", event.messageID);
      message.reply("Erreur lors de l'envoi du fichier audio.");
    } finally {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  });

  writeStream.on("error", (err) => {
    console.error(err);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    message.reaction("❌", event.messageID);
    message.reply("Une erreur est survenue lors du téléchargement de l'audio.");
  });
}

module.exports = {
  config: {
    name: "sing",
    aliases: ["sing"],
    version: "1.2",
    author: "pedro",
    countDown: 5,
    role: 0,
    shortDescription: {
      fr: "Rechercher et envoyer une chanson depuis YouTube"
    },
    longDescription: {
      fr: "Affiche les 5 meilleurs résultats YouTube avec sélection par réponse (expire après 60s), ou télécharge directement un lien."
    },
    category: "media",
    guide: {
      fr: "{pn} <nom de la chanson ou lien YouTube>"
    }
  },

  onStart: async function ({ event, args, message }) {
    const query = args.join(" ").trim();
    if (!query) {
      return message.reply(
        "Veuillez entrer le nom d'une chanson ou un lien YouTube.\nExemple : sing Dadju Reine"
      );
    }

    message.reaction("⏳", event.messageID);

    try {
      // Téléchargement direct si un lien YouTube est fourni
      if (ytdl.validateURL(query)) {
        const info = await ytdl.getInfo(query);
        const seconds = Number(info.videoDetails.lengthSeconds || 0);
        const video = {
          title: info.videoDetails.title,
          url: query,
          seconds,
          timestamp: `${Math.floor(seconds / 60)}:${(seconds % 60)
            .toString()
            .padStart(2, "0")}`,
          author: info.videoDetails.author.name
        };

        return downloadAndSendAudio({ event, message, video });
      }

      // Recherche des 5 meilleurs résultats
      const searchResult = await yts(query);
      const top5 = (searchResult.videos || []).slice(0, 5).map((v) => ({
        title: v.title,
        url: v.url,
        seconds: Number(v.seconds || 0),
        timestamp: v.timestamp || "N/A",
        author: v.author?.name || "Inconnu"
      }));

      if (top5.length === 0) {
        message.reaction("❌", event.messageID);
        return message.reply("Aucun résultat trouvé pour cette recherche.");
      }

      const listText = top5
        .map(
          (v, idx) =>
            `${idx + 1}. ${v.title}\n   👤 ${v.author} | ⏱️ ${v.timestamp}`
        )
        .join("\n\n");

      const sent = await message.reply(
        `🔎 Top ${top5.length} résultats pour "${query}" :\n\n${listText}\n\n` +
          `Réponds à ce message avec un chiffre (1-${top5.length}) dans les 60 secondes pour télécharger.`
      );

      // Timer d'expiration automatique
      const timeoutId = setTimeout(() => {
        if (global.GoatBot.onReply.has(sent.messageID)) {
          global.GoatBot.onReply.delete(sent.messageID);
          message.unsend?.(sent.messageID).catch(() => {});
          message.reply("⏱️ Sélection expirée (délai de 60 secondes dépassé).");
        }
      }, REPLY_TIMEOUT_MS);

      global.GoatBot.onReply.set(sent.messageID, {
        commandName: this.config.name,
        messageID: sent.messageID,
        author: event.senderID,
        results: top5,
        timeoutId
      });

      message.reaction("✅", event.messageID);
    } catch (error) {
      console.error(error);
      message.reaction("❌", event.messageID);
      return message.reply(
        "Impossible de récupérer les résultats. Vérifie ta requête ou réessaie plus tard."
      );
    }
  },

  onReply: async function ({ event, message, Reply }) {
    // Seul l'auteur de la recherche peut choisir
    if (event.senderID !== Reply.author) return;

    const choice = parseInt(event.body.trim(), 10);
    const results = Reply.results || [];

    if (Number.isNaN(choice) || choice < 1 || choice > results.length) {
      return message.reply(
        `Choix invalide. Réponds avec un numéro entre 1 et ${results.length}.`
      );
    }

    const selectedVideo = results[choice - 1];

    // Annule le timer et retire la session de réponse
    if (Reply.timeoutId) {
      clearTimeout(Reply.timeoutId);
    }
    global.GoatBot.onReply.delete(Reply.messageID);

    message.reaction("⏳", event.messageID);
    await downloadAndSendAudio({ event, message, video: selectedVideo });
  }
};
