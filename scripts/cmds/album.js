const axios = require("axios");
const fs = require("fs");
const path = require("path");

function resolveStoragePaths() {
  const envDir = process.env.ALBUM_DATA_DIR && String(process.env.ALBUM_DATA_DIR).trim();
  const candidates = [
    envDir ? path.resolve(envDir) : null,
    path.join(process.cwd(), "data", "album"),
    __dirname
  ].filter(Boolean);

  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const testFile = path.join(dir, ".write_test");
      fs.writeFileSync(testFile, "ok", "utf8");
      fs.unlinkSync(testFile);
      return {
        storePath: path.join(dir, "local_videos.json"),
        mediaDir: path.join(dir, "local_media")
      };
    } catch (_) {}
  }

  return {
    storePath: path.join(__dirname, "local_videos.json"),
    mediaDir: path.join(__dirname, "local_media")
  };
}

const { storePath: LOCAL_STORE_PATH, mediaDir: LOCAL_MEDIA_DIR } = resolveStoragePaths();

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

function ensureLocalStore() {
  fs.mkdirSync(path.dirname(LOCAL_STORE_PATH), { recursive: true });
  fs.mkdirSync(LOCAL_MEDIA_DIR, { recursive: true });
  if (!fs.existsSync(LOCAL_STORE_PATH)) writeLocalVideos({});
}

function readLocalVideos() {
  ensureLocalStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    const bakPath = `${LOCAL_STORE_PATH}.bak`;
    if (fs.existsSync(bakPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(bakPath, "utf8"));
        if (parsed && typeof parsed === "object") return parsed;
      } catch (_) {}
    }
    return {};
  }
}

function writeLocalVideos(store) {
  fs.mkdirSync(path.dirname(LOCAL_STORE_PATH), { recursive: true });
  const tmpPath = `${LOCAL_STORE_PATH}.tmp`;
  const bakPath = `${LOCAL_STORE_PATH}.bak`;
  if (fs.existsSync(LOCAL_STORE_PATH)) {
    try { fs.copyFileSync(LOCAL_STORE_PATH, bakPath); } catch (_) {}
  }
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmpPath, LOCAL_STORE_PATH);
}

function saveLocalVideo(category, entry) {
  const cleanCat = String(category || "").trim().toLowerCase();
  if (!cleanCat || !entry) return false;
  const store = readLocalVideos();
  if (!Array.isArray(store[cleanCat])) store[cleanCat] = [];
  const normalized = typeof entry === "string"
    ? (entry.startsWith("file://") ? { type: "file", value: entry } : { type: "url", value: entry })
    : entry;
  const exists = store[cleanCat].some(item =>
    typeof item === "string" ? item === normalized.value : item && item.type === normalized.type && item.value === normalized.value
  );
  if (!exists) {
    store[cleanCat].push(normalized);
    writeLocalVideos(store);
  }
  return true;
}

function getLocalVideosForCategory(category) {
  const cleanCat = String(category || "").trim().toLowerCase();
  const store = readLocalVideos();
  return Array.isArray(store[cleanCat]) ? store[cleanCat] : [];
}

function formatEntry(entry) {
  if (typeof entry === "string") return entry;
  if (entry?.type === "file") return `fichier:${path.basename(entry.value)}`;
  return entry?.value || "";
}

function formatLocalDetails(targetCategory = "") {
  const store = readLocalVideos();
  const cleanTarget = String(targetCategory || "").trim().toLowerCase();
  if (cleanTarget) {
    const items = Array.isArray(store[cleanTarget]) ? store[cleanTarget] : [];
    if (!items.length) return `📂 Aucune vidéo locale pour \`${cleanTarget}\`.`;
    return `📂 **Vidéos locales — \`${cleanTarget}\` (${items.length}) :**\n${items.map((item, i) => `${i + 1}.${formatEntry(item)}`).join("\n")}`;
  }
  const entries = Object.entries(store).filter(([, items]) => Array.isArray(items) && items.length > 0);
  if (!entries.length) return `📂 Album local vide.\n📍 Stockage : \`${LOCAL_STORE_PATH}\``;
  return `📂 **Album local (${entries.length} catégorie(s)) :**\n${entries.map(([cat, items]) => `• **${cat}** (${items.length}) :\n${items.map((item, i) => `   ${i + 1}. ${formatEntry(item)}`).join("\n")}`).join("\n\n")}`;
}

