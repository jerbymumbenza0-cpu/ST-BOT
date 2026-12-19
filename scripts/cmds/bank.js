const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const mongoose = require("mongoose");

const FONT_MAP = {
  a: "ᥲ", b: "ᑲ", c: "ᥴ", d: "ძ", e: "ᥱ", f: "𝖿", g: "g", h: "һ", i: "і", j: "ȷ",
  k: "k", l: "ᥣ", m: "m", n: "ᥒ", o: "᥆", p: "⍴", q: "𝗊", r: "r", s: "s", t: "𝗍",
  u: "ᥙ", v: "᥎", w: "ᥕ", x: "᥊", y: "ᥡ", z: "z",
  A: "ᥲ", B: "ᑲ", C: "ᥴ", D: "ძ", E: "ᥱ", F: "𝖿", G: "g", H: "һ", I: "і", J: "ȷ",
  K: "k", L: "ᥣ", M: "m", N: "ᥒ", O: "᥆", P: "⍴", Q: "𝗊", R: "r", S: "s", T: "𝗍",
  U: "ᥙ", V: "᥎", W: "ᥕ", X: "᥊", Y: "ᥡ", Z: "z",
  é: "ᥱ́", è: "ᥱ̀", ê: "ᥱ̂", à: "ᥲ̀", â: "ᥲ̂", ç: "ᥴ̧", ù: "ᥙ̀", û: "ᥙ̂", î: "і̂", ô: "᥆̂"
};

function s(text) {
  return String(text).split("").map((ch) => FONT_MAP[ch] || ch).join("");
}

const BANK_NAME = "᥎ᥲᥙᥣ𝗍᥊ ᑲᥲᥒk";
const HEADER = `🏦 | ${BANK_NAME} v4.0`;
const DATA_DIR = path.join(__dirname, "cache", "vaultx_bank");
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_CONFIG = {
  type: "mongodb",
  uriMongodb:
    process.env.MONGODB_URI ||
    "mongodb+srv://Hinata:W2fNh.H9iWFU22F@cluster0.cyattib.mongodb.net/OZADNOOB1?retryWrites=true&w=majority&appName=Cluster0"
};

const userLocks = new Map();
async function withUserLock(senderID, fn) {
  const key = String(senderID);
  const prev = userLocks.get(key) || Promise.resolve();
  const next = prev.then(fn, fn);
  userLocks.set(key, next.catch(() => {}));
  try { return await next; } finally {
    if (userLocks.get(key) === next) userLocks.delete(key);
  }
}
function getInitialMarkets() {
  return {
    poles: {
      GOM: { code: "GOM", label: "Gombe FinTech", unitPrice: 140, change24h: 2.4 },
      CGO: { code: "CGO", label: "Congo Grid", unitPrice: 260, change24h: 1.1 },
      KIV: { code: "KIV", label: "Kivu Agro", unitPrice: 95, change24h: -0.6 },
      AERO: { code: "AERO", label: "Orbital Freight", unitPrice: 410, change24h: 4.2 }
    },
    tokens: {
      VLT: { code: "VLT", label: "VaultCore", price: 18.4, change24h: 5.8 },
      NBO: { code: "NBO", label: "NebulaNode", price: 74.0, change24h: -2.1 },
      KRY: { code: "KRY", label: "KryosChain", price: 3.15, change24h: 9.4 },
      SOLX: { code: "SOLX", label: "HeliosMint", price: 122.0, change24h: 1.7 }
    }
  };
}

function validateDB(p) {
  return Boolean(p && typeof p === "object" && p.users && typeof p.users === "object" && p.markets?.poles && p.markets?.tokens);
}

function countAccounts(db) {
  return db && db.users && typeof db.users === "object" ? Object.keys(db.users).length : 0;
}

function resolveDbName(uri) {
  try {
    const afterHost = uri.split(".net/")[1] || "";
    return afterHost.split("?")[0].trim() || "OZADNOOB1";
  } catch {
    return "OZADNOOB1";
  }
}

