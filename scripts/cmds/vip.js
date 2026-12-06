const axios = require("axios");
const { createCanvas, loadImage } = require("canvas");
const fs = require("fs");
const os = require("os");
const path = require("path");

const DATA_FILE = path.join(__dirname, "vipData.json");

function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const initial = { vip: [], vipPlus: [] };
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), "utf8");
      return initial;
    }

    const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return {
      vip: Array.isArray(raw?.vip) ? [...new Set(raw.vip.map(String))] : [],
      vipPlus: Array.isArray(raw?.vipPlus) ? [...new Set(raw.vipPlus.map(String))] : []
    };
  } catch (_) {
    return { vip: [], vipPlus: [] };
  }
}

function saveData(data) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
    return true;
  } catch (_) {
    return false;
  }
}

function getOwners() {
  const goatConfig = global.GoatBot?.config || {};
  const legacyConfig = global.config || {};

  const owners = [
    ...(Array.isArray(goatConfig.adminBot) ? goatConfig.adminBot : []),
    ...(Array.isArray(legacyConfig.ADMINBOT) ? legacyConfig.ADMINBOT : []),
    ...(Array.isArray(legacyConfig.VIP_OWNER_IDS) ? legacyConfig.VIP_OWNER_IDS : [])
  ];

  return [...new Set(owners.map((id) => String(id).trim()).filter(Boolean))];
}

function isOwner(id) {
  return getOwners().includes(String(id || "").trim());
}

function getTarget(event, args) {
  if (event?.messageReply?.senderID) {
    return String(event.messageReply.senderID).trim();
  }

  if (event?.mentions && typeof event.mentions === "object") {
    const mentionIDs = Object.keys(event.mentions);
    if (mentionIDs.length > 0) {
      return String(mentionIDs[0]).trim();
    }
  }

  const uid = (args || []).slice(1).find((arg) => /^\d{5,}$/.test(String(arg).trim()));
  return uid ? String(uid).trim() : null;
}

