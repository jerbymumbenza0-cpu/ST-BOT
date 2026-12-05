const axios = require("axios");

const BOT_NAME = "VEXA AI";
const API_ENDPOINT = "https://vexa-ai.pages.dev/query";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo max par image
const MAX_IMAGES = 3;
const MAX_HISTORY_TURNS = 8; // Nombre de messages conservés dans le fil
const REPLY_SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

const replySessions = new Map();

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
        console.error("VEXA IMAGE DOWNLOAD ERROR:", item.url, code || msg);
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
    .replace(/^🧠\s*\*?\*?(?:VEXA AI|PEDRI AI)(?:\s*—\s*[^*\n]+)?\*?\*?\s*\n?━*\n?/i, "")
    .replace(/^🤖\s*\*?\*?(?:VEXA AI|PEDRI AI)(?:\s*—\s*[^*\n]+)?\*?\*?\s*\n?━*\n?/i, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [key, session] of replySessions.entries()) {
    if (!session || now - session.updatedAt > REPLY_SESSION_TTL_MS) {
      replySessions.delete(key);
    }
  }
}

function getSession(sessionKey) {
  cleanupExpiredSessions();
  if (!sessionKey) return null;
  return replySessions.get(sessionKey) || null;
}

function saveSession(sessionKey, sessionData) {
  if (!sessionKey) return;
  const trimmedHistory = Array.isArray(sessionData.history)
    ? sessionData.history.slice(-MAX_HISTORY_TURNS)
    : [];
  replySessions.set(sessionKey, {
    ...sessionData,
    history: trimmedHistory,
    updatedAt: Date.now()
  });
}

function clearSession(sessionKey, event) {
  const keys = new Set();
  if (sessionKey) keys.add(sessionKey);

  const safeEvent = event && typeof event === "object" ? event : {};
  const threadId = safeString(safeEvent.threadID);
  const senderId = safeString(safeEvent.senderID);
  const replyTargetId = safeString(safeEvent.messageReply?.messageID);
  const msgId = extractMessageId(null, safeEvent);

  if (threadId && senderId) keys.add(`${threadId}:${senderId}`);
  if (replyTargetId) keys.add(replyTargetId);
  if (msgId) keys.add(msgId);

  for (const [key, session] of replySessions.entries()) {
    if (
      keys.has(key) ||
      (threadId && senderId && session?.ownerKey === `${threadId}:${senderId}`)
    ) {
      replySessions.delete(key);
    }
  }
}

function isResetCommand(text) {
  const normalized = safeString(text).toLowerCase();
  return /^(reset|nouveau|clear|effacer|restart|recommencer)[\s!?.]*$/i.test(
    normalized
  );
}

function extractMessageId(sentMsg, event) {
  return (
    safeString(sentMsg?.messageID) ||
    safeString(sentMsg?.messageId) ||
    safeString(sentMsg?.id) ||
    safeString(event?.messageID) ||
    safeString(event?.messageId)
  );
}

function buildPrompt(question, hasImages, imageCount, history = []) {
  const base =
    "Réponds en français, de façon directe et proportionnée à la demande : court et net pour une question simple, plus détaillé uniquement si le sujet l'exige.";

  const parts = [base];

  if (Array.isArray(history) && history.length > 0) {
    const formattedHistory = history
      .map((turn) => `${turn.role === "user" ? "Élève" : "VEXA AI"} : ${turn.text}`)
      .join("\n");
    parts.push(`Contexte de la discussion en cours :\n${formattedHistory}`);
  }

  if (hasImages) {
    parts.push(
      `Image(s) fournie(s) (${imageCount}). ` +
        "Lis l'énoncé ou le devoir visible sans rien inventer (signale si un passage est illisible). " +
        "Donne les étapes utiles puis la réponse finale clairement."
    );
  } else if (Array.isArray(history) && history.length > 0) {
    parts.push(
      "Poursuis la conversation ou le devoir en cours avec l'élève : vérifie ses essais, guide-le étape par étape et réponds clairement."
    );
  }

  parts.push(`Message actuel :\n${question}`);
  return parts.join("\n\n");
}

