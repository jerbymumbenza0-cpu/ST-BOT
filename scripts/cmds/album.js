const axios = require("axios");
const fs = require("fs");
const path = require("path");

const LOCAL_STORE_PATH = path.join(__dirname, "local_videos.json");

const baseApiUrl = async () => {
  const base = await axios.get(
    "https://raw.githubusercontent.com/mahmudx7/HINATA/main/baseApiUrl.json",
    { timeout: 8000 }
  );
  if (!base?.data?.mahmud) {
    throw new Error("URL de base introuvable dans la configuration distante.");
  }
  return base.data.mahmud;
};

/**
 * @author MahMUD
 * @author: do not delete it
 */

const DISPLAY_NAMES = [
  "𝐅𝐮𝐧𝐧𝐲 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐈𝐬𝐥𝐚𝐦𝐢𝐜 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐒𝐚𝐝 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐀𝐧𝐢𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐋𝐨𝐅𝐈 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐀𝐭𝐭𝐢𝐭𝐮𝐝𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐇𝐨𝐫𝐧𝐲 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐂𝐨𝐮𝐩𝐥𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐂𝐚𝐫 𝐄𝐝𝐢𝐭 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐁𝐢𝐤𝐞 𝐄𝐝𝐢𝐭 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐋𝐨𝐯𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐋𝐲𝐫𝐢𝐜𝐬 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐂𝐚𝐭 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝟏𝟖+ 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐌𝐞𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐅𝐨𝐨𝐭𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐁𝐚𝐛𝐲 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐅𝐫𝐢𝐞𝐧𝐝𝐬 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐌𝐨𝐧𝐞𝐲 𝐯𝐢𝐝𝐞𝐨 🎀",
  "𝐅𝐥𝐨𝐰𝐞𝐫 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐍𝐚𝐫𝐮𝐭𝐨 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐃𝐫𝐚𝐠𝐨𝐧 𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐁𝐥𝐞𝐚𝐜𝐡 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐃𝐞𝐦𝐨𝐧 𝐬𝐲𝐥𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐉𝐮𝐣𝐮𝐭𝐬𝐮 𝐊𝐚𝐢𝐬𝐞𝐧 𝐯𝐢𝐝𝐞𝐨 🎀",
  "𝐒𝐨𝐥𝐨 𝐥𝐞𝐯𝐞𝐥𝐢𝐧𝐠 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐓𝐨𝐤𝐲𝐨 𝐫𝐞𝐯𝐞𝐧𝐠𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐁𝐥𝐮𝐞 𝐥𝐨𝐜𝐤 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐂𝐡𝐚𝐢𝐧𝐬𝐚𝐰 𝐦𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐃𝐞𝐚𝐭𝐡 𝐧𝐨𝐭𝐞 𝐯𝐢𝐝𝐞𝐨 🎀",
  "𝐎𝐧𝐞 𝐏𝐢𝐞𝐜𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐀𝐭𝐭𝐚𝐜𝐤 𝐨𝐧 𝐓𝐢𝐭𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐒𝐚𝐤𝐚𝐦𝐨𝐭𝐨 𝐃𝐚𝐲𝐬 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐰𝐢𝐧𝐝 𝐛𝐫𝐞𝐚𝐤𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐎𝐧𝐞 𝐩𝐮𝐧𝐜𝐡 𝐦𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐀𝐥𝐲𝐚 𝐑𝐮𝐬𝐬𝐢𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐁𝐥𝐮𝐞 𝐛𝐨𝐱 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐇𝐮𝐧𝐭𝐞𝐫 𝐱 𝐇𝐮𝐧𝐭𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐋𝐨𝐧𝐞𝐫 𝐥𝐢𝐟𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐇𝐚𝐧𝐢𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐍𝐞𝐲𝐦𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐌𝐞𝐬𝐬𝐢 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐑𝐨𝐧𝐚𝐥𝐝𝐨 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐕𝐢𝐧𝐢 𝐉𝐫 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐌𝐛𝐚𝐩𝐩𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐘𝐚𝐦𝐚𝐥 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐑𝐚𝐩𝐢𝐧𝐡𝐚 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐃𝐲𝐛𝐚𝐥𝐚 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐏𝐞𝐥𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐌𝐚𝐫𝐚𝐝𝐨𝐧𝐚 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐖𝐡𝐢𝐭𝐞 𝟒𝟒𝟒 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐑𝐮𝐨𝐤 𝐟𝐟 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐁𝟐𝐤 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐁𝐧𝐥 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐕𝐢𝐧𝐜𝐞𝐧𝐳𝐨 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐒𝐲𝐛𝐥𝐮𝐬 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐑𝐚𝐢𝐬𝐭𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐒𝐦𝐨𝐨𝐭𝐡 𝟒𝟒𝟒 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐀𝐬𝐭𝐚𝐭𝐢𝐧𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐅𝐅 𝐄𝐬𝐩𝐨𝐫𝐭𝐬 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐅𝐫𝐞𝐞 𝐅𝐢𝐫𝐞 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐏𝐮𝐛𝐠 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐂𝐚𝐥𝐥 𝐨𝐟 𝐃𝐮𝐭𝐲 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐂𝐥𝐚𝐬𝐡 𝐨𝐟 𝐂𝐥𝐚𝐧𝐬 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐌𝐨𝐛𝐢𝐥𝐞 𝐋𝐞𝐠𝐞𝐧𝐝 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐞𝐅𝐨𝐨𝐭𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐌𝐢𝐧𝐞𝐜𝐫𝐚𝐟𝐭 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐆𝐭𝐚 𝐕𝐜 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐖𝐡𝐞𝐫𝐞 𝐰𝐢𝐧𝐝𝐬 𝐦𝐞𝐞𝐭🎀",
  "𝐆𝐞𝐧𝐬𝐡𝐢𝐧 𝐈𝐦𝐩𝐚𝐜𝐭🎀"
];