function getRoleMeta(uid, data) {
  if (isOwner(uid)) {
    return {
      label: "OWNER",
      badgeText: "👑 OWNER",
      accent: "#F59E0B",
      bgGlow: "rgba(245, 158, 11, 0.22)"
    };
  }
  if (data.vipPlus.includes(uid)) {
    return {
      label: "VIP PLUS",
      badgeText: "💎 VIP PLUS",
      accent: "#38BDF8",
      bgGlow: "rgba(56, 189, 248, 0.22)"
    };
  }
  if (data.vip.includes(uid)) {
    return {
      label: "VIP",
      badgeText: "⭐ VIP",
      accent: "#A855F7",
      bgGlow: "rgba(168, 85, 247, 0.22)"
    };
  }
  return {
    label: "MEMBER",
    badgeText: "🔰 MEMBER",
    accent: "#10B981",
    bgGlow: "rgba(16, 185, 129, 0.18)"
  };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

async function resolveUserInfo(uid, usersData, api) {
  let name = `Utilisateur ${uid}`;
  let avatarUrl = `https://graph.facebook.com/${uid}/picture?height=240&width=240&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;

  try {
    if (usersData && typeof usersData.getName === "function") {
      const dbName = await usersData.getName(uid);
      if (dbName) name = String(dbName);
    }
    if (usersData && typeof usersData.getAvatarUrl === "function") {
      const dbAvt = await usersData.getAvatarUrl(uid);
      if (dbAvt && /^https?:\/\//i.test(dbAvt)) avatarUrl = dbAvt;
    }
  } catch (_) {}

  if ((!name || name === `Utilisateur ${uid}`) && typeof api?.getUserInfo === "function") {
    try {
      const info = await new Promise((resolve) => {
        api.getUserInfo(uid, (err, res) => resolve(err ? null : res));
      });
      const userObj = info?.[uid];
      if (userObj?.name) name = String(userObj.name);
      if (userObj?.thumbSrc) avatarUrl = String(userObj.thumbSrc);
    } catch (_) {}
  }

  return { name, avatarUrl };
}

async function generateVipCardBuffer({ uid, userName, avatarUrl, roleMeta, vipCount, vipPlusCount }) {
  const width = 760;
  const height = 340;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#090D16");
  bgGrad.addColorStop(0.55, "#111827");
  bgGrad.addColorStop(1, "#1E293B");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(170, 170, 10, 170, 170, 240);
  glow.addColorStop(0, roleMeta.bgGlow);
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  drawRoundedRect(ctx, 20, 20, width - 40, height - 40, 24);
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = roleMeta.accent;
  ctx.stroke();
  ctx.restore();

  const avtX = 58;
  const avtY = 74;
  const avtSize = 188;
  const avtCenterX = avtX + avtSize / 2;
  const avtCenterY = avtY + avtSize / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avtCenterX, avtCenterY, avtSize / 2 + 5, 0, Math.PI * 2);
  ctx.fillStyle = roleMeta.accent;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(avtCenterX, avtCenterY, avtSize / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  let drewAvatar = false;
  if (avatarUrl) {
    try {
      const res = await axios.get(avatarUrl, {
        responseType: "arraybuffer",
        timeout: 8000,
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      const img = await loadImage(Buffer.from(res.data));
      ctx.drawImage(img, avtX, avtY, avtSize, avtSize);
      drewAvatar = true;
    } catch (_) {}
  }

  if (!drewAvatar) {
    ctx.fillStyle = "#1F2937";
    ctx.fillRect(avtX, avtY, avtSize, avtSize);
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "bold 64px Sans";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(userName || "?").slice(0, 1).toUpperCase(), avtCenterX, avtCenterY);
  }
  ctx.restore();

  const infoX = 280;

  ctx.fillStyle = "#94A3B8";
  ctx.font = "bold 15px Sans";
  ctx.textAlign = "left";
  ctx.fillText("VIP STATUS CARD", infoX, 66);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "bold 32px Sans";
  const shortName = String(userName || uid).length > 22
    ? `${String(userName || uid).slice(0, 22)}…`
    : String(userName || uid);
  ctx.fillText(shortName, infoX, 110);

  ctx.fillStyle = "#CBD5E1";
  ctx.font = "20px Sans";
  ctx.fillText(`UID : ${uid}`, infoX, 148);

  drawRoundedRect(ctx, infoX, 168, 210, 44, 12);
  ctx.fillStyle = roleMeta.bgGlow;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = roleMeta.accent;
  ctx.stroke();

  ctx.fillStyle = roleMeta.accent;
  ctx.font = "bold 20px Sans";
  ctx.fillText(roleMeta.badgeText, infoX + 16, 196);

  const statsY = 236;
  drawRoundedRect(ctx, infoX, statsY, 195, 58, 12);
  ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
  ctx.fill();
  ctx.fillStyle = "#94A3B8";
  ctx.font = "14px Sans";
  ctx.fillText("VIP PLUS", infoX + 14, statsY + 21);
  ctx.fillStyle = "#38BDF8";
  ctx.font = "bold 20px Sans";
  ctx.fillText(String(vipPlusCount), infoX + 14, statsY + 46);

  drawRoundedRect(ctx, infoX + 210, statsY, 195, 58, 12);
  ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
  ctx.fill();
  ctx.fillStyle = "#94A3B8";
  ctx.font = "14px Sans";
  ctx.fillText("VIP", infoX + 224, statsY + 21);
  ctx.fillStyle = "#A855F7";
  ctx.font = "bold 20px Sans";
  ctx.fillText(String(vipCount), infoX + 224, statsY + 46);

  return canvas.toBuffer("image/png");
}

async function sendVipStatusCard({ targetUID, captionText, message, usersData, api, data }) {
  const roleMeta = getRoleMeta(targetUID, data);
  let tempPath = null;

  try {
    const { name, avatarUrl } = await resolveUserInfo(targetUID, usersData, api);
    const buffer = await generateVipCardBuffer({
      uid: targetUID,
      userName: name,
      avatarUrl,
      roleMeta,
      vipCount: data.vip.length,
      vipPlusCount: data.vipPlus.length
    });

    tempPath = path.join(
      os.tmpdir(),
      `vip_${targetUID}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.png`
    );
    await fs.promises.writeFile(tempPath, buffer);
    const stream = fs.createReadStream(tempPath);

    await message.reply({
      body: captionText,
      attachment: stream
    });
  } catch (_) {
    await message.reply(captionText);
  } finally {
    if (tempPath) {
      fs.unlink(tempPath, () => {});
    }
  }
}

module.exports = {
  config: {
    name: "vip",
    aliases: [],
    version: "3.0.0",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 0,
    shortDescription: {
      fr: "Gestion complète des rôles VIP avec carte Canvas",
      en: "Complete VIP roles management with Canvas card"
    },
    longDescription: {
      fr: "Ajoute, retire, liste ou vérifie les rôles VIP et VIP PLUS avec visuel Canvas",
      en: "Add, remove, list or check VIP and VIP PLUS roles with Canvas visual"
    },
    category: "system",
    guide: {
      fr: "{pn} [add/addplus/remove/removeplus/list/listplus/check/help] [UID/@mention/réponse]",
      en: "{pn} [add/addplus/remove/removeplus/list/listplus/check/help] [UID/@mention/reply]"
    }
  },

  onStart: async function ({ event, args, message, usersData, api }) {
    const senderID = String(event.senderID);
    const action = String(args?.[0] || "").toLowerCase();
    const data = loadData();

    if (!action) {
      const roleMeta = getRoleMeta(senderID, data);
      return sendVipStatusCard({
        targetUID: senderID,
        captionText:
          `╭━━━〔 👑 VIP SYSTEM 〕━━━╮\n` +
          `┃\n` +
          `┃ 👤 UID : ${senderID}\n` +
          `┃ 🏆 RÔLE : ${roleMeta.badgeText}\n` +
          `┃\n` +
          `┃ 💎 VIP PLUS : ${data.vipPlus.length}\n` +
          `┃ ⭐ VIP : ${data.vip.length}\n` +
          `┃\n` +
          `┃ Tape /vip help pour les commandes.\n` +
          `╰━━━━━━━━━━━━━━━━━━━━━━━━╯`,
        message,
        usersData,
        api,
        data
      });
    }

    if (action === "help") {
      return message.reply(
        `╭━━━〔 👑 VIP COMMANDS 〕━━━╮\n` +
        `┃\n` +
        `┃ 👤 INFORMATIONS\n` +
        `┃ /vip\n` +
        `┃ /vip check UID\n` +
        `┃\n` +
        `┃ 💎 GESTION VIP PLUS\n` +
        `┃ /vip addplus UID\n` +
        `┃ /vip removeplus UID\n` +
        `┃ /vip listplus\n` +
        `┃\n` +
        `┃ ⭐ GESTION VIP\n` +
        `┃ /vip add UID\n` +
        `┃ /vip remove UID\n` +
        `┃ /vip list\n` +
        `┃\n` +
        `┃ 📌 CIBLE : UID • Mention • Réponse\n` +
        `┃ 👑 OWNER uniquement pour modifier.\n` +
        `╰━━━━━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    if (action === "list") {
      if (!isOwner(senderID)) {
        return message.reply("❌ Seul le OWNER peut consulter cette liste.");
      }

      const list = data.vip.length
        ? data.vip.map((id, i) => `${i + 1}. ${id}`).join("\n")
        : "Aucun membre VIP.";

      return message.reply(
        `╭━━〔 ⭐ LISTE VIP 〕━━╮\n${list}\n╰━━━━━━━━━━━━━━━━━━━━╯\nTotal : ${data.vip.length}`
      );
    }

    if (action === "listplus") {
      if (!isOwner(senderID)) {
        return message.reply("❌ Seul le OWNER peut consulter cette liste.");
      }

      const list = data.vipPlus.length
        ? data.vipPlus.map((id, i) => `${i + 1}. ${id}`).join("\n")
        : "Aucun membre VIP PLUS.";

      return message.reply(
        `╭━━〔 💎 LISTE VIP PLUS 〕━━╮\n${list}\n╰━━━━━━━━━━━━━━━━━━━━━━━━╯\nTotal : ${data.vipPlus.length}`
      );
    }

    if (action === "check") {
      const uid = getTarget(event, args);
      if (!uid) {
        return message.reply("❌ Indique un UID, une mention ou réponds à un message.");
      }

      const roleMeta = getRoleMeta(uid, data);
      return sendVipStatusCard({
        targetUID: uid,
        captionText:
          `╭━━〔 🔎 VIP CHECK 〕━━╮\n` +
          `┃\n` +
          `┃ 👤 UID : ${uid}\n` +
          `┃ 🏆 RÔLE : ${roleMeta.badgeText}\n` +
          `┃\n` +
          `╰━━━━━━━━━━━━━━━━━━━━╯`,
        message,
        usersData,
        api,
        data
      });
    }

    const managementActions = ["add", "addplus", "add-plus", "remove", "removeplus", "remove-plus"];
    if (managementActions.includes(action) && !isOwner(senderID)) {
      return message.reply("❌ Accès refusé ! Seul le OWNER peut gérer les rôles VIP.");
    }

    if (action === "add") {
      const uid = getTarget(event, args);
      if (!uid) {
        return message.reply("❌ Utilisation : /vip add UID (ou mention / réponse).");
      }
      if (isOwner(uid)) {
        return message.reply("👑 Cet utilisateur est déjà OWNER.");
      }
      if (data.vip.includes(uid)) {
        return message.reply("⚠️ Cet utilisateur possède déjà le rôle VIP.");
      }

      data.vipPlus = data.vipPlus.filter((id) => id !== uid);
      data.vip.push(uid);
      if (!saveData(data)) {
        return message.reply("❌ Impossible d'enregistrer les données VIP.");
      }

      return message.reply(
        `╭━━〔 ⭐ VIP ACTIVÉ 〕━━╮\n` +
        `┃\n` +
        `┃ 👤 UID : ${uid}\n` +
        `┃ 🏆 RÔLE : VIP\n` +
        `┃ ✅ Statut : ACTIVE\n` +
        `┃\n` +
        `╰━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    if (action === "addplus" || action === "add-plus") {
      const uid = getTarget(event, args);
      if (!uid) {
        return message.reply("❌ Utilisation : /vip addplus UID (ou mention / réponse).");
      }
      if (isOwner(uid)) {
        return message.reply("👑 Cet utilisateur est déjà OWNER.");
      }
      if (data.vipPlus.includes(uid)) {
        return message.reply("⚠️ Cet utilisateur possède déjà VIP PLUS.");
      }

      data.vip = data.vip.filter((id) => id !== uid);
      data.vipPlus.push(uid);
      if (!saveData(data)) {
        return message.reply("❌ Impossible d'enregistrer les données VIP.");
      }

      return message.reply(
        `╭━━〔 💎 VIP PLUS ACTIVÉ 〕━━╮\n` +
        `┃\n` +
        `┃ 👤 UID : ${uid}\n` +
        `┃ 🏆 RÔLE : VIP PLUS\n` +
        `┃ ✅ Statut : ACTIVE\n` +
        `┃\n` +
        `┃ Félicitations !\n` +
        `╰━━━━━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    if (action === "remove") {
      const uid = getTarget(event, args);
      if (!uid) {
        return message.reply("❌ Utilisation : /vip remove UID (ou mention / réponse).");
      }

      const existed = data.vip.includes(uid) || data.vipPlus.includes(uid);
      data.vip = data.vip.filter((id) => id !== uid);
      data.vipPlus = data.vipPlus.filter((id) => id !== uid);

      if (!existed) {
        return message.reply("⚠️ Cet utilisateur ne possède aucun rôle VIP.");
      }

      if (!saveData(data)) {
        return message.reply("❌ Impossible d'enregistrer les données VIP.");
      }

      return message.reply(
        `╭━━〔 ❌ VIP RETIRÉ 〕━━╮\n` +
        `┃\n` +
        `┃ 👤 UID : ${uid}\n` +
        `┃ 🔰 Nouveau rôle : MEMBER\n` +
        `┃\n` +
        `╰━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    if (action === "removeplus" || action === "remove-plus") {
      const uid = getTarget(event, args);
      if (!uid) {
        return message.reply("❌ Utilisation : /vip removeplus UID (ou mention / réponse).");
      }

      if (!data.vipPlus.includes(uid)) {
        return message.reply("⚠️ Cet utilisateur n'est pas VIP PLUS.");
      }

      data.vipPlus = data.vipPlus.filter((id) => id !== uid);
      if (!saveData(data)) {
        return message.reply("❌ Impossible d'enregistrer les données VIP.");
      }

      return message.reply(
        `╭━━〔 💎 VIP PLUS RETIRÉ 〕━━╮\n` +
        `┃\n` +
        `┃ 👤 UID : ${uid}\n` +
        `┃ 🔰 Nouveau rôle : MEMBER\n` +
        `┃\n` +
        `╰━━━━━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    return message.reply(
      "❌ Commande inconnue.\nTape /vip help pour voir les commandes."
    );
  }
};
      
