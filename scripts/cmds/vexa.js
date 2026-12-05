const axios = require("axios");

const BOT_NAME = "VEXA AI";
const API_ENDPOINT = "https://vexa-ai.pages.dev/query";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo max par image
const MAX_IMAGES = 3;
const MAX_HISTORY_TURNS = 10; // Nombre de tours conservés dans le fil
const REPLY_SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

const replySessions = new Map();
const botMessageOwners = new Map(); // botMessageID -> { ownerKey, sessionKey }
const processedEvents = new Set(); // Anti-doublon onChat / onStart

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
          timeout: 6000,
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
        timeout: 15000,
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
  for (const [msgId, meta] of botMessageOwners.entries()) {
    if (!meta || now - meta.updatedAt > REPLY_SESSION_TTL_MS) {
      botMessageOwners.delete(msgId);
    }
  }
}

function getSession(sessionKey) {
  cleanupExpiredSessions();
  if (!sessionKey) return null;
  return replySessions.get(sessionKey) || null;
}

function findSessionForEvent(event) {
  cleanupExpiredSessions();
  const safeEvent = event && typeof event === "object" ? event : {};
  const threadId = safeString(safeEvent.threadID);
  const senderId = safeString(safeEvent.senderID);
  const ownerKey = threadId && senderId ? `${threadId}:${senderId}` : "";
  const replyTargetId = safeString(safeEvent.messageReply?.messageID);

  if (replyTargetId) {
    const direct = replySessions.get(replyTargetId);
    if (direct) return direct;

    const ownerMeta = botMessageOwners.get(replyTargetId);
    if (ownerMeta?.sessionKey && replySessions.has(ownerMeta.sessionKey)) {
      return replySessions.get(ownerMeta.sessionKey);
    }
    if (ownerMeta?.ownerKey && replySessions.has(ownerMeta.ownerKey)) {
      return replySessions.get(ownerMeta.ownerKey);
    }
  }

  if (ownerKey && replySessions.has(ownerKey)) {
    return replySessions.get(ownerKey);
  }

  return null;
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

function registerBotMessage(botMsgId, ownerKey, sessionKey) {
  const cleanId = safeString(botMsgId);
  if (!cleanId) return;
  botMessageOwners.set(cleanId, {
    ownerKey: safeString(ownerKey),
    sessionKey: safeString(sessionKey),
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

  for (const [bMsgId, meta] of botMessageOwners.entries()) {
    if (
      keys.has(bMsgId) ||
      keys.has(meta?.sessionKey) ||
      (threadId && senderId && meta?.ownerKey === `${threadId}:${senderId}`)
    ) {
      botMessageOwners.delete(bMsgId);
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
  function isReplyToBotMessage(api, event) {
  const safeEvent = event && typeof event === "object" ? event : {};
  const replyTargetId = safeString(safeEvent.messageReply?.messageID);
  if (!replyTargetId) return false;

  if (botMessageOwners.has(replyTargetId)) return true;

  const botId =
    safeString(api?.getCurrentUserID?.()) ||
    safeString(
      safeEvent.messageReply?.senderID &&
        safeEvent.messageReply.senderID === safeEvent.botID
        ? safeEvent.messageReply.senderID
        : ""
    );

  const replySenderId = safeString(
    safeEvent.messageReply?.senderID || safeEvent.messageReply?.author
  );

  if (botId && replySenderId && botId === replySenderId) {
    return true;
  }

  return false;
}

function parseNoPrefixTrigger(rawBody) {
  const trimmed = safeString(rawBody);
  if (!trimmed) return { matched: false, rest: "" };

  const match = trimmed.match(/^[!/.#?]*vexa(?:\s+([\s\S]*))?$/i);
  if (!match) return { matched: false, rest: "" };

  return {
    matched: true,
    rest: safeString(match[1] || "")
  };
}

function markAndCheckDuplicate(event) {
  const safeEvent = event && typeof event === "object" ? event : {};
  const eventId =
    safeString(safeEvent.messageID) ||
    safeString(safeEvent.messageId) ||
    `${safeString(safeEvent.threadID)}:${safeString(safeEvent.senderID)}:${safeString(safeEvent.body)}:${safeString(safeEvent.timestamp || "")}`;

  if (!eventId) return false;
  if (processedEvents.has(eventId)) return true;

  processedEvents.add(eventId);
  if (processedEvents.size > 500) {
    const first = processedEvents.values().next().value;
    processedEvents.delete(first);
  }
  return false;
}

function buildPrompt(question, hasImages, imageCount, history = []) {
  const base =
    "Tu es VEXA AI, un assistant pédagogique clair et fiable. " +
    "Réponds en français, de façon directe et proportionnée à la demande : court et net pour une question simple, structuré et détaillé quand il s'agit d'un devoir ou d'un exercice.";

  const parts = [base];

  if (Array.isArray(history) && history.length > 0) {
    const formattedHistory = history
      .map((turn) => `${turn.role === "user" ? "Élève" : "VEXA AI"} : ${turn.text}`)
      .join("\n");
    parts.push(`Contexte de la discussion en cours :\n${formattedHistory}`);
  }

  if (hasImages) {
    parts.push(
      `Image(s) fournie(s) (${imageCount}) contenant un devoir ou un document. ` +
        "Instructions strictes de résolution :\n" +
        "1. Lis attentivement TOUS les exercices, questions, opérations ou tableaux visibles sur l'image sans rien sauter ni inventer.\n" +
        "2. Si plusieurs exercices ou opérations sont présents (par exemple une grille d'opérations ou plusieurs questions), traite-les TOUS méthodiquement dans l'ordre.\n" +
        "3. Si un chiffre, un symbole ou un passage est flou ou illisible, indique-le clairement au lieu de deviner.\n" +
        "4. Vérifie chaque calcul deux fois et présente clairement les étapes utiles puis les réponses finales."
    );
  } else if (Array.isArray(history) && history.length > 0) {
    parts.push(
      "L'élève répond directement à ton message précédent pour continuer la discussion ou le devoir : tiens compte du contexte, vérifie ses réponses si nécessaire, explique clairement et aide-le à avancer."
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
      ? replyBody && !/^vexa\b/i.test(replyBody)
        ? `Résous entièrement ce devoir ou cette image avec cette précision : "${replyBody}"`
        : "Lis attentivement et résous entièrement tous les exercices ou questions visibles sur cette image."
      : isFollowUpReply
        ? "Continue l'exercice ou la discussion à partir du message précédent."
        : replyBody && !/^vexa\b/i.test(replyBody)
          ? replyBody
          : "");

  if (!question && currentImages.length === 0 && storedImages.length === 0) {
    return await safeReply(
      formatCard(
        BOT_NAME,
        `Je suis **${BOT_NAME}**.\n\n` +
          "• **Question / devoir** : `vexa [ta demande]`\n" +
          "• **Devoir par image** : envoie une photo avec `vexa` ou réponds à une image avec `vexa` (max 5 Mo)\n" +
          "• **Continuer ensemble** : réponds simplement à mon message sans écrire `vexa`\n" +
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
          "• `vexa` (avec ou en réponse à une image) — lecture et résolution complète des exercices (max 5 Mo)\n" +
          "• **Répondre directement à un message de VEXA AI** — pour continuer sans réécrire `vexa`\n" +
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
        "Avec plaisir. Tu peux répondre directement à ce message si tu veux continuer ou poser une autre question."
      )
    );
  }

  const hasAnyImage = currentImages.length > 0 || storedImages.length > 0;
  const thinkingText = hasAnyImage
    ? formatCard(BOT_NAME, "🔎 **Lecture et résolution de l'image en cours...**")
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
      timeout: 30000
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

    const primarySessionKey =
      ownerKey ||
      safeString(safeEvent.messageReply?.messageID) ||
      extractMessageId(sentFinal, safeEvent);

    const sessionData = {
      ownerKey,
      history: updatedHistory,
      images: activeImages
    };

    const finalMsgId = extractMessageId(sentFinal, safeEvent);
    const waitingMsgId = safeString(waitingMsg?.messageID);
    const replyTargetId = safeString(safeEvent.messageReply?.messageID);

    if (primarySessionKey) saveSession(primarySessionKey, sessionData);
    if (finalMsgId) {
      saveSession(finalMsgId, sessionData);
      registerBotMessage(finalMsgId, ownerKey, primarySessionKey);
    }
    if (waitingMsgId) {
      saveSession(waitingMsgId, sessionData);
      registerBotMessage(waitingMsgId, ownerKey, primarySessionKey);
    }
    if (replyTargetId) {
      saveSession(replyTargetId, sessionData);
    }

    return sentFinal;
  } catch (error) {
    console.error("VEXA ERROR:", error?.response?.data || error?.message || error);

    if (error?.code === "ECONNABORTED") {
      await safeReply(
        formatCard(
          BOT_NAME,
          "La requête a pris trop de temps. Réessaie avec une image plus nette ou une demande plus courte."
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
    version: "4.6.0",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 0,
    noPrefix: true,
    description: {
      en: "No-prefix AI assistant for everyone, direct reply follow-ups without repeating vexa, and full homework solving from images."
    },
    category: "AI",
    guide: {
      en: "vexa [question ou consigne] | vexa reset (nouveau / clear) | réponds simplement aux messages de VEXA AI pour continuer"
    }
  },

  onStart: async function ({ api, message, args, event }) {
    const safeEvent = event && typeof event === "object" ? event : {};
    if (markAndCheckDuplicate(safeEvent)) return;

    const safeArgs = Array.isArray(args) ? args : [];
    const rawQuestion = safeArgs.join(" ").trim();
    const existingSession = findSessionForEvent(safeEvent);

    await runConversationTurn({
      api,
      message,
      event: safeEvent,
      questionText: rawQuestion,
      previousSession: existingSession,
      isFollowUpReply: Boolean(safeEvent.messageReply)
    });
  },

  onReply: async function ({ api, message, args, event }) {
    const safeEvent = event && typeof event === "object" ? event : {};
    if (markAndCheckDuplicate(safeEvent)) return;

    const safeArgs = Array.isArray(args) ? args : [];
    const rawBody =
      safeArgs.length > 0 ? safeArgs.join(" ").trim() : safeString(safeEvent.body);

    const parsed = parseNoPrefixTrigger(rawBody);
    const questionText = parsed.matched ? parsed.rest : rawBody;
    const existingSession = findSessionForEvent(safeEvent);

    await runConversationTurn({
      api,
      message,
      event: safeEvent,
      questionText,
      previousSession: existingSession,
      isFollowUpReply: true
    });
  },

  onChat: async function ({ api, message, event }) {
    const safeEvent = event && typeof event === "object" ? event : {};
    if (markAndCheckDuplicate(safeEvent)) return;

    const rawBody = safeString(safeEvent.body);
    const hasOwnImages =
      Array.isArray(safeEvent.attachments) &&
      safeEvent.attachments.some((att) => {
        const mime = safeString(att?.mimeType).toLowerCase();
        const type = safeString(att?.type).toLowerCase();
        return type === "photo" || type === "image" || mime.startsWith("image/");
      });

    const parsed = parseNoPrefixTrigger(rawBody);
    const replyingToBot = isReplyToBotMessage(api, safeEvent);
    const existingSession = findSessionForEvent(safeEvent);

    // Cas 1 : l'utilisateur répond directement à un message de VEXA AI (ou à sa session active) sans écrire "vexa"
    if (replyingToBot || (safeEvent.messageReply && existingSession && !parsed.matched)) {
      const textToSend = parsed.matched ? parsed.rest : rawBody;
      await runConversationTurn({
        api,
        message,
        event: safeEvent,
        questionText: textToSend,
        previousSession: existingSession,
        isFollowUpReply: true
      });
      return;
    }

    // Cas 2 : l'utilisateur écrit "vexa ..." (avec ou sans image / réponse à une image)
    if (parsed.matched || (hasOwnImages && /^vexa\b/i.test(rawBody))) {
      await runConversationTurn({
        api,
        message,
        event: safeEvent,
        questionText: parsed.rest,
        previousSession: existingSession,
        isFollowUpReply: Boolean(safeEvent.messageReply && existingSession)
      });
    }
  }
};
    
