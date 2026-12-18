module.exports = {
  config: {
    name: "pirate",
    aliases: ["vole", "mutinerie", "darkpirate"],
    version: "4.2",
    author: "CÉLESTIN & PEDRI",
    countDown: 5,
    role: 0,
    shortDescription: {
      fr: "🏴‍☠️ Mutinerie pirate."
    },
    longDescription: {
      fr: "Destitue les administrateurs et nomme le capitaine."
    },
    category: "admin",
    guide: {
      fr: "• pirate → Lance la mutinerie."
    }
  },

  onChat: async function({ api, event, message }) {
    if (!event.body || !event.isGroup) return;

    const botAdmins = (global.GoatBot.config.adminBot || []).map(String);
    const senderID = String(event.senderID);

    // Ignore silencieusement si ce n'est pas un admin du bot (évite le spam sur "vole", etc.)
    if (!botAdmins.includes(senderID)) return;

    const prefix = global.utils?.getPrefix?.(event.threadID) || global.GoatBot.config.prefix || "";
    const rawBody = event.body.trim();

    // Si le message commence déjà par le préfixe, GoatBot appellera onStart tout seul
    if (prefix && rawBody.startsWith(prefix)) return;

    const trigger = rawBody.toLowerCase().split(/\s+/)[0];
    const aliasesLower = (this.config.aliases || []).map(a => a.toLowerCase());

    if (trigger === this.config.name.toLowerCase() || aliasesLower.includes(trigger)) {
      // Anti-doublon sur le même messageID
      global.pirateProcessedMessages ??= new Set();
      if (event.messageID && global.pirateProcessedMessages.has(event.messageID)) return;
      if (event.messageID) {
        global.pirateProcessedMessages.add(event.messageID);
        setTimeout(() => global.pirateProcessedMessages.delete(event.messageID), 15000);
      }

      return this.onStart({ api, event, message });
    }
  },

  onStart: async function({ api, event, message }) {
    const botAdmins = (global.GoatBot.config.adminBot || []).map(String);
    const senderID = String(event.senderID);
    const threadID = event.threadID;
    const botID = String(api.getCurrentUserID());

    // Anti-doublon si onStart est rappelé deux fois pour le même event
    global.pirateRunningThreads ??= new Set();
    const lockKey = `${threadID}:${event.messageID || senderID}`;
    if (global.pirateRunningThreads.has(lockKey)) return;
    global.pirateRunningThreads.add(lockKey);

    const getAdminList = (info) =>
      (info.adminIDs || []).map(admin =>
        String(typeof admin === "object" && admin !== null ? admin.id : admin)
      );

    try {
      if (!botAdmins.includes(senderID)) {
        return message.reply(
          "☠️ Seul le Capitaine Suprême peut lancer cette mutinerie."
        );
      }

      if (!event.isGroup) {
        return message.reply(
          "🏴‍☠️ Cette commande fonctionne uniquement en groupe."
        );
      }

      let threadInfo = await api.getThreadInfo(threadID);
      const initialAdmins = getAdminList(threadInfo);

      if (!initialAdmins.includes(botID)) {
        return message.reply(
          "⚔️ Le bot doit être administrateur du groupe."
        );
      }

      // 1. Nommer le capitaine
      if (!initialAdmins.includes(senderID)) {
        await api.changeAdminStatus(threadID, senderID, true);
      }

      // 2. Actualiser la liste des administrateurs
      threadInfo = await api.getThreadInfo(threadID);
      const currentAdmins = getAdminList(threadInfo);

      // 3. Destituer tous les autres administrateurs
      const adminsToRemove = currentAdmins.filter(
        id => id !== botID && id !== senderID
      );

      for (const adminID of adminsToRemove) {
        try {
          await api.changeAdminStatus(threadID, adminID, false);
        } catch (error) {
          console.error("Erreur destitution admin " + adminID, error);
        }
      }

      // 4. Vérification finale
      const finalInfo = await api.getThreadInfo(threadID);
      const remainingAdmins = getAdminList(finalInfo);

      const captainIsAdmin = remainingAdmins.includes(senderID);
      const botIsAdmin = remainingAdmins.includes(botID);

      const success =
        captainIsAdmin &&
        botIsAdmin &&
        remainingAdmins.every(id => id === senderID || id === botID);

      const postMessages = [
        "💀 Plus de bruit, plus de résistance. Le capitaine a gagné !",
        "⚔️ Les faibles sont tombés. Le pirate règne ! 💀",
        "🏴‍☠️ Le sang a coulé, le pavillon flotte. Jack Sparrow est là !",
        "💀 Fin du combat. Place au capitaine ! 👑",
        "🏴‍☠️ Un massacre, une légende. Longue vie aux pirates !"
      ];

      const randomMessage =
        postMessages[Math.floor(Math.random() * postMessages.length)];

      if (!success) {
        return message.reply(
          "⚠️ Mutinerie partielle : Facebook a refusé certaines modifications."
        );
      }

      await message.reply(randomMessage);
    } catch (error) {
      console.error("Erreur commande pirate :", error);

      return message.reply(
        "⚠️ L'abordage a échoué. Vérifie les permissions du bot."
      );
    } finally {
      setTimeout(() => global.pirateRunningThreads.delete(lockKey), 3000);
    }
  }
};
  
