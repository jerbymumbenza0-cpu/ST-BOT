const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

function nettoyerNomFichier(nom) {
  return String(nom || "video_musique")
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 60);
}

function getCustomVideoApiBase() {
  const cfgUrl =
    global.GoatBot?.config?.musicVideoApiUrl ||
    global.config?.musicVideoApiUrl ||
    process.env.MUSIC_VIDEO_API_URL ||
    "";
  return String(cfgUrl).trim().replace(/\/+$/, "");
}

async function rechercherVideoApiPerso(requete) {
  const base = getCustomVideoApiBase();
  if (!base) return null;

  try {
    const res = await axios.get(`${base}/search`, {
      params: { q: requete },
      timeout: 15000
    });
    const item = Array.isArray(res.data)
      ? res.data[0]
      : res.data?.results?.[0] || res.data?.data?.[0] || res.data;

    const videoUrl = item?.videoUrl || item?.url || item?.downloadUrl || item?.streamUrl;
    if (videoUrl) {
      return {
        titre: item.title || item.name || requete,
        artiste: item.artist || item.author || "Artiste inconnu",
        videoUrl,
        source: "Custom Video API"
      };
    }
  } catch (_) {}

  return null;
}

async function rechercherArchiveVideo(requete) {
  try {
    const q = encodeURIComponent(`(${requete}) AND mediatype:movies`);
    const searchUrl =
      `https://archive.org/advancedsearch.php?q=${q}` +
      `&fl[]=identifier,title,creator&rows=5&page=1&output=json`;

    const res = await axios.get(searchUrl, { timeout: 14000 });
    const docs = res.data?.response?.docs || [];

    for (const doc of docs) {
      if (!doc.identifier) continue;
      try {
        const metaUrl = `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`;
        const metaRes = await axios.get(metaUrl, { timeout: 12000 });
        const files = metaRes.data?.files || [];

        const videoFile = files.find((f) => {
          const name = String(f.name || "").toLowerCase();
          return (
            (name.endsWith(".mp4") || name.endsWith(".webm") || name.endsWith(".mkv") || name.endsWith(".mov")) &&
            !name.includes("_preview")
          );
        });

        if (videoFile?.name) {
          const directUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(videoFile.name)}`;
          const rawTitle = Array.isArray(doc.title) ? doc.title[0] : doc.title;
          const rawCreator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;

          return {
            titre: rawTitle || videoFile.name.replace(/\.[^.]+$/, ""),
            artiste: rawCreator || "Archive Vidéo / Rare",
            videoUrl: directUrl,
            source: "Internet Archive"
          };
        }
      } catch (_) {}
    }
  } catch (_) {}

  return null;
}

async function rechercherItunesVideoSecours(requete) {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(requete)}&media=musicVideo&entity=musicVideo&limit=1`;
    const res = await axios.get(url, { timeout: 10000 });
    const item = res.data?.results?.[0];
    if (item?.previewUrl) {
      return {
        titre: item.trackName || requete,
        artiste: item.artistName || "Artiste inconnu",
        videoUrl: item.previewUrl,
        source: "iTunes Video"
      };
    }
  } catch (_) {}

  return null;
}

async function telechargerVideoYtDlp(requete, outputMp4Path) {
  const tempBase = outputMp4Path.replace(/\.mp4$/, "");
  try {
    await execFileAsync(
      "yt-dlp",
      [
        `ytsearch1:${requete} official video`,
        "-f",
        "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]/best",
        "--merge-output-format",
        "mp4",
        "--no-playlist",
        "-o",
        `${tempBase}.%(ext)s`
      ],
      { timeout: 90000 }
    );

    const candidates = [`${tempBase}.mp4`, `${tempBase}.mkv`, `${tempBase}.webm`];
    for (const c of candidates) {
      if (await fs.pathExists(c)) {
        if (c.endsWith(".mp4")) return c;
        await execFileAsync(
          "ffmpeg",
          ["-y", "-i", c, "-c:v", "libx264", "-preset", "fast", "-crf", "24", "-c:a", "aac", outputMp4Path],
          { timeout: 90000 }
        );
        return (await fs.pathExists(outputMp4Path)) ? outputMp4Path : c;
      }
    }
  } catch (_) {}

  return null;
}

async function normaliserEnMp4(inputPath, outputMp4Path) {
  try {
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        inputPath,
        "-vf",
        "scale='min(1280,iw)':-2",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "24",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        outputMp4Path
      ],
      { timeout: 90000 }
    );
    return (await fs.pathExists(outputMp4Path)) ? outputMp4Path : inputPath;
  } catch (_) {
    return inputPath;
  }
}

