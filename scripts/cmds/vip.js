const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "vipData.json");

// Initialisation de la base VIP
function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const initial = { vip: [], vipPlus: [] };
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
      return initial;
    }

    const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));

    return {
      vip: Array.isArray(data.vip) ? data.vip.map(String) : [],
      vipPlus: Array.isArray(data.vipPlus) ? data.vipPlus.map(String) : []
    };
  } catch (_) {
    return { vip: [], vipPlus: [] };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Récupération des administrateurs OWNER (GoatBot + fallback config)
function getOwners() {
  const goatConfig = global.GoatBot?.config || {};
  const legacyConfig = global.config || {};

  const owners = [
    ...(Array.isArray(goatConfig.adminBot) ? goatConfig.adminBot : []),
    ...(Array.isArray(legacyConfig.ADMINBOT) ? legacyConfig.ADMINBOT : []),
    ...(Array.isArray(legacyConfig.VIP_OWNER_IDS) ? legacyConfig.VIP_OWNER_IDS : [])
  ];

  return [...new Set(owners.map(id => String(id)))];
}

// Vérification OWNER
function isOwner(id) {
  return getOwners().includes(String(id));
}

// Récupération de l'UID par mention, réponse ou saisie
function getTarget(event, args) {
  if (event.messageReply && event.messageReply.senderID) {
    return String(event.messageReply.senderID);
  }

  if (event.mentions && Object.keys(event.mentions).length > 0) {
    return String(Object.keys(event.mentions)[0]);
  }

  const uid = args.slice(1).find(arg => /^\d+$/.test(arg));
  return uid ? String(uid) : null;
}

module.exports = {
  config: {
    name: "vip",
    aliases: [],
    version: "2.1.0",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 0,
    shortDescription: {
      fr: "Gestion complète des rôles VIP",
      en: "Complete VIP roles management"
    },
    longDescription: {
      fr: "Ajoute, retire, liste ou vérifie les rôles VIP et VIP PLUS",
      en: "Add, remove, list or check VIP and VIP PLUS roles"
    },
    category: "system",
    guide: {
      fr: "{pn} [add/addplus/remove/removeplus/list/listplus/check/help] [UID/@mention/réponse]",
      en: "{pn} [add/addplus/remove/removeplus/list/listplus/check/help] [UID/@mention/reply]"
    }
  },

  onStart: async function ({ event, args, message }) {
    const senderID = String(event.senderID);
    const action = (args[0] || "").toLowerCase();
    const data = loadData();

    function getRole(uid) {
      if (isOwner(uid)) return "👑 OWNER";
      if (data.vipPlus.includes(uid)) return "💎 VIP PLUS";
      if (data.vip.includes(uid)) return "⭐ VIP";
      return "🔰 MEMBER";
    }

    // Afficher son propre statut
    if (!action) {
      return message.reply(
        `╭━━━〔 👑 VIP SYSTEM 〕━━━╮
┃
┃ 👤 UID : ${senderID}
┃ 🏆 RÔLE : ${getRole(senderID)}
┃
┃ 💎 VIP PLUS : ${data.vipPlus.length}
┃ ⭐ VIP : ${data.vip.length}
┃
┃ Tape /vip help pour les commandes.
╰━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    // Aide
    if (action === "help") {
      return message.reply(
        `╭━━━〔 👑 VIP COMMANDS 〕━━━╮
┃
┃ 👤 INFORMATIONS
┃ /vip
┃ /vip check UID
┃
┃ 💎 GESTION VIP PLUS
┃ /vip addplus UID
┃ /vip removeplus UID
┃ /vip listplus
┃
┃ ⭐ GESTION VIP
┃ /vip add UID
┃ /vip remove UID
┃ /vip list
┃
┃ 📌 CIBLE :
┃ • UID
┃ • Mention
┃ • Réponse à un message
┃
┃ 👑 OWNER uniquement
┃ pour les modifications.
╰━━━━━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    // Liste VIP classique
    if (action === "list") {
      if (!isOwner(senderID)) {
        return message.reply("❌ Seul le OWNER peut consulter cette liste.");
      }

      const list = data.vip.length
        ? data.vip.map((id, i) => `${i + 1}. ${id}`).join("\n")
        : "Aucun membre VIP.";

      return message.reply(
        `╭━━〔 ⭐ LISTE VIP 〕━━╮
${list}
╰━━━━━━━━━━━━━━━━━━━━╯
Total : ${data.vip.length}`
      );
    }

    // Liste VIP PLUS
    if (action === "listplus") {
      if (!isOwner(senderID)) {
        return message.reply("❌ Seul le OWNER peut consulter cette liste.");
      }

      const list = data.vipPlus.length
        ? data.vipPlus.map((id, i) => `${i + 1}. ${id}`).join("\n")
        : "Aucun membre VIP PLUS.";

      return message.reply(
        `╭━━〔 💎 LISTE VIP PLUS 〕━━╮
${list}
╰━━━━━━━━━━━━━━━━━━━━━━━━╯
Total : ${data.vipPlus.length}`
      );
    }

    // Vérifier un utilisateur
    if (action === "check") {
      const uid = getTarget(event, args);

      if (!uid) {
        return message.reply("❌ Indique un UID, une mention ou réponds à un message.");
      }

      return message.reply(
        `╭━━〔 🔎 VIP CHECK 〕━━╮
┃
┃ 👤 UID : ${uid}
┃ 🏆 RÔLE : ${getRole(uid)}
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    // Vérification des permissions OWNER
    const managementActions = ["add", "addplus", "add-plus", "remove", "removeplus", "remove-plus"];

    if (managementActions.includes(action) && !isOwner(senderID)) {
      return message.reply("❌ Accès refusé ! Seul le OWNER peut gérer les rôles VIP.");
    }

    // Ajouter VIP
    if (action === "add") {
      const uid = getTarget(event, args);

      if (!uid) {
        return message.reply("❌ Utilisation : /vip add UID\nOu réponds à un message.");
      }

      if (isOwner(uid)) {
        return message.reply("👑 Cet utilisateur est déjà OWNER.");
      }

      if (data.vip.includes(uid)) {
        return message.reply("⚠️ Cet utilisateur possède déjà le rôle VIP.");
      }

      data.vipPlus = data.vipPlus.filter(id => id !== uid);
      data.vip.push(uid);
      saveData(data);

      return message.reply(
        `╭━━〔 ⭐ VIP ACTIVÉ 〕━━╮
┃
┃ 👤 UID : ${uid}
┃ 🏆 RÔLE : VIP
┃ ✅ Statut : ACTIVE
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    // Ajouter VIP PLUS
    if (action === "addplus" || action === "add-plus") {
      const uid = getTarget(event, args);

      if (!uid) {
        return message.reply("❌ Utilisation : /vip addplus UID");
      }

      if (isOwner(uid)) {
        return message.reply("👑 Cet utilisateur est déjà OWNER.");
      }

      if (data.vipPlus.includes(uid)) {
        return message.reply("⚠️ Cet utilisateur possède déjà VIP PLUS.");
      }

      data.vip = data.vip.filter(id => id !== uid);
      data.vipPlus.push(uid);
      saveData(data);

      return message.reply(
        `╭━━〔 💎 VIP PLUS ACTIVÉ 〕━━╮
┃
┃ 👤 UID : ${uid}
┃ 🏆 RÔLE : VIP PLUS
┃ ✅ Statut : ACTIVE
┃
┃ Félicitations !
╰━━━━━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    // Retirer VIP
    if (action === "remove") {
      const uid = getTarget(event, args);

      if (!uid) {
        return message.reply("❌ Utilisation : /vip remove UID");
      }

      const existed = data.vip.includes(uid) || data.vipPlus.includes(uid);
      data.vip = data.vip.filter(id => id !== uid);
      data.vipPlus = data.vipPlus.filter(id => id !== uid);

      if (!existed) {
        return message.reply("⚠️ Cet utilisateur ne possède aucun rôle VIP.");
      }

      saveData(data);

      return message.reply(
        `╭━━〔 ❌ VIP RETIRÉ 〕━━╮
┃
┃ 👤 UID : ${uid}
┃ 🔰 Nouveau rôle : MEMBER
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    // Retirer VIP PLUS uniquement
    if (action === "removeplus" || action === "remove-plus") {
      const uid = getTarget(event, args);

      if (!uid) {
        return message.reply("❌ Utilisation : /vip removeplus UID");
      }

      if (!data.vipPlus.includes(uid)) {
        return message.reply("⚠️ Cet utilisateur n'est pas VIP PLUS.");
      }

      data.vipPlus = data.vipPlus.filter(id => id !== uid);
      saveData(data);

      return message.reply(
        `╭━━〔 💎 VIP PLUS RETIRÉ 〕━━╮
┃
┃ 👤 UID : ${uid}
┃ 🔰 Nouveau rôle : MEMBER
┃
╰━━━━━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    return message.reply(
      "❌ Commande inconnue.\nTape /vip help pour voir les commandes."
    );
  }
};
    