async function getMongoDB() {
  if (DB_CONFIG.type !== "mongodb" || !DB_CONFIG.uriMongodb) {
    throw new Error("INVALID_MONGO_CONFIG");
  }
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(DB_CONFIG.uriMongodb, {
      dbName: resolveDbName(DB_CONFIG.uriMongodb),
      serverSelectionTimeoutMS: 6000
    });
  }
  return mongoose.connection.db;
}

async function saveDB(db) {
  const mdb = await getMongoDB();
  const payload = {
    schemaVersion: 4,
    users: db.users || {},
    markets: validateDB(db) ? db.markets : getInitialMarkets(),
    lastMarketCycle: db.lastMarketCycle || Date.now(),
    bootCount: db.bootCount || 1
  };
  await mdb.collection("vaultx_state").updateOne(
    { _id: "main" },
    { $set: { _id: "main", data: payload, updatedAt: Date.now() } },
    { upsert: true }
  );
  return payload;
}

let cachedDB = null;

async function loadDB() {
  const mdb = await getMongoDB();
  const doc = await mdb.collection("vaultx_state").findOne({ _id: "main" });
  if (doc && validateDB(doc.data)) {
    cachedDB = doc.data;
    return cachedDB;
  }
  const fresh = {
    schemaVersion: 4,
    users: {},
    markets: getInitialMarkets(),
    lastMarketCycle: Date.now(),
    bootCount: 1
  };
  cachedDB = await saveDB(fresh);
  return cachedDB;
}

let ioQueue = Promise.resolve();
function runWithDB(mutator) {
  const job = ioQueue.then(async () => {
    const db = await loadDB();
    refreshCycles(db);
    const out = await mutator(db);
    cachedDB = await saveDB(db);
    return out;
  });
  ioQueue = job.catch(() => {});
  return job;
}

(async () => {
  try {
    const db = await loadDB();
    db.bootCount = (db.bootCount || 0) + 1;
    cachedDB = await saveDB(db);
    console.log(`[VaultX] MongoDB connecté — ${countAccounts(cachedDB)} comptes récupérés.`);
  } catch (err) {
    console.error("[VaultX] Erreur chargement MongoDB au démarrage:", err.message);
  }
})();
function refreshCycles(db) {
  const now = Date.now();
  if (!db.lastMarketCycle || now - db.lastMarketCycle > 45 * 60 * 1000) {
    for (const p of Object.values(db.markets.poles)) {
      const pct = (Math.random() - 0.47) * 8;
      p.unitPrice = Math.max(20, Number((p.unitPrice * (1 + pct / 100)).toFixed(2)));
      p.change24h = Number(pct.toFixed(1));
    }
    for (const t of Object.values(db.markets.tokens)) {
      const pct = (Math.random() - 0.48) * 14;
      t.price = Math.max(0.05, Number((t.price * (1 + pct / 100)).toFixed(3)));
      t.change24h = Number(pct.toFixed(1));
    }
    db.lastMarketCycle = now;
  }
}

function getAccount(db, userId) {
  const key = String(userId);
  if (!db.users[key]) {
    db.users[key] = {
      bank: 0, cardBalance: 0, card: null, poles: {}, tokens: {},
      lastInterest: 0, trustScore: 650, history: [], createdAt: new Date().toLocaleDateString("fr-FR")
    };
  }
  const acc = db.users[key];
  acc.bank = Number.isFinite(Number(acc.bank)) ? Number(acc.bank) : 0;
  acc.cardBalance = Number.isFinite(Number(acc.cardBalance)) ? Number(acc.cardBalance) : 0;
  if (acc.card && typeof acc.card !== "object") acc.card = null;
  acc.poles = acc.poles || {};
  acc.tokens = acc.tokens || {};
  acc.history = Array.isArray(acc.history) ? acc.history : [];
  return acc;
}

function logTx(acc, kind, label, amount) {
  acc.history.unshift({
    id: "VX-" + Math.random().toString(36).substring(2, 8).toUpperCase(),
    kind, label, amount, at: new Date().toLocaleString("fr-FR")
  });
  if (acc.history.length > 50) acc.history.pop();
}

