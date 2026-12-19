const fs = require("fs");
const path = require("path");

// Fichiers JSON annexes à nettoyer si présents (ex. PedroBank / caches locaux)
const EXTRA_JSON_FILES = [
  // "database/pedrobank.json",
  // "scripts/cmds/cache/pedrobank.json"
];

module.exports = {
  config: {
    name: "delghost",
    aliases: ["dg"],
    version: "2.0",
    author: "pedro",
    countDown: 10,
    role: 2,
    description: "Cible et supprime réellement les comptes bannis / inexistants de la base",
    category: "owner",
    guide: {
      fr:
        "   {pn} : aperçu (bannis + noms fantômes)\n"
        "   {pn} confirm : suppression réelle en base\n"
        "   {pn} id <uid1> <uid2> [confirm] : cible des UID précis\n"
        "   {pn} name <texte> [confirm] : cible par ancien nom en base\n"
        "   {pn} check [confirm] : vérifie via api.getUserInfo() les comptes morts"
    }
  },

  onStart: async function ({ api, args, message, usersData }) {
    const rawArgs = [...args];
    const confirm = rawArgs.map((a) => a.toLowerCase()).includes("confirm");
    const filteredArgs = rawArgs.filter((a) => a.toLowerCase() !== "confirm");
    const mode = (filteredArgs[0] || "preview").toLowerCase();

    let allUsers;
    try {
      allUsers = await usersData.getAll();
    } catch (e) {
      return message.reply(`❌ Impossible de lire usersData.getAll() : ${e.message}`);
    }

    if (!Array.isArray(allUsers) || !allUsers.length) {
      return message.reply("ℹ️ Aucun utilisateur trouvé dans usersData.");
    }

    const getUid = (u) => String(u.userID || u.id || u._id || "").trim();

    let matches = [];

    if (mode === "id") {
      const targetIds = filteredArgs.slice(1).map((x) => String(x).trim()).filter(Boolean);
      if (!targetIds.length) {
        return message.reply("❌ Donne au moins un UID : `delghost id 1000123... confirm`");
      }
      matches = allUsers.filter((u) => targetIds.includes(getUid(u)));
    } else if (mode === "name") {
      const query = filteredArgs.slice(1).join(" ").trim().toLowerCase();
      if (!query) {
        return message.reply("❌ Donne un nom : `delghost name Mrr Scott confirm`");
      }
      matches = allUsers.filter((u) => String(u.name || "").toLowerCase().includes(query));
    } else if (mode === "check") {
      const deadUsers = [];
      const batchSize = 25;

      for (let i = 0; i < allUsers.length; i += batchSize) {
        const batch = allUsers.slice(i, i + batchSize);
        const uids = batch.map(getUid).filter(Boolean);
        if (!uids.length) continue;

        let infoMap = {};
        try {
          infoMap = await new Promise((resolve) => {
            api.getUserInfo(uids, (err, res) => {
              if (err || !res) return resolve({});
              resolve(res);
            });
          });
        } catch (_) {
          infoMap = {};
        }

        for (const u of batch) {
          const uid = getUid(u);
          const info = infoMap[uid];
          const isMissing =
            !info ||
            Object.keys(info).length === 0 ||
            !info.name ||
            String(info.name).toLowerCase().includes("utilisateur(ice) facebook") ||
            String(info.name).toLowerCase().includes("facebook user");

          if (isMissing) deadUsers.push(u);
        }
      }
      matches = deadUsers;
    } else {
      matches = allUsers.filter((u) => {
        const name = String(u.name || "").toLowerCase().trim();
        const bannedFlag = Boolean(
          u.banned?.status ||
          u.isBanned ||
          u.data?.banned ||
          u.data?.isBanned
        );
        const deadName =
          !name ||
          name.includes("utilisateur(ice) facebook") ||
          name.includes("facebook user") ||
          name === "utilisateur facebook" ||
          name === "deleted user";

        return bannedFlag || deadName;
      });
    }

    if (!matches.length) {
      return message.reply("✅ Aucun compte correspondant trouvé.");
    }

    const backupDir = path.join(process.cwd(), "backups");
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const backupFile = path.join(backupDir, `ghost_users_${Date.now()}.json`);
    fs.writeFileSync(backupFile, JSON.stringify(matches, null, 2), "utf8");

    if (!confirm) {
      const sample = matches
        .slice(0, 15)
        .map((u) => `• ${u.name || "Sans nom"} (${getUid(u)}) — money: ${u.money ?? 0}`)
        .join("\n");

      const cmdHint =
        mode === "id"
          ? `delghost id ${filteredArgs.slice(1).join(" ")} confirm`
          : mode === "name"
          ? `delghost name ${filteredArgs.slice(1).join(" ")} confirm`
          : mode === "check"
          ? "delghost check confirm"
          : "delghost confirm";

      return message.reply(
        `🔎 Aperçu (${mode}) : ${matches.length} compte(s).\n` +
        `💾 Backup : ${path.basename(backupFile)}\n\n` +
        `${sample}\n\n` +
        `Pour supprimer réellement en base :\n\`${cmdHint}\``
      );
    }

    const matchedIds = new Set(matches.map(getUid).filter(Boolean));
    let deleted = 0;
    let failed = 0;

    for (const uid of matchedIds) {
      let removed = false;
      try {
        if (typeof usersData.remove === "function") {
          await usersData.remove(uid);
          removed = true;
        } else if (typeof usersData.delete === "function") {
          await usersData.delete(uid);
          removed = true;
        } else if (typeof usersData.deleteData === "function") {
          await usersData.deleteData(uid);
          removed = true;
        }
      } catch (_) {
        removed = false;
      }

      if (removed) deleted++;
      else failed++;
    }

    const cleanedFiles = [];
    for (const relFile of EXTRA_JSON_FILES) {
      const fullPath = path.join(process.cwd(), relFile);
      if (!fs.existsSync(fullPath)) continue;
      try {
        const raw = JSON.parse(fs.readFileSync(fullPath, "utf8"));
        if (Array.isArray(raw)) {
          const next = raw.filter((row) => !matchedIds.has(String(row.userID || row.id || "")));
          fs.writeFileSync(fullPath, JSON.stringify(next, null, 2), "utf8");
          cleanedFiles.push(relFile);
        } else if (raw && typeof raw === "object") {
          for (const uid of matchedIds) delete raw[uid];
          fs.writeFileSync(fullPath, JSON.stringify(raw, null, 2), "utf8");
          cleanedFiles.push(relFile);
        }
      } catch (_) {}
    }

    return message.reply(
      `🗑️ Suppression terminée.\n` +
      `• Supprimés de usersData : ${deleted}\n` +
      `• Échecs (driver sans remove/delete) : ${failed}\n` +
      `• Fichiers annexes nettoyés : ${cleanedFiles.length ? cleanedFiles.join(", ") : "aucun"}\n` +
      `• Backup : ${path.basename(backupFile)}`
    );
  }
};
