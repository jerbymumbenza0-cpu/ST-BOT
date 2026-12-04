const axios = require("axios");

const BOT_NAME = "PEDRI AI";
const DEVELOPER_NAME = "Pedri";
const API_ENDPOINT = "https://vexa-ai.pages.dev/query";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo max par image
const MAX_IMAGES = 3;

function safeString(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function formatCard(title, body) {
  const cleanTitle = safeString(title) || BOT_NAME;
  const cleanBody = safeString(body);
  const line = "━━━━━━━━━━━━━━";
  return cleanBody
    ? `🧠 **${cleanTitle}**\n${line}\n${cleanBody}`
    : `🧠 **${cleanTitle}**\n${line}`;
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
        // Certains serveurs refusent HEAD : repli sur GET borné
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

function extractAnswerFromResponseData(rawData) {
  if (typeof rawData === "string") {
    return safeString(rawData);
  }
  if (!rawData || typeof rawData !== "object") {
    return "";
  }

  const candidate =
    rawData.response ??
    rawData.result ??
    rawData.answer ??
    rawData.data ??
    rawData.output ??
    rawData.message ??
    rawData.text;

  if (typeof candidate === "string") {
    return safeString(candidate);
  }
  if (candidate && typeof candidate === "object") {
    return safeString(
      candidate.text ?? candidate.content ?? candidate.message ?? candidate.response
    );
  }
  return "";
}

function polishResponseText(rawText) {
  let text = safeString(rawText);
  if (!text) return "";

  text = text
    .replace(/^🧠\s*\*?\*?PEDRI AI(?:\s*—\s*[^*\n]+)?\*?\*?\s*\n?━*\n?/i, "")
    .replace(/^🤖\s*\*?\*?PEDRI AI(?:\s*—\s*[^*\n]+)?\*?\*?\s*\n?━*\n?/i, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

module.exports = {
  config: {
    name: "pedri",
    version: "4.1.0",
    author: DEVELOPER_NAME,
    countDown: 3,
    role: 0,
    description: {
      en: "Assistant intelligent développé par Pedri, orienté réflexion approfondie, présentation soignée et analyse d'images."
    },
    category: "AI",
    guide: {
      en: "pedri [question] (ou en réponse à une image / texte)"
    }
  },

  onStart: async function ({ api, message, args, event }) {
    const safeEvent = event && typeof event === "object" ? event : {};
    const safeArgs = Array.isArray(args) ? args : [];

    const safeReply = async (text) => {
      const content = safeString(text);
      if (!content) return null;

      if (message && typeof message.reply === "function") {
        try {
          return await message.reply(content);
        } catch (replyErr) {
          console.error("PEDRI REPLY ERROR:", replyErr?.message || replyErr);
        }
      }

      if (
        api &&
        typeof api.sendMessage === "function" &&
        safeString(safeEvent.threadID)
      ) {
        try {
          return await api.sendMessage(content, safeEvent.threadID);
        } catch (sendErr) {
          console.error("PEDRI SEND ERROR:", sendErr?.message || sendErr);
        }
      }

      return null;
    };

    try {
      const rawQuestion = safeArgs.join(" ").trim();
      const replyBody = safeString(safeEvent.messageReply?.body);
      const imageAttachments = extractImageAttachments(safeEvent);

      const question =
        rawQuestion ||
        (imageAttachments.length > 0
          ? replyBody
            ? `Analyse cette image en lien avec ce message, développe une réflexion structurée et rigoureuse, puis donne une réponse précise : "${replyBody}"`
            : "Analyse cette image avec une réflexion structurée et rigoureuse et résous précisément ce qui est demandé."
          : replyBody);

      if (!question && imageAttachments.length === 0) {
        return await safeReply(
          formatCard(
            BOT_NAME,
            `Je suis **${BOT_NAME}**, développé par **${DEVELOPER_NAME}**.\n\n` +
              "• **Question / problème** : `pedri [ta demande]`\n" +
              "• **Analyse d'image** : `pedri` en réponse à une image (max 5 Mo)\n" +
              "• **Guide** : `pedri aide`"
          )
        );
      }

      const qLower = question.toLowerCase();

      // Identité et développeur
      if (
        /\b(qui es-tu|qui est tu|tu es qui|ton nom|développeur|developpeur|créateur|createur|qui t'a fait|qui t'a créé|qui t'a cree|qui t'a développé|qui t'a developpe)\b/i.test(
          question
        )
      ) {
        return await safeReply(
          formatCard(
            BOT_NAME,
            `Je suis **${BOT_NAME}**, un assistant développé par **${DEVELOPER_NAME}**.\n\n` +
              "Mon rôle est d'analyser tes demandes avec méthode, d'examiner les nuances utiles et de proposer des réponses claires et soignées."
          )
        );
      }

      // Guide rapide
      if (qLower === "aide" || qLower === "help" || qLower === "menu") {
        return await safeReply(
          formatCard(
            `${BOT_NAME} — Guide`,
            "• `pedri [question]` — réflexion structurée et réponse détaillée\n" +
              "• `pedri` (en réponse à une image) — lecture et résolution visuelle (max 5 Mo)\n" +
              "• `pedri qui t'a développé ?` — présentation de l'assistant"
          )
        );
      }

      // Salutations
      if (
        imageAttachments.length === 0 &&
        /^(salut|bonjour|bonsoir|coucou|yo|hello|hi|salam)[\s!?.]*$/i.test(question)
      ) {
        return await safeReply(
          formatCard(
            BOT_NAME,
            `Bonjour ! Je suis **${BOT_NAME}**, développé par **${DEVELOPER_NAME}**.\n` +
              "Quel sujet ou problème souhaites-tu qu'on examine ensemble ?"
          )
        );
      }

      // Remerciements
      if (
        imageAttachments.length === 0 &&
        /^(merci|merci beaucoup|thanks|thank you|mrc)[\s!?.]*$/i.test(question)
      ) {
        return await safeReply(
          formatCard(
            BOT_NAME,
            "Avec plaisir. Si tu as une autre question ou une image à analyser, je reste à ta disposition."
          )
        );
      }

      // Message de réflexion affiché avant traitement
      const thinkingText =
        imageAttachments.length > 0
          ? formatCard(
              BOT_NAME,
              "🔎 **Réflexion en cours...**\nExamen de l'image, vérification des indices et structuration de la réponse."
            )
          : formatCard(
              BOT_NAME,
              "🔎 **Réflexion en cours...**\nAnalyse de la demande, pesée des hypothèses et mise en forme de la réponse."
            );

      const waitingMsg = await safeReply(thinkingText);

      const deliverFinal = async (finalText) => {
        const cleanFinal = safeString(finalText);
        if (!cleanFinal) return null;

        const msgID = safeString(waitingMsg?.messageID);
        if (msgID && api && typeof api.editMessage === "function") {
          try {
            await api.editMessage(cleanFinal, msgID);
            return waitingMsg;
          } catch (_) {
            // Repli propre vers une nouvelle réponse si l'édition échoue
          }
        }
        return await safeReply(cleanFinal);
      };

      const { downloaded: downloadedImages, skippedTooLarge } =
        imageAttachments.length > 0
          ? await downloadImagesAsPayload(imageAttachments)
          : { downloaded: [], skippedTooLarge: 0 };

      if (imageAttachments.length > 0 && downloadedImages.length === 0) {
        return await deliverFinal(
          formatCard(
            BOT_NAME,
            skippedTooLarge > 0
              ? "L'image dépasse la limite autorisée de **5 Mo**. Envoie une version plus légère pour que je puisse l'analyser."
              : "Impossible de récupérer l'image pour le moment. Réessaie ou renvoie-la directement."
          )
        );
      }

      const imageInstruction =
        downloadedImages.length > 0
          ? `${downloadedImages.length} image(s) fournie(s). Observe attentivement chaque texte, chiffre, symbole, détail visuel et contexte ; n'invente rien d'invisible ; relie les éléments observés à la demande et vérifie la cohérence de ta conclusion. `
          : "";

      const prompt =
        `Tu es ${BOT_NAME}, un assistant développé par ${DEVELOPER_NAME}. Si l'on te demande qui tu es ou qui t'a développé, indique clairement que tu es ${BOT_NAME} et que tu as été développé par ${DEVELOPER_NAME}. ` +
        imageInstruction +
        "Méthode de réflexion obligatoire : " +
        "1) Cerne précisément l'enjeu de la demande, les contraintes et les nuances importantes ; " +
        "2) Compare les pistes ou déductions pertinentes en écartant les raccourcis trompeurs ; " +
        "3) Vérifie la logique, les limites ou exceptions éventuelles avant de conclure ; " +
        "4) Présente une réponse soignée, claire, aérée et bien structurée avec des paragraphes courts ou des puces lisibles quand c'est utile. " +
        "Réponds en français.\n\n" +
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
        timeout: 25000
      });

      const rawAnswer = extractAnswerFromResponseData(res?.data);
      if (
        !rawAnswer ||
        (res?.data &&
          typeof res.data === "object" &&
          res.data.success === false)
      ) {
        const apiErr =
          res?.data && typeof res.data === "object"
            ? safeString(res.data.error)
            : "";
        throw new Error(apiErr || "Réponse vide ou invalide de l'API");
      }

      const cleanResponse = polishResponseText(rawAnswer);
      if (!cleanResponse) {
        throw new Error("Réponse vide après mise en forme");
      }

      const sizeNote =
        skippedTooLarge > 0
          ? `\n\n*Note : ${skippedTooLarge} image(s) ignorée(s) car supérieure(s) à 5 Mo.*`
          : "";

      await deliverFinal(formatCard(BOT_NAME, `${cleanResponse}${sizeNote}`));
    } catch (error) {
      console.error("PEDRI ERROR:", error?.response?.data || error?.message || error);

      if (error?.code === "ECONNABORTED") {
        await safeReply(
          formatCard(
            BOT_NAME,
            "La réflexion a pris trop de temps. Reformule ou raccourcis ta demande, puis réessaie."
          )
        );
        return;
      }

      await safeReply(
        formatCard(
          BOT_NAME,
          "Une erreur est survenue lors du traitement de ta demande. Réessaie dans un instant."
        )
      );
    }
  }
};
          