function fmt(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return "0";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const units = [
    { value: 1e33, symbol: "Dc" }, { value: 1e30, symbol: "No" }, { value: 1e27, symbol: "Oc" },
    { value: 1e24, symbol: "Sp" }, { value: 1e21, symbol: "Sx" }, { value: 1e18, symbol: "Qi" },
    { value: 1e15, symbol: "Qa" }, { value: 1e12, symbol: "T" },  { value: 1e9,  symbol: "B" },
    { value: 1e6,  symbol: "M" },  { value: 1e3,  symbol: "K" }
  ];
  for (const u of units) {
    if (abs >= u.value) return `${sign}${(abs / u.value).toFixed(2).replace(/\.?0+$/, "")}${u.symbol}`;
  }
  return `${sign}${Math.round(abs).toLocaleString("fr-FR")}`;
}

function genCardNumber() { const g = () => Math.floor(1000 + Math.random() * 9000); return `4532 ${g()} ${g()} ${g()}`; }
function genExpiry() { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, "0")}/${String((d.getFullYear() + 5) % 100).padStart(2, "0")}`; }

async function getWalletUser(usersData, senderID) {
  if (!usersData?.get) return { name: String(senderID), money: 0 };
  const raw = (await usersData.get(senderID).catch(() => null)) || {};
  const money = Number(raw?.money ?? raw?.data?.money ?? 0);
  return { name: raw?.name || raw?.userName || raw?.data?.name || String(senderID), money: Number.isFinite(money) ? Math.max(0, money) : 0 };
}

async function setWalletMoney(usersData, senderID, amount) {
  if (!usersData?.set) return;
  const clamped = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Number(amount) || 0));
  const cur = (await usersData.get(senderID).catch(() => null)) || {};
  if (cur?.data && typeof cur.data === "object") {
    await usersData.set(senderID, { ...cur, data: { ...cur.data, money: clamped } });
    return;
  }
  await usersData.set(senderID, { ...cur, money: clamped });
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGalaxyBg(ctx, w, h, seed = 1) {
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, "#050712");
  base.addColorStop(0.5, "#110d29");
  base.addColorStop(1, "#060b18");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
}

async function fetchProfiles(ids, api, usersData) {
  let apiInfos = {};
  try {
    if (api?.getUserInfo) apiInfos = (await api.getUserInfo(ids)) || {};
  } catch {}
  return Promise.all(ids.map(async (id) => {
    const info = apiInfos[id] || {};
    const u = usersData?.get ? await usersData.get(id).catch(() => null) : null;
    const name = info.name || u?.name || u?.userName || u?.data?.name || id;
    const avatarUrl = info.thumbSrc || info.profilePic || u?.avatar || null;
    let avatar = null;
    if (avatarUrl && typeof fetch === "function") {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const res = await fetch(avatarUrl, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) avatar = await loadImage(Buffer.from(await res.arrayBuffer()));
      } catch {}
    }
    return { id, name, avatar };
  }));
}

function drawAvatarCircle(ctx, avatar, name, x, y, r, color) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    ctx.drawImage(avatar, x - r, y - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = "#f8fafc";
    ctx.font = `bold ${Math.round(r * 0.9)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(name || "?").trim().charAt(0).toUpperCase() || "?", x, y);
  }
  ctx.restore();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

