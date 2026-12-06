
const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "vipData.json");

module.exports.config = {
  name: "vip",
  aliases: [],
  version: "2.0.0",
  hasPermssion: 0,
  credits: "PEDRI",
  description: "Gestion complète des rôles VIP",
  commandCategory: "system",
  usages: "[add/addplus/remove/removeplus/list/listplus/check/help]",
  cooldowns: 3
};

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
      vip: Array.isArray(data.vip) ? data.vip : [],
      vipPlus: Array.isArray(data.vipPlus) ? data.vipPlus : []
    };
  } catch (error) {
    return { vip: [], vipPlus: [] };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Récupération des administrateurs OWNER
function getOwners() {
  const config = global.config || {};

  const owners = [
    ...(Array.isArray(config.ADMINBOT) ? config.ADMINBOT : []),
    ...(Array.isArray(config.VIP_OWNER_IDS) ? config.VIP_OWNER_IDS : [])
  ];

  return owners.map(id => String(id));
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

module.exports.run = async function ({ api, event, args }) {
  const senderID = String(event.senderID);
  const action = (args[0] || "").toLowerCase();
  const data = loadData();

  function reply(message) {
    return api.sendMessage(message, event.threadID);
  }

  function getRole(uid) {
    if (isOwner(uid)) return "👑 OWNER";
    if (data.vipPlus.includes(uid)) return "💎 VIP PLUS";
    if (data.vip.includes(uid)) return "⭐ VIP";
    return "🔰 MEMBER";
  }

  // Afficher son propre statut
  if (!action) {
    return reply(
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
    return reply(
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
      return reply("❌ Seul le OWNER peut consulter cette liste.");
    }

    const list = data.vip.length
      ? data.vip.map((id, i) => `${i + 1}. ${id}`).join("\n")
      : "Aucun membre VIP.";

    return reply(
      `╭━━〔 ⭐ LISTE VIP 〕━━╮
${list}
╰━━━━━━━━━━━━━━━━━━━━╯
Total : ${data.vip.length}`
    );
  }

  // Liste VIP PLUS
  if (action === "listplus") {
    if (!isOwner(senderID)) {
      return reply("❌ Seul le OWNER peut consulter cette liste.");
    }

    const list = data.vipPlus.length
      ? data.vipPlus.map((id, i) => `${i + 1}. ${id}`).join("\n")
      : "Aucun membre VIP PLUS.";

    return reply(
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
      return reply("❌ Indique un UID, une mention ou réponds à un message.");
    }

    return reply(
      `╭━━〔 🔎 VIP CHECK 〕━━╮
┃
┃ 👤 UID : ${uid}
┃ 🏆 RÔLE : ${getRole(uid)}
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
    );
  }

  // Vérification des permissions OWNER
  const managementActions = [
    "add", "addplus", "remove", "removeplus"
  ];

  if (managementActions.includes(action) && !isOwner(senderID)) {
    return reply("❌ Accès refusé ! Seul le OWNER peut gérer les rôles VIP.");
  }

  // Ajouter VIP
  if (action === "add") {
    const uid = getTarget(event, args);

    if (!uid) {
      return reply("❌ Utilisation : /vip add UID\nOu réponds à un message.");
    }

    if (isOwner(uid)) {
      return reply("👑 Cet utilisateur est déjà OWNER.");
    }

    if (data.vip.includes(uid)) {
      return reply("⚠️ Cet utilisateur possède déjà le rôle VIP.");
    }

    // Un seul niveau VIP à la fois
    data.vipPlus = data.vipPlus.filter(id => id !== uid);
    data.vip.push(uid);

    saveData(data);

    return reply(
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
      return reply("❌ Utilisation : /vip addplus UID");
    }

    if (isOwner(uid)) {
      return reply("👑 Cet utilisateur est déjà OWNER.");
    }

    if (data.vipPlus.includes(uid)) {
      return reply("⚠️ Cet utilisateur possède déjà VIP PLUS.");
    }

    data.vip = data.vip.filter(id => id !== uid);
    data.vipPlus.push(uid);

    saveData(data);

    return reply(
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
      return reply("❌ Utilisation : /vip remove UID");
    }

    const existed = data.vip.includes(uid) ||
                    data.vipPlus.includes(uid);

    data.vip = data.vip.filter(id => id !== uid);
    data.vipPlus = data.vipPlus.filter(id => id !== uid);

    if (!existed) {
      return reply("⚠️ Cet utilisateur ne possède aucun rôle VIP.");
    }

    saveData(data);

    return reply(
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
      return reply("❌ Utilisation : /vip removeplus UID");
    }

    if (!data.vipPlus.includes(uid)) {
      return reply("⚠️ Cet utilisateur n'est pas VIP PLUS.");
    }

    data.vipPlus = data.vipPlus.filter(id => id !== uid);

    saveData(data);

    return reply(
      `╭━━〔 💎 VIP PLUS RETIRÉ 〕━━╮
┃
┃ 👤 UID : ${uid}
┃ 🔰 Nouveau rôle : MEMBER
┃
╰━━━━━━━━━━━━━━━━━━━━━━━━╯`
    );
  }

  return reply(
    "❌ Commande inconnue.\nTape /vip help pour voir les commandes."
  );
};
        
