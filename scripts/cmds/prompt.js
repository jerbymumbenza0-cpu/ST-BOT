const axios = require("axios");

const API_DOMAIN = "xyz";
const BASE_URL = `https://smfahim.${API_DOMAIN}`;
const processedEvents = new Set();

function safeStr(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function unsendSafe(message, messageID) {
  if (!messageID || typeof message?.unsend !== "function") return;
  try {
    message.unsend(messageID);
  } catch (_) {}
}

function isDuplicateEvent(event) {
  const safeEvent = event && typeof event === "object" ? event : {};
  const msgId = safeStr(safeEvent.messageID || safeEvent.messageId);
  const fallbackKey = `${safeStr(safeEvent.threadID)}:${safeStr(safeEvent.senderID)}:${safeStr(safeEvent.body)}:${safeStr(safeEvent.timestamp || "")}`;
  const key = msgId || fallbackKey;

  if (!key) return false;
  if (processedEvents.has(key)) return true;

  processedEvents.add(key);
  if (processedEvents.size > 500) {
    const oldest = processedEvents.values().next().value;
    processedEvents.delete(oldest);
  }
  return false;
}

function extractImageUrl(event, args) {
  const safeArgs = Array.isArray(args) ? args : [];

  if (event?.type === "message_reply") {
    const attachments = Array.isArray(event?.messageReply?.attachments)
      ? event.messageReply.attachments
      : [];
    const media = attachments.find((item) =>
      ["photo", "sticker", "animated_image"].includes(safeStr(item?.type).toLowerCase())
    );
    return safeStr(media?.url) || "";
  }

  const urlArg = safeArgs.find((arg) => /^https?:\/\/\S+/i.test(safeStr(arg)));
  return safeStr(urlArg);
}

function cleanPromptQuery(args, imageUrl) {
  const safeArgs = Array.isArray(args) ? [...args] : [];
  return safeArgs
    .filter((arg) => {
      const clean = safeStr(arg);
      if (!clean) return false;
      if (imageUrl && clean === imageUrl) return false;
      if (/^(?:-r|-random|-a|-anime)$/i.test(clean)) return false;
      return true;
    })
    .join(" ")
    .trim();
}

function buildStatusMessage({ isRandom, isAnime, imageUrl, promptText }) {
  if (isRandom) return "🌐Génération d'un prompt aléatoire";
  if (isAnime && imageUrl) return "🌐Analyse de l'image en style anime";
  if (isAnime && promptText) return `🌐Génération du prompt anime (${promptText})`;
  if (imageUrl) return "🌐Analyse de l'image en cours";
  return `🌐Génération du prompt (${promptText})`;
}

async function runPromptCommand({ message, event, args }) {
  const safeEvent = event && typeof event === "object" ? event : {};
  if (isDuplicateEvent(safeEvent)) return;

  const safeArgs = Array.isArray(args) ? args : [];
  const rawInput = safeStr(safeArgs.join(" "));
  const lowerInput = rawInput.toLowerCase();
  const isRandom =
    /^(?:-r|-random)$/i.test(rawInput) ||
    safeArgs.some((a) => /^(?:-r|-random)$/i.test(safeStr(a)));
  const isAnime =
    safeArgs.some((a) => /^(?:-a|-anime)$/i.test(safeStr(a))) ||
    /(?:^|\s)(?:-a|-anime)(?:\s|$)/i.test(lowerInput);

  const imageUrl = extractImageUrl(safeEvent, safeArgs);
  const promptText = cleanPromptQuery(safeArgs, imageUrl);

  if (!isRandom && !imageUrl && !promptText) {
    return message.reply(
      "✨ **Utilisation de `p` / `prompt`**\n" +
        "━━━━━━━━━━━━━━\n" +
        "• `p <texte>` : génère un prompt détaillé\n" +
        "• `p -anime <texte ou image>` : génère un prompt style anime\n" +
        "• `p -random` : obtient un prompt aléatoire\n" +
        "• Réponds à une image avec `p` pour extraire son prompt"
    );
  }

  const statusText = buildStatusMessage({ isRandom, isAnime, imageUrl, promptText });
  const waiting = await message.reply(statusText);

  try {
    let response;
    let description = "";

    if (isRandom) {
      response = await axios.get(`${BASE_URL}/prompt-random`, { timeout: 25000 });
      description = safeStr(
        response?.data?.data?.prompt || response?.data?.prompt || response?.data?.result
      );
    } else if (isAnime) {
      const target = imageUrl || promptText;
      const paramKey = imageUrl ? "url" : "text";
      response = await axios.get(
        `${BASE_URL}/prompt2?${paramKey}=${encodeURIComponent(target)}`,
        { timeout: 25000 }
      );

      if (response?.data?.code && Number(response.data.code) !== 200) {
        description = "";
      } else if (typeof response?.data?.data === "string") {
        description = safeStr(response.data.data);
      } else {
        description = safeStr(
          response?.data?.data?.prompt || response?.data?.prompt || response?.data?.result
        );
      }
    } else if (imageUrl) {
      response = await axios.get(
        `${BASE_URL}/prompt?url=${encodeURIComponent(imageUrl)}`,
        { timeout: 25000 }
      );
      description = safeStr(
        response?.data?.result || response?.data?.prompt || response?.data?.data?.prompt
      );
    } else {
      response = await axios.get(
        `${BASE_URL}/prompt?text=${encodeURIComponent(promptText)}`,
        { timeout: 25000 }
      );
      description = safeStr(
        response?.data?.prompt || response?.data?.result || response?.data?.data?.prompt
      );
    }

    unsendSafe(message, waiting?.messageID);

    if (!description) {
      return message.reply("❌ Aucun prompt reçu de l'API.");
    }

    return message.reply(description);
  } catch (error) {
    unsendSafe(message, waiting?.messageID);
    console.error("PROMPT CMD ERROR:", error?.response?.data || error?.message || error);
    return message.reply(
      `❌ Une erreur est survenue : ${safeStr(error?.message) || "erreur inconnue"}`
    );
  }
}

module.exports = {
  config: {
    name: "p",
    aliases: ["prompt"],
    version: "1.4.0",
    author: "Team Calyx",
    countDown: 5,
    role: 0,
    noPrefix: true,
    longDescription: {
      vi: "",
      en: "Get gemini prompts.",
      fr: "Générer des prompts IA à partir d'un texte ou d'une image."
    },
    category: "utility"
  },

  onStart: async function ({ message, event, args, api }) {
    return runPromptCommand({ message, event, args, api });
  },

  ST: async function ({ message, event, args, api }) {
    return runPromptCommand({ message, event, args, api });
  },

  onChat: async function ({ message, event, api }) {
    const rawBody = safeStr(event?.body);
    if (!rawBody) return;

    const match = rawBody.match(/^[!/.#?]*(?:p|prompt)(?:\s+([\s\S]+))?$/i);
    if (!match) return;

    const rest = safeStr(match[1] || "");
    const args = rest ? rest.split(/\s+/) : [];
    return runPromptCommand({ message, event, args, api });
  }
};
          
