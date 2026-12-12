const { createCanvas, loadImage } = require("canvas");
const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

module.exports = {
  config: {
    name: "teleport",
    version: "3.1.0",
    author: "国︱PEDRI ぐ條",
    countDown: 5,
    role: 0,
    shortDescription: "Accéder au QG",
    longDescription: "Portail vers le groupe principal avec carte Canvas",
    category: "group",
    guide: "{pn}"
  },

  onStart: async function ({ api, event }) {
    const groupID = "962799580026974";
    const userID = event.senderID;
    const cacheDir = path.join(__dirname, "cache");
    const imgPath = path.join(cacheDir, `teleport_${userID}.png`);

    try {
      const info = await api.getThreadInfo(groupID);

      if (!info) {
        return api.sendMessage("⚠️ PORTAL OFFLINE", event.threadID);
      }

      const members = info.participantIDs || [];

      if (members.includes(userID)) {
        return api.sendMessage(
          "👑 Tu es déjà au QG. Welcome back!",
          event.threadID
        );
      }

      if (typeof api.addUserToGroup !== "function") {
        return api.sendMessage(
          "❌ Fonction d'ajout indisponible.",
          event.threadID
        );
      }

      // Ajout de l'utilisateur au groupe cible
      await api.addUserToGroup(userID, groupID);

      // Récupération des infos de l'utilisateur
      let userName = "Agent Inconnu";
      if (typeof api.getUserInfo === "function") {
        try {
          const userInfo = await api.getUserInfo(userID);
          userName = userInfo?.[userID]?.name || userName;
        } catch (_) {
          // Garde le nom par défaut si indisponible
        }
      }

      // Récupération fiable du nom réel du groupe destination
      const rawGroupName =
        info.threadName ||
        info.name ||
        info.subject ||
        `Groupe (${groupID})`;
      const groupName = String(rawGroupName).trim();

      const totalMembers = members.length + 1;
      const totalAdmins = (info.adminIDs || []).length;

      // Génération de la carte Canvas
      await fs.ensureDir(cacheDir);
      const canvas = createCanvas(900, 420);
      const ctx = canvas.getContext("2d");

      // 1. Fond dégradé sombre
      const bgGrad = ctx.createLinearGradient(0, 0, 900, 420);
      bgGrad.addColorStop(0, "#090d16");
      bgGrad.addColorStop(0.5, "#111a2e");
      bgGrad.addColorStop(1, "#060911");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 900, 420);

      // 2. Grille futuriste en arrière-plan
      ctx.strokeStyle = "rgba(0, 240, 255, 0.06)";
      ctx.lineWidth = 1;
      for (let x = 0; x < 900; x += 35) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 420);
        ctx.stroke();
      }
      for (let y = 0; y < 420; y += 35) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(900, y);
        ctx.stroke();
      }

      // 3. Bordure néon externe et coins
      ctx.strokeStyle = "#00f0ff";
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 18, 864, 384);

      ctx.fillStyle = "#00f0ff";
      ctx.fillRect(14, 14, 25, 8);
      ctx.fillRect(14, 14, 8, 25);
      ctx.fillRect(861, 398, 25, 8);
      ctx.fillRect(878, 381, 8, 25);

      // 4. Chargement de l'avatar de l'utilisateur
      const avatarUrl = `https://graph.facebook.com/${userID}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;
      let avatarImg = null;
      try {
        const res = await axios.get(avatarUrl, { responseType: "arraybuffer" });
        avatarImg = await loadImage(Buffer.from(res.data));
      } catch (_) {
        avatarImg = null;
      }

      const avX = 165;
      const avY = 210;
      const avRadius = 95;

      ctx.save();
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 25;
      ctx.beginPath();
      ctx.arc(avX, avY, avRadius + 6, 0, Math.PI * 2);
      ctx.fillStyle = "#00f0ff";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(avX, avY, avRadius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      if (avatarImg) {
        ctx.drawImage(
          avatarImg,
          avX - avRadius,
          avY - avRadius,
          avRadius * 2,
          avRadius * 2
        );
      } else {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(
          avX - avRadius,
          avY - avRadius,
          avRadius * 2,
          avRadius * 2
        );
      }
      ctx.restore();

      // 5. Badge supérieur
      ctx.fillStyle = "rgba(0, 240, 255, 0.15)";
      ctx.fillRect(310, 55, 360, 36);
      ctx.strokeStyle = "#00f0ff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(310, 55, 360, 36);

      ctx.fillStyle = "#00f0ff";
      ctx.font = "bold 18px Sans-serif";
      ctx.fillText("⚡ TELEPORTATION COMPLETE", 332, 79);

      // 6. Nom de l'utilisateur
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 36px Sans-serif";
      let displayName = userName.toUpperCase();
      while (ctx.measureText(displayName).width > 520 && displayName.length > 1) {
        displayName = displayName.slice(0, -1);
      }
      if (displayName !== userName.toUpperCase()) {
        displayName = displayName.trimEnd() + "...";
      }
      ctx.fillText(displayName, 310, 145);

      // 7. Sous-titre d'accès
      ctx.fillStyle = "#10b981";
      ctx.font = "bold 20px Sans-serif";
      ctx.fillText("🔓 ACCESS GRANTED — BIENVENUE AU QG", 310, 180);

      // 8. Ligne de séparation
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(310, 205);
      ctx.lineTo(830, 205);
      ctx.stroke();

      // 9. DESTINATION : nom réel du groupe récupéré
      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 18px Sans-serif";
      ctx.fillText("DESTINATION :", 310, 245);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 22px Sans-serif";
      let displayGroup = groupName;
      const maxGroupWidth = 370;
      while (ctx.measureText(displayGroup).width > maxGroupWidth && displayGroup.length > 1) {
        displayGroup = displayGroup.slice(0, -1);
      }
      if (displayGroup !== groupName) {
        displayGroup = displayGroup.trimEnd() + "...";
      }
      ctx.fillText(displayGroup, 460, 245);

      // 10. Statistiques Membres & Admins
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(310, 275, 235, 80);
      ctx.strokeStyle = "rgba(0, 240, 255, 0.3)";
      ctx.strokeRect(310, 275, 235, 80);

      ctx.fillStyle = "#00f0ff";
      ctx.font = "bold 16px Sans-serif";
      ctx.fillText("👥 MEMBRES", 330, 305);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 28px Sans-serif";
      ctx.fillText(`${totalMembers}`, 330, 340);

      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(575, 275, 235, 80);
      ctx.strokeStyle = "rgba(16, 185, 129, 0.3)";
      ctx.strokeRect(575, 275, 235, 80);

      ctx.fillStyle = "#10b981";
      ctx.font = "bold 16px Sans-serif";
      ctx.fillText("🛡️ ADMINS", 595, 305);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 28px Sans-serif";
      ctx.fillText(`${totalAdmins}`, 595, 340);

      // Sauvegarde et envoi de l'image
      const buffer = canvas.toBuffer("image/png");
      await fs.writeFile(imgPath, buffer);

      return api.sendMessage(
        {
          body:
            "╭━━━〔 💻 TELEPORT SUCCESS 💻 〕━━━╮\n" +
            "┃\n" +
            "┃ 👤 𝗔𝗚𝗘𝗡𝗧 : " + userName + "\n" +
            "┃ 💻 𝗚𝗥𝗢𝗨𝗣 : " + groupName + "\n" +
            "┃\n" +
            "┃ 👥 𝗠𝗘𝗠𝗕𝗥𝗘𝗦 : " + totalMembers + "\n" +
            "┃ 🛡️ 𝗔𝗗𝗠𝗜𝗡𝗦 : " + totalAdmins + "\n" +
            "┃\n" +
            "┃ 🎉 𝗧𝗨 𝗔𝗦 𝗘́𝗧𝗘́ 𝗔𝗝𝗢𝗨𝗧𝗘́\n" +
            "┃       𝗔𝗩𝗘𝗖 𝗦𝗨𝗖𝗖𝗘̀𝗦 !\n" +
            "┃\n" +
            "╰━━━━━━〔 🔓 ACCESS GRANTED 〕━━━━━━╯",
          attachment: fs.createReadStream(imgPath)
        },
        event.threadID,
        () => {
          fs.remove(imgPath).catch(() => {});
        }
      );
    } catch (error) {
      fs.remove(imgPath).catch(() => {});
      return api.sendMessage(
        "❌ TELEPORT FAILED\n" + error.message,
        event.threadID
      );
    }
  }
};
		
