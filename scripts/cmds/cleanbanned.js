const fs = require("fs");
const path = require("path");

const RP_DB_PATH = path.join(__dirname, "cache", "rp_fighters.json");

function isDeletedOrGhostName(name) {
  const clean = String(name || "").trim().toLowerCase();
  if (!clean) return true;

  return (
    clean.includes("utilisateur(ice) facebook") ||
    clean.includes("utilisateur facebook") ||
    clean.includes("facebook user") ||
    clean === "utilisateur"
  );
}

module.exports = {
  config: {
    name: "cleanbanned",
    aliases: ["delbanned", "delban"],
    version: "3.2",
    author: "PEDRI",
    countDown: 10,
    role: 1,
    category: "box chat",
    shortDescription: "Supprime automatiquement les membres bannis et comptes supprimés",
    longDescription: "Retire tous les membres bannis du groupe ainsi que les comptes nommés Utilisateur(ice) Facebook, y compris les admins du groupe.",
    guide: {
      fr: "{pn} : Lance le nettoyage automatique des membres bannis et comptes supprimés."
    }
  },

  onStart: async function ({
    message,
    event,
    api,
    threadsData
  }) {
    try {
      const threadID = String(event.threadID);
      const botID = String(api.getCurrentUserID());

      const botAdmins = (
        global.GoatBot?.config?.adminBot || []
      ).map(String);

      let threadInfo;
      try {
        threadInfo = await api.getThreadInfo(threadID);
      } catch (err) {
        return message.reply("❌ Impossible de récupérer les informations du groupe.");
      }

      if (!threadInfo) {
        return message.reply("❌ Groupe introuvable.");
      }

      const adminIDs = (threadInfo.adminIDs || []).map(item =>
        String(
          typeof item === "object" && item !== null
            ? item.id
            : item
        )
      );

      if (!adminIDs.includes(botID)) {
        return message.reply("⛔ Le bot doit être administrateur du groupe.");
      }

      let bannedList = await threadsData.get(threadID, "data.banned_ban", []);
      if (!Array.isArray(bannedList)) bannedList = [];

      const participantIDs = (threadInfo.participantIDs || []).map(String);
      const participants = new Set(participantIDs);

      const nameMap = new Map();
      if (Array.isArray(threadInfo.userInfo)) {
        for (const u of threadInfo.userInfo) {
          if (u && u.id) {
            nameMap.set(String(u.id), u.name || u.firstName || "");
          }
        }
      }

      const missingIDs = participantIDs.filter(id => !nameMap.has(id));
      if (missingIDs.length > 0 && typeof api.getUserInfo === "function") {
        const chunkSize = 20;
        for (let i = 0; i < missingIDs.length; i += chunkSize) {
          const chunk = missingIDs.slice(i, i + chunkSize);
          try {
            const fetched = await api.getUserInfo(chunk);
            for (const id of chunk) {
              if (fetched?.[id]?.name) {
                nameMap.set(id, fetched[id].name);
              }
            }
          } catch (_) {}
        }
      }

      const targets = new Set();

      for (const user of bannedList) {
        const uid = String(user?.id || "");
        if (!uid || uid === botID || botAdmins.includes(uid)) continue;
        targets.add(uid);
      }

      for (const uid of participantIDs) {
        if (!uid || uid === botID || botAdmins.includes(uid)) continue;
        if (isDeletedOrGhostName(nameMap.get(uid))) {
          targets.add(uid);
        }
      }

      let removed = 0;
      let failed = 0;
      const removedIDs = [];

      for (const uid of targets) {
        if (!participants.has(uid)) continue;

        try {
          await api.removeUserFromGroup(uid, threadID);
          removed++;
          removedIDs.push(uid);
        } catch (_) {
          failed++;
        }
      }

      if (removedIDs.length && fs.existsSync(RP_DB_PATH)) {
        try {
          const raw = JSON.parse(fs.readFileSync(RP_DB_PATH, "utf8"));
          if (raw && typeof raw === "object" && !Array.isArray(raw)) {
            for (const uid of removedIDs) {
              if (Object.prototype.hasOwnProperty.call(raw, uid)) {
                delete raw[uid];
              }
            }
            fs.writeFileSync(RP_DB_PATH, JSON.stringify(raw, null, 2), "utf8");
          }
        } catch (_) {}
      }

      return message.reply(`✅ Supprimés : ${removed}\n❌ Échecs : ${failed}`);
    } catch (err) {
      return message.reply(`❌ Erreur : ${err.message || err}`);
    }
  }
};
                             
