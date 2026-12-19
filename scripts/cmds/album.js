const axios = require("axios");
const fs = require("fs");
const os = require("os");
const path = require("path");
const mongoose = require("mongoose");

const DB_CONFIG = {
  type: "mongodb",
  uriMongodb:
    process.env.MONGODB_URI ||
    "mongodb+srv://Hinata:W2fNh.H9iWFU22F@cluster0.cyattib.mongodb.net/OZADNOOB1?retryWrites=true&w=majority&appName=Cluster0"
};

const ALBUM_COLLECTION = "album_videos";

function resolveDbName(uri) {
  try {
    const afterHost = uri.split(".net/")[1] || "";
    return afterHost.split("?")[0].trim() || "OZADNOOB1";
  } catch {
    return "OZADNOOB1";
  }
}

async function getMongoDB() {
  if (DB_CONFIG.type !== "mongodb" || !DB_CONFIG.uriMongodb) {
    throw new Error("INVALID_MONGO_CONFIG");
  }
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(DB_CONFIG.uriMongodb, {
      dbName: resolveDbName(DB_CONFIG.uriMongodb),
      serverSelectionTimeoutMS: 6000
    });
  }
  return mongoose.connection.db;
}

async function getAlbumCollection() {
  const db = await getMongoDB();
  return db.collection(ALBUM_COLLECTION);
}

/**
 * @author MahMUD
 * @author: do not delete it
 */

