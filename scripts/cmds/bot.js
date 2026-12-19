const MIN_AMOUNT = 1;
const MAX_AMOUNT = 1e93; // 1Tg (10^93)

const ECONOMY_SUFFIX_MAP = {
  k: 1e3,   m: 1e6,   b: 1e9,   t: 1e12,
  q: 1e15,  qa: 1e15, qi: 1e18, sx: 1e21, sp: 1e24,
  oc: 1e27, no: 1e30, dc: 1e33, ud: 1e36,
  dd: 1e39, td: 1e42, qad: 1e45, qid: 1e48,
  sxd: 1e51, spd: 1e54, ocd: 1e57, nod: 1e60,
  vg: 1e63, uv: 1e66, dv: 1e69, tv: 1e72,
  qav: 1e75, qiv: 1e78, sxv: 1e81, spv: 1e84,
  ocv: 1e87, nov: 1e90, tg: 1e93
};

const ECONOMY_UNITS = [
  { value: 1e93, suffix: "Tg" },
  { value: 1e90, suffix: "Nov" },
  { value: 1e87, suffix: "Ocv" },
  { value: 1e84, suffix: "Spv" },
  { value: 1e81, suffix: "Sxv" },
  { value: 1e78, suffix: "Qiv" },
  { value: 1e75, suffix: "Qav" },
  { value: 1e72, suffix: "Tv" },
  { value: 1e69, suffix: "Dv" },
  { value: 1e66, suffix: "Uv" },
  { value: 1e63, suffix: "Vg" },
  { value: 1e60, suffix: "Nod" },
  { value: 1e57, suffix: "Ocd" },
  { value: 1e54, suffix: "Spd" },
  { value: 1e51, suffix: "Sxd" },
  { value: 1e48, suffix: "Qid" },
  { value: 1e45, suffix: "Qad" },
  { value: 1e42, suffix: "Td" },
  { value: 1e39, suffix: "Dd" },
  { value: 1e36, suffix: "Ud" },
  { value: 1e33, suffix: "Dc" },
  { value: 1e30, suffix: "No" },
  { value: 1e27, suffix: "Oc" },
  { value: 1e24, suffix: "Sp" },
  { value: 1e21, suffix: "Sx" },
  { value: 1e18, suffix: "Qi" },
  { value: 1e15, suffix: "Qa" },
  { value: 1e12, suffix: "T" },
  { value: 1e9,  suffix: "B" },
  { value: 1e6,  suffix: "M" },
  { value: 1e3,  suffix: "K" }
];

function formatMoney(amount) {
  if (isNaN(amount) || amount === null || amount === undefined) return "0$";
  amount = Number(amount);
  if (!isFinite(amount)) return amount > 0 ? "∞$" : "-∞$";

  if (typeof global.formatMoney === "function") {
    const formatted = String(global.formatMoney(amount));
    return formatted.endsWith("$") ? formatted : `${formatted}$`;
  }

  const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
    ? global.ECONOMY_UNITS.map((u) => ({ value: u.value, suffix: u.suffix || u.symbol }))
    : ECONOMY_UNITS;

  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const scale = units.find((s) => abs >= s.value);
  if (scale) {
    const scaled = (abs / scale.value).toFixed(2);
    const clean = scaled.endsWith(".00") ? scaled.slice(0, -3) : scaled;
    return `${sign}${clean}${scale.suffix}$`;
  }
  return `${sign}${Math.floor(abs).toLocaleString("en-US")}$`;
}

function parseAmount(input) {
  if (input === undefined || input === null) return NaN;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");
  if (!cleaned) return NaN;

  if (typeof global.parseAmount === "function") {
    const parsedGlobal = global.parseAmount(cleaned);
    if (Number.isFinite(parsedGlobal)) return Math.floor(parsedGlobal);
  }

  const match = cleaned.match(/^(\d+(?:\.\d+)?)(tg|nov|ocv|spv|sxv|qiv|qav|qad|qid|sxd|spd|ocd|nod|qa|qi|sx|sp|oc|no|dc|ud|dd|td|vg|uv|dv|tv|k|m|b|t|q)?$/i);
  if (!match) return NaN;

  let value = parseFloat(match[1]);
  const suffix = (match[2] || "").toLowerCase();
  const suffixMap = global.ECONOMY_SUFFIX_MAP && typeof global.ECONOMY_SUFFIX_MAP === "object"
    ? { ...ECONOMY_SUFFIX_MAP, ...global.ECONOMY_SUFFIX_MAP }
    : ECONOMY_SUFFIX_MAP;

  if (suffix && suffixMap[suffix]) value *= suffixMap[suffix];
  return Number.isFinite(value) ? Math.floor(value) : NaN;
}

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return [d && `${d}j`, h && `${h}h`, m && `${m}m`, `${s}s`].filter(Boolean).join(" ");
}

