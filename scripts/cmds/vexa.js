const axios = require("axios");

const BOT_NAME = "VEXA AI";
const API_ENDPOINT = "https://vexa-ai.pages.dev/query";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo max par image
const MAX_IMAGES = 3;
const MAX_HISTORY_TURNS = 12; // Nombre de tours conservés dans le fil
const REPLY_SESSION_TTL_MS = 60 * 60 * 1000; // 1 heure

const replySessions = new Map();
const botMessageOwners = new Map(); // botMessageID -> { ownerKey, sessionKey, updatedAt }
const vexaMessageIds = new Map(); // IDs des messages envoyés par la commande vexa
const activeThreadByOwner = new Map(); // ownerKey -> sessionKey
const processedEvents = new Set(); // Anti-doublon onChat / onStart / onReply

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

  return text
    .replace(/^(assistant|vexa\s*ai)\s*:\s*/i, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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
  for (const [msgId, updatedAt] of vexaMessageIds.entries()) {
    if (!updatedAt || now - updatedAt > REPLY_SESSION_TTL_MS) {
      vexaMessageIds.delete(msgId);
    }
  }
  for (const [ownerKey, sessionKey] of activeThreadByOwner.entries()) {
    if (!sessionKey || !replySessions.has(sessionKey)) {
      activeThreadByOwner.delete(ownerKey);
    }
  }
}

function registerVexaMessage(msgId) {
  const cleanId = safeString(msgId);
  if (!cleanId) return;
  vexaMessageIds.set(cleanId, Date.now());
}

function isReplyToVexaMessage(event) {
  cleanupExpiredSessions();
  const safeEvent = event && typeof event === "object" ? event : {};
  const replyTargetId = safeString(
    safeEvent.messageReply?.messageID || safeEvent.messageReply?.messageId
  );
  if (!replyTargetId) return false;
  return vexaMessageIds.has(replyTargetId) || botMessageOwners.has(replyTargetId);
}

function findSessionForEvent(event) {
  cleanupExpiredSessions();
  const safeEvent = event && typeof event === "object" ? event : {};
  const threadId = safeString(safeEvent.threadID);
  const senderId = safeString(safeEvent.senderID);
  const ownerKey = threadId && senderId ? `${threadId}:${senderId}` : "";

  const replyTargetId = safeString(
    safeEvent.messageReply?.messageID || safeEvent.messageReply?.messageId
  );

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

  if (ownerKey) {
    const activeKey = activeThreadByOwner.get(ownerKey);
    if (activeKey && replySessions.has(activeKey)) {
      return replySessions.get(activeKey);
    }
    if (replySessions.has(ownerKey)) {
      return replySessions.get(ownerKey);
    }
  }

  return null;
}

