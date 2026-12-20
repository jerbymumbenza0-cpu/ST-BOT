const { createCanvas, loadImage } = require("canvas");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const TOP_PAGE_SIZE = 10;

const BANK_MONGO_URI =
  process.env.MONGODB_URI ||
  "mongodb+srv://Hinata:W2fNh.H9iWFU22F@cluster0.cyattib.mongodb.net/OZADNOOB1?retryWrites=true&w=majority&appName=Cluster0";

const BANK_CACHE_TTL_MS = 2000;
let bankUsersCache = { at: 0, users: null };

const ECONOMY_SUFFIX_LIST = [
  "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No",               // 1 - 10
  "Dc", "UDc", "DDc", "TDc", "QaDc", "QiDc", "SxDc", "SpDc", "OcDc", "NoDc", // 11 - 20
  "Vg", "UVg", "DVg", "TVg", "QaVg", "QiVg", "SxVg", "SpVg", "OcVg", "NoVg", // 21 - 30
  "Tg", "UTg", "DTg", "TTg", "QaTg", "QiTg", "SxTg", "SpTg", "OcTg", "NoTg"  // 31 - 40
];

const ECONOMY_SUFFIX_ALIASES = {
  sa: "sx"
};

const ECONOMY_SUFFIX_MAP = (() => {
  const map = {};
  ECONOMY_SUFFIX_LIST.forEach((symbol, idx) => {
    map[symbol.toLowerCase()] = Math.pow(10, (idx + 1) * 3);
  });
  for (const [alias, target] of Object.entries(ECONOMY_SUFFIX_ALIASES)) {
    if (map[target]) map[alias] = map[target];
  }
  return map;
})();

const CANONICAL_ECONOMY_UNITS = ECONOMY_SUFFIX_LIST
  .map((symbol, idx) => ({
    value: Math.pow(10, (idx + 1) * 3),
    symbol
  }))
  .reverse();

function resolveBankDbName(uri) {
  try {
    const afterHost = uri.split(".net/")[1] || "";
    return afterHost.split("?")[0].trim() || "OZADNOOB1";
  } catch {
    return "OZADNOOB1";
  }
}

async function loadVaultXBankUsers(force = false) {
  const now = Date.now();
  if (!force && bankUsersCache.users && now - bankUsersCache.at < BANK_CACHE_TTL_MS) {
    return bankUsersCache.users;
  }

  try {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(BANK_MONGO_URI, {
        dbName: resolveBankDbName(BANK_MONGO_URI),
        serverSelectionTimeoutMS: 6000
      });
    }

    const doc = await mongoose.connection.db
      .collection("vaultx_state")
      .findOne({ _id: "main" });

    const users = doc?.data?.users;
    if (users && typeof users === "object") {
      bankUsersCache = { at: now, users };
      return users;
    }
  } catch (err) {
    console.log("[bal] Erreur lecture MongoDB VaultX Bank :", err.message);
  }

  return bankUsersCache.users || {};
}

function readVaultXBankBalanceFromUsers(users, uid, userDoc = null) {
  const acc = users?.[String(uid)];
  if (acc && typeof acc === "object") {
    const bank = Number(acc.bank ?? 0);
    const card = Number(acc.cardBalance ?? 0);
    return (Number.isFinite(bank) ? bank : 0) + (Number.isFinite(card) ? card : 0);
  }
  const fallback = Number(userDoc?.vaultxBank?.bank ?? userDoc?.pedroBank?.bank ?? 0);
  return Number.isFinite(fallback) ? fallback : 0;
}
function getHighResAvatarUrl(uid, info = {}) {
  const raw =
    info.profilePicUrl ||
    info.avatar ||
    info.thumbSrc ||
    info.profileUrl ||
    null;

  if (raw && typeof raw === "string" && raw.startsWith("http")) {
    return raw;
  }

  if (uid && /^\d+$/.test(String(uid))) {
    return `https://graph.facebook.com/${uid}/picture?width=720&height=720&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;
  }

  return null;
}

async function fetchCleanAvatar(uid, info = {}) {
  const candidates = [];
  if (uid && /^\d+$/.test(String(uid))) {
    candidates.push(
      `https://graph.facebook.com/${uid}/picture?width=720&height=720&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`
    );
  }
  const fallback = getHighResAvatarUrl(uid, info);
  if (fallback && !candidates.includes(fallback)) {
    candidates.push(fallback);
  }

  for (const url of candidates) {
    try {
      const img = await loadImage(url);
      if (img) return img;
    } catch {}
  }
  return null;
}