function extractTargetID(event, argsList = []) {
  if (event?.messageReply?.senderID) return String(event.messageReply.senderID).trim();
  if (event?.mentions && typeof event.mentions === "object") {
    const keys = Object.keys(event.mentions);
    if (keys.length > 0) return String(keys[0]).trim();
  }
  for (const arg of argsList) {
    if (arg && /^\d{5,}$/.test(String(arg).trim())) return String(arg).trim();
  }
  return null;
}

function isBotAdmin(senderID) {
  const uid = String(senderID || "").trim();
  if (!uid) return false;
  const lists = [
    global.GoatBot?.config?.adminBot,
    global.config?.adminBot,
    global.AryanChauhan?.config?.adminBot
  ];
  return lists.some((list) => Array.isArray(list) && list.map(String).includes(uid));
}

function getAdminArray() {
  return (
    (Array.isArray(global.GoatBot?.config?.adminBot) && global.GoatBot.config.adminBot) ||
    (Array.isArray(global.config?.adminBot) && global.config.adminBot) ||
    (Array.isArray(global.AryanChauhan?.config?.adminBot) && global.AryanChauhan.config.adminBot) ||
    null
  );
}

async function getAllRecords(store) {
  if (!store) return [];
  if (typeof store.getAll === "function") {
    const raw = await store.getAll();
    if (Array.isArray(raw)) {
      return raw.map((item) => [String(item?.userID || item?.threadID || item?.id || ""), item]).filter(([id]) => id);
    }
    if (raw && typeof raw === "object") {
      return Object.entries(raw);
    }
  }
  return [];
}
function buildMainMenu(p, cmd) {
  return (
    `╔══════════════════════════════╗\n` +
    `   『 🛡️ BOT ADMIN MENU 』\n` +
    `╚══════════════════════════════╝\n` +
    `▸ Accès : Admins du bot uniquement\n` +
    `▸ addmoney : sans limite | set/remove : ${formatMoney(MIN_AMOUNT)} à ${formatMoney(MAX_AMOUNT)}\n` +
    `▸ Aide option : \`${p}${cmd} menu <option>\`\n\n` +
    `┌─『 📊 SYSTÈME & ADMINS 』\n` +
    `│ ▸ ${p}${cmd} menu [option]\n` +
    `│ ▸ ${p}${cmd} status | ${p}${cmd} list\n` +
    `│ ▸ ${p}${cmd} add <@mention|reply|UID>\n` +
    `│ ▸ ${p}${cmd} remove <@mention|reply|UID>\n` +
    `└──────────────────────────────\n\n` +
    `┌─『 🔨 MODÉRATION & LISTES 』\n` +
    `│ ▸ ${p}${cmd} ban <@mention|reply|UID> [raison]\n` +
    `│ ▸ ${p}${cmd} unban <UID|@mention|reply>\n` +
    `│ ▸ ${p}${cmd} banlist\n` +
    `│ ▸ ${p}${cmd} bangroup [TID] [raison]\n` +
    `│ ▸ ${p}${cmd} ungroup [TID]\n` +
    `│ ▸ ${p}${cmd} grouplist | ${p}${cmd} checkgroup [TID]\n` +
    `└──────────────────────────────\n\n` +
    `┌─『 💰 ÉCONOMIE (ARGENT) 』\n` +
    `│ ▸ ${p}${cmd} addmoney <montant> [@mention|reply|UID]\n` +
    `│ ▸ ${p}${cmd} setmoney <montant> [@mention|reply|UID]\n` +
    `│ ▸ ${p}${cmd} removemoney <montant> <UID|@mention|reply>\n` +
    `│ ▸ ${p}${cmd} resetmoney <UID|@mention|reply>\n` +
    `└──────────────────────────────`
  );
}

