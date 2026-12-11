const fs = require("fs");
const path = require("path");

const RP_DB_PATH = path.join(__dirname, "cache", "rp_fighters.json");

function isBotAdminInThread(threadInfo, api) {
  const botID = String(api?.getCurrentUserID?.() || "");
  const adminIDs = Array.isArray(threadInfo?.adminIDs)
    ? threadInfo.adminIDs.map((a) => String(typeof a === "object" ? a.id : a))
    : [];
  return Boolean(botID && adminIDs.includes(botID));
}

function isUserBannedInGoatBot(u) {
  if (!u || typeof u !== "object") return false;
  return Boolean(
    u.banned === true ||
    u.isBanned === true ||
    u.data?.banned === true ||
    u.data?.isBanned === true ||
    u.banned?.status === true ||
    (typeof u.banned === "object" && u.banned !== null && Object.keys(u.banned).length > 0)
  );
}

function isDisabledProfile(uid, infoEntry, threadUserEntry) {
  if (!infoEntry || typeof infoEntry !== "object") return true;
  if (Object.keys(infoEntry).length === 0) return true;

  const name = String(infoEntry.name || threadUserEntry?.name || "").trim();
  if (!name) return true;
  if (/^(facebook user|utilisateur facebook)$/i.test(name)) return true;

  if (
    infoEntry.isDeactivated === true ||
    infoEntry.isDisabled === true ||
    infoEntry.type === "Unavailable" ||
    threadUserEntry?.type === "Unavailable"
  ) {
    return true;
  }

  return false;
}

function cleanRpEntriesByIDs(targetIDsSet) {
  if (!fs.existsSync(RP_DB_PATH)) return 0;
  try {
    const raw = JSON.parse(fs.readFileSync(RP_DB_PATH, "utf8"));
    let removedCount = 0;
    for (const uid of Object.keys(raw)) {
      if (targetIDsSet.has(String(uid))) {
        delete raw[uid];
        removedCount += 1;
      }
    }
    fs.writeFileSync(RP_DB_PATH, JSON.stringify(raw, null, 2));
    return removedCount;
  } catch (_) {
    return 0;
  }
}

