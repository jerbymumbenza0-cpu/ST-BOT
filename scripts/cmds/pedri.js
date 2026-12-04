const axios = require("axios");

const CREATOR_NAME = "国︱PEDRI ぐ條";
const CREATOR_ID = "61593634815551";
const API_ENDPOINT = "https://vexa-ai.pages.dev/query";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo max par image
const MAX_IMAGES = 3;

function safeString(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function isValidHttpUrl(rawUrl) {
  const str = safeString(rawUrl);
  if (!str) return false;
  try {
    const parsed = new URL(str);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (_) {
    return false;
  }
}

function extractImageAttachments(event) {
  const safeEvent = event && typeof event === "object" ? event : {};
  const ownAtt = Array.isArray(safeEvent.attachments) ? safeEvent.attachments : [];
  const replyAtt =
    safeEvent.messageReply && Array.isArray(safeEvent.messageReply.attachments)
      ? safeEvent.messageReply.attachments
      : [];

  const sources = [...ownAtt, ...replyAtt];
  const items = [];
  const seenUrls = new Set();

  for (const att of sources) {
    if (!att || typeof att !== "object") continue;
    if (items.length >= MAX_IMAGES) break;

    const mimeRaw = safeString(att.mimeType).toLowerCase();
    const typeRaw = safeString(att.type).toLowerCase();
    const isPhoto =
      typeRaw === "photo" ||
      typeRaw === "image" ||
      mimeRaw.startsWith("image/");

    const candidateUrl = [
      att.url,
      att.largePreviewUrl,
      att.previewUrl,
      att.thumbnailUrl
    ].find((u) => isValidHttpUrl(u));

    if (isPhoto && candidateUrl && !seenUrls.has(candidateUrl)) {
      seenUrls.add(candidateUrl);
      const mimeType = mimeRaw.startsWith("image/")
        ? mimeRaw.split(";")[0].trim()
        : "image/jpeg";
      items.push({ url: candidateUrl, mimeType });
    }
  }

  return items;
}

async function downloadImagesAsPayload(imageAttachments = []) {
  if (!Array.isArray(imageAttachments) || imageAttachments.length === 0) {
    return { downloaded: [], skippedTooLarge: 0 };
  }

  const downloaded = [];
  let skippedTooLarge = 0;

  for (const item of imageAttachments) {
    if (!item || !isValidHttpUrl(item.url)) continue;

    try {
      let knownSize = 0;
      try {
        const headRes = await axios.head(item.url, {
          timeout: 5000,
          maxRedirects: 5,
          headers: { "User-Agent": "Mozilla/5.0" }
        });
        const len = Number(headRes?.headers?.["content-length"]);
        if (Number.isFinite(len) && len > 0) {
          knownSize = len;
        }
      } catch (_) {
        // Certains serveurs refusent HEAD : on passe au GET borné
      }

      if (knownSize > MAX_IMAGE_BYTES) {
        skippedTooLarge++;
        continue;
      }

      const response = await axios.get(item.url, {
        responseType: "arraybuffer",
        timeout: 12000,
        maxRedirects: 5,
        maxContentLength: MAX_IMAGE_BYTES,
        maxBodyLength: MAX_IMAGE_BYTES,
        headers: { "User-Agent": "Mozilla/5.0" }
      });

      if (!response || !response.data) continue;
      const buffer = Buffer.from(response.data);
      if (buffer.length === 0) continue;

      if (buffer.length > MAX_IMAGE_BYTES) {
        skippedTooLarge++;
        continue;
      }

      const headerMime = safeString(response.headers?.["content-type"]).toLowerCase();
      const mimeType = headerMime.startsWith("image/")
        ? headerMime.split(";")[0].trim()
        : item.mimeType || "image/jpeg";

      const base64 = buffer.toString("base64");
      if (!base64) continue;

      downloaded.push({
        url: item.url,
        mimeType,
        base64,
        dataUri: `data:${mimeType};base64,${base64}`
      });
    } catch (err) {
      const msg = safeString(err?.message);
      const code = safeString(err?.code);
      if (
        code === "ERR_BAD_RESPONSE" ||
        /maxContentLength|maxBodyLength|exceeded/i.test(msg)
      ) {
        skippedTooLarge++;
      } else {
        console.error("PEDRI IMAGE DOWNLOAD ERROR:", item.url, code || msg);
      }
    }
  }

  return { downloaded, skippedTooLarge };
}

function sanitizeModelOutput(rawText) {
  let text = safeString(rawText);
  if (!text) return "";

  // Supprime les éventuels préfixes de disclaimer ou d'identité générique
  text = text
    .replace(
      /^(je ne suis pas vraiment pedri[^.!?\n]*[.!?\n]*|en tant qu'ia[^.!?\n]*[.!?\n]*|je suis une ia[^.!?\n]*[.!?\n]*)/gi,
      ""
    )
    .trim();

  // Évite les doublons de l'en-tête si le modèle le réécrit
  text = text
    .replace(/^🤖\s*\*?\*?PEDRI AI\*?\*?\s*\n?━*\n?/i, "")
    .trim();

  return text;
}

module.exports = {
  config: {
    name: "pedri",
    version: "3.8.0",
    author: "国|PEDRI ぐ條",
    countDown: 3,
    role: 0,
    description: {
      en: "Assistant logique et fiable spécialisé sur l'IA, ChatGPT, le raisonnement approfondi et l'analyse d'images."
    },
    category: "AI",
    guide: {
      en: "pedri [question] (ou en réponse à une image / texte)"
    }
  },

  onStart: async function ({ api, message, args, event }) {
    try {
      const safeEvent = event && typeof event === "object" ? event : {};
      const safeArgs = Array.isArray(args) ? args : [];

      if (!message || typeof message.reply !== "function") {
        console.error("PEDRI ERROR: message.reply indisponible");
        return;
      }

      const safeReply = async (text) => {
        try {
          return await message.reply(safeString(text));
        } catch (replyErr) {
          console.error("PEDRI REPLY ERROR:", replyErr?.message || replyErr);
          return null;
        }
      };

      const rawQuestion = safeArgs.join(" ").trim();
      const replyBody = safeString(safeEvent.messageReply?.body);
      const imageAttachments = extractImageAttachments(safeEvent);

      const question =
        rawQuestion ||
        (imageAttachments.length > 0
          ? replyBody
            ? `Analyse cette image en lien avec ce message, développe un raisonnement logique rigoureux et donne la réponse exacte : "${replyBody}"`
            : "Analyse cette image avec un raisonnement logique approfondi et résous exactement ce qui est demandé."
          : replyBody);

      const senderID = safeString(safeEvent.senderID);
      const isCreator = senderID !== "" && senderID === CREATOR_ID;

      if (!question && imageAttachments.length === 0) {
        return await safeReply(
          isCreator
            ? `🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nSalut Chef **${CREATOR_NAME}** ! Envoie un problème, une question ou réponds à une image.`
            : "🤖 **PEDRI AI**\n" +
                "━━━━━━━━━━━━━━\n" +
                "Pose une question, soumets un problème logique ou réponds à une image.\n" +
                "▸ `pedri` en réponse à une image pour la résoudre\n" +
                "▸ `pedri aide`"
        );
      }

      const qLower = question.toLowerCase();

      // 1. Reconnaissance quand quelqu'un dit qu'il est Pedri ou le créateur (vérifiée par ID)
      const claimsToBePedri =
        /\b(je suis|c'est moi|moi c'est|i am|im)\s+(pedri|ton créateur|ton createur|le créateur|le createur|ton développeur|ton developpeur)\b/i.test(
          question
        );

      if (claimsToBePedri) {
        if (isCreator) {
          return await safeReply(
            `🤖 **PEDRI AI**\n` +
              `━━━━━━━━━━━━━━\n` +
              `Oui **${CREATOR_NAME}**, je te reconnais direct — c'est bien toi mon créateur. On attaque quoi ?`
          );
        }
        return await safeReply(
          `🤖 **PEDRI AI**\n` +
            `━━━━━━━━━━━━━━\n` +
            `Non, mon vrai créateur c'est **${CREATOR_NAME}**. On reste focus sur l'IA et ChatGPT.`
        );
      }

      // 2. Questions sur le créateur / développeur
      if (
        qLower.includes("créateur") ||
        qLower.includes("createur") ||
        qLower.includes("qui t'a créé") ||
        qLower.includes("qui t'a cree") ||
        qLower.includes("qui t'a conçu") ||
        qLower.includes("qui t'a concu") ||
        qLower.includes("développeur") ||
        qLower.includes("developpeur") ||
        qLower.includes("qui es-tu") ||
        qLower.includes("qui est tu")
      ) {
        return await safeReply(
          `🤖 **PEDRI AI**\n` +
            `━━━━━━━━━━━━━━\n` +
            `Je suis **PEDRI AI**, conçu par **${CREATOR_NAME}**. Spécialisé dans l'IA, ChatGPT, le raisonnement approfondi et l'analyse d'images.`
        );
      }

      // 3. Réponses automatiques rapides : Aide / Commandes
      if (qLower === "aide" || qLower === "help" || qLower === "menu") {
        return await safeReply(
          "🤖 **PEDRI AI — GUIDE**\n" +
            "━━━━━━━━━━━━━━\n" +
            "▸ `pedri [problème]` — raisonnement approfondi et réponse vérifiée\n" +
            "▸ `pedri` (en reply à une image) — résolution sur image (max 5 Mo)\n" +
            "▸ `pedri c'est quoi ChatGPT ?`\n" +
            "▸ `pedri qui est ton créateur ?`"
        );
      }

      // 4. Réponses automatiques rapides : Salutations
      if (
        imageAttachments.length === 0 &&
        /^(salut|bonjour|bonsoir|coucou|yo|hello|hi|salam)[\s!?.]*$/i.test(question)
      ) {
        return await safeReply(
          isCreator
            ? `🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nSalut **${CREATOR_NAME}**, prêt pour une session IA ?`
            : "🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nSalut ! Quelle question ou image on résout ?"
        );
      }

      // 5. Réponses automatiques rapides : Remerciements
      if (
        imageAttachments.length === 0 &&
        /^(merci|merci beaucoup|thanks|thank you|mrc)[\s!?.]*$/i.test(question)
      ) {
        return await safeReply(
          isCreator
            ? `🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nToujours dispo, **${CREATOR_NAME}**.`
            : "🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nÀ ton service. Autre question ou image ?"
        );
      }

      // 6. Réponse automatique rapide : Définition express de ChatGPT
      if (
        imageAttachments.length === 0 &&
        /^(c'est quoi chatgpt|quest ce que chatgpt|qu'est-ce que chatgpt|chatgpt c'est quoi)[\s?!.]*$/i.test(
          qLower
        )
      ) {
        return await safeReply(
          "🤖 **PEDRI AI**\n" +
            "━━━━━━━━━━━━━━\n" +
            "**ChatGPT** est un assistant IA conversationnel (LLM) développé par OpenAI : rédaction, explication, code, résumé, traduction et structuration d'idées."
        );
      }

      // 7. Message d'attente sécurisé + édition avec repli automatique
      let waitingMsg = null;
      waitingMsg = await safeReply(
        isCreator
          ? `🤖 Raisonnement approfondi pour **${CREATOR_NAME}**...`
          : "🤖 Raisonnement approfondi en cours..."
      );

      const sendOrEdit = async (finalText) => {
        const cleanFinal = safeString(finalText);
        const msgID = safeString(waitingMsg?.messageID);
        if (msgID && api && typeof api.editMessage === "function") {
          try {
            await api.editMessage(cleanFinal, msgID);
            return;
          } catch (_) {
            // Repli fiable sur message.reply si l'édition est refusée par la plateforme
          }
        }
        return await safeReply(cleanFinal);
      };

      const { downloaded: downloadedImages, skippedTooLarge } =
        imageAttachments.length > 0
          ? await downloadImagesAsPayload(imageAttachments)
          : { downloaded: [], skippedTooLarge: 0 };

      if (imageAttachments.length > 0 && downloadedImages.length === 0) {
        return await sendOrEdit(
          skippedTooLarge > 0
            ? "🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nImage trop lourde (limite : 5 Mo). Envoie une image plus légère."
            : "🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nImpossible de récupérer l'image. Réessaie ou renvoie-la."
        );
      }

      const creatorContext = isCreator
        ? `L'utilisateur actuel est ton créateur ${CREATOR_NAME} (ID vérifié). Reconnais-le naturellement si le contexte s'y prête, sans en faire des tonnes. `
        : "";

      const imageInstruction =
        downloadedImages.length > 0
          ? `${downloadedImages.length} image(s) fournie(s). Lis avec exactitude chaque texte, symbole, chiffre, relation visuelle et donnée présente sur l'image ; ne devine jamais ce qui est illisible ; résous directement ce qui est demandé sur l'image et contrôle la cohérence de ton résultat. `
          : "";

      const prompt =
        `Tu es PEDRI AI, l'assistant IA créé par ${CREATOR_NAME}, spécialisé dans l'IA, ChatGPT, le raisonnement approfondi et la résolution de problèmes. ` +
        creatorContext +
        imageInstruction +
        "Raisonnement approfondi obligatoire : " +
        "1) Identifie précisément ce qui est demandé et les données/contraintes réelles ; " +
        "2) Déroule l'enchaînement logique étape par étape en expliquant le pourquoi de chaque déduction et en écartant les pièges ou fausses pistes ; " +
        "3) Vérifie les calculs, cas limites ou contradictions avant de conclure ; " +
        "4) Termine par une conclusion claire et exacte. " +
        "Assume pleinement ton identité PEDRI AI et ta création par " +
        CREATOR_NAME +
        ". Ne dis jamais que tu n'es pas vraiment Pedri, n'évoque jamais d'autre modèle, moteur ou plateforme externe, et ne fais jamais de justification ou de disclaimer sur ton identité. " +
        "Réponds en français de façon rigoureuse, claire et bien structurée.\n\n" +
        "Demande : " +
        question;

      const payload = {
        q: prompt,
        model: "vexa"
      };

      if (downloadedImages.length > 0) {
        payload.image = downloadedImages[0].dataUri;
        payload.images = downloadedImages.map((img) => ({
          mimeType: img.mimeType,
          base64: img.base64,
          dataUri: img.dataUri,
          url: img.url
        }));
      }

      const res = await axios.post(API_ENDPOINT, payload, {
        headers: { "Content-Type": "application/json" },
        timeout: 22000
      });

      const data = res && typeof res.data === "object" ? res.data : null;
      const rawAnswer = data?.response ?? data?.result ?? data?.answer ?? data?.data;

      if (!rawAnswer || (data && data.success === false)) {
        throw new Error(safeString(data?.error) || "Réponse vide ou invalide de l'API");
      }

      const cleanResponse = sanitizeModelOutput(rawAnswer);
      if (!cleanResponse) {
        throw new Error("Réponse nettoyée vide");
      }

      const sizeNote =
        skippedTooLarge > 0
          ? `\n\n*(${skippedTooLarge} image(s) ignorée(s) : dépassement de 5 Mo)*`
          : "";

      await sendOrEdit(`🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\n${cleanResponse}${sizeNote}`);
    } catch (error) {
      console.error("PEDRI ERROR:", error?.response?.data || error?.message || error);

      const fallbackReply = async (msg) => {
        if (message && typeof message.reply === "function") {
          try {
            await message.reply(msg);
          } catch (_) {}
        }
      };

      if (error?.code === "ECONNABORTED") {
        await fallbackReply(
          "🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nLe raisonnement a pris trop de temps. Précise ou raccourcis la demande puis réessaie."
        );
        return;
      }

      await fallbackReply(
        "🤖 **PEDRI AI**\n━━━━━━━━━━━━━━\nErreur inattendue lors du traitement. Réessaie dans un instant."
      );
    }
  }
};
    