const REAL_CATEGORIES = [
  "funny", "islamic", "sad", "anime", "lofi", "attitude", "horny", "couple", "car", "bike", "love", "lyrics", "cat", "18+", "meme",
  "football", "baby", "friend", "money", "flower", "naruto", "dragon", "bleach", "demon", "jjk", "solo", "tokyo", "bluelock", "cman", "deathnote", "onepiece", "attack",
  "sakamoto", "wind", "onepman", "alya", "bluebox", "hunter", "loner", "hanime",
  "neymar", "messi", "ronaldo", "vini", "mbappe", "yamal", "rapinha", "dybala", "pele", "maradona", "white", "ruok", "b2k",
  "bnl", "vincenzo", "syblus", "raistar", "smooth", "astatine", "esports",
  "freefire", "pubg", "cod", "coc", "mlbb", "efootball", "minecraft", "gta", "wwmeet", "genshin"
];

const CAPTIONS = [
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐮𝐧𝐧𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😺",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐈𝐬𝐥𝐚𝐦𝐢𝐜 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <✨",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐚𝐝 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😢",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐧𝐢𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐋𝐨𝐅𝐈 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🎶",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐭𝐭𝐢𝐭𝐮𝐝𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <☠ ",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐇𝐨𝐫𝐧𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🥵",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐨𝐮𝐩𝐥𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <💑",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌸",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐢𝐤𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐋𝐨𝐯𝐞 𝐯𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <❤",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐋𝐲𝐫𝐢𝐜𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🎵",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐚𝐭 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🐱",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐈𝟖+ 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🥵",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐞𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 🔥",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐨𝐨𝐭𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <⚽",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐚𝐛𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🐥",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐫𝐢𝐞𝐧𝐝𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <👭",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐨𝐧𝐞𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🐥",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐥𝐨𝐰𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐍𝐚𝐫𝐮𝐭𝐨 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐃𝐫𝐚𝐠𝐨𝐧 𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐥𝐞𝐚𝐜𝐡 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐃𝐞𝐦𝐨𝐧 𝐬𝐲𝐥𝐞𝐫 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐉𝐮𝐣𝐮𝐭𝐬𝐮 𝐊𝐚𝐢𝐬𝐞𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐨𝐥𝐨 𝐥𝐞𝐯𝐞𝐥𝐢𝐧𝐠 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐓𝐨𝐤𝐲𝐨 𝐫𝐞𝐯𝐞𝐧𝐠𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐥𝐮𝐞 𝐥𝐨𝐜𝐤 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐡𝐚𝐢𝐧𝐬𝐚𝐰 𝐦𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐃𝐞𝐚𝐭𝐡 𝐧𝐨𝐭𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐎𝐧𝐞 𝐏𝐢𝐞𝐜𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐭𝐭𝐚𝐜𝐤 𝐨𝐧 𝐓𝐢𝐭𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐚𝐤𝐚𝐦𝐨𝐭𝐨 𝐃𝐚𝐲𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐰𝐢𝐧𝐝 𝐛𝐫𝐞𝐚𝐤𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐎𝐧𝐞 𝐩𝐮𝐧𝐜𝐡 𝐦𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐥𝐲𝐚 𝐑𝐮𝐬𝐬𝐢𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐥𝐮𝐞 𝐛𝐨𝐱 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐇𝐮𝐧𝐭𝐞𝐫 𝐱 𝐇𝐮𝐧𝐭𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐋𝐨𝐧𝐞𝐫 𝐥𝐢𝐟𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐇𝐚𝐧𝐢𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐍𝐞𝐲𝐦𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐞𝐬𝐬𝐢 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐑𝐨𝐧𝐚𝐥𝐝𝐨 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐕𝐢𝐧𝐢 𝐉𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐛𝐚𝐩𝐩𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐘𝐚𝐦𝐚𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐑𝐚𝐩𝐢𝐧𝐡𝐚 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐃𝐲𝐛𝐚𝐥𝐚 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐏𝐞𝐥𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐚𝐫𝐚𝐝𝐨𝐧𝐚 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐖𝐡𝐢𝐭𝐞 𝟒𝟒𝟒 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐑𝐮𝐨𝐤 𝐟𝐟 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝟐𝐤  𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐧𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐕𝐢𝐧𝐜𝐞𝐧𝐳𝐨 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐲𝐛𝐥𝐮𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐑𝐚𝐢𝐬𝐭𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐦𝐨𝐨𝐭𝐡 𝟒𝟒𝟒 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐬𝐭𝐚𝐭𝐢𝐧𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐅 𝐄𝐬𝐩𝐨𝐫𝐭𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐫𝐞𝐞 𝐅𝐢𝐫𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐏𝐮𝐛𝐠 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐚𝐥𝐥 𝐨𝐟 𝐃𝐮𝐭𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐥𝐚𝐬𝐡 𝐨𝐟 𝐂𝐥𝐚𝐧𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐨𝐛𝐢𝐥𝐞 𝐋𝐞𝐠𝐞𝐧𝐝 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐞𝐅𝐨𝐨𝐭𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐢𝐧𝐞𝐜𝐫𝐚𝐟𝐭 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐆𝐭𝐚 𝐕𝐜 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐖𝐡𝐞𝐫𝐞 𝐰𝐢𝐧𝐝𝐬 𝐦𝐞𝐞𝐭 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐆𝐞𝐧𝐬𝐡𝐢𝐧 𝐈𝐦𝐩𝐚𝐜𝐭 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘"
];
  function ensureLocalStore() {
  if (!fs.existsSync(LOCAL_STORE_PATH)) {
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify({}, null, 2), "utf8");
  }
}

