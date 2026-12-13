
const fs = require("fs");
const path = require("path");

const RP_DB_PATH = path.join(__dirname, "cache", "rp_fighters.json");

module.exports = {
  config: {
    name: "cleanbanned",
    aliases: ["delbanned", "delban"],
    version: "3.0",
    author: "PEDRI",
    countDown: 10,
    role: 1,
    category: "box chat",
    shortDescription: "Supprime automatiquement les membres bannis",
    longDescription: "Retire tous les membres bannis du groupe, y compris les administrateurs du groupe.",
    guide: {
      fr: "{pn} : Lance le nettoyage automatique des membres bannis."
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

      // Administrateurs globaux protégés
      const botAdmins = (
        global.GoatBot?.config?.adminBot || []
      ).map(String);

      // Vérification des informations du groupe
      let threadInfo;

      try {
        threadInfo = await api.getThreadInfo(threadID);
      } catch (err) {
        return message.reply(
          "❌ Impossible de récupérer les informations du groupe."
        );
      }

      if (!threadInfo) {
        return message.reply("❌ Groupe introuvable.");
      }

      // Le bot doit être administrateur pour expulser
      const adminIDs = (threadInfo.adminIDs || []).map(item =>
        String(
          typeof item === "object" && item !== null
            ? item.id
            : item
        )
      );

      if (!adminIDs.includes(botID)) {
        return message.reply(
          "⛔ Le bot doit être administrateur du groupe pour effectuer ce nettoyage."
        );
      }

      // Lecture de la vraie base de bannissement
      let bannedList = await threadsData.get(
        threadID,
        "data.banned_ban",
        []
      );

      if (!Array.isArray(bannedList)) {
        bannedList = [];
      }

      if (bannedList.length === 0) {
        return message.reply(
          "✅ Aucun compte banni enregistré dans ce groupe."
        );
      }

      // Participants actuels
      const participants = new Set(
        (threadInfo.participantIDs || []).map(String)
      );

      // Éviter les doublons
      const uniqueBanned = new Map();

      for (const user of bannedList) {
        const uid = String(user?.id || "");

        if (!uid || uid === botID || botAdmins.includes(uid)) {
          continue;
        }

        uniqueBanned.set(uid, user);
      }

      const detected = uniqueBanned.size;

      if (detected === 0) {
        return message.reply(
          "✅ Aucun compte banni à supprimer.\n" +
          "Les comptes protégés ont été ignorés."
        );
      }

      let removed = 0;
      let failed = 0;
      let absent = 0;
      let rpRemoved = 0;

      const removedIDs = [];
      const errors = [];

      // Nettoyage automatique
      for (const [uid, banData] of uniqueBanned) {

        // Le compte n'est plus dans le groupe
        if (!participants.has(uid)) {
          absent++;
          continue;
        }

        try {
          // Retrait du membre, même s'il est admin du groupe
          await api.removeUserFromGroup(uid, threadID);

          removed++;
          removedIDs.push(uid);

        } catch (err) {
          failed++;

          errors.push(
            `${uid}: ${err.message || "Échec de suppression"}`
          );

          console.error(
            "[CLEANBANNED] Erreur pour " + uid,
            err
          );
        }
      }

      // Nettoyer les données RP des membres retirés
      if (removedIDs.length && fs.existsSync(RP_DB_PATH)) {
        try {
          const raw = JSON.parse(
            fs.readFileSync(RP_DB_PATH, "utf8")
          );

          if (
            raw &&
            typeof raw === "object" &&
            !Array.isArray(raw)
          ) {
            for (const uid of removedIDs) {
              if (
                Object.prototype.hasOwnProperty.call(raw, uid)
              ) {
                delete raw[uid];
                rpRemoved++;
              }
            }

            fs.writeFileSync(
              RP_DB_PATH,
              JSON.stringify(raw, null, 2),
              "utf8"
            );
          }
        } catch (err) {
          console.error("[CLEANBANNED] RP ERROR:", err);
        }
      }

      // Rapport final
      let report =
        "🧹 NETTOYAGE DES COMPTES BANNIS\n" +
        "━━━━━━━━━━━━━━━━━━━━\n\n" +
        `📋 Comptes bannis détectés : ${detected}\n` +
        `✅ Comptes supprimés : ${removed}\n` +
        `❌ Échecs de suppression : ${failed}\n` +
        `ℹ️ Déjà absents du groupe : ${absent}\n` +
        `🎮 Données RP nettoyées : ${rpRemoved}\n\n` +
        "━━━━━━━━━━━━━━━━━━━━\n" +
        (
          failed === 0
            ? "✅ Nettoyage terminé !"
            : "⚠️ Nettoyage terminé avec quelques erreurs."
        );

      if (errors.length > 0) {
        report += "\n\n⚠️ DÉTAIL DES ERREURS :\n";
        report += errors.slice(0, 8).join("\n");

        if (errors.length > 8) {
          report += `\n... et ${errors.length - 8} autres erreurs.`;
        }
      }

      return message.reply(report);

    } catch (err) {
      console.error("[CLEANBANNED ERROR]", err);

      return message.reply(
        `❌ Erreur pendant le nettoyage : ${err.message || err}`
      );
    }
  }
};
          