const DISPLAY_NAMES = [
  "𝐅𝐮𝐧𝐧𝐲 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐈𝐬𝐥𝐚𝐦𝐢𝐜 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐒𝐚𝐝 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐀𝐧𝐢𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐋𝐨𝐅𝐈 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐀𝐭𝐭𝐢𝐭𝐮𝐝𝐞 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐇𝐨𝐫𝐧𝐲 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐂𝐨𝐮𝐩𝐥𝐞 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐂𝐚𝐫 𝐄𝐝𝐢𝐭 𝐕𝐢𝐝𝐞𝐨🎀", "𝐁𝐢𝐤𝐞 𝐄𝐝𝐢𝐭 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐋𝐨𝐯𝐞 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐋𝐲𝐫𝐢𝐜𝐬 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐂𝐚𝐭 𝐕𝐢𝐝𝐞𝐨 🎀", "𝟏𝟖+ 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐌𝐞𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐅𝐨𝐨𝐭𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐁𝐚𝐛𝐲 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐅𝐫𝐢𝐞𝐧𝐝𝐬 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐌𝐨𝐧𝐞𝐲 𝐯𝐢𝐝𝐞𝐨 🎀", "𝐅𝐥𝐨𝐰𝐞𝐫 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐍𝐚𝐫𝐮𝐭𝐨 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐃𝐫𝐚𝐠𝐨𝐧 𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐁𝐥𝐞𝐚𝐜𝐡 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐃𝐞𝐦𝐨𝐧 𝐬𝐲𝐥𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐉𝐮𝐣𝐮𝐭𝐬𝐮 𝐊𝐚𝐢𝐬𝐞𝐧 𝐯𝐢𝐝𝐞𝐨 🎀",
  "𝐒𝐨𝐥𝐨 𝐥𝐞𝐯𝐞𝐥𝐢𝐧𝐠 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐓𝐨𝐤𝐲𝐨 𝐫𝐞𝐯𝐞𝐧𝐠𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐁𝐥𝐮𝐞 𝐥𝐨𝐜𝐤 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐂𝐡𝐚𝐢𝐧𝐬𝐚𝐰 𝐦𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐃𝐞𝐚𝐭𝐡 𝐧𝐨𝐭𝐞 𝐯𝐢𝐝𝐞𝐨 🎀",
  "𝐎𝐧𝐞 𝐏𝐢𝐞𝐜𝐞 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐀𝐭𝐭𝐚𝐜𝐤 𝐨𝐧 𝐓𝐢𝐭𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐒𝐚𝐤𝐚𝐦𝐨𝐭𝐨 𝐃𝐚𝐲𝐬 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐰𝐢𝐧𝐝 𝐛𝐫𝐞𝐚𝐤𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐎𝐧𝐞 𝐩𝐮𝐧𝐜𝐡 𝐦𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐀𝐥𝐲𝐚 𝐑𝐮𝐬𝐬𝐢𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐁𝐥𝐮𝐞 𝐛𝐨𝐱 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐇𝐮𝐧𝐭𝐞𝐫 𝐱 𝐇𝐮𝐧𝐭𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐋𝐨𝐧𝐞𝐫 𝐥𝐢𝐟𝐞 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐇𝐚𝐧𝐢𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐍𝐞𝐲𝐦𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐌𝐞𝐬𝐬𝐢 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐑𝐨𝐧𝐚𝐥𝐝𝐨 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐕𝐢𝐧𝐢 𝐉𝐫 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐌𝐛𝐚𝐩𝐩𝐞 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐘𝐚𝐦𝐚𝐥 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐑𝐚𝐩𝐢𝐧𝐡𝐚 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐃𝐲𝐛𝐚𝐥𝐚 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐏𝐞𝐥𝐞 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐌𝐚𝐫𝐚𝐝𝐨𝐧𝐚 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐖𝐡𝐢𝐭𝐞 𝟒𝟒𝟒 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐑𝐮𝐨𝐤 𝐟𝐟 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐁𝟐𝐤 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐁𝐧𝐥 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐕𝐢𝐧𝐜𝐞𝐧𝐳𝐨 𝐕𝐢𝐝𝐞𝐨 🎀",
  "𝐒𝐲𝐛𝐥𝐮𝐬 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐑𝐚𝐢𝐬𝐭𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐒𝐦𝐨𝐨𝐭𝐡 𝟒𝟒𝟒 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐀𝐬𝐭𝐚𝐭𝐢𝐧𝐞 𝐕𝐢𝐝𝐞𝐨 🎀", "𝐅𝐅 𝐄𝐬𝐩𝐨𝐫𝐭𝐬 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐅𝐫𝐞𝐞 𝐅𝐢𝐫𝐞 𝐕𝐢𝐝𝐞𝐨🎀", "𝐏𝐮𝐛𝐠 𝐕𝐢𝐝𝐞𝐨🎀", "𝐂𝐚𝐥𝐥 𝐨𝐟 𝐃𝐮𝐭𝐲 𝐕𝐢𝐝𝐞𝐨🎀", "𝐂𝐥𝐚𝐬𝐡 𝐨𝐟 𝐂𝐥𝐚𝐧𝐬 𝐕𝐢𝐝𝐞𝐨🎀", "𝐌𝐨𝐛𝐢𝐥𝐞 𝐋𝐞𝐠𝐞𝐧𝐝 𝐕𝐢𝐝𝐞𝐨🎀",
  "𝐞𝐅𝐨𝐨𝐭𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨🎀", "𝐌𝐢𝐧𝐞𝐜𝐫𝐚𝐟𝐭 𝐕𝐢𝐝𝐞𝐨🎀", "𝐆𝐭𝐚 𝐕𝐜 𝐕𝐢𝐝𝐞𝐨🎀", "𝐖𝐡𝐞𝐫𝐞 𝐰𝐢𝐧𝐝𝐬 𝐦𝐞𝐞𝐭🎀", "𝐆𝐞𝐧𝐬𝐡𝐢𝐧 𝐈𝐦𝐩𝐚𝐜𝐭🎀"
];

const REAL_CATEGORIES = [
  "funny", "islamic", "sad", "anime", "lofi", "attitude", "horny", "couple", "car", "bike", "love", "lyrics", "cat", "18+", "meme",
  "football", "baby", "friend", "money", "flower", "naruto", "dragon", "bleach", "demon", "jjk", "solo", "tokyo", "bluelock", "cman", "deathnote",
  "onepiece", "attack", "sakamoto", "wind", "onepman", "alya", "bluebox", "hunter", "loner", "hanime",
  "neymar", "messi", "ronaldo", "vini", "mbappe", "yamal", "rapinha", "dybala", "pele", "maradona", "white", "ruok", "b2k",
  "bnl", "vincenzo", "syblus", "raistar", "smooth", "astatine", "esports",
  "freefire", "pubg", "cod", "coc", "mlbb", "efootball", "minecraft", "gta", "wwmeet", "genshin"
];

