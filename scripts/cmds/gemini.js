const axios = require("axios");

const histories = new Map();
const MAX_HISTORY_MESSAGES = 8;

const PROVIDERS = {
  appex: {
    url: process.env.APPEX_API_URL || "https://api.appexlabs.io/v1/chat/openai/completions",
    model: process.env.APPEX_MODEL || "gpt-3.5-turbo",
    userId: process.env.APPEX_USER_ID || "02B6DACA-2725-4B5A-A620-993C62C746EC",
    appId: process.env.APPEX_APP_ID || "com.joinappex.bonsai-1.3",
    apiKey: process.env.APPEX_API_KEY || "nnS0zfWRuC4yeYAp0jagT9IyX8qj5kwNh0Tqfo56"
  },
  keyboard: {
    url: process.env.KEYBOARD_API_URL || "https://ai-keyboard.com/api/openapi/turbo-stream",
    model: process.env.KEYBOARD_MODEL || "gpt-4o-mini",
    userId: process.env.KEYBOARD_USER_ID || "1B4C290D-969A-4EEF-A638-A06DAF41A27D",
    encryptionToken: process.env.KEYBOARD_ENCRYPTION_TOKEN || "03d622c3b6475b7c05056401ac24b994"
  }
};

function getHistory(threadID) {
  const key = String(threadID || "default");
  if (!histories.has(key)) histories.set(key, []);
  return histories.get(key);
}

function pushHistory(threadID, role, content) {
  const list = getHistory(threadID);
  list.push({ role, content });
  if (list.length > MAX_HISTORY_MESSAGES) {
    list.splice(0, list.length - MAX_HISTORY_MESSAGES);
  }
}

function extractTextFromPayload(data) {
  if (!data) return "";
  if (typeof data === "string") {
    const lines = data
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    let assembled = "";
    for (const line of lines) {
      const clean = line.startsWith("data:") ? line.slice(5).trim() : line;
      if (!clean || clean === "[DONE]") continue;
      try {
        const parsed = JSON.parse(clean);
        const chunk =
          parsed?.choices?.[0]?.delta?.content ??
          parsed?.choices?.[0]?.message?.content ??
          parsed?.content ??
          parsed?.text ??
          "";
        if (typeof chunk === "string") assembled += chunk;
      } catch {
        assembled += (assembled ? "\n" : "") + clean;
      }
    }
    return assembled.trim() || data.trim();
  }

  return (
    data?.choices?.[0]?.message?.content ||
    data?.choices?.[0]?.delta?.content ||
    data?.message?.content ||
    data?.response ||
    data?.content ||
    ""
  ).trim();
}

async function callAppex(messages) {
  const { data } = await axios.request({
    method: "POST",
    url: PROVIDERS.appex.url,
    timeout: 20000,
    headers: {
      "User-Agent": "Bonsai/29 CFNetwork/3860.200.71 Darwin/25.1.0",
      "Content-Type": "application/json",
      "x-user-id": PROVIDERS.appex.userId,
      "x-app-id": PROVIDERS.appex.appId,
      priority: "u=3",
      "x-api-key": PROVIDERS.appex.apiKey,
      "accept-language": "en-US,en;q=0.9"
    },
    data: {
      model: PROVIDERS.appex.model,
      numCompletions: 1,
      messages
    }
  });

  const text = extractTextFromPayload(data);
  if (!text) throw new Error("Réponse vide (appex)");
  return text;
}

async function callKeyboard(messages) {
  const { data } = await axios.request({
    method: "POST",
    url: PROVIDERS.keyboard.url,
    timeout: 20000,
    headers: {
      "User-Agent": "KeyboardGPT/1333 CFNetwork/3860.200.71 Darwin/25.1.0",
      Accept: "application/json",
      "Content-Type": "application/json",
      "Accept-Language": "en-US,en;q=0.9",
      "X-Encryption-Token": PROVIDERS.keyboard.encryptionToken,
      "Cache-Control": "no-cache"
    },
    data: {
      max_tokens: 1024,
      model: PROVIDERS.keyboard.model,
      user: PROVIDERS.keyboard.userId,
      messages
    }
  });

  const text = extractTextFromPayload(data);
  if (!text) throw new Error("Réponse vide (keyboard)");
  return text;
}

module.exports = {
  config: {
    name: "gemini",
    aliases: ["chat"],
    version: "1.0.1",
    author: "pedro",
    countDown: 3,
    role: 0,
    category: "AI & GPT",
    shortDescription: {
      fr: "Discuter avec l'IA (avec fallback)",
      en: "Chat with AI (with fallback)"
    },
    guide: {
      fr: "{pn} <message>\n{pn} reset : efface l'historique de la conversation",
      en: "{pn} <message>\n{pn} reset : clears conversation history"
    }
  },

  onStart: async function ({ message, args, event }) {
    const threadID = String(event?.threadID || event?.senderID || "default");
    const input = args.join(" ").trim();

    if (!input) {
      return message.reply("💬 Écris un message. Exemple : `gemini explique-moi Node.js`");
    }

    if (input.toLowerCase() === "reset") {
      histories.delete(threadID);
      return message.reply("🧹 Historique de discussion réinitialisé.");
    }

    const prevHistory = getHistory(threadID);
    const messages = [
      {
        role: "system",
        content: "Tu es un assistant utile, clair et naturel. Réponds en français sauf si l'utilisateur demande une autre langue."
      },
      ...prevHistory,
      { role: "user", content: input }
    ];

    const attempts = [
      { name: "appex", fn: () => callAppex(messages) },
      { name: "keyboard", fn: () => callKeyboard(messages) }
    ];

    let lastError = null;
    for (const attempt of attempts) {
      try {
        const replyText = await attempt.fn();
        pushHistory(threadID, "user", input);
        pushHistory(threadID, "assistant", replyText);
        return message.reply(replyText);
      } catch (err) {
        lastError = err;
        console.warn(`[gemini] Provider ${attempt.name} échoué :`, err?.response?.status || err?.message || err);
      }
    }

    return message.reply(
      `❌ Aucun fournisseur IA n'a répondu (${lastError?.response?.status || lastError?.message || "erreur réseau"}).`
    );
  }
};
