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

function isDisabledOrBannedProfile(entry) {
  if (!entry || typeof entry !== "object") return true;
  if (Object.keys(entry).length === 0) return true;
  if (!entry.name || String(entry.name).trim() === "") return true;
  if (/facebook user|utilisateur facebook/i.test(String(entry.name))) return true;
  if (entry.isDeactivated === true || entry.isDisabled === true) return true;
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
    version: "1.1",
    author: "PEDRI",
    role: 1,
    category: "box chat",
    shortDescription: "Supprime uniquement les comptes bannis ou désactivés si le bot est admin",
    longDescription: "Vérifie que le bot est admin du groupe puis supprime les comptes bannis ou désactivés (sans toucher aux membres silencieux)",
    guide: {
      fr:
        "{pn} list — Voir les comptes bannis ou désactivés\n" +
        "{pn} clean — Supprimer les comptes bannis ou désactivés (bot admin requis)"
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

      const flaggedIDs = new Set();

      // 1. Comptes explicitement marqués bannis dans usersData
      if (usersData && typeof usersData.getAll === "function") {
        const allUsers = await usersData.getAll();
        for (const u of allUsers || []) {
          const uid = String(u?.userID || u?.id || "");
          if (!uid || uid === botID) continue;
          if (u?.banned === true || u?.data?.banned === true) {
            flaggedIDs.add(uid);
          }
        }
      }

      // 2. IDs ciblés manuellement si fournis en argument
      const manualIDs = args
        .slice(1)
        .map((id) => String(id).replace(/[^0-9]/g, ""))
        .filter((id) => id && id !== botID);
      for (const mid of manualIDs) {
        flaggedIDs.add(mid);
      }

      // 3. Comptes désactivés / indisponibles côté Messenger (jamais les membres actifs ou silencieux)
      if (participantIDs.length > 0 && typeof api?.getUserInfo === "function") {
        const infoMap = await new Promise((resolve) => {
          api.getUserInfo(participantIDs, (err, res) => resolve(err ? {} : res || {}));
        });
        for (const pid of participantIDs) {
          const idStr = String(pid);
          if (!idStr || idStr === botID || adminSet.has(idStr)) continue;
          if (isDisabledOrBannedProfile(infoMap[idStr])) {
            flaggedIDs.add(idStr);
          }
        }
      }

      const listArr = Array.from(flaggedIDs);

      if (listArr.length === 0) {
        return message.reply("✅ Aucun compte banni ou désactivé détecté.");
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
        `ℹ️ Usage : \`${this.config.name} list\` ou \`${this.config.name} clean\``
      );
    } catch (err) {
      return message.reply(`❌ Erreur : ${err.message || err}`);
    }
  }
};