module.exports = {
  config: {
    name: "music",
    aliases: ["mvideo", "mv", "clip"],
    version: "1.0.0",
    author: "国︱PEDRI ぐ條",
    countDown: 5,
    role: 0,
    shortDescription: {
      fr: "Recherche et envoie une musique en vidéo uniquement",
      en: "Search and send music as video only"
    },
    longDescription: {
      fr: "Recherche un titre musical (y compris peu connu) et envoie uniquement la vidéo (.mp4)",
      en: "Searches for a song (including lesser-known tracks) and sends video only"
    },
    category: "media",
    guide: {
      fr: "{pn} <titre ou artiste>\nExemple : {pn} clip rare indé",
      en: "{pn} <song or artist>"
    }
  },

  onStart: async function ({ args, event, api, message }) {
    const query = (args || []).join(" ").trim();
    if (!query) {
      return message.reply("❌ Indique le nom d'une musique ou d'un artiste.\nExemple : music Fally Ipupa");
    }

    const { threadID, messageID } = event;
    const cacheDir = path.join(process.cwd(), "cache");
    const stamp = `${event.senderID || "user"}_${Date.now()}`;
    const rawFile = path.join(cacheDir, `mvid_raw_${stamp}`);
    const mp4File = path.join(cacheDir, `mvid_${stamp}.mp4`);

    let loadingMsg = null;

    try {
      await fs.ensureDir(cacheDir);

      loadingMsg = await api.sendMessage(
        `🔎 Recherche de la musique vidéo (${query}) en cours...`,
        threadID,
        messageID
      );

      let track = await rechercherVideoApiPerso(query);
      let finalVideoPath = null;

      if (!track) {
        track = await rechercherArchiveVideo(query);
      }

      if (!track) {
        const ytdlpPath = await telechargerVideoYtDlp(query, mp4File);
        if (ytdlpPath) {
          finalVideoPath = ytdlpPath;
          track = {
            titre: query,
            artiste: "Vidéo Musicale",
            videoUrl: null,
            source: "yt-dlp Video"
          };
        }
      }

      if (!track && !finalVideoPath) {
        track = await rechercherItunesVideoSecours(query);
      }

      if (!track && !finalVideoPath) {
        if (loadingMsg?.messageID && typeof api.editMessage === "function") {
          await api.editMessage(`❌ Aucune vidéo musicale trouvée pour "${query}".`, loadingMsg.messageID).catch(() => {});
          return;
        }
        return message.reply(`❌ Aucune vidéo musicale trouvée pour "${query}".`);
      }

      if (loadingMsg?.messageID && typeof api.editMessage === "function") {
        await api.editMessage(
          `⏳ Téléchargement de la vidéo "${track.titre}" en cours...`,
          loadingMsg.messageID
        ).catch(() => {});
      }

      if (!finalVideoPath) {
        if (!track.videoUrl) {
          throw new Error("Aucun lien vidéo disponible");
        }

        const videoRes = await axios.get(track.videoUrl, {
          responseType: "arraybuffer",
          timeout: 45000,
          maxContentLength: 100 * 1024 * 1024,
          headers: { "User-Agent": "Mozilla/5.0" }
        });

        const buffer = Buffer.from(videoRes.data);
        if (!buffer.length || buffer.length < 2000) {
          throw new Error("Fichier vidéo vide ou invalide");
        }

        await fs.writeFile(rawFile, buffer);
        finalVideoPath = await normaliserEnMp4(rawFile, mp4File);
      }

      const cleanTitle = nettoyerNomFichier(`${track.titre} - ${track.artiste}`);
      const stream = fs.createReadStream(finalVideoPath);
      stream.path = `${cleanTitle}.mp4`;

      // Envoi strictement en vidéo (une seule pièce jointe .mp4, sans fichier audio)
      await api.sendMessage(
        {
          body: `🎬 **${track.titre}**\n👤 Artiste : ${track.artiste}\n📡 Source : ${track.source}`,
          attachment: stream
        },
        threadID,
        messageID
      );

      if (loadingMsg?.messageID && typeof api.unsendMessage === "function") {
        api.unsendMessage(loadingMsg.messageID).catch(() => {});
      }
    } catch (error) {
      console.error("Erreur commande music :", error?.message || error);
      if (loadingMsg?.messageID && typeof api.editMessage === "function") {
        await api.editMessage("❌ Impossible d'envoyer la vidéo musicale pour le moment.", loadingMsg.messageID).catch(() => {});
      } else {
        await message.reply("❌ Impossible d'envoyer la vidéo musicale pour le moment.");
      }
    } finally {
      setTimeout(() => {
        fs.remove(rawFile).catch(() => {});
        fs.remove(mp4File).catch(() => {});
        fs.remove(mp4File.replace(/\.mp4$/, ".mkv")).catch(() => {});
        fs.remove(mp4File.replace(/\.mp4$/, ".webm")).catch(() => {});
      }, 3500);
    }
  }
};
           
