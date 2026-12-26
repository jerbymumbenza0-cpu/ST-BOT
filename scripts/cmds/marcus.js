"use strict";

const axios = require("axios");

const SONIC_URL = "https://sonic-gpt.vercel.app/v1/chat/completions";
const SONIC_MODEL = "sonicgpt-1";
const API_KEY = process.env.SONICGPT_API_KEY || "hg-sonic-R0e6cTgVluN5-ZngCxO4Uvl4yx775f1taCffg2bO6e8";

const VISION_URL = process.env.MARCUS_VISION_URL || SONIC_URL;
const VISION_MODEL = process.env.MARCUS_VISION_MODEL || SONIC_MODEL;
const VISION_KEY = process.env.MARCUS_VISION_KEY || API_KEY;

const sessions = new Map();
const handledMessages = new Set();

// Clavier exact : a -> z
const STYLIZED_MAP = {
  a: "ᥲ",
  b: "ᑲ",
  c: "ᥴ",
  d: "ძ",
  e: "ᥱ",
  f: "𝖿",
  g: "g",
  h: "һ",
  i: "і",
  j: "ȷ",
  k: "k",
  l: "ᥣ",
  m: "m",
  n: "ᥒ",
  o: "᥆",
  p: "⍴",
  q: "𝗊",
  r: "r",
  s: "s",
  t: "𝗍",
  u: "ᥙ",
  v: "᥎",
  w: "ᥕ",
  x: "᥊",
  y: "ᥡ",
  z: "z",
  A: "ᥲ",
  B: "ᑲ",
  C: "ᥴ",
  D: "ძ",
  E: "ᥱ",
  F: "𝖿",
  G: "g",
  H: "һ",
  I: "і",
  J: "ȷ",
  K: "k",
  L: "ᥣ",
  M: "m",
  N: "ᥒ",
  O: "᥆",
  P: "⍴",
  Q: "𝗊",
  R: "r",
  S: "s",
  T: "𝗍",
  U: "ᥙ",
  V: "᥎",
  W: "ᥕ",
  X: "᥊",
  Y: "ᥡ",
  Z: "z"
};

function stylizeText(text) {
  const input = String(text || "");
  let result = "";
  let inCodeBlock = false;
  let inInlineCode = false;
  let inUrl = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const nextThree = input.slice(i, i + 3);

    if (nextThree === "```") {
      inCodeBlock = !inCodeBlock;
      result += "```";
      i += 2;
      continue;
    }

    if (!inCodeBlock && ch === "`") {
      inInlineCode = !inInlineCode;
      result += ch;
      continue;
    }

    if (inCodeBlock || inInlineCode) {
      result += ch;
      continue;
    }

    if (input.slice(i, i + 7) === "http://" || input.slice(i, i + 8) === "https://") {
      inUrl = true;
    }
    if (inUrl && /\s/.test(ch)) {
      inUrl = false;
    }
    if (inUrl) {
      result += ch;
      continue;
    }

    result += STYLIZED_MAP[ch] || ch;
  }

  return result;
}

function markAsHandled(messageID) {
  if (!messageID) return false;
  if (handledMessages.has(messageID)) return true;
  handledMessages.add(messageID);
  setTimeout(() => handledMessages.delete(messageID), 30000);
  return false;
}

async function reactToMessage(api, message, messageID, emoji) {
  if (!messageID) return;
  try {
    if (typeof message?.react === "function") {
      await message.react(emoji, messageID);
      return;
    }
    if (typeof api?.setMessageReaction === "function") {
      await new Promise((resolve) => {
        api.setMessageReaction(emoji, messageID, () => resolve(), true);
      });
    }
  } catch (_) {
    // Ignore si l'API de réaction n'est pas dispo sur ce transport
  }
}

function getSystemPrompt() {
  return [
    "Tu es Marcus, une IA cool, posée, stylée et directe.",
    "Réponds en français avec un ton naturel, fluide et un peu décontracté, sans en faire des tonnes.",
    "Évite toujours les longs messages : va droit au but en 1 à 3 phrases courtes, sans pavés ni listes à rallonge.",
    "Même sur une photo de devoir, d'exercice ou de cours : donne l'essentiel et la méthode en très court, sans développer longtemps."
  ].join(" ");
}

function truncate(str, max = 450) {
  if (!str) return "";
  return str.length > max ? str.slice(0, max) + "\n... [tronqué]" : str;
}

function formatMarcus(text) {
  const clean = truncate(String(text || "").trim(), 450);
  const styled = stylizeText(clean);
  return `╭─ 𝗠𝗔𝗥𝗖𝗨𝗦\n╰─────────────\n${styled}`;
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
      temperature: hasImages ? 0.35 : 0.7,
      max_tokens: hasImages ? 350 : 160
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

async function handleChat(senderID, text, message, event, api, photoUrls = []) {
  const session = sessions.get(senderID) || {
    messages: [{ role: "system", content: getSystemPrompt() }],
    lastPhotos: []
  };

  const activePhotos = photoUrls.length > 0 ? photoUrls : session.lastPhotos;
  const userContent = buildUserContent(text, activePhotos);

  session.messages[0] = { role: "system", content: getSystemPrompt() };
  session.messages.push({ role: "user", content: userContent });
  const trimmed = [session.messages[0], ...session.messages.slice(-10)];

  await reactToMessage(api, message, event?.messageID, "🔍");

  let answer;
  try {
    answer = await callAI(trimmed, activePhotos.length > 0);
    await reactToMessage(api, message, event?.messageID, "✅");
  } catch (err) {
    await reactToMessage(api, message, event?.messageID, "❌");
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
    version: "2.5.0",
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
  onStart: async function ({ message, event, args, api }) {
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
      return await handleChat(senderID, raw, message, event, api, photoUrls);
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(formatMarcus(`Erreur : ${apiErr}`));
    }
  },

  onChat: async function ({ message, event, api }) {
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
      return await handleChat(senderID, raw, message, event, api, photoUrls);
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(formatMarcus(`Erreur : ${apiErr}`));
    }
  },

  onReply: async function ({ message, event, Reply, api }) {
    if (!Reply || Reply.commandName !== "marcus") return;
    if (Reply.author && event.senderID !== Reply.author && !global.utils?.isAdmin?.(event.senderID)) return;

    if (markAsHandled(event.messageID)) return;

    const text = (event.body || "").trim();
    const photoUrls = extractPhotoUrls(event);
    if (!text && photoUrls.length === 0) return;

    try {
      return await handleChat(senderIDFallback(event), text, message, event, api, photoUrls);
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(formatMarcus(`Erreur : ${apiErr}`));
    }
  }
};

function senderIDFallback(event) {
  return event.senderID;
}