const CAPTIONS = [
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐮𝐧𝐧𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😺", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐈𝐬𝐥𝐚𝐦𝐢𝐜 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <✨", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐚𝐝 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😢", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐧𝐢𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐋𝐨𝐅𝐈 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🎶",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐭𝐭𝐢𝐭𝐮𝐝𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <☠ ", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐇𝐨𝐫𝐧𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🥵", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐨𝐮𝐩𝐥𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <💑", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌸", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐢𝐤𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐋𝐨𝐯𝐞 𝐯𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <❤", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐋𝐲𝐫𝐢𝐜𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🎵", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐚𝐭 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🐱", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐈𝟖+ 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🥵", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐞𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 🔥",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐨𝐨𝐭𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <⚽", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐚𝐛𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🐥", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐫𝐢𝐞𝐧𝐝𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <👭", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐨𝐧𝐞𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🐥", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐥𝐨𝐰𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐍𝐚𝐫𝐮𝐭𝐨 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐃𝐫𝐚𝐠𝐨𝐧 𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐥𝐞𝐚𝐜𝐡 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐃𝐞𝐦𝐨𝐧 𝐬𝐲𝐥𝐞𝐫 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐉𝐮𝐣𝐮𝐭𝐬𝐮 𝐊𝐚𝐢𝐬𝐞𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐨𝐥𝐨 𝐥𝐞𝐯𝐞𝐥𝐢𝐧𝐠 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐓𝐨𝐤𝐲𝐨 𝐫𝐞𝐯𝐞𝐧𝐠𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐥𝐮𝐞 𝐥𝐨𝐜𝐤 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐡𝐚𝐢𝐧𝐬𝐚𝐰 𝐦𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐃𝐞𝐚𝐭𝐡 𝐧𝐨𝐭𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐎𝐧𝐞 𝐏𝐢𝐞𝐜𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐭𝐭𝐚𝐜𝐤 𝐨𝐧 𝐓𝐢𝐭𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐚𝐤𝐚𝐦𝐨𝐭𝐨 𝐃𝐚𝐲𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐰𝐢𝐧𝐝 𝐛𝐫𝐞𝐚𝐤𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐎𝐧𝐞 𝐩𝐮𝐧𝐜𝐡 𝐦𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐥𝐲𝐚 𝐑𝐮𝐬𝐬𝐢𝐚𝐧 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐥𝐮𝐞 𝐛𝐨𝐱 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐇𝐮𝐧𝐭𝐞𝐫 𝐱 𝐇𝐮𝐧𝐭𝐞𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐋𝐨𝐧𝐞𝐫 𝐥𝐢𝐟𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐇𝐚𝐧𝐢𝐦𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐍𝐞𝐲𝐦𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐞𝐬𝐬𝐢 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐑𝐨𝐧𝐚𝐥𝐝𝐨 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐕𝐢𝐧𝐢 𝐉𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐛𝐚𝐩𝐩𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐘𝐚𝐦𝐚𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐑𝐚𝐩𝐢𝐧𝐡𝐚 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐃𝐲𝐛𝐚𝐥𝐚 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐏𝐞𝐥𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐚𝐫𝐚𝐝𝐨𝐧𝐚 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐖𝐡𝐢𝐭𝐞 𝟒𝟒𝟒 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐑𝐮𝐨𝐤 𝐟𝐟 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝟐𝐤  𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐁𝐧𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐕𝐢𝐧𝐜𝐞𝐧𝐳𝐨 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐲𝐛𝐥𝐮𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐑𝐚𝐢𝐬𝐭𝐚𝐫 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐒𝐦𝐨𝐨𝐭𝐡 𝟒𝟒𝟒 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐀𝐬𝐭𝐚𝐭𝐢𝐧𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐅 𝐄𝐬𝐩𝐨𝐫𝐭𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐅𝐫𝐞𝐞 𝐅𝐢𝐫𝐞 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐏𝐮𝐛𝐠 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐚𝐥𝐥 𝐨𝐟 𝐃𝐮𝐭𝐲 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐂𝐥𝐚𝐬𝐡 𝐨𝐟 𝐂𝐥𝐚𝐧𝐬 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐨𝐛𝐢𝐥𝐞 𝐋𝐞𝐠𝐞𝐧𝐝 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <🌟",
  "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐞𝐅𝐨𝐨𝐭𝐛𝐚𝐥𝐥 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐌𝐢𝐧𝐞𝐜𝐫𝐚𝐟𝐭 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐆𝐭𝐚 𝐕𝐜 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐖𝐡𝐞𝐫𝐞 𝐰𝐢𝐧𝐝𝐬 𝐦𝐞𝐞𝐭 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘", "𝐇𝐞𝐫𝐞 𝐲𝐨𝐮𝐫 𝐆𝐞𝐧𝐬𝐡𝐢𝐧 𝐈𝐦𝐩𝐚𝐜𝐭 𝐕𝐢𝐝𝐞𝐨 𝐁𝐚𝐛𝐲 <😘"
];

