const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");

module.exports = {
  config: {
    name: "pinterest",
    aliases: ["pin"],
    version: "4.1",
    author: "pedro",
    countDown: 5,
    role: 0,
    shortDescription: {
      fr: "Recherche Pinterest approfondie sans doublons ni hors-sujets",
      en: "Deep Pinterest search without duplicates or off-topic results"
    },
    longDescription: {
      fr: "Récupère un large volume d'épingles, vérifie les tags visuels et élimine les doublons par empreinte MD5.",
      en: "Fetches a large volume of pins, checks visual tags, and removes duplicates via MD5 hash."
    },
    category: "media",
    guide: {
      fr: "{pn} <recherche> - <nombre (max 20)>\nExemple: {pn} Minato Namikaze - 8\nOu: {pn} Bakugo Katsuki - 6",
      en: "{pn} <query> - <count (max 20)>"
    }
  },

  onStart: async function ({ api, event, args, message }) {
    const cacheDir = path.join(__dirname, "cache");
    const tempFiles = [];

    try {
      const input = args.join(" ");
      if (!input) {
        return message.reply("⚠️ Veuillez préciser votre recherche.\nExemple : /pin Minato Namikaze - 6");
      }

      // 1. Extraction de la requête et de la quantité
      let query = input;
      let count = 4;

      if (input.includes("-")) {
        const parts = input.split("-");
        const parsedCount = parseInt(parts[parts.length - 1].trim());
        if (!isNaN(parsedCount)) {
          count = parsedCount;
          parts.pop();
          query = parts.join("-").trim();
        }
      }

      if (count < 1) count = 1;
      if (count > 20) {
        count = 20;
        message.reply("ℹ️ Maximum 20 images autorisées. Recherche de 20 images uniques...");
      }

      if (!query) {
        return message.reply("⚠️ Mot-clé invalide.");
      }

      api.setMessageReaction("🔍", event.messageID, () => {}, true);

      // 2. Récupération d'un cookie/CSRF Pinterest pour éviter le flux aléatoire
      const homeRes = await axios.get("https://pinterest.com", {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        }
      });

      const cookies = homeRes.headers["set-cookie"] || [];
      const csrfMatch = cookies.join(";").match(/csrftoken=([^;]+)/);
      const csrfToken = csrfMatch ? csrfMatch[1] : "";
      const cookieHeader = cookies.map(c => c.split(";")[0]).join("; ");

      // 3. Recherche approfondie (jusqu'à 100 résultats analysés)
      let allPins = [];
      let bookmark = null;
      const maxPages = 2;

      for (let page = 0; page < maxPages; page++) {
        const options = {
          isPrefetch: false,
          query: query,
          scope: "pins",
          no_fetch_context_on_resource: false,
          page_size: 50
        };
        if (bookmark) options.bookmarks = [bookmark];

        const searchRes = await axios.get("https://pinterest.com", {
          params: {
            source_url: `/search/pins/?q=${encodeURIComponent(query)}`,
            data: JSON.stringify({ options, context: {} })
          },
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "X-Requested-With": "XMLHttpRequest",
            "X-CSRFToken": csrfToken,
            "Cookie": cookieHeader,
            "Referer": `https://pinterest.com{encodeURIComponent(query)}`,
            "Accept": "application/json"
          }
        });

        const resourceData = searchRes.data?.resource_response;
        const results = resourceData?.data?.results || [];
        allPins.push(...results);

        bookmark = resourceData?.bookmark;
        if (!bookmark || results.length === 0) break;
      }

      // 4. Filtrage strict de pertinence
      const keywords = query.toLowerCase().split(/\s+/).filter(w => w.length > 1);
      const bannedWords = [
        "shirt", "t-shirt", "hoodie", "socks", "merch", "cosplay", "plush",
        "figure", "toy", "meme", "cat", "funny", "ship", "vs", "group",
        "everyone", "cast", "template", "sticker", "phone case", "amazon", "etsy"
      ];

      const seenUrls = new Set();
      const validCandidates = [];

      for (const item of allPins) {
        if (item.is_promoted || item.shopping_flags?.length > 0) continue;

        const imgUrl = item.images?.orig?.url;
        if (!imgUrl || seenUrls.has(imgUrl)) continue;
        seenUrls.add(imgUrl);

        const width = item.images.orig.width || 0;
        const height = item.images.orig.height || 0;
        if (width < 450 || height < 450) continue;

        const visualTags = item.pin_join?.visual_annotation || [];
        const fullText = [
          item.grid_title || "",
          item.title || "",
          item.description || "",
          item.seo_title || "",
          ...visualTags
        ].join(" ").toLowerCase();

        const matchCount = keywords.filter(kw => fullText.includes(kw)).length;
        if (matchCount < keywords.length) continue;

        const hasBanned = bannedWords.some(bad => fullText.includes(bad) && !query.toLowerCase().includes(bad));
        if (hasBanned) continue;

        let score = matchCount * 15;
        if (fullText.includes(query.toLowerCase())) score += 25;
        if (visualTags.some(tag => tag.toLowerCase().includes(query.toLowerCase()))) score += 20;

        validCandidates.push({ url: imgUrl, score });
      }

      validCandidates.sort((a, b) => b.score - a.score);

      if (validCandidates.length === 0) {
        api.setMessageReaction("❌", event.messageID, () => {}, true);
        return message.reply(`❌ Aucune image nette et exacte trouvée pour "${query}". Essayez un terme plus précis (ex: "${query} anime" ou "${query} wallpaper").`);
      }

      // 5. Téléchargement avec anti-doublon MD5
      await fs.ensureDir(cacheDir);
      const attachments = [];
      const seenHashes = new Set();

      for (const candidate of validCandidates) {
        if (attachments.length >= count) break;

        try {
          const imgRes = await axios.get(candidate.url, {
            responseType: "arraybuffer",
            timeout: 8000
          });

          const buffer = Buffer.from(imgRes.data);

          const hash = crypto.createHash("md5").update(buffer).digest("hex");
          if (seenHashes.has(hash)) continue;
          seenHashes.add(hash);

          const ext = path.extname(new URL(candidate.url).pathname) || ".jpg";
          const filePath = path.join(cacheDir, `pin_${Date.now()}_${attachments.length}${ext}`);

          await fs.writeFile(filePath, buffer);
          attachments.push(fs.createReadStream(filePath));
          tempFiles.push(filePath);
        } catch (err) {
          // Passe au candidat suivant
        }
      }

      if (attachments.length === 0) {
        api.setMessageReaction("❌", event.messageID, () => {}, true);
        return message.reply("❌ Impossible de télécharger les images trouvées.");
      }

      // 6. Envoi des résultats
      await message.reply({
        body: `📌 Résultats Pinterest vérifiés pour "${query}" (${attachments.length}/${count}) :`,
        attachment: attachments
      });

      api.setMessageReaction("✅", event.messageID, () => {}, true);

    } catch (error) {
      console.error("Erreur Pinterest CMD:", error);
      api.setMessageReaction("❌", event.messageID, () => {}, true);
      return message.reply("❌ Erreur lors de la recherche approfondie sur Pinterest. Réessayez dans un instant.");
    } finally {
      // 7. Nettoyage garanti
      for (const file of tempFiles) {
        if (fs.existsSync(file)) {
          await fs.unlink(file).catch(() => {});
        }
      }
    }
  }
};
      