async function renderDepositCardImage({ title, holder, amount, fee, walletAfter, bankAfter, refId, positive = true }) {
  const W = 980, H = 600;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  drawGalaxyBg(ctx, W, H, 1337);
  ctx.fillStyle = positive ? "#4ade80" : "#fbbf24";
  ctx.font = "bold 46px sans-serif";
  ctx.fillText(`${title} : ${positive ? "+" : "-"}$${fmt(amount)}`, 70, 140);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(`Titulaire : ${holder}`, 70, 230);
  ctx.fillText(`Frais : $${fmt(fee)}`, 70, 290);
  ctx.fillText(`Portefeuille : $${fmt(walletAfter)}`, 70, 350);
  ctx.fillText(`Banque : $${fmt(bankAfter)}`, 70, 410);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "22px monospace";
  ctx.fillText(`REF • ${refId}`, 70, 500);
  const out = path.join(DATA_DIR, `dep_${Date.now()}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}

async function renderCardImage({ holder, number, expiry, cvv, balance, locked, tag }) {
  const canvas = createCanvas(960, 580);
  const ctx = canvas.getContext("2d");
  drawGalaxyBg(ctx, 960, 580, locked ? 77 : 42);
  roundRect(ctx, 80, 76, 800, 432, 32);
  ctx.fillStyle = locked ? "#2a0d16" : "#111833";
  ctx.fill();
  ctx.strokeStyle = locked ? "#ef4444" : "#f9e79f";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#f9e79f";
  ctx.font = "bold 34px sans-serif";
  ctx.fillText(`VAULTX ${tag || (locked ? "VERROUILLÉE" : "ACTIVE")}`, 130, 150);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 38px monospace";
  ctx.fillText(number, 130, 290);
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(`Titulaire : ${holder}`, 130, 370);
  ctx.fillText(`Exp : ${expiry}   CVV : ${cvv}`, 130, 420);
  ctx.fillText(`Solde : $${fmt(balance)}`, 130, 470);
  const out = path.join(DATA_DIR, `card_${Date.now()}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}

async function renderTopImage(list) {
  const W = 900, H = 1080;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  drawGalaxyBg(ctx, W, H, 108);

  ctx.textAlign = "center";
  ctx.fillStyle = "#f9e79f";
  ctx.font = "bold 40px sans-serif";
  ctx.fillText("CLASSEMENT GÉNÉRAL", W / 2, 102);

  const podium = [
    { idx: 1, x: 70,  y: 210, w: 230, h: 210, color: "#cbd5e1" },
    { idx: 0, x: 325, y: 185, w: 250, h: 235, color: "#f9e79f" },
    { idx: 2, x: 600, y: 210, w: 230, h: 210, color: "#f59e0b" }
  ];
  for (const p of podium) {
    const item = list[p.idx];
    if (!item) continue;
    roundRect(ctx, p.x, p.y, p.w, p.h, 20);
    ctx.fillStyle = "rgba(18, 24, 48, 0.9)";
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    drawAvatarCircle(ctx, item.avatar, item.name, p.x + p.w / 2, p.y + 60, 36, p.color);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(`${p.idx + 1}. ${String(item.name).slice(0, 14)}`, p.x + p.w / 2, p.y + 132);
    ctx.fillStyle = p.color;
    ctx.font = "bold 26px sans-serif";
    ctx.fillText(`$${fmt(item.total)}`, p.x + p.w / 2, p.y + 178);
  }

  let y = 455;
  for (let i = 3; i < Math.min(10, list.length); i++) {
    const item = list[i];
    roundRect(ctx, 70, y, 760, 68, 16);
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.fill();
    drawAvatarCircle(ctx, item.avatar, item.name, 112, y + 34, 24, "#e6c665");
    ctx.textAlign = "left";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(`#${i + 1} ${String(item.name).slice(0, 26)}`, 154, y + 42);
    ctx.textAlign = "right";
    ctx.fillStyle = "#f9e79f";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(`$${fmt(item.total)}`, 805, y + 42);
    ctx.textAlign = "center";
    y += 80;
  }

  const out = path.join(DATA_DIR, `top_${Date.now()}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}

async function replySafeImg(message, body, filePath) {
  try {
    await message.reply({ body, attachment: fs.createReadStream(filePath) });
  } catch {
    await message.reply(body);
  } finally {
    if (filePath && fs.existsSync(filePath)) fs.unlink(filePath, () => {});
  }
}
const handlers = {
  help: async (message, usersData, senderID) => {
    const u = await getWalletUser(usersData, senderID);
    return message.reply([
      HEADER,
      "━━━━━━━━━━━━━",
      `Bonjour ${u.name}`,
      "",
      `💰 ${s("BANQUE")}`,
      "• bank balance | deposit <n> | withdraw <n> | transfer <uid> <n>",
      "• bank interest | history | top",
      "",
      `💳 ${s("CARTE")}`,
      "• bank card create | info | lock | deposit <n> | withdraw <n>",
      "",
      `🏭 ${s("INVESTISSEMENT")}`,
      "• bank invest list | buy <code> <n> | sell <code> <n>",
      "",
      `⚡ ${s("CRYPTO")}`,
      "• bank crypto list | buy <code> <n> | sell <code> <n>",
      "",
      `🛡️ ${s("ADMIN")}`,
      "• bank status",
      "━━━━━━━━━━━━━",
      s("Sauvegarde auto active (anti-reset).")
    ].join("\n"));
  },

  balance: async (message, senderID, usersData) => {
    const db = await loadDB();
    refreshCycles(db);
    const acc = getAccount(db, senderID);
    const u = await getWalletUser(usersData, senderID);
    let polesVal = 0, tokensVal = 0;
    for (const [c, q] of Object.entries(acc.poles)) if (db.markets.poles[c]) polesVal += db.markets.poles[c].unitPrice * Number(q || 0);
    for (const [c, q] of Object.entries(acc.tokens)) if (db.markets.tokens[c]) tokensVal += db.markets.tokens[c].price * Number(q || 0);
    return message.reply([
      HEADER, "━━━━━━━━━━━━━", `${s("Titulaire")} : ${u.name}`,
      `💵 ${s("Portefeuille")} : $${fmt(u.money)}`, `🏦 ${s("Banque")} : $${fmt(acc.bank)}`, `💳 ${s("Carte")} : $${fmt(acc.cardBalance)}`,
      `🏭 ${s("Investissement")} : $${fmt(Math.round(polesVal))}`, `⚡ ${s("Crypto")} : $${fmt(Math.round(tokensVal))}`,
      `💎 ${s("Total")} : $${fmt(Math.round(u.money + acc.bank + acc.cardBalance + polesVal + tokensVal))}`
    ].join("\n"));
  },

  deposit: async (message, args, usersData, senderID) => withUserLock(senderID, async () => {
    const amount = parseInt(args[1], 10);
    if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide.")}`);
    const u = await getWalletUser(usersData, senderID);
    if (u.money < amount) return message.reply(`${HEADER}\n\n❌ ${s("Portefeuille insuffisant.")}`);
    const walletAfter = u.money - amount;
    const res = await runWithDB((db) => {
      const a = getAccount(db, senderID);
      a.bank += amount;
      a.trustScore = Math.min(850, a.trustScore + 1);
      logTx(a, "dep", s("Dépôt banque"), amount);
      return { bank: a.bank, refId: a.history[0].id };
    });
    await setWalletMoney(usersData, senderID, walletAfter);
    const img = await renderDepositCardImage({ title: "DÉPÔT BANCAIRE", holder: u.name, amount, fee: 0, walletAfter, bankAfter: res.bank, refId: res.refId, positive: true });
    return replySafeImg(message, `${HEADER}\n\n✅ ${s(`+$${fmt(amount)} déposé.`)}`, img);
  }),

  withdraw: async (message, args, usersData, senderID) => withUserLock(senderID, async () => {
    const amount = parseInt(args[1], 10);
    if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide.")}`);
    const fee = Math.floor(amount * 0.02), need = amount + fee;
    const u = await getWalletUser(usersData, senderID);
    let res;
    try {
      res = await runWithDB((db) => {
        const a = getAccount(db, senderID);
        if (a.bank < need) throw new Error("LOW");
        a.bank -= need;
        logTx(a, "wd", s("Retrait banque"), amount);
        return { bank: a.bank, refId: a.history[0].id };
      });
    } catch (e) { if (e.message === "LOW") return message.reply(`${HEADER}\n\n❌ ${s(`Requis : $${fmt(need)}.`)}`); throw e; }
    const walletAfter = u.money + amount;
    await setWalletMoney(usersData, senderID, walletAfter);
    const img = await renderDepositCardImage({ title: "RETRAIT BANCAIRE", holder: u.name, amount, fee, walletAfter, bankAfter: res.bank, refId: res.refId, positive: false });
    return replySafeImg(message, `${HEADER}\n\n✅ ${s(`-$${fmt(amount)} retiré.`)}`, img);
  }),

  transfer: async (message, args, senderID) => withUserLock(senderID, async () => {
    const target = String(args[1] || "").replace(/[^0-9]/g, ""), amount = parseInt(args[2], 10);
    if (!target || target === String(senderID) || !Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Usage : bank transfer <uid> <montant>")}`);
    try {
      await runWithDB((db) => {
        const sAcc = getAccount(db, senderID); if (sAcc.bank < amount) throw new Error("LOW");
        const rAcc = getAccount(db, target); sAcc.bank -= amount; rAcc.bank += amount;
        logTx(sAcc, "tr_out", s(`Virement -> ${target}`), amount); logTx(rAcc, "tr_in", s(`Virement <- ${senderID}`), amount);
      });
      return message.reply(`${HEADER}\n\n✅ ${s(`Virement de $${fmt(amount)} envoyé.`)}`);
    } catch (e) { if (e.message === "LOW") return message.reply(`${HEADER}\n\n❌ ${s("Solde insuffisant.")}`); throw e; }
  }),

  interest: async (message, senderID) => {
    const res = await runWithDB((db) => {
      const a = getAccount(db, senderID); const now = Date.now(), h = (now - (a.lastInterest || 0)) / 3600000;
      if (h < 12) return { ok: false, wait: Math.ceil(12 - h) }; if (a.bank <= 0) return { ok: false, empty: true };
      const gain = Math.min(250000, Math.floor(a.bank * 0.03)); a.bank += gain; a.lastInterest = now;
      logTx(a, "int", s("Intérêts"), gain); return { ok: true, gain, bank: a.bank };
    });
    if (!res.ok && res.empty) return message.reply(`${HEADER}\n\n❌ ${s("Banque vide.")}`);
    if (!res.ok) return message.reply(`${HEADER}\n\n⏳ ${s(`Encore ${res.wait}h.`)}`);
    return message.reply(`${HEADER}\n\n💰 ${s(`+$${fmt(res.gain)} (Solde : $${fmt(res.bank)})`)}`);
  },
    card: async (message, args, usersData, senderID) => withUserLock(senderID, async () => {
    const action = (args[1] || "info").toLowerCase(), amount = parseInt(args[2], 10);
    const u = await getWalletUser(usersData, senderID);
    if (action === "create") {
      const a = await runWithDB((db) => {
        const acc = getAccount(db, senderID);
        if (!acc.card) { acc.card = { number: genCardNumber(), expiry: genExpiry(), cvv: Math.floor(100 + Math.random() * 900), locked: false }; logTx(acc, "card", s("Création carte"), 0); }
        return acc;
      });
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: "ACTIVE" });
      return replySafeImg(message, `${HEADER}\n\n💳 ${s("Carte prête.")}`, img);
    }
    if (action === "lock") {
      const a = await runWithDB((db) => { const acc = getAccount(db, senderID); if (!acc.card) return null; acc.card.locked = !acc.card.locked; return acc; });
      if (!a) return message.reply(`${HEADER}\n\n❌ ${s("Faites : bank card create")}`);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: a.card.locked ? "VERROUILLÉE" : "DÉVERROUILLÉE" });
      return replySafeImg(message, `${HEADER}\n\n🔐 ${s(a.card.locked ? "Carte verrouillée." : "Carte déverrouillée.")}`, img);
    }
    const snap = getAccount(await loadDB(), senderID);
    if (!snap.card) return message.reply(`${HEADER}\n\n❌ ${s("Faites : bank card create")}`);
    if (snap.card.locked && (action === "deposit" || action === "withdraw")) return message.reply(`${HEADER}\n\n🔒 ${s("Carte verrouillée.")}`);
    if (action === "info") {
      const img = await renderCardImage({ holder: u.name, number: snap.card.number, expiry: snap.card.expiry, cvv: snap.card.cvv, balance: snap.cardBalance, locked: Boolean(snap.card.locked) });
      return replySafeImg(message, `${HEADER}\n\n💳 ${s(`Solde : $${fmt(snap.cardBalance)}`)}`, img);
    }
    if (action === "deposit") {
      if (!Number.isFinite(amount) || amount <= 0 || u.money < amount) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide ou fonds insuffisants.")}`);
      const a = await runWithDB((db) => { const acc = getAccount(db, senderID); acc.cardBalance += amount; logTx(acc, "card_in", s("Recharge carte"), amount); return acc; });
      await setWalletMoney(usersData, senderID, u.money - amount);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: `+ $${fmt(amount)}` });
      return replySafeImg(message, `${HEADER}\n\n✅ ${s(`Carte rechargée de $${fmt(amount)}.`)}`, img);
    }
    if (action === "withdraw") {
      if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide.")}`);
      const fee = Math.floor(amount * 0.01), need = amount + fee;
      let a;
      try { a = await runWithDB((db) => { const acc = getAccount(db, senderID); if (acc.cardBalance < need) throw new Error("LOW"); acc.cardBalance -= need; logTx(acc, "card_out", s("Retrait carte"), amount); return acc; }); }
      catch (e) { if (e.message === "LOW") return message.reply(`${HEADER}\n\n❌ ${s(`Requis : $${fmt(need)}.`)}`); throw e; }
      await setWalletMoney(usersData, senderID, u.money + amount);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: `- $${fmt(amount)}` });
      return replySafeImg(message, `${HEADER}\n\n✅ ${s(`Retrait carte de $${fmt(amount)}.`)}`, img);
    }
    return message.reply(`${HEADER}\n\n❌ ${s("Usage : bank card <create/info/lock/deposit/withdraw>")}`);
  }),
    invest: async (message, args, senderID) => {
    const action = (args[1] || "list").toLowerCase(), db = await loadDB(); refreshCycles(db);
    const acc = getAccount(db, senderID);
    if (action === "list") {
      let msg = `${HEADER}\n\n🏭 ${s("INVESTISSEMENT")}\n━━━━━━━━━━`;
      for (const [code, p] of Object.entries(db.markets.poles)) msg += `\n• ${code} (${s(p.label)}) : $${fmt(p.unitPrice)} (${p.change24h >= 0 ? "+" : ""}${p.change24h}%) | ${s("Détenu")} : ${acc.poles[code] || 0}`;
      return message.reply(msg);
    }
    const code = (args[2] || "").toUpperCase(), amount = parseFloat(args[3]), pole = db.markets.poles[code];
    if (!pole || !Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Usage : bank invest <list/buy/sell> <code> <montant>")}`);
    const qty = Number((amount / pole.unitPrice).toFixed(4));
    try {
      await runWithDB((dbNow) => {
        const a = getAccount(dbNow, senderID);
        if (action === "buy") { if (a.bank < amount) throw new Error("LOW"); a.bank = Number((a.bank - amount).toFixed(2)); a.poles[code] = Number(((a.poles[code] || 0) + qty).toFixed(4)); logTx(a, "inv_buy", s(`Invest +${code}`), amount); }
        else if (action === "sell") { const have = a.poles[code] || 0; if (have < qty) throw new Error("NO_QTY"); a.poles[code] = Number((have - qty).toFixed(4)); a.bank = Number((a.bank + amount).toFixed(2)); logTx(a, "inv_sell", s(`Invest -${code}`), amount); }
        else throw new Error("BAD");
      });
      return message.reply(`${HEADER}\n\n✅ ${s(`${action === "buy" ? "Achat" : "Vente"} ${qty} ${code} ($${fmt(amount)}).`)}`);
    } catch (e) { return message.reply(`${HEADER}\n\n❌ ${s(e.message === "LOW" ? "Solde insuffisant." : e.message === "NO_QTY" ? "Parts insuffisantes." : "Action invalide.")}`); }
  },

  crypto: async (message, args, senderID) => {
    const action = (args[1] || "list").toLowerCase(), db = await loadDB(); refreshCycles(db);
    const acc = getAccount(db, senderID);
    if (action === "list") {
      let msg = `${HEADER}\n\n⚡ ${s("CRYPTO")}\n━━━━━━━━━━`;
      for (const [code, t] of Object.entries(db.markets.tokens)) msg += `\n• ${code} (${s(t.label)}) : $${t.price} (${t.change24h >= 0 ? "+" : ""}${t.change24h}%) | ${s("Détenu")} : ${acc.tokens[code] || 0}`;
      return message.reply(msg);
    }
    const code = (args[2] || "").toUpperCase(), amount = parseFloat(args[3]), tok = db.markets.tokens[code];
    if (!tok || !Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Usage : bank crypto <list/buy/sell> <code> <montant>")}`);
    const qty = Number((amount / tok.price).toFixed(4));
    try {
      await runWithDB((dbNow) => {
        const a = getAccount(dbNow, senderID);
        if (action === "buy") { if (a.bank < amount) throw new Error("LOW"); a.bank = Number((a.bank - amount).toFixed(2)); a.tokens[code] = Number(((a.tokens[code] || 0) + qty).toFixed(4)); logTx(a, "tok_buy", s(`Crypto +${code}`), amount); }
        else if (action === "sell") { const have = a.tokens[code] || 0; if (have < qty) throw new Error("NO_QTY"); a.tokens[code] = Number((have - qty).toFixed(4)); a.bank = Number((a.bank + amount).toFixed(2)); logTx(a, "tok_sell", s(`Crypto -${code}`), amount); }
        else throw new Error("BAD");
      });
      return message.reply(`${HEADER}\n\n✅ ${s(`${action === "buy" ? "Achat" : "Vente"} ${qty} ${code} ($${fmt(amount)}).`)}`);
    } catch (e) { return message.reply(`${HEADER}\n\n❌ ${s(e.message === "LOW" ? "Solde insuffisant." : e.message === "NO_QTY" ? "Jetons insuffisants." : "Action invalide.")}`); }
  },
    history: async (message, senderID) => {
    const acc = getAccount(await loadDB(), senderID);
    if (!acc.history.length) return message.reply(`${HEADER}\n\n📭 ${s("Aucune transaction.")}`);
    let msg = `${HEADER}\n\n📋 ${s("HISTORIQUE")}\n━━━━━━━━━━`;
    acc.history.slice(0, 10).forEach((tx) => { msg += `\n• ${tx.label} : $${fmt(tx.amount)} (${tx.id})`; });
    return message.reply(msg);
  },

  top: async (message, api, usersData) => {
    const db = await loadDB();
    const rawList = Object.entries(db.users)
      .map(([id, a]) => ({ id, total: (a.bank || 0) + (a.cardBalance || 0) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
    if (!rawList.length) return message.reply(`${HEADER}\n\n📭 ${s("Aucun compte.")}`);
    const profiles = await fetchProfiles(rawList.map((x) => x.id), api, usersData);
    const list = rawList.map((x, i) => ({ ...x, ...profiles[i] }));
    const topImg = await renderTopImage(list);
    return replySafeImg(message, `${HEADER}\n\n🏆 ${s("CLASSEMENT GÉNÉRAL")}`, topImg);
  },

  status: async (message) => {
    const db = await loadDB();
    return message.reply([
      HEADER,
      `📊 ${s("Comptes")} : ${countAccounts(db)}`,
      `🔄 ${s("Boots")} : ${db.bootCount || 1}`,
      `🍃 MongoDB : OK`
    ].join("\n"));
  }
};

module.exports = {
  config: {
    name: "bank",
    aliases: ["vaultx"],
    author: "国︱PEDRI ぐ條",
    version: "4.0",
    countDown: 2,
    role: 0,
    description: { fr: "VaultX Bank v4.0", en: "VaultX Bank v4.0" },
    category: "game",
    guide: { fr: "{pn} help", en: "{pn} help" }
  },
  onStart: async function ({ message, args, event, usersData, api }) {
    const { senderID } = event;
    const cmd = (args[0] || "help").toLowerCase();
    switch (cmd) {
      case "help": return handlers.help(message, usersData, senderID);
      case "balance": case "bal": return handlers.balance(message, senderID, usersData);
      case "deposit": case "dep": return handlers.deposit(message, args, usersData, senderID);
      case "withdraw": case "wd": return handlers.withdraw(message, args, usersData, senderID);
      case "transfer": return handlers.transfer(message, args, senderID);
      case "interest": return handlers.interest(message, senderID);
      case "card": return handlers.card(message, args, usersData, senderID);
      case "invest": return handlers.invest(message, args, senderID);
      case "crypto": return handlers.crypto(message, args, senderID);
      case "history": return handlers.history(message, senderID);
      case "top": case "leaderboard": return handlers.top(message, api, usersData);
      case "status": return handlers.status(message);
      default: return message.reply(`${HEADER}\n\n❌ ${s("Faites bank help")}`);
    }
  }
};
