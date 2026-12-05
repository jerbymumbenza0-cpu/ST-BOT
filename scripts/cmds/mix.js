const axios = require("axios");

const RANDOM_EMOJIS = [
  "😂", "😍", "🥰", "😋", "🤩", "🥱", "😐", "😜", "😎", "😏",
  "🥳", "🤗", "😚", "🥺", "😅", "🤪", "😇", "😈", "🤭", "🤡",
  "😬", "🤤", "😷", "🥴", "😯", "🤓", "🙄", "😓", "😢", "😳",
  "😭", "🙃", "😆", "😞", "🤑", "🤥", "😧", "🥵", "🫠", "🫣",
  "🧑‍🚀"
];

const API_URL = "https://rest-nyx-apis-production.up.railway.app/api/emojimix";

function safeStr(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function extractImageUrl(data) {
  if (!data || typeof data !== "object") return "";
  return safeStr(
    data.url ||
      data.imageUrl ||
      data.image_url ||
      data.result?.url ||
      data.data?.url
  );
}

async function resolveImageAttachment(imageUrl) {
  if (global?.utils && typeof global.utils.getStreamFromURL === "function") {
    return await global.utils.getStreamFromURL(imageUrl);
  }

  const res = await axios.get(imageUrl, {
    responseType: "stream",
    timeout: 20000,
    headers: { "User-Agent": "Mozilla/5.0" }
  });
  return res.data;
}

module.exports = {
  config: {
    name: "mix",
    version: "1.8",
    author: "NTKhang (Modified by Bokkor)",
    countDown: 5,
    role: 0,
    description: {
      en: "Mix 2 emojis together"
    },
    guide: {
      en: "{pn} <emoji1> <emoji2>\nExample: {pn} 😂 😍\nUse {pn} -r for random emoji mix."
    },
    category: "fun"
  },

  langs: {
    en: {
      error: "😔 Sorry, emoji %1 and %2 can't be mixed.",
      success: "✨ Emoji %1 and %2 mixed successfully!"
    }
  },

  onStart: async function ({ message, args, getLang }) {
    const safeArgs = Array.isArray(args) ? args : [];
    let emoji1 = "";
    let emoji2 = "";

    if (safeStr(safeArgs[0]).toLowerCase() === "-r") {
      emoji1 = RANDOM_EMOJIS[Math.floor(Math.random() * RANDOM_EMOJIS.length)];
      emoji2 = RANDOM_EMOJIS[Math.floor(Math.random() * RANDOM_EMOJIS.length)];
    } else {
      emoji1 = safeStr(safeArgs[0]);
      emoji2 = safeStr(safeArgs[1]);

      if (!emoji1 || !emoji2) {
        if (typeof message?.SyntaxError === "function") {
          return message.SyntaxError();
        }
        return message.reply(
          "⚠️ Usage : `mix <emoji1> <emoji2>` ou `mix -r`"
        );
      }
    }

    try {
      const res = await axios.get(API_URL, {
        params: { one: emoji1, two: emoji2 },
        timeout: 20000,
        headers: { "User-Agent": "Mozilla/5.0" }
      });

      const imageUrl = extractImageUrl(res?.data);
      if (!imageUrl) {
        return await message.reply(getLang("error", emoji1, emoji2));
      }

      const imgStream = await resolveImageAttachment(imageUrl);
      if (!imgStream) {
        return await message.reply(getLang("error", emoji1, emoji2));
      }

      return await message.reply({
        body: getLang("success", emoji1, emoji2),
        attachment: imgStream
      });
    } catch (e) {
      console.error("MIX ERROR:", e?.response?.data || e?.message || e);
      return await message.reply(getLang("error", emoji1, emoji2));
    }
  }
};
    