let memoryAlbum = {};
let isLoaded = false;
let loadPromise = null;

function normalizeUrl(url) {
  return String(url || "").trim();
}

async function loadAlbumFromMongo(force = false) {
  if (isLoaded && !force) return memoryAlbum;
  if (loadPromise && !force) return loadPromise;

  loadPromise = (async () => {
    const col = await getAlbumCollection();
    const docs = await col.find({}).toArray();
    const next = {};
    for (const doc of docs) {
      const cat = String(doc.category || doc._id || "").trim().toLowerCase();
      if (!cat) continue;
      const urls = Array.isArray(doc.urls)
        ? doc.urls.map(normalizeUrl).filter(Boolean)
        : [];
      if (urls.length) next[cat] = urls;
    }
    memoryAlbum = next;
    isLoaded = true;
    return memoryAlbum;
  })().finally(() => {
    loadPromise = null;
  });

  return loadPromise;
}

async function saveCategoryToMongo(category, urls) {
  const col = await getAlbumCollection();
  const cleanCat = String(category || "").trim().toLowerCase();
  const cleanUrls = [...new Set((urls || []).map(normalizeUrl).filter(Boolean))];

  if (!cleanUrls.length) {
    await col.deleteOne({ _id: cleanCat });
    delete memoryAlbum[cleanCat];
    return;
  }

  await col.updateOne(
    { _id: cleanCat },
    { $set: { _id: cleanCat, category: cleanCat, urls: cleanUrls, updatedAt: Date.now() } },
    { upsert: true }
  );
  memoryAlbum[cleanCat] = cleanUrls;
}

(async () => {
  try {
    const store = await loadAlbumFromMongo(true);
    const total = Object.values(store).reduce((acc, arr) => acc + arr.length, 0);
    console.log(`[Album] MongoDB connecté — ${total} vidéo(s) récupérée(s).`);
  } catch (err) {
    console.error("[Album] Erreur chargement MongoDB au démarrage :", err.message);
  }
})();

async function formatDetails(targetCategory = "") {
  const store = await loadAlbumFromMongo();
  const cleanTarget = String(targetCategory || "").trim().toLowerCase();
  if (cleanTarget) {
    const urls = store[cleanTarget] || [];
    if (!urls.length) return `📂 Aucune vidéo dans \`${cleanTarget}\` (MongoDB).`;
    return `📂 **Vidéos — \`${cleanTarget}\` (${urls.length}) :**\n${urls.map((u, i) => `${i + 1}. ${u}`).join("\n")}`;
  }
  const entries = Object.entries(store).filter(([, urls]) => urls.length > 0);
  if (!entries.length) return "📂 Album MongoDB vide.";
  return `📂 **Album MongoDB (${entries.length} catégorie(s)) :**\n${entries.map(([cat, urls]) => `• **${cat}** (${urls.length}) :\n${urls.map((u, i) => `   ${i + 1}. ${u}`).join("\n")}`).join("\n\n")}`;
}

async function formatListSummary() {
  const store = await loadAlbumFromMongo();
  const entries = Object.entries(store).filter(([, urls]) => urls.length > 0);
  if (!entries.length) return "📂 Album MongoDB vide.";
  const total = entries.reduce((sum, [, urls]) => sum + urls.length, 0);
  return `📂 **Résumé de l'album MongoDB (${total} vidéo(s)) :**\n${entries.map(([cat, urls]) => `• ${cat} : ${urls.length} vidéo(s)`).join("\n")}`;
}