function drawCircleAvatar(ctx, img, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (img) {
    const size = Math.min(img.width, img.height);
    const sx = (img.width - size) / 2;
    const sy = (img.height - size) / 2;
    ctx.drawImage(img, sx, sy, size, size, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  ctx.restore();
}

function parseAmount(raw) {
  if (typeof global.parseAmount === "function") {
    const parsedGlobal = global.parseAmount(raw);
    if (Number.isFinite(parsedGlobal)) return parsedGlobal;
  }
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const cleaned = String(raw || "").trim().replace(/\s+/g, "").replace(",", ".");
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,6})$/);
  if (!match) return NaN;
  const value = Number(match[1]);
  const suffix = match[2].toLowerCase();
  if (!Number.isFinite(value)) return NaN;
  if (!suffix) return value;
  const mult = ECONOMY_SUFFIX_MAP[suffix];
  return mult ? value * mult : NaN;
}

function formatMoney(amount) {
  if (typeof global.formatMoney === "function") {
    return global.formatMoney(amount);
  }
  const n = Number(amount);
  if (!Number.isFinite(n)) return "0";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);

  const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
    ? global.ECONOMY_UNITS.map((u) => ({
        value: u.value,
        symbol: u.symbol || u.suffix
      }))
    : CANONICAL_ECONOMY_UNITS;

  for (const u of units) {
    if (abs >= u.value) {
      const short = (abs / u.value).toFixed(2).replace(/\.?0+$/, "");
      return `${sign}${short}${u.symbol}`;
    }
  }

  return `${sign}${Math.round(abs).toLocaleString("fr-FR")}`;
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
module.exports = {
  config: {
    name: "bal",
    aliases: ["balance", "solde"],
    version: "4.2.0",
    author: "PEDRI",
    countDown: 5,
    role: 0,
    shortDescription: "Profil bancaire graphique",
    longDescription: "Solde, banque VaultX Bank (MongoDB), rang, transferts, classement paginé et récompenses",
    category: "economy",
    guide: "{pn} | {pn} @mention | {pn} give @mention montant | {pn} daily | {pn} top [page] | {pn} stats"
  },

  onStart: async function ({ message, args, event, usersData, api }) {
    const senderID = String(event.senderID);
    const prefix = event.prefix || "!";
    const subCommand = (args[0] || "").toLowerCase();

    const getUser = async (uid) => (await usersData.get(String(uid)).catch(() => null)) || {};
    const getMoney = async (uid) => Number((await getUser(uid))?.money || 0);
    const setMoney = async (uid, amount) => usersData.set(String(uid), Math.max(0, Number(amount) || 0), "money");

    const getStats = async (uid) => {
      const stats = (await getUser(uid))?.balStats || {};
      return {
        daily: Number(stats.daily || 0),
        sent: Number(stats.sent || 0),
        received: Number(stats.received || 0)
      };
    };
    const setStats = async (uid, stats) => usersData.set(String(uid), stats, "balStats");

    const getFacebookInfo = async (uid) => {
      try {
        if (!api || typeof api.getUserInfo !== "function") return {};
        const info = await api.getUserInfo(String(uid));
        return (info && info[String(uid)]) || info || {};
      } catch (error) {
        console.log("Erreur profil Facebook :", error);
        return {};
      }
    };

    const getRanking = async (extraBankMap = new Map()) => {
      const bankUsers = await loadVaultXBankUsers();
      const allUsers = await usersData.getAll().catch(() => []);
      const list = Array.isArray(allUsers) ? allUsers : Object.values(allUsers || {});
      const seen = new Set();

      const merged = list.map((user) => {
        const uid = String(user.userID || user.id || "");
        seen.add(uid);
        const money = Number(user.money || 0);
        const bank = extraBankMap.has(uid)
          ? Number(extraBankMap.get(uid) || 0)
          : readVaultXBankBalanceFromUsers(bankUsers, uid, user);
        return { id: uid, money, bank, total: money + bank };
      });

      for (const uid of Object.keys(bankUsers || {})) {
        if (seen.has(String(uid))) continue;
        const bank = readVaultXBankBalanceFromUsers(bankUsers, uid);
        merged.push({ id: String(uid), money: 0, bank, total: bank });
      }

      return merged.sort((a, b) => b.total - a.total);
    };

    if (subCommand === "give") {
      let targetID = null;
      let rawAmount = null;

      if (event.messageReply) {
        targetID = String(event.messageReply.senderID);
        rawAmount = args[1];
      } else if (event.mentions && Object.keys(event.mentions).length > 0) {
        targetID = String(Object.keys(event.mentions)[0]);
        rawAmount = args[args.length - 1];
      } else {
        targetID = args[1] ? String(args[1]) : null;
        rawAmount = args[2];
      }

      const amount = Math.floor(parseAmount(rawAmount));

      if (!targetID || !Number.isFinite(amount) || amount <= 0) {
        return message.reply(
          `UTILISATION :\n${prefix}bal give @mention montant\n${prefix}bal give UID montant\nRépondre à un message : ${prefix}bal give montant`
        );
      }

      if (targetID === senderID) {
        return message.reply("Tu ne peux pas t'envoyer de l'argent.");
      }

      const senderMoney = await getMoney(senderID);
      if (senderMoney < amount) {
        return message.reply("Tu n'as pas assez d'argent.");
      }

      const tax = Math.floor(amount * 0.02);
      const received = amount - tax;
      const targetMoney = await getMoney(targetID);

      await setMoney(senderID, senderMoney - amount);
      await setMoney(targetID, targetMoney + received);

      const senderStats = await getStats(senderID);
      const targetStats = await getStats(targetID);
      senderStats.sent += amount;
      targetStats.received += received;
      await setStats(senderID, senderStats);
      await setStats(targetID, targetStats);

      return message.reply(
        `💸 TRANSFERT EFFECTUÉ !\n\n` +
          `👤 Destinataire : ${targetID}\n` +
          `💰 Envoyé : ${formatMoney(amount)} pièces\n` +
          `📉 Taxe (2 %) : ${formatMoney(tax)} pièces\n` +
          `💎 Reçu : ${formatMoney(received)} pièces`
      );
    }

    if (subCommand === "daily") {
      const stats = await getStats(senderID);
      const now = Date.now();
      const oneDay = 24 * 60 * 60 * 1000;

      if (stats.daily && now - stats.daily < oneDay) {
        const remaining = oneDay - (now - stats.daily);
        const hours = Math.floor(remaining / 3600000);
        const minutes = Math.floor((remaining % 3600000) / 60000);
        return message.reply(
          `🎁 Tu as déjà reçu ta récompense !\nReviens dans ${hours}h ${minutes}min.`
        );
      }

      const reward = 500;
      const money = await getMoney(senderID);
      await setMoney(senderID, money + reward);
      stats.daily = now;
      await setStats(senderID, stats);

      return message.reply(
        `🎁 RÉCOMPENSE QUOTIDIENNE !\n\n` +
          `Tu as reçu ${formatMoney(reward)} pièces.\n` +
          `💰 Nouveau solde : ${formatMoney(money + reward)} pièces.`
      );
    }

    if (subCommand === "stats") {
      const stats = await getStats(senderID);
      return message.reply(
        `📊 TES STATISTIQUES\n\n` +
          `💸 Total envoyé : ${formatMoney(stats.sent)} pièces\n` +
          `💰 Total reçu : ${formatMoney(stats.received)} pièces`
      );
    }
    if (subCommand === "top") {
      const ranking = await getRanking();
      if (!ranking.length) {
        return message.reply("🏆 Aucun joueur enregistré dans le classement pour le moment.");
      }

      const totalPages = Math.max(1, Math.ceil(ranking.length / TOP_PAGE_SIZE));
      const requestedPage = args[1] ? parseInt(args[1], 10) : 1;

      if (!Number.isFinite(requestedPage) || requestedPage < 1) {
        return message.reply(`⚠️ Numéro de page invalide. Utilise ${prefix}bal top [1-${totalPages}].`);
      }

      if (requestedPage > totalPages) {
        return message.reply(
          `⚠️ Il n'y a que ${totalPages} page(s) dans le classement (${ranking.length} joueur(s) au total).`
        );
      }

      const pageNum = requestedPage;
      const startRank = (pageNum - 1) * TOP_PAGE_SIZE + 1;
      const endRank = Math.min(pageNum * TOP_PAGE_SIZE, ranking.length);
      const pageItems = ranking.slice(startRank - 1, endRank);

      const headerTitle =
        pageNum === 1 && endRank <= TOP_PAGE_SIZE
          ? "ROYAL GOLD - TOP 10"
          : `ROYAL GOLD - TOP ${pageNum} (#${startRank} A #${endRank})`;

      let text = `🏆 ${headerTitle}\n📄 Page ${pageNum}/${totalPages}\n\n`;

      const enriched = await Promise.all(
        pageItems.map(async (item, idx) => {
          const actualRank = startRank + idx;
          const info = await getFacebookInfo(item.id);
          const name = info.name || item.id;
          const avatarImg = await fetchCleanAvatar(item.id, info);

          text +=
            `${actualRank}. ${name}\n` +
            `💰 Argent : ${formatMoney(item.money)}\n` +
            `🏦 Banque (VaultX Bank) : ${formatMoney(item.bank)}\n` +
            `💎 Fortune : ${formatMoney(item.total)} pièces\n\n`;

          return { ...item, actualRank, name, avatarImg };
        })
      );

      if (pageNum < totalPages) {
        text += `➡️ Suite : ${prefix}bal top ${pageNum + 1}`;
      }

      const count = enriched.length;
      const w = 1120;
      const rowH = 74;
      const gap = 6;
      const h = Math.max(420, 138 + count * (rowH + gap) + 28);
      const canvas = createCanvas(w, h);
      const ctx = canvas.getContext("2d");

      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#07090f");
      bg.addColorStop(0.5, "#1b1509");
      bg.addColorStop(1, "#050608");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "#d6aa38";
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 18, 18, w - 36, h - 36, 22);
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#f7dc84";
      ctx.font = "bold 38px Arial";
      ctx.fillText(headerTitle, w / 2, 66);

      ctx.fillStyle = "#c4ab6a";
      ctx.font = "18px Arial";
      ctx.fillText(
        `PAGE ${pageNum}/${totalPages} • CLASSEMENT #${startRank} A #${endRank} • PORTEFEUILLE + VAULTX BANK`,
        w / 2,
        96
      );

      ctx.fillStyle = "rgba(214, 170, 56, 0.45)";
      ctx.fillRect(60, 118, w - 120, 2);

      const startY = 136;
      const rowX = 52;
      const rowW = w - 104;
      const medalColors = ["#fbbf24", "#e2e8f0", "#d97706"];

      for (let i = 0; i < enriched.length; i++) {
        const entry = enriched[i];
        const actualRank = entry.actualRank;
        const ry = startY + i * (rowH + gap);
        const isTop3 = actualRank <= 3;
        const accent = isTop3 ? medalColors[actualRank - 1] : "#d6aa38";

        ctx.fillStyle = isTop3 ? "rgba(34, 27, 13, 0.95)" : "rgba(18, 22, 32, 0.92)";
        drawRoundedRect(ctx, rowX, ry, rowW, rowH, 14);
        ctx.fill();

        ctx.strokeStyle = isTop3 ? accent : "rgba(214, 170, 56, 0.42)";
        ctx.lineWidth = isTop3 ? 2.5 : 1.2;
        ctx.stroke();

        const badgeW = 58;
        const badgeH = rowH - 28;
        ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
        drawRoundedRect(ctx, rowX + 14, ry + 14, badgeW, badgeH, 10);
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.fillStyle = accent;
        ctx.font = "bold 21px Arial";
        ctx.fillText(isTop3 ? `${actualRank}` : `#${actualRank}`, rowX + 14 + badgeW / 2, ry + rowH / 2 + 8);

        const avCx = rowX + 108;
        const avCy = ry + rowH / 2;
        const avR = 24;

        drawCircleAvatar(ctx, entry.avatarImg, avCx, avCy, avR);

        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 21px Arial";
        ctx.fillText(entry.name, rowX + 148, ry + 31, 470);

        ctx.fillStyle = "#94a3b8";
        ctx.font = "15px Arial";
        ctx.fillText(
          `Argent : ${formatMoney(entry.money)}  •  VaultX Bank : ${formatMoney(entry.bank)}`,
          rowX + 148,
          ry + 56,
          470
        );

        ctx.textAlign = "right";
        ctx.fillStyle = isTop3 ? "#f7dc84" : "#ffffff";
        ctx.font = "bold 22px Arial";
        ctx.fillText(`${formatMoney(entry.total)} pièces`, rowX + rowW - 22, ry + rowH / 2 + 8, 290);
      }

      const buffer = canvas.toBuffer("image/png");
      const topImagePath = path.join(__dirname, `bal_top_p${pageNum}_${Date.now()}.png`);

      try {
        fs.writeFileSync(topImagePath, buffer);
        return await message.reply({
          body: text.trim(),
          attachment: fs.createReadStream(topImagePath)
        });
      } catch (error) {
        console.log("Erreur envoi classement image :", error);
        return message.reply(text.trim());
      } finally {
        setTimeout(() => {
          if (fs.existsSync(topImagePath)) {
            fs.unlinkSync(topImagePath);
          }
        }, 30000);
      }
    }
    let targetID = senderID;

    if (event.messageReply) {
      targetID = String(event.messageReply.senderID);
    } else if (event.mentions && Object.keys(event.mentions).length > 0) {
      targetID = String(Object.keys(event.mentions)[0]);
    } else if (args[0] && /^\d+$/.test(args[0])) {
      targetID = String(args[0]);
    }

    const user = await getUser(targetID);
    const money = Number(user?.money || 0);
    const bankUsers = await loadVaultXBankUsers();
    const bank = readVaultXBankBalanceFromUsers(bankUsers, targetID, user);
    const total = money + bank;

    const bankMap = new Map();
    bankMap.set(targetID, bank);

    const fbUser = await getFacebookInfo(targetID);
    const name = fbUser.name || user?.name || "Utilisateur";
    const avatarImg = await fetchCleanAvatar(targetID, fbUser);

    const ranking = await getRanking(bankMap);
    const rankIndex = ranking.findIndex((item) => String(item.id) === String(targetID));
    const rank = rankIndex === -1 ? "N/A" : rankIndex + 1;
    const totalPlayers = ranking.length;

    const w = 1120;
    const h = 800;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#07090f");
    bg.addColorStop(0.5, "#1b1509");
    bg.addColorStop(1, "#050608");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#d6aa38";
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, 18, 18, w - 36, h - 36, 22);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#f7dc84";
    ctx.font = "bold 42px Arial";
    ctx.fillText("ROYAL GOLD BANK", w / 2, 74);

    ctx.fillStyle = "#c4ab6a";
    ctx.font = "19px Arial";
    ctx.fillText("PORTEFEUILLE & COMPTE VAULTX BANK", w / 2, 106);

    ctx.fillStyle = "rgba(214, 170, 56, 0.45)";
    ctx.fillRect(70, 128, w - 140, 2);

    const avatarY = 228;
    const avatarR = 72;
    drawCircleAvatar(ctx, avatarImg, w / 2, avatarY, avatarR);

    ctx.strokeStyle = "#f2cf68";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w / 2, avatarY, avatarR + 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 34px Arial";
    ctx.fillText(name, w / 2, 344, w - 140);

    ctx.fillStyle = "#9ca3af";
    ctx.font = "18px Arial";
    ctx.fillText(`UID : ${targetID}`, w / 2, 376);

    ctx.fillStyle = "rgba(214, 170, 56, 0.14)";
    drawRoundedRect(ctx, w / 2 - 190, 394, 380, 38, 19);
    ctx.fill();
    ctx.strokeStyle = "rgba(232, 198, 109, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#f5d77f";
    ctx.font = "bold 19px Arial";
    ctx.fillText(`🏆 RANG #${rank}  •  ${totalPlayers} JOUEURS`, w / 2, 419);

    const drawBalanceBox = (x, y, boxW, boxH, badgeText, labelText, value, accentColor) => {
      ctx.fillStyle = "rgba(24, 20, 12, 0.94)";
      drawRoundedRect(ctx, x, y, boxW, boxH, 16);
      ctx.fill();

      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
      drawRoundedRect(ctx, x + 22, y + 16, boxW - 44, 30, 8);
      ctx.fill();

      ctx.textAlign = "center";
      ctx.fillStyle = accentColor;
      ctx.font = "bold 15px Arial";
      ctx.fillText(badgeText, x + boxW / 2, y + 36);

      ctx.fillStyle = "#e5e7eb";
      ctx.font = "bold 22px Arial";
      ctx.fillText(labelText, x + boxW / 2, y + 76, boxW - 36);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 32px Arial";
      ctx.fillText(`${formatMoney(value)} pièces`, x + boxW / 2, y + 122, boxW - 36);
    };

    const cardY = 456;
    const cardW = 472;
    const cardH = 144;
    drawBalanceBox(70, cardY, cardW, cardH, "PORTEFEUILLE BOT", "💰 SOLDE NORMAL", money, "#e8c25a");
    drawBalanceBox(w - 70 - cardW, cardY, cardW, cardH, "COMPTE BANCAIRE", "🏦 SOLDE VAULTX BANK", bank, "#38bdf8");

    const totalBoxX = 70;
    const totalBoxY = 624;
    const totalBoxW = w - 140;
    const totalBoxH = 128;

    const totalGrad = ctx.createLinearGradient(totalBoxX, totalBoxY, totalBoxX + totalBoxW, totalBoxY);
    totalGrad.addColorStop(0, "rgba(214, 170, 56, 0.16)");
    totalGrad.addColorStop(0.5, "rgba(247, 220, 132, 0.22)");
    totalGrad.addColorStop(1, "rgba(56, 189, 248, 0.14)");

    ctx.fillStyle = totalGrad;
    drawRoundedRect(ctx, totalBoxX, totalBoxY, totalBoxW, totalBoxH, 16);
    ctx.fill();

    ctx.strokeStyle = "#f2cf68";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#f7dc84";
    ctx.font = "bold 20px Arial";
    ctx.fillText("💎 FORTUNE TOTALE (SOLDE NORMAL + VAULTX BANK)", w / 2, totalBoxY + 38);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 38px Arial";
    ctx.fillText(`${formatMoney(total)} PIÈCES`, w / 2, totalBoxY + 84, totalBoxW - 40);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "16px Arial";
    ctx.fillText(
      `Détail : ${formatMoney(money)} (Portefeuille) + ${formatMoney(bank)} (VaultX Bank)`,
      w / 2,
      totalBoxY + 112,
      totalBoxW - 40
    );

    const buffer = canvas.toBuffer("image/png");
    const imagePath = path.join(__dirname, `balance_${targetID}_${Date.now()}.png`);

    try {
      fs.writeFileSync(imagePath, buffer);

      return await message.reply({
        body:
          `💎 ROYAL GOLD BANK - ${name}\n` +
          `💰 Solde normal : ${formatMoney(money)} pièces\n` +
          `🏦 Solde VaultX Bank : ${formatMoney(bank)} pièces\n` +
          `💎 Fortune totale : ${formatMoney(total)} pièces`,
        attachment: fs.createReadStream(imagePath)
      });
    } catch (error) {
      console.log("Erreur envoi image :", error);
      return message.reply("❌ Impossible d'envoyer la carte bancaire.");
    } finally {
      setTimeout(() => {
        if (fs.existsSync(imagePath)) {
          fs.unlinkSync(imagePath);
        }
      }, 30000);
    }
  }
};