module.exports = {
  config: {
    name: "cleanbanned",
    aliases: ["delbanned", "delban"],
    version: "1.2",
    author: "PEDRI",
    role: 1,
    category: "box chat",
    shortDescription: "Supprime uniquement les comptes bannis ou désactivés si le bot est admin",
    longDescription: "Vérifie que le bot est admin du groupe puis supprime les comptes bannis ou désactivés",
    guide: {
      fr:
        "{pn} list — Voir les comptes bannis ou désactivés\n" +
        "{pn} clean — Supprimer les comptes bannis ou désactivés (bot admin requis)\n" +
        "{pn} debug — Afficher un résumé des participants et champs ban"
    }
  },

  onStart: async function ({ message, event, args, api, threadsData, usersData }) {
    try {
      const threadID = String(event?.threadID || "");
      if (!threadID) return;

      const mode = (args[0] || "list").toLowerCase();

      const threadInfo =
        (threadsData && typeof threadsData.get === "function"
          ? await threadsData.get(threadID)
          : null) ||
        (typeof api?.getThreadInfo === "function" ? await api.getThreadInfo(threadID) : null);

      if (!isBotAdminInThread(threadInfo, api)) {
        return message.reply(
          "⛔ **Action refusée :** le bot doit être **administrateur du groupe** pour supprimer ces comptes."
        );
      }

      const participantIDs = Array.isArray(threadInfo?.participantIDs)
        ? threadInfo.participantIDs.map(String)
        : [];
      const botID = String(api?.getCurrentUserID?.() || "");
      const adminSet = new Set(
        Array.isArray(threadInfo?.adminIDs)
          ? threadInfo.adminIDs.map((a) => String(typeof a === "object" ? a.id : a))
          : []
      );

      const threadUsersById = new Map();
      if (Array.isArray(threadInfo?.userInfo)) {
        for (const tu of threadInfo.userInfo) {
          if (tu?.id) threadUsersById.set(String(tu.id), tu);
        }
      }

      const flaggedIDs = new Set();
      let bannedDbCount = 0;
      let disabledCount = 0;

      // 1. Comptes marqués bannis dans usersData
      const allUsers =
        usersData && typeof usersData.getAll === "function" ? await usersData.getAll() : [];
      for (const u of allUsers || []) {
        const uid = String(u?.userID || u?.id || "");
        if (!uid || uid === botID) continue;
        if (isUserBannedInGoatBot(u)) {
          flaggedIDs.add(uid);
          bannedDbCount += 1;
        }
      }

      // 2. IDs passés manuellement en argument
      const manualIDs = args
        .slice(1)
        .map((id) => String(id).replace(/[^0-9]/g, ""))
        .filter((id) => id && id !== botID);
      for (const mid of manualIDs) {
        flaggedIDs.add(mid);
      }

      // 3. Comptes désactivés ou indisponibles dans le groupe
      let infoMap = {};
      if (participantIDs.length > 0 && typeof api?.getUserInfo === "function") {
        infoMap = await new Promise((resolve) => {
          api.getUserInfo(participantIDs, (err, res) => resolve(err ? {} : res || {}));
        });
        for (const pid of participantIDs) {
          const idStr = String(pid);
          if (!idStr || idStr === botID || adminSet.has(idStr)) continue;
          if (isDisabledProfile(idStr, infoMap[idStr], threadUsersById.get(idStr))) {
            flaggedIDs.add(idStr);
            disabledCount += 1;
          }
        }
      }

      if (mode === "debug") {
        const sampleUser = Array.isArray(allUsers) && allUsers.length > 0 ? allUsers[0] : null;
        return message.reply(
          `🛠️ **DEBUG CLEANBANNED**\n` +
          `• Participants : ${participantIDs.length}\n` +
          `• Bannis détectés (DB) : ${bannedDbCount}\n` +
          `• Désactivés/indispos détectés : ${disabledCount}\n` +
          `• Clés 1er user DB : ${sampleUser ? Object.keys(sampleUser).join(", ") : "aucun"}`
        );
      }

      const listArr = Array.from(flaggedIDs);

      if (listArr.length === 0) {
        return message.reply(
          `✅ Aucun compte banni ou désactivé détecté.\n` +
          `💡 Lance \`${this.config.name} debug\` pour voir ce que lit le bot.`
        );
      }

      if (mode === "list" || mode === "check") {
        const preview = listArr
          .slice(0, 25)
          .map((id, idx) => `${idx + 1}. \`${id}\``)
          .join("\n");
        return message.reply(
          `📋 **COMPTES BANNIS / DÉSACTIVÉS (${listArr.length})**\n` +
          `━━━━━━━━━━━━━━\n` +
          `${preview}${listArr.length > 25 ? `\n... +${listArr.length - 25} autre(s)` : ""}\n\n` +
          `💡 Tape \`${this.config.name} clean\` pour supprimer.`
        );
      }

      if (mode === "clean" || mode === "del" || mode === "remove") {
        let removedFromGroup = 0;

        for (const uid of listArr) {
          if (participantIDs.includes(uid) && typeof api?.removeUserFromGroup === "function") {
            try {
              await new Promise((resolve, reject) => {
                api.removeUserFromGroup(uid, threadID, (err) => (err ? reject(err) : resolve()));
              });
              removedFromGroup += 1;
            } catch (_) {}
          }

          if (usersData && typeof usersData.del === "function") {
            try {
              await usersData.del(uid);
            } catch (_) {}
          }
        }

        const removedRpCount = cleanRpEntriesByIDs(flaggedIDs);

        return message.reply(
          `🧹 **NETTOYAGE TERMINÉ**\n` +
          `━━━━━━━━━━━━━━\n` +
          `• Comptes traités : **${listArr.length}**\n` +
          `• Retirés du groupe : **${removedFromGroup}**\n` +
          `• Données RP nettoyées : **${removedRpCount}**`
        );
      }

      return message.reply(
        `ℹ️ Usage : \`${this.config.name} list\`, \`${this.config.name} clean\` ou \`${this.config.name} debug\``
      );
    } catch (err) {
      return message.reply(`❌ Erreur : ${err.message || err}`);
    }
  }
};
         