function buildSubcommandMenu(p, cmd, topic) {
  const key = String(topic || "").toLowerCase();
  const guides = {
    status: { title: "📊 STATUS", desc: "État du bot (uptime, RAM, users, groupes).", syntax: `${p}${cmd} status`, examples: [`${p}${cmd} status`] },
    list: { title: "👑 LIST", desc: "Liste des UID admins actifs.", syntax: `${p}${cmd} list`, examples: [`${p}${cmd} list`] },
    add: { title: "➕ ADD ADMIN", desc: "Ajoute un admin au bot.", syntax: `${p}${cmd} add <@mention|reply|UID>`, examples: [`${p}${cmd} add 100084729104`, `${p}${cmd} add @Pseudo`] },
    remove: { title: "➖ REMOVE ADMIN", desc: "Retire un admin du bot.", syntax: `${p}${cmd} remove <@mention|reply|UID>`, examples: [`${p}${cmd} remove 100084729104`] },
    ban: { title: "🔨 BAN USER", desc: "Bannit un utilisateur avec raison.", syntax: `${p}${cmd} ban <@mention|reply|UID> [raison]`, examples: [`${p}${cmd} ban 100084729104 Spam`, `${p}${cmd} ban @Pseudo Triche`] },
    unban: { title: "🔓 UNBAN USER", desc: "Débannit un utilisateur.", syntax: `${p}${cmd} unban <UID|@mention|reply>`, examples: [`${p}${cmd} unban 100084729104`] },
    banlist: { title: "📜 BAN LIST", desc: "Affiche la liste des utilisateurs bannis.", syntax: `${p}${cmd} banlist`, examples: [`${p}${cmd} banlist`] },
    bangroup: { title: "🚫 BAN GROUP", desc: "Bannit un groupe (TID ou groupe actuel).", syntax: `${p}${cmd} bangroup [TID] [raison]`, examples: [`${p}${cmd} bangroup Règles`, `${p}${cmd} bangroup 987654321012345 Spam`] },
    ungroup: { title: "✅ UNGROUP", desc: "Débannit un groupe (TID ou groupe actuel).", syntax: `${p}${cmd} ungroup [TID]`, examples: [`${p}${cmd} ungroup`, `${p}${cmd} ungroup 987654321012345`] },
    grouplist: { title: "📋 GROUP LIST", desc: "Affiche tous les groupes bannis.", syntax: `${p}${cmd} grouplist`, examples: [`${p}${cmd} grouplist`] },
    checkgroup: { title: "🔎 CHECK GROUP", desc: "Vérifie si un groupe est banni (TID ou groupe actuel).", syntax: `${p}${cmd} checkgroup [TID]`, examples: [`${p}${cmd} checkgroup`, `${p}${cmd} checkgroup 987654321012345`] },
    addmoney: { title: "💵 ADD MONEY", desc: "Ajoute de l'argent sans limite maximale.", syntax: `${p}${cmd} addmoney <montant> [@mention|reply|UID]`, examples: [`${p}${cmd} addmoney 10t 100084729104`, `${p}${cmd} addmoney 1tg`] },
    setmoney: { title: "💳 SET MONEY", desc: "Définit un solde exact (1$ à 1Tg).", syntax: `${p}${cmd} setmoney <montant> [@mention|reply|UID]`, examples: [`${p}${cmd} setmoney 5m 100084729104`, `${p}${cmd} setmoney 1tg`] },
    removemoney: { title: "✂️ REMOVE MONEY", desc: "Retire un montant à un UID (min 0$).", syntax: `${p}${cmd} removemoney <montant> <UID|@mention|reply>`, examples: [`${p}${cmd} removemoney 2m 100084729104`] },
    resetmoney: { title: "🧹 RESET MONEY (0$)", desc: "Remet le solde d'une personne à 0$.", syntax: `${p}${cmd} resetmoney <UID|@mention|reply>`, examples: [`${p}${cmd} resetmoney 100084729104`] }
  };
  const info = guides[key];
  if (!info) {
    return `╔══════════════════════════════╗\n   『 ❓ OPTION INCONNUE 』\n╚══════════════════════════════╝\n▸ Option : \`${topic}\`\n▸ Exemple : \`${p}${cmd} menu banlist\``;
  }
  return (
    `╔══════════════════════════════╗\n` +
    `   『 ${info.title} 』\n` +
    `╚══════════════════════════════╝\n` +
    `▸ Rôle : ${info.desc}\n` +
    `▸ Syntaxe : \`${info.syntax}\`\n\n` +
    `┌─『 📌 EXEMPLES 』\n` +
    info.examples.map((ex) => `│ ▸ ${ex}`).join("\n") +
    `\n└──────────────────────────────`
  );
}
module.exports = {
  config: {
    name: "bot",
    aliases: ["botmenu", "bctrl"],
    version: "3.3.0",
    author: "Assistant",
    countDown: 2,
    role: 2,
    shortDescription: { en: "Bot admin control menu", fr: "Menu de contrôle admin du bot" },
    longDescription: { en: "Admin-only bot control menu.", fr: "Menu admin réservé aux administrateurs du bot." },
    category: "admin",
    guide: {
      fr:
        `╔══════════════════════════════╗\n` +
        `   『 📖 GUIDE — BOT 』\n` +
        `╚══════════════════════════════╝\n` +
        `▸ {pn} — Menu général\n` +
        `▸ {pn} menu <option> — Aide d'une option\n` +
        `▸ {pn} banlist — Liste des users bannis\n` +
        `▸ {pn} grouplist | {pn} checkgroup [TID]\n` +
        `▸ {pn} addmoney <montant> [UID] — Sans limite`
    }
  },

  onStart: async function ({ message, event, args, usersData, threadsData, commandName, prefix }) {
    const { senderID, threadID } = event || {};
    if (!isBotAdmin(senderID)) {
      return message.reply("⛔ Accès refusé : réservé aux administrateurs du bot.");
    }

    const activePrefix = typeof prefix === "string" ? prefix : (event?.body?.[0] || "");
    const cmdName = commandName || "bot";
    const sub = (args[0] || "menu").toLowerCase();

    if (sub === "menu" || sub === "help") {
      return message.reply(args[1] ? buildSubcommandMenu(activePrefix, cmdName, args[1]) : buildMainMenu(activePrefix, cmdName));
    }

    if (sub === "status" || sub === "info") {
      const memMB = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
      const uptime = formatUptime(process.uptime());
      let totalUsers = 0, totalThreads = 0;
      try {
        const u = await getAllRecords(usersData);
        totalUsers = u.length;
      } catch (_) {}
      try {
        const t = await getAllRecords(threadsData);
        totalThreads = t.length;
      } catch (_) {}
      const adminList = getAdminArray() || [];
      return message.reply(
        `╔══════════════════════════════╗\n   『 📊 STATUT DU BOT 』\n╚══════════════════════════════╝\n` +
        `▸ Uptime : ${uptime}\n▸ RAM : ${memMB} MB\n▸ Admins : ${adminList.length}\n▸ Users : ${totalUsers}\n▸ Groupes : ${totalThreads}`
      );
    }

    if (sub === "list") {
      const adminList = getAdminArray() || [];
      if (!adminList.length) return message.reply("📋 Aucun admin configuré.");
      return message.reply(
        `╔══════════════════════════════╗\n   『 👑 LISTE DES ADMINS 』\n╚══════════════════════════════╝\n` +
        adminList.map((id, i) => `▸ ${i + 1}. ${id}`).join("\n")
      );
    }

    if (sub === "banlist" || sub === "bannedusers") {
      if (!usersData) return message.reply("⚠️ Base `usersData` indisponible.");
      const records = await getAllRecords(usersData);
      const banned = records.filter(([, u]) => Boolean(u?.data?.banned?.status));
      if (!banned.length) return message.reply("✅ Aucun utilisateur banni.");
      return message.reply(
        `╔══════════════════════════════╗\n   『 📜 UTILISATEURS BANNIS (${banned.length}) 』\n╚══════════════════════════════╝\n` +
        banned.map(([uid, u], i) => `${i + 1}. \`${uid}\` — ${u.data.banned.reason || "Aucune raison"}`).join("\n")
      );
    }

    if (sub === "grouplist" || sub === "bannedgroups") {
      if (!threadsData) return message.reply("⚠️ Base `threadsData` indisponible.");
      const records = await getAllRecords(threadsData);
      const bannedGroups = records.filter(([, t]) => Boolean(t?.data?.banned?.status));
      if (!bannedGroups.length) return message.reply("✅ Aucun groupe banni.");
      return message.reply(
        `╔══════════════════════════════╗\n   『 📋 GROUPES BANNIS (${bannedGroups.length}) 』\n╚══════════════════════════════╝\n` +
        bannedGroups
          .map(([tid, t], i) => {
            const name = t?.threadInfo?.threadName || t?.name || "Groupe";
            const reason = t.data.banned.reason || "Aucune raison";
            return `${i + 1}. ${name} (\`${tid}\`) — ${reason}`;
          })
          .join("\n")
      );
    }

    if (sub === "checkgroup" || sub === "groupstatus") {
      if (!threadsData?.get) return message.reply("⚠️ Base `threadsData` indisponible.");
      const hasExplicitTid = Boolean(args[1] && /^\d{5,}$/.test(String(args[1]).trim()));
      const targetTid = hasExplicitTid ? String(args[1]).trim() : String(threadID || "").trim();
      if (!targetTid) return message.reply("❌ TID introuvable.");

      const info = (await threadsData.get(targetTid)) || { data: {} };
      const groupName = info?.threadInfo?.threadName || info?.name || "Inconnu";
      const bannedInfo = info?.data?.banned;

      if (bannedInfo?.status) {
        return message.reply(
          `╔══════════════════════════════╗\n   『 🚫 GROUPE BANNI 』\n╚══════════════════════════════╝\n` +
          `▸ Nom : ${groupName}\n` +
          `▸ TID : \`${targetTid}\`\n` +
          `▸ Raison : ${bannedInfo.reason || "Aucune raison"}`
        );
      }

      return message.reply(
        `╔══════════════════════════════╗\n   『 ✅ GROUPE NON BANNI 』\n╚══════════════════════════════╝\n` +
        `▸ Nom : ${groupName}\n` +
        `▸ TID : \`${targetTid}\`\n` +
        `▸ Statut : Autorisé`
      );
    }
        if (sub === "add" || sub === "remove") {
      const targetID = extractTargetID(event, args.slice(1));
      if (!targetID) return message.reply(`❌ Précisez une cible : \`${activePrefix}${cmdName} ${sub} <@mention|reply|UID>\``);
      const adminList = getAdminArray();
      if (!adminList) return message.reply("⚠️ Liste d'admins introuvable.");
      const idx = adminList.map(String).indexOf(String(targetID));
      if (sub === "add") {
        if (idx !== -1) return message.reply(`ℹ️ \`${targetID}\` est déjà admin.`);
        adminList.push(String(targetID));
        return message.reply(`✅ \`${targetID}\` ajouté aux admins.`);
      }
      if (idx === -1) return message.reply(`ℹ️ \`${targetID}\` n'est pas admin.`);
      adminList.splice(idx, 1);
      return message.reply(`🗑️ \`${targetID}\` retiré des admins.`);
    }

    if (sub === "ban" || sub === "unban") {
      if (!usersData?.get || !usersData?.set) return message.reply("⚠️ Base `usersData` indisponible.");
      const targetID = extractTargetID(event, args.slice(1));
      if (!targetID) return message.reply(`❌ Cible introuvable. Aide : \`${activePrefix}${cmdName} menu ${sub}\``);

      const user = (await usersData.get(targetID)) || { money: 0, data: {} };
      const nextData = { ...(user.data || {}) };

      if (sub === "ban") {
        const hasMentionOrReply = Boolean(event?.messageReply?.senderID || (event?.mentions && Object.keys(event.mentions).length > 0));
        const firstArgIsUid = args[1] && /^\d{5,}$/.test(String(args[1]).trim());
        const reasonStart = hasMentionOrReply ? 1 : (firstArgIsUid ? 2 : 1);
        const reason = args.slice(reasonStart).join(" ").trim() || "Violation des règles du bot";
        nextData.banned = { status: true, reason, by: String(senderID), at: Date.now() };
        await usersData.set(targetID, { ...user, data: nextData });
        return message.reply(`🔨 Utilisateur \`${targetID}\` banni.\n▸ Raison : ${reason}`);
      }

      nextData.banned = { status: false, reason: null, by: null, at: null };
      await usersData.set(targetID, { ...user, data: nextData });
      return message.reply(`🔓 Utilisateur \`${targetID}\` débanni.`);
    }

    if (sub === "bangroup" || sub === "ungroup") {
      if (!threadsData?.get || !threadsData?.set) return message.reply("⚠️ Base `threadsData` indisponible.");
      const hasExplicitTid = Boolean(args[1] && /^\d{5,}$/.test(String(args[1]).trim()));
      const targetTid = hasExplicitTid ? String(args[1]).trim() : String(threadID || "").trim();
      if (!targetTid) return message.reply("❌ TID introuvable.");

      const info = (await threadsData.get(targetTid)) || { data: {} };
      const nextData = { ...(info.data || {}) };
      if (sub === "bangroup") {
        const reason = args.slice(hasExplicitTid ? 2 : 1).join(" ").trim() || "Groupe banni par un admin";
        nextData.banned = { status: true, reason, by: String(senderID), at: Date.now() };
        await threadsData.set(targetTid, { ...info, data: nextData });
        return message.reply(`🚫 Groupe \`${targetTid}\` banni.\n▸ Raison : ${reason}`);
      }
      nextData.banned = { status: false, reason: null, by: null, at: null };
      await threadsData.set(targetTid, { ...info, data: nextData });
      return message.reply(`✅ Groupe \`${targetTid}\` débanni.`);
    }

    if (sub === "resetmoney") {
      if (!usersData?.get || !usersData?.set) return message.reply("⚠️ Base `usersData` indisponible.");
      const targetID = extractTargetID(event, args.slice(1));
      if (!targetID) return message.reply(`❌ Précisez l'UID ou mention. Aide : \`${activePrefix}${cmdName} menu resetmoney\``);

      const targetUser = (await usersData.get(targetID)) || { money: 0, data: {} };
      const prevMoney = typeof targetUser.money === "number" ? targetUser.money : 0;
      await usersData.set(targetID, { ...targetUser, money: 0 });
      return message.reply(`🧹 Solde de \`${targetID}\` remis à 0$ (ancien : ${formatMoney(prevMoney)}).`);
    }

    if (sub === "addmoney" || sub === "setmoney" || sub === "removemoney") {
      if (!usersData?.get || !usersData?.set) return message.reply("⚠️ Base `usersData` indisponible.");
      const amount = parseAmount(args[1]);

      if (sub === "addmoney") {
        if (isNaN(amount) || !Number.isFinite(amount) || amount <= 0) {
          return message.reply("❌ Montant invalide pour `addmoney` (doit être supérieur à 0$).");
        }
      } else if (isNaN(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
        return message.reply(`❌ Montant invalide (${formatMoney(MIN_AMOUNT)} à ${formatMoney(MAX_AMOUNT)}).`);
      }

      const targetID = extractTargetID(event, args.slice(2)) || (sub === "removemoney" ? null : String(senderID || "").trim());
      if (!targetID) return message.reply(`❌ Précisez l'UID de la cible. Aide : \`${activePrefix}${cmdName} menu ${sub}\``);

      const targetUser = (await usersData.get(targetID)) || { money: 0, data: {} };
      const currentMoney = typeof targetUser.money === "number" ? targetUser.money : 0;
      let updatedMoney = currentMoney;
      let label = "";

      if (sub === "addmoney") { updatedMoney = currentMoney + amount; label = `+${formatMoney(amount)}`; }
      else if (sub === "setmoney") { updatedMoney = amount; label = `=${formatMoney(amount)}`; }
      else { updatedMoney = Math.max(0, currentMoney - amount); label = `-${formatMoney(amount)}`; }

      await usersData.set(targetID, { ...targetUser, money: updatedMoney });
      return message.reply(`💰 \`${targetID}\` (${label}) → Nouveau solde : ${formatMoney(updatedMoney)}`);
    }

    return message.reply(`❌ Option inconnue : \`${sub}\`. Tapez \`${activePrefix}${cmdName} menu\`.`);
  }
};