function createSafeReply(api, message, event) {
  const safeEvent = event && typeof event === "object" ? event : {};
  return async function safeReply(text) {
    const content = safeString(text);
    if (!content) return null;

    if (message && typeof message.reply === "function") {
      try {
        return await message.reply(content);
      } catch (replyErr) {
        console.error("VEXA REPLY ERROR:", replyErr?.message || replyErr);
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
        console.error("VEXA SEND ERROR:", sendErr?.message || sendErr);
      }
    }

    return null;
  };
}

async function runConversationTurn({
  api,
  message,
  event,
  questionText,
  previousSession,
  isFollowUpReply
}) {
  const safeEvent = event && typeof event === "object" ? event : {};
  const safeReply = createSafeReply(api, message, safeEvent);

  const threadId = safeString(safeEvent.threadID);
  const senderId = safeString(safeEvent.senderID);
  const ownerKey = threadId && senderId ? `${threadId}:${senderId}` : "";

  if (isResetCommand(questionText)) {
    clearSession(ownerKey, safeEvent);
    return await safeReply(
      formatCard(
        BOT_NAME,
        "Discussion réinitialisée. Tu peux envoyer un nouveau sujet ou une nouvelle photo de devoir."
      )
    );
  }

  const replyBody = safeString(safeEvent.messageReply?.body);
  const currentImages = extractImageAttachments(safeEvent);
  const storedImages =
    isFollowUpReply && Array.isArray(previousSession?.images)
      ? previousSession.images
      : [];

  const question =
    safeString(questionText) ||
    (currentImages.length > 0
      ? replyBody
        ? `Traite ce devoir ou cette image avec cette précision : "${replyBody}"`
        : "Lis et résous l'exercice ou la question sur cette image."
      : isFollowUpReply
        ? "Continue l'exercice ou la discussion à partir du message précédent."
        : replyBody);

  if (!question && currentImages.length === 0 && storedImages.length === 0) {
    return await safeReply(
      formatCard(
        BOT_NAME,
        `Je suis **${BOT_NAME}**.\n\n` +
          "• **Question / devoir** : `vexa [ta demande]`\n" +
          "• **Devoir par image** : `vexa` en réponse à une photo (max 5 Mo)\n" +
          "• **Continuer ensemble** : réponds directement à mon message\n" +
          "• **Réinitialiser** : `vexa reset` (ou `nouveau` / `clear`)"
      )
    );
  }

  const qLower = question.toLowerCase();

  if (!isFollowUpReply && (qLower === "aide" || qLower === "help" || qLower === "menu")) {
    return await safeReply(
      formatCard(
        `${BOT_NAME} — Guide`,
        "• `vexa [question]` — réponse directe ou explication détaillée\n" +
          "• `vexa` (en réponse à une image) — lecture d'énoncé et résolution (max 5 Mo)\n" +
          "• **Réponse directe à un message de VEXA AI** — pour discuter ou poursuivre un devoir ensemble\n" +
          "• `vexa reset` / `vexa nouveau` / `vexa clear` — efface la discussion en cours"
      )
    );
  }

  if (
    !isFollowUpReply &&
    currentImages.length === 0 &&
    /^(salut|bonjour|bonsoir|coucou|yo|hello|hi|salam)[\s!?.]*$/i.test(question)
  ) {
    return await safeReply(
      formatCard(
        BOT_NAME,
        `Bonjour ! Je suis **${BOT_NAME}**. Pose ta question ou envoie une photo de devoir.`
      )
    );
  }

  if (
    !isFollowUpReply &&
    currentImages.length === 0 &&
    /^(merci|merci beaucoup|thanks|thank you|mrc)[\s!?.]*$/i.test(question)
  ) {
    return await safeReply(
      formatCard(
        BOT_NAME,
        "Avec plaisir. Si tu veux continuer ce devoir ou poser une autre question, réponds à ce message."
      )
    );
  }

  const hasAnyImage = currentImages.length > 0 || storedImages.length > 0;
  const thinkingText = hasAnyImage
    ? formatCard(BOT_NAME, "🔎 **Lecture de l'image en cours...**")
    : formatCard(BOT_NAME, "🔎 **Recherche de la réponse...**");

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

  let activeImages = storedImages;
  let skippedTooLarge = 0;

  if (currentImages.length > 0) {
    const downloadResult = await downloadImagesAsPayload(currentImages);
    if (downloadResult.downloaded.length === 0) {
      return await deliverFinal(
        formatCard(
          BOT_NAME,
          downloadResult.skippedTooLarge > 0
            ? "L'image dépasse la limite de **5 Mo**. Envoie une version plus légère."
            : "Impossible de récupérer l'image pour le moment. Réessaie ou renvoie-la directement."
        )
      );
    }
    activeImages = downloadResult.downloaded;
    skippedTooLarge = downloadResult.skippedTooLarge;
  }

  const baseHistory = Array.isArray(previousSession?.history)
    ? previousSession.history
    : [];

  const prompt = buildPrompt(
    question,
    activeImages.length > 0,
    activeImages.length,
    baseHistory
  );

  const payload = {
    q: prompt,
    model: "vexa"
  };

  if (activeImages.length > 0) {
    payload.image = activeImages[0].dataUri;
    payload.images = activeImages.map((img) => ({
      mimeType: img.mimeType,
      base64: img.base64,
      dataUri: img.dataUri,
      url: img.url
    }));
  }

  try {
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

    const finalCardText = formatCard(BOT_NAME, `${cleanResponse}${sizeNote}`);
    const sentFinal = await deliverFinal(finalCardText);

    const updatedHistory = [
      ...baseHistory,
      { role: "user", text: question },
      { role: "assistant", text: cleanResponse }
    ];

    const sessionData = {
      ownerKey,
      history: updatedHistory,
      images: activeImages
    };

    const finalMsgId = extractMessageId(sentFinal, safeEvent);
    const replyTargetId = safeString(safeEvent.messageReply?.messageID);

    if (finalMsgId) saveSession(finalMsgId, sessionData);
    if (replyTargetId) saveSession(replyTargetId, sessionData);
    if (ownerKey) saveSession(ownerKey, sessionData);

    return sentFinal;
  } catch (error) {
    console.error("VEXA ERROR:", error?.response?.data || error?.message || error);

    if (error?.code === "ECONNABORTED") {
      await safeReply(
        formatCard(
          BOT_NAME,
          "La requête a pris trop de temps. Réessaie avec une demande plus courte."
        )
      );
      return null;
    }

    await safeReply(
      formatCard(
        BOT_NAME,
        "Une erreur est survenue lors du traitement de ta demande. Réessaie dans un instant."
      )
    );
    return null;
  }
}