function readLocalVideos() {
  ensureLocalStore();
  try {
    const raw = fs.readFileSync(LOCAL_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeLocalVideos(store) {
  fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

function saveLocalVideo(category, videoUrl) {
  const cleanCat = String(category || "").trim().toLowerCase();
  const cleanUrl = String(videoUrl || "").trim();
  if (!cleanCat || !cleanUrl) return false;

  const store = readLocalVideos();
  if (!Array.isArray(store[cleanCat])) {
    store[cleanCat] = [];
  }
  if (!store[cleanCat].includes(cleanUrl)) {
    store[cleanCat].push(cleanUrl);
  }
  writeLocalVideos(store);
  return true;
}

function getLocalVideosForCategory(category) {
  const cleanCat = String(category || "").trim().toLowerCase();
  const store = readLocalVideos();
  return Array.isArray(store[cleanCat]) ? store[cleanCat] : [];
}

function formatLocalDetails(targetCategory = "") {
  const store = readLocalVideos();
  const cleanTarget = String(targetCategory || "").trim().toLowerCase();

  if (cleanTarget) {
    const urls = Array.isArray(store[cleanTarget]) ? store[cleanTarget] : [];
    if (urls.length === 0) {
      return `📂 Aucune vidéo locale enregistrée pour la catégorie \`${cleanTarget}\`.`;
    }
    const lines = urls.map((url, i) => `${i + 1}. ${url}`);
    return `📂 **Vidéos locales — \`${cleanTarget}\` (${urls.length}) :**\n${lines.join("\n")}`;
  }

  const entries = Object.entries(store).filter(
    ([, urls]) => Array.isArray(urls) && urls.length > 0
  );
  if (entries.length === 0) {
    return "📂 Mode local : aucune vidéo enregistrée localement pour le moment.";
  }

  const sections = entries.map(([cat, urls]) => {
    const list = urls.map((url, i) => `   ${i + 1}. ${url}`).join("\n");
    return `• **${cat}** (${urls.length}) :\n${list}`;
  });
  return `📂 **Vidéos enregistrées en mode local :**\n${sections.join("\n\n")}`;
}

function formatLocalListSummary() {
  const store = readLocalVideos();
  const entries = Object.entries(store).filter(
    ([, urls]) => Array.isArray(urls) && urls.length > 0
  );
  if (entries.length === 0) {
    return "📂 Mode local : aucune vidéo enregistrée localement pour le moment.";
  }
  const lines = entries.map(([cat, urls]) => `• ${cat} : ${urls.length} vidéo(s)`);
  return `📂 **Vidéos disponibles en mode local :**\n${lines.join("\n")}`;
}

module.exports = {
  config: {
    name: "album",
    version: "2.1",
    role: 0,
    author: "MahMUD",
    category: "media",
    guide: {
      en: "{p}{n} [page number] - View video categories\n{p}{n} add [category] [URL] - Add a video\n{p}{n} list - View total videos\n{p}{n} local [category] - List local videos\n{p}{n} del [category] [number | all] - Delete local video(s)\n{p}{n} help - Show command guide",
      fr: "{p}{n} [page] : afficher les catégories\n{p}{n} add [catégorie] [URL] : ajouter une vidéo\n{p}{n} list : résumé des vidéos\n{p}{n} local [catégorie] : afficher les vidéos locales\n{p}{n} del [catégorie] [numéro | all] : supprimer une ou toutes les vidéos locales\n{p}{n} help : afficher le menu d'aide"
    }
  },

  onStart: async function ({ api, event, args }) {
    const obfuscatedAuthor = String.fromCharCode(77, 97, 104, 77, 85, 68);
    if (this.config.author !== obfuscatedAuthor) {
      return api.sendMessage("You are not authorized to change the author name.", event.threadID, event.messageID);
    }

    ensureLocalStore();
    const subCmd = (args[0] || "").toLowerCase();

    if (["help", "aide", "menu", "?"].includes(subCmd)) {
      const helpMenu =
        "🎬 **Guide de la commande Album**\n" +
        "━━━━━━━━━━━━━━\n" +
        "• **Voir les catégories :** `!album` ou `!album 2` (puis réponds avec le numéro)\n" +
        "• **Ajouter une vidéo :** `!album add <catégorie> <URL>` (ou en réponse à une vidéo)\n" +
        "• **Résumé des vidéos :** `!album list`\n" +
        "• **Voir les vidéos locales :** `!album local [catégorie]`\n" +
        "• **Supprimer en local :** `!album del <catégorie> <numéro | all>`\n\n" +
        "💡 *Si l'API externe est hors ligne, l'ajout et la lecture basculent automatiquement sur `local_videos.json`.*";
      return api.sendMessage(helpMenu, event.threadID, event.messageID);
    }

    if (subCmd === "local") {
      const catFilter = (args[1] || "").toLowerCase();
      return api.sendMessage(formatLocalDetails(catFilter), event.threadID, event.messageID);
    }

    if (subCmd === "del" || subCmd === "delete" || subCmd === "remove") {
      const category = (args[1] || "").toLowerCase();
      const target = (args[2] || "").toLowerCase();

      if (!category || !target) {
        return api.sendMessage(
          "❌ Utilisation : `!album del <catégorie> <numéro | all>`\nExemple : `!album del anime 1` ou `!album del anime all`",
          event.threadID,
          event.messageID
        );
      }

      const store = readLocalVideos();
      const currentList = Array.isArray(store[category]) ? store[category] : [];

      if (currentList.length === 0) {
        return api.sendMessage(
          `❌ Aucune vidéo locale trouvée dans la catégorie \`${category}\`.`,
          event.threadID,
          event.messageID
        );
      }

      if (target === "all" || target === "*") {
        delete store[category];
        writeLocalVideos(store);
        return api.sendMessage(
          `🗑️ Toutes les vidéos locales (${currentList.length}) de la catégorie \`${category}\` ont été supprimées.`,
          event.threadID,
          event.messageID
        );
      }

      const num = parseInt(target, 10);
      const idx = num - 1;
      if (isNaN(num) || idx < 0 || idx >= currentList.length) {
        return api.sendMessage(
          `❌ Numéro invalide. Choisis entre 1 et ${currentList.length} (ou \`all\`).\nUtilise \`!album local ${category}\` pour voir les numéros.`,
          event.threadID,
          event.messageID
        );
      }

      const [removedUrl] = currentList.splice(idx, 1);
      if (currentList.length === 0) {
        delete store[category];
      } else {
        store[category] = currentList;
      }
      writeLocalVideos(store);

      return api.sendMessage(
        `🗑️ Vidéo locale #${num} supprimée de \`${category}\` :\n${removedUrl}`,
        event.threadID,
        event.messageID
      );
    }

    let apiUrl = null;
    let apiErrorReason = "";
    try {
      apiUrl = await baseApiUrl();
    } catch (err) {
      apiErrorReason = err?.message || "Connexion impossible à la configuration de l'API externe.";
    }

    if (subCmd === "add") {
      if (!args[1]) {
        return api.sendMessage(
          "❌ Précise une catégorie. Exemple : `!album add anime <URL>` ou en réponse à une vidéo.",
          event.threadID,
          event.messageID
        );
      }

      const category = args[1].toLowerCase();
      let videoUrlToSave = "";

      if (event.messageReply?.attachments?.length > 0) {
        const attachment = event.messageReply.attachments[0];
        if (attachment.type !== "video") {
          return api.sendMessage("❌ Seules les pièces jointes vidéo sont acceptées.", event.threadID, event.messageID);
        }

        videoUrlToSave = attachment.url;
        try {
          const response = await axios.post(
            "https://api.imgur.com/3/image",
            { image: attachment.url, type: "url" },
            { headers: { Authorization: "Client-ID 546c25a59c58ad7" }, timeout: 15000 }
          );
          if (response.data?.data?.link) {
            videoUrlToSave = response.data.data.link;
          }
        } catch (_) {
          // Garde l'URL directe de la pièce jointe
        }
      } else if (args[2]) {
        videoUrlToSave = args[2].trim();
      } else {
        return api.sendMessage(
          "❌ Fournis une URL vidéo ou réponds à un message contenant une vidéo.",
          event.threadID,
          event.messageID
        );
      }

      if (apiUrl) {
        try {
          const uploadResponse = await axios.post(
            `${apiUrl}/api/add`,
            { category, videoUrl: videoUrlToSave },
            { timeout: 15000 }
          );
          return api.sendMessage(uploadResponse.data.message, event.threadID, event.messageID);
        } catch (error) {
          saveLocalVideo(category, videoUrlToSave);
          const detail = error.response?.data?.error || error.message;
          return api.sendMessage(
            `⚠️ L'API externe a refusé ou est indisponible (${detail}).\n✅ La vidéo a été enregistrée en **mode local** dans la catégorie \`${category}\`.`,
            event.threadID,
            event.messageID
          );
        }
      } else {
        saveLocalVideo(category, videoUrlToSave);
        return api.sendMessage(
          `⚠️ API externe indisponible (${apiErrorReason}).\n✅ La vidéo a été enregistrée en **mode local** dans la catégorie \`${category}\`.`,
          event.threadID,
          event.messageID
        );
      }
    }

    if (subCmd === "list") {
      if (!apiUrl) {
        return api.sendMessage(
          `⚠️ **API externe indisponible :** ${apiErrorReason}\n\n${formatLocalListSummary()}`,
          event.threadID,
          event.messageID
        );
      }

      try {
        const response = await axios.get(`${apiUrl}/api/album/mahmud/list`, { timeout: 12000 });
        const remoteText = response.data?.message || "Liste indisponible sur l'API.";
        return api.sendMessage(`${remoteText}\n\n${formatLocalListSummary()}`, event.threadID, event.messageID);
      } catch (error) {
        return api.sendMessage(
          `⚠️ **Erreur API externe :** ${error.response?.data?.error || error.message}\n\n${formatLocalListSummary()}`,
          event.threadID,
          event.messageID
        );
      }
    }

    const itemsPerPage = 10;
    const page = parseInt(args[0], 10) || 1;
    const totalPages = Math.ceil(DISPLAY_NAMES.length / itemsPerPage);

    if (page < 1 || page > totalPages) {
      return api.sendMessage(`❌ Page invalide ! Choisis un numéro entre 1 et ${totalPages}.`, event.threadID, event.messageID);
    }

    const startIndex = (page - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const displayedCategories = DISPLAY_NAMES.slice(startIndex, endIndex);

    const statusBanner = !apiUrl
      ? "⚠️ *Mode local actif (API externe hors ligne)*\n"
      : "";

    const nextPageFooter =
      page < totalPages
        ? `\nℹ | 𝐓𝐲𝐩𝐞 !album ${page + 1} - 𝐭𝐨 𝐬𝐞𝐞 𝐧𝐞𝐱𝐭 𝐩𝐚𝐠𝐞.`
        : "";

    const msgText =
      statusBanner +
      `𝐀𝐯𝐚𝐢𝐥𝐚𝐛𝐥𝐞 𝐀𝐥𝐛𝐮𝐦 𝐕𝐢𝐝𝐞𝐨\n` +
      "𐙚━━━━━━━━━━━━━━━━━━━━━ᡣ𐭩\n" +
      displayedCategories.map((option, index) => `${startIndex + index + 1}. ${option}`).join("\n") +
      "\n𐙚━━━━━━━━━━━━━━━━━━━━━ᡣ𐭩" +
      `\n♻ | 𝐏𝐚𝐠𝐞 [${page}/${totalPages}]<😘` +
      nextPageFooter;

    return api.sendMessage(
      msgText,
      event.threadID,
      (error, info) => {
        if (error || !info?.messageID) return;
        global.GoatBot.onReply.set(info.messageID, {
          commandName: this.config.name,
          type: "reply",
          messageID: info.messageID,
          author: event.senderID,
          page,
          startIndex,
          displayNames: DISPLAY_NAMES,
          realCategories: REAL_CATEGORIES,
          captions: CAPTIONS
        });
      },
      event.messageID
    );
  },
    onReply: async function ({ api, event, Reply }) {
    if (!Reply || String(event.senderID) !== String(Reply.author)) return;

    const replyNum = parseInt(event.body, 10);
    const index = replyNum - 1;

    if (isNaN(replyNum) || index < 0 || index >= Reply.realCategories.length) {
      return api.sendMessage("❌ Réponds avec un numéro valide de la liste.", event.threadID, event.messageID);
    }

    if (typeof api.unsendMessage === "function") {
      try {
        api.unsendMessage(Reply.messageID);
      } catch (_) {}
    }
    global.GoatBot?.onReply?.delete(Reply.messageID);

    const category = Reply.realCategories[index];
    const caption = Reply.captions[index];
    const userID = event.senderID;
    const tempFilePath = path.join(__dirname, `temp_video_${Date.now()}_${Math.floor(Math.random() * 1000)}.mp4`);

    let videoUrls = [];
    let apiErrorDetail = "";

    try {
      const apiUrl = await baseApiUrl();
      const response = await axios.get(`${apiUrl}/api/album/mahmud/videos/${category}?userID=${userID}`, {
        timeout: 12000
      });
      if (response.data?.success && Array.isArray(response.data.videos)) {
        videoUrls = response.data.videos;
      } else {
        apiErrorDetail = response.data?.message || "Aucune vidéo retournée par l'API.";
      }
    } catch (err) {
      apiErrorDetail = err?.response?.data?.error || err?.message || "API externe injoignable.";
    }

    let usedLocalFallback = false;
    if (videoUrls.length === 0) {
      const localUrls = getLocalVideosForCategory(category);
      if (localUrls.length > 0) {
        videoUrls = localUrls;
        usedLocalFallback = true;
      }
    }

    if (videoUrls.length === 0) {
      return api.sendMessage(
        `❌ **Aucune vidéo disponible pour \`${category}\`.**\n` +
          `• **API externe :** ${apiErrorDetail || "Indisponible"}\n` +
          `• **Mode local :** 0 vidéo enregistrée dans \`local_videos.json\` pour \`${category}\`.\n` +
          `💡 Ajoute-en une avec \`!album add ${category} <URL>\`.`,
        event.threadID,
        event.messageID
      );
    }

    const randomVideoUrl = videoUrls[Math.floor(Math.random() * videoUrls.length)];

    try {
      const videoStreamRes = await axios({
        url: randomVideoUrl,
        method: "GET",
        responseType: "stream",
        timeout: 25000,
        headers: { "User-Agent": "Mozilla/5.0" }
      });

      await new Promise((resolve, reject) => {
        const writer = fs.createWriteStream(tempFilePath);
        videoStreamRes.data.pipe(writer);
        writer.on("finish", resolve);
        writer.on("error", reject);
      });

      const finalBody = usedLocalFallback
        ? `${caption}\n*(Source locale — API externe indisponible)*`
        : caption;

      return api.sendMessage(
        {
          body: finalBody,
          attachment: fs.createReadStream(tempFilePath)
        },
        event.threadID,
        () => {
          if (fs.existsSync(tempFilePath)) {
            fs.unlinkSync(tempFilePath);
          }
        },
        event.messageID
      );
    } catch (error) {
      if (fs.existsSync(tempFilePath)) {
        try {
          fs.unlinkSync(tempFilePath);
        } catch (_) {}
      }
      console.error("ALBUM DOWNLOAD ERROR:", error?.message || error);
      return api.sendMessage(
        `❌ **Échec du téléchargement de la vidéo.**\n` +
          `• **URL :** ${randomVideoUrl}\n` +
          `• **Raison :** ${error?.response?.status ? `HTTP ${error.response.status}` : error?.message || "Erreur réseau"}`,
        event.threadID,
        event.messageID
      );
    }
  }
};
                                                    