function saveSession(sessionKey, sessionData) {
  if (!sessionKey) return;
  const trimmedHistory = Array.isArray(sessionData.history)
    ? sessionData.history.slice(-MAX_HISTORY_TURNS)
    : [];
  const nextSession = {
    ...sessionData,
    history: trimmedHistory,
    updatedAt: Date.now()
  };
  replySessions.set(sessionKey, nextSession);
  if (nextSession.ownerKey) {
    replySessions.set(nextSession.ownerKey, nextSession);
    activeThreadByOwner.set(nextSession.ownerKey, sessionKey);
  }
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

function extractMessageId(sentMsg, event) {
  return (
    safeString(sentMsg?.messageID) ||
    safeString(sentMsg?.messageId) ||
    safeString(sentMsg?.id) ||
    safeString(event?.messageID) ||
    safeString(event?.messageId)
  );
}

function clearSession(sessionKey, event) {
  const keys = new Set();
  if (sessionKey) keys.add(sessionKey);

  const safeEvent = event && typeof event === "object" ? event : {};
  const threadId = safeString(safeEvent.threadID);
  const senderId = safeString(safeEvent.senderID);
  const ownerKey = threadId && senderId ? `${threadId}:${senderId}` : "";
  const replyTargetId = safeString(
    safeEvent.messageReply?.messageID || safeEvent.messageReply?.messageId
  );
  const msgId = extractMessageId(null, safeEvent);

  if (ownerKey) {
    keys.add(ownerKey);
    const activeKey = activeThreadByOwner.get(ownerKey);
    if (activeKey) keys.add(activeKey);
    activeThreadByOwner.delete(ownerKey);
  }
  if (replyTargetId) keys.add(replyTargetId);
  if (msgId) keys.add(msgId);

  for (const [key, session] of replySessions.entries()) {
    if (
      keys.has(key) ||
      (ownerKey && session?.ownerKey === ownerKey)
    ) {
      replySessions.delete(key);
    }
  }

  for (const [bMsgId, meta] of botMessageOwners.entries()) {
    if (
      keys.has(bMsgId) ||
      keys.has(meta?.sessionKey) ||
      (ownerKey && meta?.ownerKey === ownerKey)
    ) {
      botMessageOwners.delete(bMsgId);
    }
  }

  if (replyTargetId) vexaMessageIds.delete(replyTargetId);
  if (msgId) vexaMessageIds.delete(msgId);
  }
  function isResetCommand(text) {
  const normalized = safeString(text).toLowerCase();
  return /^(reset|nouveau|clear|effacer|restart|recommencer)[\s!?.]*$/i.test(
    normalized
  );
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
  const cleanHistory = Array.isArray(history)
    ? history.slice(-MAX_HISTORY_TURNS)
    : [];

  if (cleanHistory.length === 0) {
    if (hasImages) {
      return `Image(s) jointe(s) (${imageCount}) : analyse et résous l'ensemble du contenu visible de manière claire et directe.\n\nQuestion : ${question}`;
    }
    return question;
  }

  const formattedHistory = cleanHistory
    .map((turn) => {
      const label = turn.role === "user" ? "Utilisateur" : "VEXA";
      const compactText = safeString(turn.text).slice(0, 600);
      return `${label}: ${compactText}`;
    })
    .join("\n");

  const imageLine = hasImages
    ? `\nNote: ${imageCount} image(s) active(s) dans ce fil.`
    : "";

  return (
    `Tu es VEXA AI dans une conversation continue. Réponds directement et précisément à la nouvelle question de l'utilisateur en gardant le fil du contexte ci-dessous (ne répète pas d'anciennes réponses).\n\n` +
    `Contexte du fil :\n${formattedHistory}${imageLine}\n\n` +
    `Nouvelle question : ${question}`
  );
}

function createSafeReply(api, message, event) {
  const safeEvent = event && typeof event === "object" ? event : {};
  return async function safeReply(text) {
    const content = safeString(text);
    if (!content) return null;

    let sent = null;
    if (message && typeof message.reply === "function") {
      try {
        sent = await message.reply(content);
      } catch (replyErr) {
        console.error("VEXA REPLY ERROR:", replyErr?.message || replyErr);
      }
    }

    if (!sent && api && typeof api.sendMessage === "function" && safeString(safeEvent.threadID)) {
      try {
        sent = await api.sendMessage(content, safeEvent.threadID);
      } catch (sendErr) {
        console.error("VEXA SEND ERROR:", sendErr?.message || sendErr);
      }
    }

    const sentId = extractMessageId(sent, null);
    if (sentId) registerVexaMessage(sentId);
    return sent;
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
      formatCard(BOT_NAME, "Discussion et mémoire réinitialisées.")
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
        ? `Analyse et résous cette image avec cette précision : "${replyBody}"`
        : "Analyse et résous l'ensemble du contenu visible sur cette image."
      : isFollowUpReply
        ? "Poursuis notre discussion sur ce point."
        : replyBody && !/^vexa\b/i.test(replyBody)
          ? replyBody
          : "");

  if (!question && currentImages.length === 0 && storedImages.length === 0) {
    return await safeReply(
      formatCard(
        BOT_NAME,
        "• `vexa [message]` : démarrer ou continuer une discussion\n" +
          "• `vexa` + image : analyser une image (max 5 Mo)\n" +
          "• **Répondre à un message de cette commande** : continuer le fil avec mémoire\n" +
          "• `vexa reset` : effacer la mémoire du fil"
      )
    );
  }

  const qLower = question.toLowerCase();

  if (!isFollowUpReply && (qLower === "aide" || qLower === "help" || qLower === "menu")) {
    return await safeReply(
      formatCard(
        `${BOT_NAME} — Guide`,
        "• `vexa [message]` — envoyer une demande\n" +
          "• `vexa` (avec ou en réponse à une image) — analyse d'image (max 5 Mo)\n" +
          "• **Répondre directement à un message de cette commande** — continuer le fil avec mémoire\n" +
          "• `vexa reset` / `vexa nouveau` / `vexa clear` — effacer la discussion"
      )
    );
  }

  const hasAnyImage = currentImages.length > 0 || storedImages.length > 0;
  const thinkingText = hasAnyImage
    ? formatCard(BOT_NAME, "🔎 **Traitement de l'image en cours...**")
    : formatCard(BOT_NAME, "🔎 **Traitement en cours...**");

  const waitingMsg = await safeReply(thinkingText);

  const deliverFinal = async (finalText) => {
    const cleanFinal = safeString(finalText);
    if (!cleanFinal) return null;

    const msgID = safeString(waitingMsg?.messageID);
    if (msgID && api && typeof api.editMessage === "function") {
      try {
        await api.editMessage(cleanFinal, msgID);
        registerVexaMessage(msgID);
        return waitingMsg;
      } catch (_) {
        // Repli vers une nouvelle réponse si l'édition échoue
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
            ? "L'image dépasse la limite de **5 Mo**."
            : "Impossible de récupérer l'image pour le moment."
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

  const historyPayload = baseHistory.slice(-MAX_HISTORY_TURNS).map((turn) => ({
    role: turn.role,
    content: turn.text
  }));

  const payload = {
    q: prompt,
    prompt,
    message: question,
    history: historyPayload,
    messages: [
      ...historyPayload,
      { role: "user", content: question }
    ],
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
    ].slice(-MAX_HISTORY_TURNS);

    const finalMsgId = extractMessageId(sentFinal, null);
    const waitingMsgId = safeString(waitingMsg?.messageID);
    const replyTargetId = safeString(
      safeEvent.messageReply?.messageID || safeEvent.messageReply?.messageId
    );
    const primarySessionKey = finalMsgId || waitingMsgId || replyTargetId || ownerKey;

    const sessionData = {
      ownerKey,
      history: updatedHistory,
      images: activeImages
    };

    if (primarySessionKey) saveSession(primarySessionKey, sessionData);
    if (finalMsgId) {
      registerVexaMessage(finalMsgId);
      saveSession(finalMsgId, sessionData);
      registerBotMessage(finalMsgId, ownerKey, primarySessionKey);
    }
    if (waitingMsgId) {
      registerVexaMessage(waitingMsgId);
      saveSession(waitingMsgId, sessionData);
      registerBotMessage(waitingMsgId, ownerKey, primarySessionKey);
    }
    if (replyTargetId) {
      registerVexaMessage(replyTargetId);
      saveSession(replyTargetId, sessionData);
    }

    return sentFinal;
  } catch (error) {
    console.error("VEXA ERROR:", error?.response?.data || error?.message || error);

    if (error?.code === "ECONNABORTED") {
      await safeReply(
        formatCard(BOT_NAME, "La requête a pris trop de temps. Réessaie.")
      );
      return null;
    }

    await safeReply(
      formatCard(BOT_NAME, "Une erreur est survenue lors du traitement.")
    );
    return null;
  }
        }
    module.exports = {
  config: {
    name: "vexa",
    version: "4.8.0",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 0,
    noPrefix: true,
    description: {
      en: "No-prefix assistant triggered by vexa or replies in thread, keeping conversation memory and image support."
    },
    category: "AI",
    guide: {
      en: "vexa [message] | vexa reset (nouveau / clear) | réponds aux messages de cette commande pour continuer"
    }
  },

  onStart: async function ({ api, message, args, event }) {
    const safeEvent = event && typeof event === "object" ? event : {};
    if (markAndCheckDuplicate(safeEvent)) return;

    const safeArgs = Array.isArray(args) ? args : [];
    const rawQuestion = safeArgs.join(" ").trim();
    const replyingToVexa = isReplyToVexaMessage(safeEvent);
    const existingSession = findSessionForEvent(safeEvent);

    await runConversationTurn({
      api,
      message,
      event: safeEvent,
      questionText: rawQuestion,
      previousSession: existingSession,
      isFollowUpReply: replyingToVexa || Boolean(existingSession)
    });
  },

  onReply: async function ({ api, message, args, event }) {
    const safeEvent = event && typeof event === "object" ? event : {};
    if (markAndCheckDuplicate(safeEvent)) return;

    const safeArgs = Array.isArray(args) ? args : [];
    const rawBody =
      safeArgs.length > 0 ? safeArgs.join(" ").trim() : safeString(safeEvent.body);

    const parsed = parseNoPrefixTrigger(rawBody);
    const replyingToVexa = isReplyToVexaMessage(safeEvent);

    if (!replyingToVexa && !parsed.matched) {
      return;
    }

    const questionText = parsed.matched ? parsed.rest : rawBody;
    const existingSession = findSessionForEvent(safeEvent);

    await runConversationTurn({
      api,
      message,
      event: safeEvent,
      questionText,
      previousSession: existingSession,
      isFollowUpReply: replyingToVexa || Boolean(existingSession)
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
    const replyingToVexa = isReplyToVexaMessage(safeEvent);

    if (replyingToVexa) {
      const existingSession = findSessionForEvent(safeEvent);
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

    if (parsed.matched || (hasOwnImages && /^vexa\b/i.test(rawBody))) {
      const existingSession = findSessionForEvent(safeEvent);
      await runConversationTurn({
        api,
        message,
        event: safeEvent,
        questionText: parsed.rest,
        previousSession: existingSession,
        isFollowUpReply: Boolean(existingSession)
      });
    }
  }
};
      