module.exports = {
  config: {
    name: "vexa",
    version: "4.5.0",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 0,
    description: {
      en: "Assistant direct, discussion suivie via réponse, résolution de devoirs par image et réinitialisation de session."
    },
    category: "AI",
    guide: {
      en: "vexa [question ou consigne] | vexa reset (nouveau / clear) | réponds aux messages pour continuer"
    }
  },

  onStart: async function ({ api, message, args, event }) {
    const safeEvent = event && typeof event === "object" ? event : {};
    const safeArgs = Array.isArray(args) ? args : [];
    const rawQuestion = safeArgs.join(" ").trim();

    const ownerKey =
      safeString(safeEvent.threadID) && safeString(safeEvent.senderID)
        ? `${safeString(safeEvent.threadID)}:${safeString(safeEvent.senderID)}`
        : "";
    const existingSession =
      getSession(safeString(safeEvent.messageReply?.messageID)) ||
      getSession(ownerKey);

    await runConversationTurn({
      api,
      message,
      event: safeEvent,
      questionText: rawQuestion,
      previousSession: existingSession,
      isFollowUpReply: false
    });
  },

  onReply: async function ({ api, message, args, event }) {
    const safeEvent = event && typeof event === "object" ? event : {};
    const safeArgs = Array.isArray(args) ? args : [];
    const rawBody =
      safeArgs.length > 0 ? safeArgs.join(" ").trim() : safeString(safeEvent.body);

    const replyTargetId = safeString(safeEvent.messageReply?.messageID);
    const ownerKey =
      safeString(safeEvent.threadID) && safeString(safeEvent.senderID)
        ? `${safeString(safeEvent.threadID)}:${safeString(safeEvent.senderID)}`
        : "";

    const existingSession =
      getSession(replyTargetId) || getSession(ownerKey);

    await runConversationTurn({
      api,
      message,
      event: safeEvent,
      questionText: rawBody,
      previousSession: existingSession,
      isFollowUpReply: true
    });
  }
};
        
