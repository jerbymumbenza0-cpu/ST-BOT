const mongoose = require("mongoose");

const DEFAULT_MONGO_URI =
  process.env.MONGODB_URI ||
  "mongodb+srv://Hinata:W2fNh.H9iWFU22F@cluster0.cyattib.mongodb.net/OZADNOOB1?retryWrites=true&w=majority&appName=Cluster0";

function resolveDbName(uri) {
  try {
    const afterHost = String(uri).split(".net/")[1] || "";
    return afterHost.split("?")[0].trim() || "OZADNOOB1";
  } catch {
    return "OZADNOOB1";
  }
}

async function getMongoDB() {
  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    return mongoose.connection.db;
  }
  await mongoose.connect(DEFAULT_MONGO_URI, {
    dbName: resolveDbName(DEFAULT_MONGO_URI),
    serverSelectionTimeoutMS: 6000
  });
  return mongoose.connection.db;
}

function isBotAdmin(senderID) {
  const uid = String(senderID || "").trim();
  if (!uid) return false;
  const lists = [
    global.GoatBot?.config?.adminBot,
    global.config?.adminBot
  ];
  return lists.some((list) => Array.isArray(list) && list.map(String).includes(uid));
}

function extractId(doc) {
  const raw = doc?.userID ?? doc?.uid ?? doc?.id ?? doc?._id;
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  return /^\d+$/.test(str) ? str : null;
}

function isBannedDoc(doc) {
  if (!doc || typeof doc !== "object") return false;
  const banObj = doc.banned ?? doc.data?.banned;
  if (banObj === true) return true;
  if (banObj && typeof banObj === "object" && (banObj.status === true || Boolean(banObj.reason))) {
    return true;
  }
  if (doc.isBanned === true || doc.ban === true) return true;
  return false;
}

function buildIdVariants(ids) {
  const set = new Set(ids);
  for (const id of ids) {
    const asNum = Number(id);
    if (Number.isSafeInteger(asNum)) set.add(asNum);
  }
  return [...set];
}

async function collectBannedIds(db, usersData) {
  const bannedSet = new Set();

  const collections = await db.listCollections().toArray();
  const names = collections.map((c) => c.name);

  for (const name of names) {
    const lower = name.toLowerCase();
    if (lower.includes("ban")) {
      const docs = await db.collection(name).find({}).toArray().catch(() => []);
      for (const d of docs) {
        const id = extractId(d);
        if (id) bannedSet.add(id);
      }
    }
  }

  if (names.includes("users")) {
    const userDocs = await db.collection("users").find({}).toArray().catch(() => []);
    for (const d of userDocs) {
      if (isBannedDoc(d)) {
        const id = extractId(d);
        if (id) bannedSet.add(id);
      }
    }
  }

  const cacheMap = global.db?.allUserData || global.GoatBot?.cache?.users;
  if (cacheMap && typeof cacheMap[Symbol.iterator] === "function") {
    for (const entry of cacheMap) {
      const doc = Array.isArray(entry) ? entry[1] : entry;
      if (isBannedDoc(doc)) {
        const id = extractId(doc) || (Array.isArray(entry) ? String(entry[0]) : null);
        if (id && /^\d+$/.test(id)) bannedSet.add(id);
      }
    }
  }

  if (typeof usersData?.getAll === "function") {
    const all = await usersData.getAll().catch(() => []);
    for (const d of all) {
      if (isBannedDoc(d)) {
        const id = extractId(d);
        if (id) bannedSet.add(id);
      }
    }
  }

  return [...bannedSet];
}

module.exports = {
  config: {
    name: "delghost",
    aliases: [],
    version: "1.1.0",
    author: "pedro",
    countDown: 5,
    role: 2,
    category: "admin",
    guide: {
      fr:
        "▸ {pn} check : liste les comptes bannis détectés\n" +
        "▸ {pn} confirm : supprime définitivement les comptes bannis dans MongoDB"
    }
  },

  onStart: async function ({ message, event, args, usersData }) {
    if (!isBotAdmin(event?.senderID)) {
      return message.reply("⛔ Commande réservée aux administrateurs du bot.");
    }

    const mode = (args[0] || "check").toLowerCase();
    const dryRun = mode !== "confirm" && mode !== "run" && mode !== "yes";

    let db;
    try {
      db = await getMongoDB();
    } catch (err) {
      return message.reply(`❌ Connexion MongoDB impossible : ${err?.message || err}`);
    }

    const bannedIds = await collectBannedIds(db, usersData);
    if (!bannedIds.length) {
      return message.reply("✅ Aucun compte banni détecté dans les données du bot / MongoDB.");
    }

    if (dryRun) {
      const sample = bannedIds.slice(0, 20).join(", ");
      return message.reply(
        `🔎 **${bannedIds.length}** compte(s) banni(s) détecté(s).\n` +
        `Aperçu : ${sample}${bannedIds.length > 20 ? "..." : ""}\n\n` +
        `Tape \`delghost confirm\` pour supprimer leurs données dans MongoDB.`
      );
    }

    const idVariants = buildIdVariants(bannedIds);
    let removedVaultxUsers = 0;
    let removedMongoDocs = 0;
    let removedUsersData = 0;

    // 1. Nettoyage de vaultx_state (bank.js / bal top)[span_1](start_span)[span_1](end_span)
    const vaultxCol = db.collection("vaultx_state");
    const mainDoc = await vaultxCol.findOne({ _id: "main" }).catch(() => null);
    if (mainDoc?.data?.users && typeof mainDoc.data.users === "object") {
      const unsetOps = {};
      for (const uid of bannedIds) {
        if (Object.prototype.hasOwnProperty.call(mainDoc.data.users, uid)) {
          unsetOps[`data.users.${uid}`] = "";
          removedVaultxUsers++;
        }
      }
      if (removedVaultxUsers > 0) {
        await vaultxCol.updateOne({ _id: "main" }, { $unset: unsetOps });
      }
    }

    // 2. Suppression réelle dans les collections MongoDB concernées
    const collections = await db.listCollections().toArray();
    for (const { name } of collections) {
      if (name === "vaultx_state") continue;
      const lower = name.toLowerCase();
      if (lower.includes("user") || lower.includes("ban") || lower.includes("economy") || lower.includes("bal")) {
        const res = await db.collection(name).deleteMany({
          $or: [
            { _id: { $in: idVariants } },
            { userID: { $in: idVariants } },
            { uid: { $in: idVariants } },
            { id: { $in: idVariants } }
          ]
        }).catch(() => ({ deletedCount: 0 }));
        removedMongoDocs += res.deletedCount || 0;
      }
    }

    // 3. Suppression côté usersData si disponible
    if (typeof usersData?.remove === "function") {
      for (const uid of bannedIds) {
        await usersData.remove(uid).then(() => removedUsersData++).catch(() => {});
      }
    }

    return message.reply(
      `🧹 **delghost terminé**\n` +
      `▸ Comptes bannis ciblés : **${bannedIds.length}**\n` +
      `▸ Entrées retirées de \`vaultx_state\` : **${removedVaultxUsers}**\n` +
      `▸ Documents supprimés (MongoDB) : **${removedMongoDocs}**\n` +
      `▸ Entrées \`usersData\` supprimées : **${removedUsersData}**`
    );
  }
};
