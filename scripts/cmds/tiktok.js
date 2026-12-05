const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");

const PER_QUERY_LIMIT = 10;
const seenByQuery = new Map();

function formatStat(num) {
  const n = Number(num);
  return Number.isFinite(n) ? n.toLocaleString("fr-FR") : "0";
}

function normalizeQuery(query) {
  return String(query || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function getVideoKey(video) {
  const url = String(video?.video_url || "").trim();
  if (url) return url;
  return `${video?.title || ""}__${video?.author || ""}`.toLowerCase();
}

function getQueryHistory(queryKey) {
  if (!seenByQuery.has(queryKey)) {
    seenByQuery.set(queryKey, new Set());
  }
  return seenByQuery.get(queryKey);
}

function rememberForQuery(queryKey, videoKey) {
  if (!queryKey || !videoKey) return;
  const history = getQueryHistory(queryKey);

  if (history.has(videoKey)) {
    history.delete(videoKey);
  }
  history.add(videoKey);

  if (history.size > PER_QUERY_LIMIT) {
    const oldest = history.values().next().value;
    history.delete(oldest);
  }
}

function pickVideoForQuery(queryKey, videos) {
  const history = getQueryHistory(queryKey);
  const unseen = videos.filter((v) => !history.has(getVideoKey(v)));
  const pool = unseen.length > 0 ? unseen : videos;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function handleTikTok({ message, args }) {
  try {
    const rawQuery = args.join(" ").trim();
    if (!rawQuery) {
      return message.reply("⚡ Ajoute un mot-clé ! Exemple : tt pedri edit");
    }

    await message.reply(`🌐 Recherche TikTok pour « ${rawQuery} »...`);

    const queryKey = normalizeQuery(rawQuery);
    const apiUrl = `https://azadx69x-all-apis-top.vercel.app/api/tiktok?query=${encodeURIComponent(rawQuery)}`;
    const { data } = await axios.get(apiUrl);

    if (!data?.data || !data.data.length) {
      return message.reply("🌑 Aucune vidéo trouvée pour cette recherche.");
    }

    const videos = data.data.slice(0, 15);
    const video = pickVideoForQuery(queryKey, videos);
    rememberForQuery(queryKey, getVideoKey(video));

    const videoUrl = String(video.video_url || "").replace(/^\[|\]$/g, "");
    if (!videoUrl) {
      return message.reply("⚠️ Lien vidéo introuvable.");
    }

    const filePath = path.join(__dirname, `pedri_tt_${Date.now()}.mp4`);

    try {
      const response = await axios({
        url: videoUrl,
        method: "GET",
        responseType: "stream",
      });

      await pipeline(response.data, fs.createWriteStream(filePath));

      const statsSize = fs.statSync(filePath).size;
      const maxBytes = 25 * 1024 * 1024; // ~25 Mo
      if (statsSize > maxBytes) {
        return message.reply("📦 Vidéo trop lourde pour être envoyée ici.");
      }

      const rawTitle = String(video.title || "Sans titre").trim();
      const hashtags = rawTitle.match(/#[\w\u00C0-\u017F]+/g);
      const cleanTitle =
        rawTitle.replace(/#[\w\u00C0-\u017F]+/g, "").replace(/\s{2,}/g, " ").trim() || "Sans titre";
      const tagsText = hashtags ? hashtags.join(" ") : "Aucun";

      const likes = formatStat(video.stats?.likes);
      const comments = formatStat(video.stats?.comments);
      const shares = formatStat(video.stats?.shares);

      const body = [
        "────────────────────",
        "⚡ VIDÉO SUCCÈS ⚡",
        "────────────────────",
        "",
        `🎬 Titre : ${cleanTitle}`,
        `👤 Créateur : @${video.author || "inconnu"}`,
        `🏷️ Tags : ${tagsText}`,
        "",
        `♡ ${likes}   •   💬 ${comments}   •   ⇄ ${shares}`,
        "────────────────────",
        "⚡ Powered by PEDRI",
        "────────────────────",
      ].join("\n");

      await message.reply({
        body,
        attachment: fs.createReadStream(filePath),
      });
    } finally {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  } catch (err) {
    console.error("TikTok error:", err);
    return message.reply("🛑 Impossible de récupérer la vidéo pour l'instant.");
  }
}

module.exports = {
  config: {
    name: "tiktok",
    aliases: ["tt"],
    version: "2.9",
    author: "国︱PEDRI ぐ條",
    role: 0,
    shortDescription: "Envoie une vidéo TikTok variée par recherche avec statistiques",
    longDescription: "Évite de renvoyer la même vidéo lorsqu'une même recherche est relancée",
    category: "media",
  },

  onStart: async function ({ message, args }) {
    return handleTikTok({ message, args });
  },

  onChat: async function ({ message, event }) {
    const body = (event?.body || "").toLowerCase();
    if (!body.startsWith("tt ") && !body.startsWith("tiktok ")) return;
    const args = body.split(/\s+/).slice(1);
    return handleTikTok({ message, args });
  },
};
  
