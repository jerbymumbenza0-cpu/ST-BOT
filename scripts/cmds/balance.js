const { createCanvas, loadImage } = require("canvas");
const fs = require("fs");
const path = require("path");

const PEDROBANK_API = "https://secure-bank-api.vercel.app";
const TOP_PAGE_SIZE = 10;

async function fetchPedroBankBalance(uid, userDoc) {
  const localBank = Number(userDoc?.pedroBank?.bank || 0);
  try {
    const res = await fetch(`${PEDROBANK_API}/balance/${uid}`, {
      signal: AbortSignal.timeout(3000)
    });
    if (!res.ok) return localBank;
    const data = await res.json();
    if (data && data.success && data.data) {
      const bankVal = Number(data.data.bank ?? 0);
      return Number.isFinite(bankVal) ? bankVal : localBank;
    }
    return localBank;
  } catch (_) {
    return localBank;
  }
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
    version: "3.5.0",
    author: "PEDRI",
    countDown: 5,
    role: 0,
    shortDescription: "Profil bancaire graphique",
    longDescription: "Solde, banque PedroBank, rang, transferts, classement paginé et récompenses",
    category: "economy",
    guide: "{pn} | {pn} @mention | {pn} give @mention montant | {pn} daily | {pn} top [page] | {pn} stats"
  },

  onStart: async function ({ message, args, event, usersData, api }) {
    const senderID = String(event.senderID);
    const prefix = event.prefix || "!";
    const subCommand = (args[0] || "").toLowerCase();

    const getUser = async (uid) => {
      return (await usersData.get(String(uid)).catch(() => null)) || {};
    };

    const getMoney = async (uid) => {
      const user = await getUser(uid);
      return Number(user?.money || 0);
    };

    const setMoney = async (uid, amount) => {
      await usersData.set(String(uid), Math.max(0, Number(amount) || 0), "money");
    };

    const getStats = async (uid) => {
      const user = await getUser(uid);
      const stats = user?.balStats || {};

      return {
        daily: Number(stats.daily || 0),
        sent: Number(stats.sent || 0),
        received: Number(stats.received || 0)
      };
    };

    const setStats = async (uid, stats) => {
      await usersData.set(String(uid), stats, "balStats");
    };

    const formatMoney = (amount) =>
      Math.floor(Number(amount) || 0).toLocaleString("fr-FR");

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
      const allUsers = await usersData.getAll().catch(() => []);
      const list = Array.isArray(allUsers) ? allUsers : Object.values(allUsers || {});

      return list
        .map((user) => {
          const uid = String(user.userID || user.id || "");
          const money = Number(user.money || 0);
          const bank = extraBankMap.has(uid)
            ? Number(extraBankMap.get(uid) || 0)
            : Number(user?.pedroBank?.bank || 0);

          return {
            id: uid,
            money,
            bank,
            total: money + bank
          };
        })
        .sort((a, b) => b.total - a.total);
    };

    // ==========================================
    // TRANSFERT
    // ==========================================
    if (subCommand === "give") {
      let targetID = null;
      let amount = 0;

      if (event.messageReply) {
        targetID = String(event.messageReply.senderID);
        amount = Number(args[1]);
      } else if (event.mentions && Object.keys(event.mentions).length > 0) {
        targetID = String(Object.keys(event.mentions)[0]);
        amount = Number(args[args.length - 1]);
      } else {
        targetID = args[1] ? String(args[1]) : null;
        amount = Number(args[2]);
      }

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

    // ==========================================
    // RÉCOMPENSE DAILY
    // ==========================================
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

    // ==========================================
    // CLASSEMENT TOP PAGINÉ (1..10, 11..20, 21..30...)
    // ==========================================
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
          const avatarUrl =
            info.thumbSrc ||
            info.profilePicUrl ||
            info.profileUrl ||
            null;

          text +=
            `${actualRank}. ${name}\n` +
            `💰 Argent : ${formatMoney(item.money)}\n` +
            `🏦 Banque (PedroBank) : ${formatMoney(item.bank)}\n` +
            `💎 Fortune : ${formatMoney(item.total)} pièces\n\n`;

          return { ...item, actualRank, name, avatarUrl };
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
        `PAGE ${pageNum}/${totalPages} • CLASSEMENT #${startRank} A #${endRank} • PORTEFEUILLE + PEDROBANK`,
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

        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
        ctx.fill();

        if (entry.avatarUrl) {
          try {
            const avImg = await loadImage(entry.avatarUrl);
            ctx.save();
            ctx.beginPath();
            ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(avImg, avCx - avR, avCy - avR, avR * 2, avR * 2);
            ctx.restore();
          } catch (_) {}
        }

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
          `Argent : ${formatMoney(entry.money)}  •  PedroBank : ${formatMoney(entry.bank)}`,
          rowX + 148,
          ry + 56,
          470
        );

        ctx.textAlign = "right";
        ctx.fillStyle = isTop3 ? "#f7dc84" : "#ffffff";
        ctx.font = "bold 22px Arial";
        ctx.fillText(
          `${formatMoney(entry.total)} pièces`,
          rowX + rowW - 22,
          ry + rowH / 2 + 8,
          290
        );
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
            // ==========================================
    // STATISTIQUES
    // ==========================================
    if (subCommand === "stats") {
      const stats = await getStats(senderID);

      return message.reply(
        `📊 TES STATISTIQUES\n\n` +
          `💸 Total envoyé : ${formatMoney(stats.sent)} pièces\n` +
          `💰 Total reçu : ${formatMoney(stats.received)} pièces`
      );
    }

    // ==========================================
    // IDENTIFICATION DU JOUEUR
    // ==========================================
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
    const bank = await fetchPedroBankBalance(targetID, user);
    const total = money + bank;

    const bankMap = new Map();
    bankMap.set(targetID, bank);

    const fbUser = await getFacebookInfo(targetID);
    const name = fbUser.name || user?.name || "Utilisateur";
    const avatarUrl =
      fbUser.thumbSrc ||
      fbUser.profilePicUrl ||
      fbUser.profileUrl ||
      null;

    const ranking = await getRanking(bankMap);
    const rankIndex = ranking.findIndex((item) => String(item.id) === String(targetID));
    const rank = rankIndex === -1 ? "N/A" : rankIndex + 1;
    const totalPlayers = ranking.length;

    // ==========================================
    // CRÉATION DE LA CARTE
    // ==========================================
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
    ctx.fillText("PORTEFEUILLE & COMPTE PEDROBANK", w / 2, 106);

    ctx.fillStyle = "rgba(214, 170, 56, 0.45)";
    ctx.fillRect(70, 128, w - 140, 2);

    const avatarY = 228;
    const avatarR = 72;
    if (avatarUrl) {
      try {
        const avatar = await loadImage(avatarUrl);
        ctx.save();
        ctx.beginPath();
        ctx.arc(w / 2, avatarY, avatarR, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(avatar, w / 2 - avatarR, avatarY - avatarR, avatarR * 2, avatarR * 2);
        ctx.restore();
      } catch (error) {
        console.log("Photo indisponible :", error);
      }
    }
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
    drawBalanceBox(
      70,
      cardY,
      cardW,
      cardH,
      "PORTEFEUILLE BOT",
      "💰 SOLDE NORMAL",
      money,
      "#e8c25a"
    );
    drawBalanceBox(
      w - 70 - cardW,
      cardY,
      cardW,
      cardH,
      "COMPTE BANCAIRE",
      "🏦 SOLDE PEDROBANK",
      bank,
      "#38bdf8"
    );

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
    ctx.fillText("💎 FORTUNE TOTALE (SOLDE NORMAL + PEDROBANK)", w / 2, totalBoxY + 38);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 38px Arial";
    ctx.fillText(`${formatMoney(total)} PIÈCES`, w / 2, totalBoxY + 84, totalBoxW - 40);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "16px Arial";
    ctx.fillText(
      `Détail : ${formatMoney(money)} (Portefeuille) + ${formatMoney(bank)} (PedroBank)`,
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
          `🏦 Solde PedroBank : ${formatMoney(bank)} pièces\n` +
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
                                                                       