function formatLocalListSummary() {
  const store = readLocalVideos();
  const entries = Object.entries(store).filter(([, items]) => Array.isArray(items) && items.length > 0);
  if (!entries.length) return `📂 Album local vide.\n📍 Stockage : \`${LOCAL_STORE_PATH}\``;
  const total = entries.reduce((sum, [, items]) => sum + items.length, 0);
  return `📂 **Résumé de l'album local (${total} vidéo(s)) :**\n${entries.map(([cat, items]) => `• ${cat} :${items.length} vidéo(s)`).join("\n")}`;
                                      }
      module.exports = {
  config: {
    name: "album",
    version: "3.0-local",
    role: 0,
    author: "MahMUD",
    category: "media",
    guide: {
      en: "{p}{n} [page] - View categories\n{p}{n} add [category] [URL] - Add video\n{p}{n} list - Local summary\n{p}{n} local [category] - List local videos\n{p}{n} del [category] [number | all] - Delete video(s)\n{p}{n} help - Guide",
      fr: "{p}{n} [page] : catégories\n{p}{n} add [catégorie] [URL] : ajouter\n{p}{n} list : résumé\n{p}{n} local [catégorie] : détails\n{p}{n} del [catégorie] [numéro | all] : supprimer\n{p}{n} help : aide"
    }
  },

  onStart: async function ({ api, event, args }) {
    if (this.config.author !== String.fromCharCode(77, 97, 104, 77, 85, 68)) {
      return api.sendMessage("You are not authorized to change the author name.", event.threadID, event.messageID);
    }

    ensureLocalStore();
    const subCmd = (args[0] || "").toLowerCase();

    if (["help", "aide", "menu", "?"].includes(subCmd)) {
      return api.sendMessage(
        "🎬 **Album (100% Local)**\n• `!album [page]`\n• `!album add <catégorie> <URL>` (ou réponse vidéo)\n• `!album list` / `!album local [catégorie]`\n• `!album del <catégorie> <numéro | all>`\n💾 `" + LOCAL_STORE_PATH + "`",
        event.threadID,
        event.messageID
      );
    }

    if (subCmd === "local") {
      return api.sendMessage(formatLocalDetails((args[1] || "").toLowerCase()), event.threadID, event.messageID);
    }

    if (["del", "delete", "remove"].includes(subCmd)) {
      const category = (args[1] || "").toLowerCase();
      const target = (args[2] || "").toLowerCase();
      if (!category || !target) return api.sendMessage("❌ Utilisation : `!album del <catégorie> <numéro | all>`", event.threadID, event.messageID);

      const store = readLocalVideos();
      const currentList = Array.isArray(store[category]) ? store[category] : [];
      if (!currentList.length) return api.sendMessage(`❌ Aucune vidéo locale dans \`${category}\`.`, event.threadID, event.messageID);

      if (target === "all" || target === "*") {
        for (const item of currentList) {
          if (item?.type === "file" && item.value && fs.existsSync(item.value)) try { fs.unlinkSync(item.value); } catch (_) {}
        }
        delete store[category];
        writeLocalVideos(store);
        return api.sendMessage(`🗑️ Toutes les vidéos locales (${currentList.length}) de \`${category}\` supprimées.`, event.threadID, event.messageID);
      }

      const num = parseInt(target, 10);
      const idx = num - 1;
      if (isNaN(num) || idx < 0 || idx >= currentList.length) return api.sendMessage(`❌ Numéro invalide (1 à ${currentList.length} ou \`all\`).`, event.threadID, event.messageID);

      const [removed] = currentList.splice(idx, 1);
      if (removed?.type === "file" && removed.value && fs.existsSync(removed.value)) try { fs.unlinkSync(removed.value); } catch (_) {}
      if (!currentList.length) delete store[category];
      else store[category] = currentList;
      writeLocalVideos(store);
      return api.sendMessage(`🗑️ Vidéo #${num} supprimée de \`${category}\` (${formatEntry(removed)}).`, event.threadID, event.messageID);
    }

    if (subCmd === "add") {
      if (!args[1]) return api.sendMessage("❌ Exemple : `!album add anime <URL>` ou en réponse à une vidéo.", event.threadID, event.messageID);
      const category = args[1].toLowerCase();
      let entryToSave = null;

      if (event.messageReply?.attachments?.length > 0) {
        const attachment = event.messageReply.attachments[0];
        if (attachment.type !== "video") return api.sendMessage("❌ Seules les vidéos sont acceptées.", event.threadID, event.messageID);
        const catMediaDir = path.join(LOCAL_MEDIA_DIR, category);
        fs.mkdirSync(catMediaDir, { recursive: true });
        const savedFile = path.join(catMediaDir, `video_${Date.now()}_${Math.floor(Math.random() * 1000)}.mp4`);
        try {
          const res = await axios({ url: attachment.url, method: "GET", responseType: "stream", timeout: 30000, headers: { "User-Agent": "Mozilla/5.0" } });
          await new Promise((resolve, reject) => {
            const writer = fs.createWriteStream(savedFile);
            res.data.pipe(writer);
            writer.on("finish", resolve);
            writer.on("error", reject);
          });
          entryToSave = { type: "file", value: savedFile };
        } catch (_) {
          entryToSave = { type: "url", value: attachment.url };
        }
      } else if (args[2]) {
        const rawInput = args[2].trim();
        if (fs.existsSync(rawInput)) {
          const catMediaDir = path.join(LOCAL_MEDIA_DIR, category);
          fs.mkdirSync(catMediaDir, { recursive: true });
          const savedFile = path.join(catMediaDir, `video_${Date.now()}${path.extname(rawInput) || ".mp4"}`);
          fs.copyFileSync(rawInput, savedFile);
          entryToSave = { type: "file", value: savedFile };
        } else {
          entryToSave = { type: "url", value: rawInput };
        }
      } else {
        return api.sendMessage("❌ Fournis une URL, un chemin fichier ou réponds à une vidéo.", event.threadID, event.messageID);
      }

      saveLocalVideo(category, entryToSave);
      return api.sendMessage(`✅ Sauvegardé dans \`${category}\` (total : ${getLocalVideosForCategory(category).length}).\n💾 \`${LOCAL_STORE_PATH}\``, event.threadID, event.messageID);
    }

    if (subCmd === "list") return api.sendMessage(formatLocalListSummary(), event.threadID, event.messageID);

    const itemsPerPage = 10;
    const page = parseInt(args[0], 10) || 1;
    const totalPages = Math.ceil(DISPLAY_NAMES.length / itemsPerPage);
    if (page < 1 || page > totalPages) return api.sendMessage(`❌ Page invalide (1 à ${totalPages}).`, event.threadID, event.messageID);

    const startIndex = (page - 1) * itemsPerPage;
    const displayedCategories = DISPLAY_NAMES.slice(startIndex, startIndex + itemsPerPage);
    const nextPageFooter = page < totalPages ? `\nℹ | 𝐓𝐲𝐩𝐞 !album ${page + 1} - 𝐭𝐨 𝐬𝐞𝐞 𝐧𝐞𝐱𝐭 𝐩𝐚𝐠𝐞.` : "";
    const msgText =
      `𝐀𝐯𝐚𝐢𝐥𝐚𝐛𝐥𝐞 𝐀𝐥𝐛𝐮𝐦 𝐕𝐢𝐝𝐞𝐨 (𝐋𝐨𝐜𝐚𝐥)\n𐙚━━━━━━━━━━━━━━━━━━━━━ᡣ𐭩\n` +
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
    const localItems = getLocalVideosForCategory(category);

    if (!localItems.length) {
      return api.sendMessage(`❌ Aucune vidéo locale pour \`${category}\`.\n💡 Ajoute-en une avec \`!album add ${category} <URL>\`.`, event.threadID, event.messageID);
    }

    const chosen = localItems[Math.floor(Math.random() * localItems.length)];
    const isFile = typeof chosen === "object" && chosen?.type === "file";
    const targetValue = typeof chosen === "string" ? chosen : chosen?.value;

    if (isFile) {
      if (!targetValue || !fs.existsSync(targetValue)) return api.sendMessage(`❌ Fichier vidéo introuvable pour \`${category}\`.`, event.threadID, event.messageID);
      return api.sendMessage({ body: caption, attachment: fs.createReadStream(targetValue) }, event.threadID, event.messageID);
    }

    const tempFilePath = path.join(LOCAL_MEDIA_DIR, `temp_${Date.now()}_${Math.floor(Math.random() * 1000)}.mp4`);
    try {
      const videoStreamRes = await axios({ url: targetValue, method: "GET", responseType: "stream", timeout: 25000, headers: { "User-Agent": "Mozilla/5.0" } });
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
      console.error("ALBUM LOCAL DOWNLOAD ERROR:", error?.message || error);
      return api.sendMessage(`❌ Échec du téléchargement (${targetValue}) : ${error?.response?.status ? `HTTP ${error.response.status}` : error?.message || "Erreur réseau"}`, event.threadID, event.messageID);
    }
  }
};
                                                                             