module.exports = {
  config: {
    name: "album",
    version: "4.0",
    role: 0,
    author: "MahMUD",
    category: "media",
    guide: {
      en: "{p}{n} [page] - View categories\n{p}{n} add [category] [URL] - Add video\n{p}{n} sync - Reload from MongoDB\n{p}{n} list - Summary\n{p}{n} local [category] - List videos\n{p}{n} del [category] [number | all] - Delete video(s)\n{p}{n} help - Guide",
      fr: "{p}{n} [page] : catégories\n{p}{n} add [catégorie] [URL] : ajouter\n{p}{n} sync : recharger depuis MongoDB\n{p}{n} list : résumé\n{p}{n} local [catégorie] : détails\n{p}{n} del [catégorie] [numéro | all] : supprimer\n{p}{n} help : aide"
    }
  },

  onLoad: async function () {
    await loadAlbumFromMongo(true);
  },

  onStart: async function ({ api, event, args }) {
    if (this.config.author !== String.fromCharCode(77, 97, 104, 77, 85, 68)) {
      return api.sendMessage("You are not authorized to change the author name.", event.threadID, event.messageID);
    }

    const store = await loadAlbumFromMongo();
    const subCmd = (args[0] || "").toLowerCase();

    if (["help", "aide", "menu", "?"].includes(subCmd)) {
      return api.sendMessage(
        "🎬 **Album (MongoDB uniquement)**\n• `!album [page]`\n• `!album add <catégorie> <URL>` (ou réponse vidéo)\n• `!album sync`\n• `!album list` / `!album local [catégorie]`\n• `!album del <catégorie> <numéro | all>`",
        event.threadID,
        event.messageID
      );
    }

    if (subCmd === "sync") {
      const refreshed = await loadAlbumFromMongo(true);
      const total = Object.values(refreshed).reduce((sum, arr) => sum + arr.length, 0);
      return api.sendMessage(`🔄 Rechargé depuis MongoDB (${total} vidéo(s)).`, event.threadID, event.messageID);
    }

    if (subCmd === "local") {
      return api.sendMessage(await formatDetails((args[1] || "").toLowerCase()), event.threadID, event.messageID);
    }

    if (["del", "delete", "remove"].includes(subCmd)) {
      const category = (args[1] || "").toLowerCase();
      const target = (args[2] || "").toLowerCase();
      if (!category || !target) return api.sendMessage("❌ Utilisation : `!album del <catégorie> <numéro | all>`", event.threadID, event.messageID);

      const currentList = [...(store[category] || [])];
      if (!currentList.length) return api.sendMessage(`❌ Aucune vidéo dans \`${category}\`.`, event.threadID, event.messageID);

      if (target === "all" || target === "*") {
        await saveCategoryToMongo(category, []);
        return api.sendMessage(`🗑️ Toutes les vidéos (${currentList.length}) de \`${category}\` supprimées de MongoDB.`, event.threadID, event.messageID);
      }

      const num = parseInt(target, 10);
      const idx = num - 1;
      if (isNaN(num) || idx < 0 || idx >= currentList.length) {
        return api.sendMessage(`❌ Numéro invalide (1 à ${currentList.length} ou \`all\`).`, event.threadID, event.messageID);
      }

      const [removed] = currentList.splice(idx, 1);
      await saveCategoryToMongo(category, currentList);
      return api.sendMessage(`🗑️ Vidéo #${num} supprimée de \`${category}\` (${removed}).`, event.threadID, event.messageID);
    }

    if (subCmd === "add") {
      if (!args[1]) return api.sendMessage("❌ Exemple : `!album add anime <URL>` ou en réponse à une vidéo.", event.threadID, event.messageID);
      const category = args[1].toLowerCase();
      let videoUrl = "";

      if (event.messageReply?.attachments?.length > 0) {
        const attachment = event.messageReply.attachments[0];
        if (attachment.type !== "video") return api.sendMessage("❌ Seules les vidéos sont acceptées.", event.threadID, event.messageID);
        videoUrl = normalizeUrl(attachment.url);
      } else if (args[2]) {
        videoUrl = normalizeUrl(args[2]);
      } else {
        return api.sendMessage("❌ Fournis une URL de vidéo ou réponds à une vidéo.", event.threadID, event.messageID);
      }

      if (!videoUrl) return api.sendMessage("❌ URL vidéo invalide.", event.threadID, event.messageID);

      const nextList = [...(store[category] || [])];
      if (!nextList.includes(videoUrl)) nextList.push(videoUrl);
      await saveCategoryToMongo(category, nextList);

      return api.sendMessage(`✅ Sauvegardé dans MongoDB (\`${category}\`, total : ${nextList.length}).`, event.threadID, event.messageID);
    }

    if (subCmd === "list") return api.sendMessage(await formatListSummary(), event.threadID, event.messageID);

    const itemsPerPage = 10;
    const page = parseInt(args[0], 10) || 1;
    const totalPages = Math.ceil(DISPLAY_NAMES.length / itemsPerPage);
    if (page < 1 || page > totalPages) return api.sendMessage(`❌ Page invalide (1 à ${totalPages}).`, event.threadID, event.messageID);

    const startIndex = (page - 1) * itemsPerPage;
    const displayedCategories = DISPLAY_NAMES.slice(startIndex, startIndex + itemsPerPage);
    const nextPageFooter = page < totalPages ? `\nℹ | 𝐓𝐲𝐩𝐞 !album ${page + 1} - 𝐭𝐨 𝐬𝐞𝐞 𝐧𝐞𝐱𝐭 𝐩𝐚𝐠𝐞.` : "";
    const msgText =
      `𝐀𝐯𝐚𝐢𝐥𝐚𝐛𝐥𝐞 𝐀𝐥𝐛𝐮𝐦 𝐕𝐢𝐝𝐞𝐨 (𝐌𝐨𝐧𝐠𝐨𝐃𝐁)\n𐙚━━━━━━━━━━━━━━━━━━━━━ᡣ𐭩\n` +
      displayedCategories.map((option, i) => `${startIndex + i + 1}. ${option}`).join("\n") +
      `\n𐙚━━━━━━━━━━━━━━━━━━━━━ᡣ𐭩\n♻ | 𝐏𝐚𝐠𝐞 [${page}/${totalPages}]<😘` + nextPageFooter;

    return api.sendMessage(msgText, event.threadID, (error, info) => {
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
    }, event.messageID);
  },

  onReply: async function ({ api, event, Reply }) {
    if (!Reply || String(event.senderID) !== String(Reply.author)) return;

    const replyNum = parseInt(event.body, 10);
    const index = replyNum - 1;
    if (isNaN(replyNum) || index < 0 || index >= Reply.realCategories.length) {
      return api.sendMessage("❌ Réponds avec un numéro valide de la liste.", event.threadID, event.messageID);
    }

    if (typeof api.unsendMessage === "function") try { api.unsendMessage(Reply.messageID); } catch (_) {}
    global.GoatBot?.onReply?.delete(Reply.messageID);

    const category = Reply.realCategories[index];
    const caption = Reply.captions[index];
    const store = await loadAlbumFromMongo();
    const urls = store[category] || [];

    if (!urls.length) {
      return api.sendMessage(`❌ Aucune vidéo dans MongoDB pour \`${category}\`.\n💡 Ajoute-en une avec \`!album add ${category} <URL>\`.`, event.threadID, event.messageID);
    }

    const videoUrl = urls[Math.floor(Math.random() * urls.length)];
    const tempFilePath = path.join(os.tmpdir(), `album_${Date.now()}_${Math.floor(Math.random() * 1000)}.mp4`);

    try {
      const videoStreamRes = await axios({
        url: videoUrl,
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

      return api.sendMessage({ body: caption, attachment: fs.createReadStream(tempFilePath) }, event.threadID, () => {
        if (fs.existsSync(tempFilePath)) try { fs.unlinkSync(tempFilePath); } catch (_) {}
      }, event.messageID);
    } catch (error) {
      if (fs.existsSync(tempFilePath)) try { fs.unlinkSync(tempFilePath); } catch (_) {}
      console.error("ALBUM MONGO DOWNLOAD ERROR:", error?.message || error);
      return api.sendMessage(
        `❌ Échec du téléchargement (${videoUrl}) : ${error?.response?.status ? `HTTP ${error.response.status}` : error?.message || "Erreur réseau"}`,
        event.threadID,
        event.messageID
      );
    }
  }
};
