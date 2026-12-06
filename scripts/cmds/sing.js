const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

function nettoyerNomFichier(nom) {
  return String(nom || "musique")
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 60);
}

function formaterDuree(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getCustomAudioApiBase() {
  const cfgUrl =
    global.GoatBot?.config?.singApiUrl ||
    global.config?.singApiUrl ||
    process.env.SING_API_URL ||
    "";
  return String(cfgUrl).trim().replace(/\/+$/, "");
}

async function rechercherViaApiPerso(requete) {
  const base = getCustomAudioApiBase();
  if (!base) return null;

  try {
    const res = await axios.get(`${base}/search`, {
      params: { q: requete },
      timeout: 15000
    });
    const item = Array.isArray(res.data)
      ? res.data[0]
      : res.data?.results?.[0] || res.data?.data?.[0] || res.data;

    const audioUrl = item?.audioUrl || item?.url || item?.streamUrl || item?.downloadUrl;
    if (audioUrl) {
      return {
        titre: item.title || item.name || requete,
        artiste: item.artist || item.author || "Artiste inconnu",
        dureeSec: Number(item.duration || 0),
        audioUrl,
        complet: true,
        source: "Custom API"
      };
    }
  } catch (_) {}

  return null;
}

async function rechercherJamendo(requete) {
  // Client ID public de démonstration Jamendo (remplaçable par le tien si besoin)
  const clientId =
    global.GoatBot?.config?.jamendoClientId ||
    process.env.JAMENDO_CLIENT_ID ||
    "56d30c95";

  try {
    const url =
      `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}` +
      `&format=json&limit=5&audioformat=mp32&search=${encodeURIComponent(requete)}`;

    const res = await axios.get(url, { timeout: 12000 });
    const tracks = res.data?.results || [];
    const track = tracks.find((t) => t.audio || t.audiodownload) || tracks[0];

    if (track && (track.audio || track.audiodownload)) {
      return {
        titre: track.name || requete,
        artiste: track.artist_name || "Artiste inconnu",
        dureeSec: Number(track.duration || 0),
        audioUrl: track.audiodownload || track.audio,
        complet: true,
        source: "Jamendo (Complet)"
      };
    }
  } catch (_) {}

  return null;
}

async function rechercherInternetArchive(requete) {
  try {
    // Recherche des éléments audio (y compris sons indé / rares / peu connus)
    const q = encodeURIComponent(`(${requete}) AND mediatype:audio`);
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

        const audioFile = files.find((f) => {
          const name = String(f.name || "").toLowerCase();
          return (
            (name.endsWith(".mp3") || name.endsWith(".ogg") || name.endsWith(".flac") || name.endsWith(".m4a")) &&
            !name.includes("_preview")
          );
        });

        if (audioFile?.name) {
          const directUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(audioFile.name)}`;
          const rawTitle = Array.isArray(doc.title) ? doc.title[0] : doc.title;
          const rawCreator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;

          return {
            titre: rawTitle || audioFile.name.replace(/\.[^.]+$/, ""),
            artiste: rawCreator || "Archive Indé / Rare",
            dureeSec: Number(audioFile.length || 0),
            audioUrl: directUrl,
            complet: true,
            source: "Internet Archive (Complet)"
          };
        }
      } catch (_) {}
    }
  } catch (_) {}

  return null;
}

async function rechercherExtraitSecours(requete) {
  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(requete)}&media=music&entity=song&limit=1`;
    const res = await axios.get(itunesUrl, { timeout: 10000 });
    const track = res.data?.results?.[0];
    if (track?.previewUrl) {
      return {
        titre: track.trackName || requete,
        artiste: track.artistName || "Artiste inconnu",
        dureeSec: Math.round((track.trackTimeMillis || 30000) / 1000),
        audioUrl: track.previewUrl,
        complet: false,
        source: "iTunes (Extrait)"
      };
    }
  } catch (_) {}

  return null;
}

async function tenterYtDlpComplet(requete, outputMp3Path) {
  try {
    await execFileAsync(
      "yt-dlp",
      [
        `ytsearch1:${requete}`,
        "-x",
        "--audio-format",
        "mp3",
        "--audio-quality",
        "0",
        "--no-playlist",
        "-o",
        outputMp3Path.replace(/\.mp3$/, ".%(ext)s")
      ],
      { timeout: 60000 }
    );
    return (await fs.pathExists(outputMp3Path)) ? outputMp3Path : null;
  } catch (_) {
    return null;
  }
}

async function convertirEnMp3(inputPath, outputPath) {
  try {
    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", inputPath, "-vn", "-acodec", "libmp3lame", "-q:a", "2", outputPath],
      { timeout: 45000 }
    );
    return (await fs.pathExists(outputPath)) ? outputPath : inputPath;
  } catch (_) {
    return inputPath;
  }
}

