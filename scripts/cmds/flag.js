const axios = require("axios");

const BASE_COIN_REWARD = 500;
const BASE_EXP_REWARD = 121;
const REPLY_TIMEOUT_MS = 40_000;

const baseApiUrl = async () => {
  const base = await axios.get("https://raw.githubusercontent.com/mahmudx7/exe/main/baseApiUrl.json", {
    timeout: 8000
  });
  return base.data.mahmud;
};

function formatMoney(amount) {
  if (isNaN(amount) || amount === null || amount === undefined) return "0$";
  amount = Number(amount);
  if (!isFinite(amount)) return amount > 0 ? "∞$" : "-∞$";

  const scales = [
    { value: 1e18, suffix: "Qi" }, { value: 1e15, suffix: "Qa" },
    { value: 1e12, suffix: "T" },  { value: 1e9, suffix: "B" },
    { value: 1e6, suffix: "M" },  { value: 1e3, suffix: "K" }
  ];

  const scale = scales.find((s) => Math.abs(amount) >= s.value);
  if (scale) {
    const scaled = (amount / scale.value).toFixed(2);
    const clean = scaled.endsWith(".00") ? scaled.slice(0, -3) : scaled;
    return `${amount < 0 ? "-" : ""}${clean}${scale.suffix}$`;
  }

  return `${Math.floor(amount).toLocaleString("en-US")}$`;
}

function normalizeAnswer(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, " ");
}

async function runFlagGame({ api, event, message }) {
  try {
    const apiUrl = await baseApiUrl();
    const response = await axios.get(`${apiUrl}/api/flag`, {
      responseType: "json",
      timeout: 10000,
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    const { link, country } = response.data || {};
    if (!link || !country) {
      return api.sendMessage("❌ Impossible de récupérer un drapeau pour le moment.", event.threadID, event.messageID);
    }

    const imageStream = await axios({
      method: "GET",
      url: link,
      responseType: "stream",
      timeout: 10000,
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    api.sendMessage(
      {
        body:
          `╔══════════════════════════════╗\n` +
          `   『 🌍 FLAG GAME 』\n` +
          `╚══════════════════════════════╝\n` +
          `▸ Devinez le pays de ce drapeau !\n` +
          `▸ Répondez à ce message sous **40s**.\n` +
          `▸ Récompense : **+${formatMoney(BASE_COIN_REWARD)}** & **+${BASE_EXP_REWARD} EXP**`,
        attachment: imageStream.data
      },
      event.threadID,
      (error, info) => {
        if (error || !info?.messageID) return;

        if (global.GoatBot?.onReply && typeof global.GoatBot.onReply.set === "function") {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: module.exports.config.name,
            type: "reply",
            messageID: info.messageID,
            author: String(event.senderID),
            flag: String(country)
          });
        }

        setTimeout(() => {
          try {
            if (global.GoatBot?.onReply?.has?.(info.messageID)) {
              global.GoatBot.onReply.delete(info.messageID);
            }
            if (typeof api.unsendMessage === "function") {
              api.unsendMessage(info.messageID, () => {});
            }
          } catch (_) {}
        }, REPLY_TIMEOUT_MS);
      },
      event.messageID
    );
  } catch (error) {
    console.error(`flaggame error: ${error.message}`);
    if (message?.reply) {
      return message.reply(`❌ Erreur lors du chargement du drapeau : ${error.message}`);
    }
    return api.sendMessage(`❌ Erreur lors du chargement du drapeau : ${error.message}`, event.threadID, event.messageID);
  }
}

module.exports = {
  config: {
    name: "flaggame",
    aliases: ["flag"],
    version: "3.0.0",
    author: "MahMUD",
    countDown: 10,
    role: 0,
    shortDescription: { en: "Guess the country flag", fr: "Devinez le drapeau du pays" },
    longDescription: { en: "Guess the country from a displayed flag image and earn coins and EXP.", fr: "Devinez le pays correspondant au drapeau affiché pour gagner des coins et de l'EXP." },
    category: "game",
    guide: { en: "{pn}", fr: "{pn} — Lance une manche de devinette de drapeau" }
  },

  onReply: async function ({ api, event, Reply, usersData }) {
    const { flag, author } = Reply || {};
    if (!flag || !author) return;

    if (String(event.senderID) !== String(author)) {
      return api.sendMessage(
        "𝐓𝐡𝐢𝐬 𝐢𝐬 𝐧𝐨𝐭 𝐲𝐨𝐮𝐫 𝐟𝐥𝐚𝐠 𝐛𝐚𝐛𝐲 >🐸",
        event.threadID,
        event.messageID
      );
    }

    const userRaw = (await usersData.get(event.senderID)) || { money: 0, exp: 0, data: {} };
    const userData = {
      ...userRaw,
      money: typeof userRaw.money === "number" ? userRaw.money : 0,
      exp: typeof userRaw.exp === "number" ? userRaw.exp : 0,
      data: { ...(userRaw.data || {}) }
    };

    const flagStats = { ...(userData.data.flagStats || { streak: 0, bestStreak: 0, wins: 0 }) };
    const guess = normalizeAnswer(event.body);
    const expected = normalizeAnswer(flag);

    try {
      if (Reply.messageID && typeof api.unsendMessage === "function") {
        await api.unsendMessage(Reply.messageID);
      }
    } catch (_) {}

    if (guess && guess === expected) {
      const newStreak = (flagStats.streak || 0) + 1;
      const bestStreak = Math.max(flagStats.bestStreak || 0, newStreak);
      const streakBonus = newStreak >= 3 ? Math.min((newStreak - 2) * 100, 500) : 0;
      const totalCoin = BASE_COIN_REWARD + streakBonus;
      const totalExp = BASE_EXP_REWARD + (newStreak >= 2 ? 25 : 0);

      userData.money += totalCoin;
      userData.exp += totalExp;
      userData.data.flagStats = {
        streak: newStreak,
        bestStreak,
        wins: (flagStats.wins || 0) + 1
      };

      await usersData.set(event.senderID, userData);

      return api.sendMessage(
        `🎉 **Bonne réponse !**\n` +
        `▸ Pays : **${flag}**\n` +
        `▸ Gain : **+${formatMoney(totalCoin)}** & **+${totalExp} EXP**\n` +
        `▸ Série : **${newStreak}** (Record : **${bestStreak}**)\n` +
        `▸ Solde : **${formatMoney(userData.money)}**`,
        event.threadID,
        event.messageID
      );
    }

    userData.data.flagStats = {
      ...flagStats,
      streak: 0
    };
    await usersData.set(event.senderID, userData);

    return api.sendMessage(
      `🥺 **Mauvaise réponse !**\n` +
      `▸ Bonne réponse : **${flag}**\n` +
      `▸ Solde : **${formatMoney(userData.money)}**`,
      event.threadID,
      event.messageID
    );
  },

  onStart: async function (ctx) {
    return runFlagGame(ctx);
  },

  ST: async function (ctx) {
    return runFlagGame(ctx);
  }
};
