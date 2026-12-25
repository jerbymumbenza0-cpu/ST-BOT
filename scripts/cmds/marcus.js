"use strict";

const axios = require("axios");

const SONIC_URL = "https://sonic-gpt.vercel.app/v1/chat/completions";
const SONIC_MODEL = "sonicgpt-1";
const API_KEY = process.env.SONICGPT_API_KEY || "hg-sonic-CAEG2K7uQn3sxvnso03mHY6uIrsbxjU3RIRLpklX1KM";

const VISION_URL = process.env.MARCUS_VISION_URL || SONIC_URL;
const VISION_MODEL = process.env.MARCUS_VISION_MODEL || SONIC_MODEL;
const VISION_KEY = process.env.MARCUS_VISION_KEY || API_KEY;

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
    "Réponds en français avec un ton naturel, fluide et un peu décontracté, sans en faire des tonnes.",
    "Quand on t'envoie une photo de devoir, d'exercice ou de cours : lis bien l'image, explique étape par étape, vérifie les calculs et aide l'utilisateur à comprendre (ne balance pas juste la réponse sèche)."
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

function extractPhotoUrls(event) {
  const atts = Array.isArray(event?.attachments) ? event.attachments : [];
  return atts
    .filter((a) => a && (a.type === "photo" || a.type === "image") && a.url)
    .map((a) => a.url);
}
async function callAI(messages, hasImages) {
  const url = hasImages ? VISION_URL : SONIC_URL;
  const model = hasImages ? VISION_MODEL : SONIC_MODEL;
  const key = hasImages ? VISION_KEY : API_KEY;

  const res = await axios.post(
    url,
    {
      model,
      messages,
      temperature: hasImages ? 0.35 : 0.8
    },
    {
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      timeout: 75000
    }
  );

  const reply = res.data?.choices?.[0]?.message?.content;
  if (!reply) {
    throw new Error("Réponse vide reçue.");
  }
  return reply;
}

function buildUserContent(text, photoUrls) {
  if (!photoUrls || photoUrls.length === 0) return text;
  const parts = [{ type: "text", text: text || "Regarde cette image et aide-moi sur ce devoir." }];
  for (const imgUrl of photoUrls.slice(0, 3)) {
    parts.push({ type: "image_url", image_url: { url: imgUrl } });
  }
  return parts;
}

async function handleChat(senderID, text, message, photoUrls = []) {
  const session = sessions.get(senderID) || {
    messages: [{ role: "system", content: getSystemPrompt() }],
    lastPhotos: []
  };

  const activePhotos = photoUrls.length > 0 ? photoUrls : session.lastPhotos;
  const userContent = buildUserContent(text, activePhotos);

  session.messages.push({ role: "user", content: userContent });
  const trimmed = [session.messages[0], ...session.messages.slice(-10)];

  let answer;
  try {
    answer = await callAI(trimmed, activePhotos.length > 0);
  } catch (err) {
    if (activePhotos.length > 0) {
      session.messages.pop();
      throw new Error(
        "Je n'arrive pas à lire l'image avec ce modèle. Ajoute un endpoint vision (MARCUS_VISION_URL) ou réécris l'énoncé."
      );
    }
    throw err;
  }

  trimmed.push({ role: "assistant", content: answer });
  sessions.set(senderID, {
    messages: trimmed,
    lastPhotos: photoUrls.length > 0 ? photoUrls : session.lastPhotos
  });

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
    aliases: ["mrc"],
    version: "2.4.0",
    author: "国︱PEDRI ぐ條",
    countDown: 2,
    role: 0,
    description: {
      fr: "Marcus — IA cool pour discuter et analyser des photos de devoirs (sans génération d'image)."
    },
    category: "ai",
    guide: {
      fr: "{pn} <message> (+ photo)\nmarcus <message> (+ photo)\n{pn} -clear\nRéponds à un message de Marcus pour continuer sur le même devoir."
    }
  },
  onStart: async function ({ message, event, args }) {
    if (markAsHandled(event.messageID)) return;

    const senderID = event.senderID;
    const raw = args.join(" ").trim();
    const photoUrls = extractPhotoUrls(event);

    if (raw === "-clear") {
      sessions.delete(senderID);
      return message.reply(formatMarcus("C'est clean, discussion et photos reset."));
    }

    if (!raw && photoUrls.length === 0) {
      return message.reply(formatMarcus("Yo, balance ton message ou une photo de ton devoir."));
    }

    try {
      return await handleChat(senderID, raw, message, photoUrls);
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(formatMarcus(`Erreur : ${apiErr}`));
    }
  },

  onChat: async function ({ message, event }) {
    const body = (event.body || "").trim();
    const photoUrls = extractPhotoUrls(event);

    const prefix = global.GoatBot?.config?.prefix || "/";
    if (body && body.startsWith(prefix)) return;

    const match = body.match(/^(marcus|mrc|sgpt)\b\s*([\s\S]*)$/i);
    if (!match) return;

    if (markAsHandled(event.messageID)) return;

    const senderID = event.senderID;
    const raw = (match[2] || "").trim();

    if (raw === "-clear") {
      sessions.delete(senderID);
      return message.reply(formatMarcus("C'est clean, discussion et photos reset."));
    }

    if (!raw && photoUrls.length === 0) {
      return message.reply(formatMarcus("Yo, j't'écoute. Envoie ta question ou la photo de ton exo."));
    }

    try {
      return await handleChat(senderID, raw, message, photoUrls);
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
    const photoUrls = extractPhotoUrls(event);
    if (!text && photoUrls.length === 0) return;

    try {
      return await handleChat(event.senderID, text, message, photoUrls);
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(formatMarcus(`Erreur : ${apiErr}`));
    }
  }
};