async function rechercherMusiqueComplete(requete, mp3TargetPath) {
  // 1. API audio perso si configurée
  const perso = await rechercherViaApiPerso(requete);
  if (perso) return { track: perso, alreadyDownloadedPath: null };

  // 2. Jamendo (morceaux complets indépendants)
  const jamendo = await rechercherJamendo(requete);
  if (jamendo) return { track: jamendo, alreadyDownloadedPath: null };

  // 3. Internet Archive (très bon pour titres rares, albums complets, sons peu connus)
  const archive = await rechercherInternetArchive(requete);
  if (archive) return { track: archive, alreadyDownloadedPath: null };

  // 4. yt-dlp si disponible sur le serveur (permet de récupérer des titres complets introuvables ailleurs)
  const ytdlpFile = await tenterYtDlpComplet(requete, mp3TargetPath);
  if (ytdlpFile) {
    return {
      track: {
        titre: requete,
        artiste: "Audio Complet",
        dureeSec: 0,
        audioUrl: null,
        complet: true,
        source: "yt-dlp (Complet)"
      },
      alreadyDownloadedPath: ytdlpFile
    };
  }

  // 5. Secours extrait si aucune version complète n'est accessible
  const fallback = await rechercherExtraitSecours(requete);
  return { track: fallback, alreadyDownloadedPath: null };
}

module.exports = {
  config: {
    name: "sing",
    aliases: ["music", "song", "play"],
    version: "2.0.0",
    author: "国︱PEDRI ぐ條",
    countDown: 5,
    role: 0,
    shortDescription: {
      fr: "Recherche et envoie des sons complets (y compris titres peu connus)",
      en: "Search and send full songs (including rare/obscure tracks)"
    },
    longDescription: {
      fr: "Recherche un titre même peu connu sur plusieurs sources et envoie l'audio complet",
      en: "Searches for songs including lesser-known tracks across multiple sources and sends full audio"
    },
    category: "media",
    guide: {
      fr: "{pn} <titre ou artiste>\nExemple : {pn} son rare indé",
      en: "{pn} <song or artist>"
    }
  },

  onStart: async function ({ args, event, api, message }) {
    const query = (args || []).join(" ").trim();
    if (!query) {
      return message.reply("❌ Indique le nom d'une musique ou d'un artiste.\nExemple : sing Fally Ipupa");
    }

    const { threadID, messageID } = event;
    const cacheDir = path.join(process.cwd(), "cache");
    const stamp = `${event.senderID || "user"}_${Date.now()}`;
    const rawFile = path.join(cacheDir, `sing_raw_${stamp}`);
    const mp3File = path.join(cacheDir, `sing_${stamp}.mp3`);

    let loadingMsg = null;

    try {
      await fs.ensureDir(cacheDir);

      loadingMsg = await api.sendMessage(
        `🔎 Recherche de la musique (${query}) en cours...`,
        threadID,
        messageID
      );

      const { track, alreadyDownloadedPath } = await rechercherMusiqueComplete(query, mp3File);

      if (!track) {
        if (loadingMsg?.messageID && typeof api.editMessage === "function") {
          await api.editMessage(`❌ Aucune musique trouvée pour "${query}".`, loadingMsg.messageID).catch(() => {});
          return;
        }
        return message.reply(`❌ Aucune musique trouvée pour "${query}".`);
      }

      if (loadingMsg?.messageID && typeof api.editMessage === "function") {
        await api.editMessage(
          `⏳ Téléchargement de "${track.titre}" (${track.artiste}) en cours...`,
          loadingMsg.messageID
        ).catch(() => {});
      }

      let finalFile = alreadyDownloadedPath;

      if (!finalFile) {
        if (!track.audioUrl) {
          throw new Error("Aucun lien audio disponible");
        }

        const audioRes = await axios.get(track.audioUrl, {
          responseType: "arraybuffer",
          timeout: 35000,
          maxContentLength: 80 * 1024 * 1024,
          headers: { "User-Agent": "Mozilla/5.0" }
        });

        const buffer = Buffer.from(audioRes.data);
        if (!buffer.length || buffer.length < 1000) {
          throw new Error("Fichier audio vide ou trop court");
        }

        await fs.writeFile(rawFile, buffer);
        finalFile = await convertirEnMp3(rawFile, mp3File);
      }

      const cleanTitle = nettoyerNomFichier(`${track.titre} - ${track.artiste}`);
      const stream = fs.createReadStream(finalFile);
      stream.path = `${cleanTitle}.mp3`;

      const dureeTexte = track.dureeSec > 0 ? `\n⏱️ Durée : ${formaterDuree(track.dureeSec)}` : "";
      const formatTexte = track.complet ? "🎧 Version : Son complet" : "🎧 Version : Extrait (secours)";

      await api.sendMessage(
        {
          body:
            `🎵 **${track.titre}**\n` +
            `👤 Artiste : ${track.artiste}` +
            `${dureeTexte}\n` +
            `${formatTexte}\n` +
            `📡 Source : ${track.source}`,
          attachment: stream
        },
        threadID,
        messageID
      );

      if (loadingMsg?.messageID && typeof api.unsendMessage === "function") {
        api.unsendMessage(loadingMsg.messageID).catch(() => {});
      }
    } catch (error) {
      console.error("Erreur commande sing :", error?.message || error);
      if (loadingMsg?.messageID && typeof api.editMessage === "function") {
        await api.editMessage("❌ Impossible d'envoyer la musique complète pour le moment.", loadingMsg.messageID).catch(() => {});
      } else {
        await message.reply("❌ Impossible d'envoyer la musique complète pour le moment.");
      }
    } finally {
      setTimeout(() => {
        fs.remove(rawFile).catch(() => {});
        fs.remove(mp3File).catch(() => {});
      }, 3000);
    }
  }
};
  
