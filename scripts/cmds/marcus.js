"use strict";

const axios = require("axios");

const SONIC_URL = "https://sonic-gpt.vercel.app/v1/chat/completions";
const SONIC_MODEL = "sonicgpt-1";
const API_KEY = process.env.SONICGPT_API_KEY || "hg-sonic-CAEG2K7uQn3sxvnso03mHY6uIrsbxjU3RIRLpklX1KM";

const sessions = new Map();
const handledMessages = new Set();

function markAsHandled(messageID) {
  if (!messageID) return false;
  if (handledMessages.has(messageID)) return true;
  handledMessages.add(messageID);
  setTimeout(() => handledMessages.delete(messageID), 30000);
  return false;
}

function getSystemPrompt() {
  return [
    "Tu es Marcus, une IA cool, posée, stylée et directe.",
    "Réponds en français avec un ton naturel, fluide et un peu décontracté, sans en faire des tonnes ni être lourd."
  ].join(" ");
}

function truncate(str, max = 3500) {
  if (!str) return "";
  return str.length > max ? str.slice(0, max) + "\n... [tronqué]" : str;
}

function formatMarcus(text) {
  const clean = truncate(String(text || "").trim(), 3300);
  return `╭─ 𝗠𝗔𝗥𝗖𝗨𝗦\n╰─────────────\n${clean}`;
}
async function callSonicGPT(messages) {
  const res = await axios.post(
    SONIC_URL,
    {
      model: SONIC_MODEL,
      messages,
      temperature: 0.8
    },
    {
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      timeout: 60000
    }
  );

  const reply = res.data?.choices?.[0]?.message?.content;
  if (!reply) {
    throw new Error("Réponse vide reçue depuis SonicGPT.");
  }
  return reply;
}

async function handleChat(senderID, text, message) {
  const history = sessions.get(senderID) || [{ role: "system", content: getSystemPrompt() }];
  history.push({ role: "user", content: text });

  const trimmed = [history[0], ...history.slice(-10)];
  const answer = await callSonicGPT(trimmed);
  trimmed.push({ role: "assistant", content: answer });
  sessions.set(senderID, trimmed);

  return message.reply(formatMarcus(answer), (err, info) => {
    if (!err && info?.messageID && global.GoatBot?.onReply) {
      global.GoatBot.onReply.set(info.messageID, {
        commandName: "marcus",
        author: senderID,
        messageID: info.messageID
      });
    }
  });
}

module.exports = {
  config: {
    name: "marcus",
    aliases: ["mrc", "sgpt"],
    version: "2.3.0",
    author: "Toi",
    countDown: 2,
    role: 0,
    description: {
      fr: "Marcus — IA cool utilisable avec ou sans préfixe (anti-doublon)."
    },
    category: "ai",
    guide: {
      fr: "{pn} <message>\nmarcus <message> (sans préfixe)\n{pn} -clear (réinitialiser la discussion)\nRéponds à un message de Marcus pour continuer."
    }
  },
  onStart: async function ({ message, event, args }) {
    if (markAsHandled(event.messageID)) return;

    const senderID = event.senderID;
    const raw = args.join(" ").trim();

    if (!raw) {
      return message.reply(formatMarcus("Yo, balance ton message après /marcus ou écris directement « marcus ... »."));
    }

    if (raw === "-clear") {
      sessions.delete(senderID);
      return message.reply(formatMarcus("C'est clean, discussion reset."));
    }

    try {
      return await handleChat(senderID, raw, message);
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(formatMarcus(`Erreur : ${apiErr}`));
    }
  },

  onChat: async function ({ message, event }) {
    const body = (event.body || "").trim();
    if (!body) return;

    const prefix = global.GoatBot?.config?.prefix || "/";
    if (body.startsWith(prefix)) return;

    const match = body.match(/^(marcus|mrc|sgpt)\b\s*([\s\S]*)$/i);
    if (!match) return;

    if (markAsHandled(event.messageID)) return;

    const senderID = event.senderID;
    const raw = (match[2] || "").trim();

    if (!raw) {
      return message.reply(formatMarcus("Yo, j't'écoute. Dis-moi ce qu'il te faut !"));
    }

    if (raw === "-clear") {
      sessions.delete(senderID);
      return message.reply(formatMarcus("C'est clean, discussion reset."));
    }

    try {
      return await handleChat(senderID, raw, message);
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(formatMarcus(`Erreur : ${apiErr}`));
    }
  },

  onReply: async function ({ message, event, Reply }) {
    if (!Reply || Reply.commandName !== "marcus") return;
    if (Reply.author && event.senderID !== Reply.author && !global.utils?.isAdmin?.(event.senderID)) return;

    if (markAsHandled(event.messageID)) return;

    const text = (event.body || "").trim();
    if (!text) return;

    try {
      return await handleChat(event.senderID, text, message);
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(formatMarcus(`Erreur : ${apiErr}`));
    }
  }
};
