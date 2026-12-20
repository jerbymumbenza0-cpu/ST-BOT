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

const DAILY_REWARD = 1e6; // 1M
const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const ECONOMY_SUFFIX_LIST = [
  "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No",               // 1 - 10
  "Dc", "UDc", "DDc", "TDc", "QaDc", "QiDc", "SxDc", "SpDc", "OcDc", "NoDc", // 11 - 20
  "Vg", "UVg", "DVg", "TVg", "QaVg", "QiVg", "SxVg", "SpVg", "OcVg", "NoVg", // 21 - 30
  "Tg", "UTg", "DTg", "TTg", "QaTg", "QiTg", "SxTg", "SpTg", "OcTg", "NoTg"  // 31 - 40
];

const ECONOMY_SUFFIX_ALIASES = {
  sa: "sx"
};

const ECONOMY_SUFFIX_MAP = (() => {
  const map = {};
  ECONOMY_SUFFIX_LIST.forEach((symbol, idx) => {
    map[symbol.toLowerCase()] = Math.pow(10, (idx + 1) * 3);
  });
  for (const [alias, target] of Object.entries(ECONOMY_SUFFIX_ALIASES)) {
    if (map[target]) map[alias] = map[target];
  }
  return map;
})();

const CANONICAL_ECONOMY_UNITS = ECONOMY_SUFFIX_LIST
  .map((symbol, idx) => ({
    value: Math.pow(10, (idx + 1) * 3),
    symbol
  }))
  .reverse();

function parseBankAmount(raw) {
  if (typeof global.parseAmount === "function") {
    const parsedGlobal = global.parseAmount(raw);
    if (Number.isFinite(parsedGlobal)) return parsedGlobal;
  }
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const cleaned = String(raw || "").trim().replace(/\s+/g, "").replace(",", ".");
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,6})$/);
  if (!match) return NaN;
  const value = Number(match[1]);
  const suffix = match[2].toLowerCase();
  if (!Number.isFinite(value)) return NaN;
  if (!suffix) return value;
  const mult = ECONOMY_SUFFIX_MAP[suffix];
  return mult ? value * mult : NaN;
}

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
  try {
    return await next;
  } finally {
    if (userLocks.get(key) === next) userLocks.delete(key);
  }
}
function getInitialMarkets() {
  return {
    poles: {
      GOM:  { code: "GOM",  label: "Gombe FinTech",    unitPrice: 140, change24h: 2.4 },
      CGO:  { code: "CGO",  label: "Congo Grid",       unitPrice: 260, change24h: 1.1 },
      KIV:  { code: "KIV",  label: "Kivu Agro",        unitPrice: 95,  change24h: -0.6 },
      AERO: { code: "AERO", label: "Orbital Freight",  unitPrice: 410, change24h: 4.2 },
      MINE: { code: "MINE", label: "Katanga Minerals", unitPrice: 320, change24h: 3.1 },
      PORT: { code: "PORT", label: "Matadi Logistics", unitPrice: 185, change24h: 1.6 },
      SOLR: { code: "SOLR", label: "Inga Solar",       unitPrice: 215, change24h: 2.9 },
      TELC: { code: "TELC", label: "KinNet Telecom",   unitPrice: 125, change24h: -1.2 },
      IMMO: { code: "IMMO", label: "Fleuve Immo",      unitPrice: 540, change24h: 0.8 },
      BANK: { code: "BANK", label: "VaultX Holding",   unitPrice: 680, change24h: 5.0 }
    },
    tokens: {
      VLT:  { code: "VLT",  label: "VaultCore",  price: 18.4,  change24h: 5.8 },
      NBO:  { code: "NBO",  label: "NebulaNode", price: 74.0,  change24h: -2.1 },
      KRY:  { code: "KRY",  label: "KryosChain", price: 3.15,  change24h: 9.4 },
      SOLX: { code: "SOLX", label: "HeliosMint", price: 122.0, change24h: 1.7 },
      BTCX: { code: "BTCX", label: "BitCore",    price: 945.0, change24h: 3.6 },
      ETHX: { code: "ETHX", label: "EtherFlow",  price: 310.0, change24h: 2.2 },
      DOGX: { code: "DOGX", label: "CyberDoge",  price: 0.45,  change24h: 12.5 },
      USDT: { code: "USDT", label: "VaultUSD",   price: 1.0,   change24h: 0.0 },
      AVAX: { code: "AVAX", label: "AvalonX",    price: 42.8,  change24h: -1.5 },
      QNTX: { code: "QNTX", label: "QuantumAI",  price: 265.0, change24h: 6.3 }
    }
  };
}

function syncMarkets(db) {
  const defaults = getInitialMarkets();
  db.markets = db.markets || { poles: {}, tokens: {} };
  for (const [k, v] of Object.entries(defaults.poles)) {
    if (!db.markets.poles[k]) db.markets.poles[k] = v;
  }
  for (const [k, v] of Object.entries(defaults.tokens)) {
    if (!db.markets.tokens[k]) db.markets.tokens[k] = v;
  }
}

function validateDB(p) {
  return Boolean(
    p &&
    typeof p === "object" &&
    p.users &&
    typeof p.users === "object" &&
    p.markets?.poles &&
    p.markets?.tokens
  );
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
    syncMarkets(doc.data);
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
  syncMarkets(db);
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
      bank: 0,
      cardBalance: 0,
      card: null,
      vip: true,
      poles: {},
      tokens: {},
      lastInterest: 0,
      lastDaily: 0,
      trustScore: 650,
      history: [],
      createdAt: new Date().toLocaleDateString("fr-FR")
    };
  }
  const acc = db.users[key];
  acc.bank = Number.isFinite(Number(acc.bank)) ? Number(acc.bank) : 0;
  acc.cardBalance = Number.isFinite(Number(acc.cardBalance)) ? Number(acc.cardBalance) : 0;
  acc.lastDaily = Number.isFinite(Number(acc.lastDaily)) ? Number(acc.lastDaily) : 0;
  if (acc.card && typeof acc.card !== "object") acc.card = null;
  if (acc.card && !acc.card.tier) {
    acc.card.tier = "VIP";
    acc.vip = true;
  }
  acc.poles = acc.poles || {};
  acc.tokens = acc.tokens || {};
  acc.history = Array.isArray(acc.history) ? acc.history : [];
  return acc;
}

function resolveCardTier(acc) {
  if (acc?.card?.locked) return "LOCKED";
  return acc?.card?.tier || "VIP";
}

function logTx(acc, kind, label, amount) {
  acc.history.unshift({
    id: "VX-" + Math.random().toString(36).substring(2, 8).toUpperCase(),
    kind,
    label,
    amount,
    at: new Date().toLocaleString("fr-FR")
  });
  if (acc.history.length > 50) acc.history.pop();
}

function fmt(val) {
  if (typeof global.formatMoney === "function") {
    return global.formatMoney(val);
  }
  const n = Number(val);
  if (!Number.isFinite(n)) return "0";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);

  const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
    ? global.ECONOMY_UNITS.map((u) => ({ value: u.value, symbol: u.symbol || u.suffix }))
    : CANONICAL_ECONOMY_UNITS;

  for (const unit of units) {
    if (abs >= unit.value) {
      return `${sign}${(abs / unit.value).toFixed(2).replace(/\.?0+$/, "")}${unit.symbol}`;
    }
  }
  return `${sign}${Math.round(abs).toLocaleString("fr-FR")}`;
}

function genCardNumber() {
  const g = () => Math.floor(1000 + Math.random() * 9000);
  return `4532 ${g()} ${g()} ${g()}`;
}

function genExpiry() {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String((d.getFullYear() + 5) % 100).padStart(2, "0")}`;
}

async function getWalletUser(usersData, senderID) {
  if (!usersData?.get) return { name: String(senderID), money: 0 };
  const raw = (await usersData.get(senderID).catch(() => null)) || {};
  const money = Number(raw?.money ?? raw?.data?.money ?? 0);
  return {
    name: raw?.name || raw?.userName || raw?.data?.name || String(senderID),
    money: Number.isFinite(money) ? Math.max(0, money) : 0
  };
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
const CARD_THEMES = {
  VIP:    { bg: ["#0a0612", "#241236", "#12081c"], border: "#e8b4bc", glow: "rgba(232, 180, 188, 0.25)", badge: "VIP • PREMIUM" },
  LOCKED: { bg: ["#14060b", "#330b16", "#0d0609"], border: "#ef4444", glow: "rgba(239, 68, 68, 0.24)",   badge: "VERROUILLÉE" }
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawEnhancedGalaxyBg(ctx, w, h, locked = false) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (locked) {
    grad.addColorStop(0, "#14060b");
    grad.addColorStop(0.55, "#330b16");
    grad.addColorStop(1, "#0d0609");
  } else {
    grad.addColorStop(0, "#050816");
    grad.addColorStop(0.5, "#1b1038");
    grad.addColorStop(1, "#071226");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.72, h * 0.28, 20, w * 0.72, h * 0.28, w * 0.48);
  glow.addColorStop(0, locked ? "rgba(239, 68, 68, 0.22)" : "rgba(168, 85, 247, 0.24)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 65; i++) {
    const sx = (i * 197 + 31) % w;
    const sy = (i * 131 + 17) % h;
    const sr = (i % 3 === 0) ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChip(ctx, x, y, w, h, accent = "#f9e79f") {
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, accent);
  g.addColorStop(0.5, "#fff7d6");
  g.addColorStop(1, "#b48a2a");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + w * 0.33, y);
  ctx.lineTo(x + w * 0.33, y + h);
  ctx.moveTo(x + w * 0.66, y);
  ctx.lineTo(x + w * 0.66, y + h);
  ctx.moveTo(x, y + h * 0.5);
  ctx.lineTo(x + w, y + h * 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawContactless(ctx, x, y, color = "#f9e79f") {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const r = 10 + i * 9;
    ctx.beginPath();
    ctx.arc(x, y, r, -0.7, 0.7);
    ctx.stroke();
  }
  ctx.restore();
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
  const W = 1080, H = 660;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const accent = positive ? "#34d399" : "#fbbf24";
  const accentSoft = positive ? "rgba(52, 211, 153, 0.24)" : "rgba(251, 191, 36, 0.24)";
  const nebulaA = positive ? "rgba(56, 189, 248, 0.34)" : "rgba(244, 63, 94, 0.30)";
  const nebulaB = positive ? "rgba(139, 92, 246, 0.34)" : "rgba(168, 85, 247, 0.28)";
  const nebulaC = positive ? "rgba(16, 185, 129, 0.26)" : "rgba(245, 158, 11, 0.25)";

  const sky = ctx.createLinearGradient(0, 0, W, H);
  sky.addColorStop(0, "#030511");
  sky.addColorStop(0.5, "#0d0b24");
  sky.addColorStop(1, "#040814");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const drawNebula = (cx, cy, r, color) => {
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(0.55, "rgba(15, 23, 42, 0.08)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawNebula(220, 140, 340, nebulaA);
  drawNebula(860, 190, 370, nebulaB);
  drawNebula(560, 560, 400, nebulaC);

  ctx.save();
  ctx.translate(W * 0.78, H * 0.24);
  ctx.rotate(-0.32);
  ctx.strokeStyle = "rgba(226, 232, 240, 0.11)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 270, 74, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = accentSoft;
  ctx.beginPath();
  ctx.ellipse(0, 0, 215, 52, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (let i = 0; i < 140; i++) {
    const x = (i * 251 + 43) % W;
    const y = (i * 173 + 29) % H;
    const r = (i % 7 === 0) ? 2.2 : (i % 3 === 0 ? 1.4 : 0.8);
    ctx.fillStyle = i % 5 === 0 ? "rgba(248, 250, 252, 0.85)" : "rgba(186, 230, 253, 0.45)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const drawSparkle = (x, y, size, color) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y + size);
    ctx.stroke();
    ctx.restore();
  };
  drawSparkle(115, 92, 11, "#e2e8f0");
  drawSparkle(965, 110, 13, accent);
  drawSparkle(925, 565, 10, "#c4b5fd");

  const cardX = 52, cardY = 44, cardW = W - 104, cardH = H - 88;
  ctx.save();
  ctx.shadowColor = accentSoft;
  ctx.shadowBlur = 32;
  roundRect(ctx, cardX, cardY, cardW, cardH, 32);
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardGrad.addColorStop(0, "rgba(12, 17, 38, 0.86)");
  cardGrad.addColorStop(0.55, "rgba(24, 16, 48, 0.82)");
  cardGrad.addColorStop(1, "rgba(8, 15, 29, 0.90)");
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.restore();

  roundRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  roundRect(ctx, cardX + 34, cardY + 30, 260, 38, 12);
  ctx.fillStyle = accentSoft;
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(positive ? "✦ VAULTX • DÉPÔT" : "✦ VAULTX • RETRAIT", cardX + 52, cardY + 55);

  ctx.textAlign = "right";
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "bold 20px monospace";
  ctx.fillText("GALAXY LEDGER", cardX + cardW - 36, cardY + 55);
  ctx.textAlign = "left";

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 46px sans-serif";
  ctx.fillText(`${title}  ${positive ? "+" : "-"}$${fmt(amount)}`, cardX + 36, cardY + 126);

  const rows = [
    ["Titulaire", String(holder || "MEMBRE").slice(0, 28)],
    ["Frais", `$${fmt(fee)}`],
    ["Portefeuille", `$${fmt(walletAfter)}`],
    ["Banque", `$${fmt(bankAfter)}`]
  ];

  rows.forEach(([label, val], i) => {
    const y = cardY + 172 + i * 74;
    roundRect(ctx, cardX + 36, y, cardW - 72, 60, 14);
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 23px sans-serif";
    ctx.fillText(label, cardX + 60, y + 38);

    ctx.textAlign = "right";
    ctx.fillStyle = i >= 2 ? accent : "#f8fafc";
    ctx.font = "bold 24px monospace";
    ctx.fillText(val, cardX + cardW - 60, y + 38);
  });

  ctx.textAlign = "left";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "20px monospace";
  ctx.fillText(`REF • ${refId}`, cardX + 38, cardY + cardH - 28);

  ctx.textAlign = "right";
  ctx.fillStyle = accent;
  ctx.font = "bold 20px sans-serif";
  ctx.fillText(positive ? "CRÉDITÉ" : "DÉBITÉ", cardX + cardW - 38, cardY + cardH - 28);

  const out = path.join(DATA_DIR, `dep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}

async function renderCardImage({ holder, number, expiry, cvv, balance, locked, tier = "VIP", tag }) {
  const W = 1024, H = 620;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const theme = locked ? CARD_THEMES.LOCKED : (CARD_THEMES[tier] || CARD_THEMES.VIP);
  drawEnhancedGalaxyBg(ctx, W, H, locked);

  const cardX = 62, cardY = 54, cardW = W - 124, cardH = H - 108;
  roundRect(ctx, cardX, cardY, cardW, cardH, 34);
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardGrad.addColorStop(0, theme.bg[0]);
  cardGrad.addColorStop(0.55, theme.bg[1]);
  cardGrad.addColorStop(1, theme.bg[2]);
  ctx.fillStyle = cardGrad;
  ctx.fill();

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  roundRect(ctx, cardX + 36, cardY + 34, 320, 44, 12);
  ctx.fillStyle = locked ? "rgba(239, 68, 68, 0.18)" : "rgba(232, 180, 188, 0.14)";
  ctx.fill();
  ctx.fillStyle = theme.border;
  ctx.font = "bold 22px sans-serif";
  ctx.fillText(`VAULTX • ${tag || theme.badge}`, cardX + 52, cardY + 63);

  ctx.textAlign = "right";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText("VAULTX BANK", cardX + cardW - 38, cardY + 64);
  ctx.textAlign = "left";

  drawChip(ctx, cardX + 42, cardY + 116, 86, 64, locked ? "#fca5a5" : "#f9e79f");
  drawContactless(ctx, cardX + 158, cardY + 148, theme.border);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 46px monospace";
  ctx.fillText(number || "4532 •••• •••• ••••", cardX + 42, cardY + 278);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 17px sans-serif";
  ctx.fillText("TITULAIRE", cardX + 42, cardY + 352);
  ctx.fillText("EXPIRATION", cardX + 440, cardY + 352);
  ctx.fillText("CVV", cardX + 610, cardY + 352);
  ctx.fillText("SOLDE DISPONIBLE", cardX + 42, cardY + 432);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 26px sans-serif";
  ctx.fillText(String(holder || "MEMBRE").slice(0, 22).toUpperCase(), cardX + 42, cardY + 384);

  ctx.font = "bold 26px monospace";
  ctx.fillText(expiry || "--/--", cardX + 440, cardY + 384);
  ctx.fillText(locked ? "***" : String(cvv ?? "---"), cardX + 610, cardY + 384);

  ctx.fillStyle = locked ? "#f87171" : "#4ade80";
  ctx.font = "bold 36px sans-serif";
  ctx.fillText(`$${fmt(balance)}`, cardX + 42, cardY + 474);

  const out = path.join(DATA_DIR, `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}

async function renderTopImage(list) {
  const W = 900, H = 1080;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  drawEnhancedGalaxyBg(ctx, W, H, false);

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

  const out = path.join(DATA_DIR, `top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.png`);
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
function parseTradeAmount(raw, maxAvailable) {
  const str = String(raw || "").trim().toLowerCase();
  if (!str) return NaN;
  if (["all", "max", "tout"].includes(str)) return Math.floor(maxAvailable * 100) / 100;
  if (str.endsWith("%")) {
    const pct = parseFloat(str.slice(0, -1));
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return NaN;
    return Math.floor((maxAvailable * (pct / 100)) * 100) / 100;
  }
  const parsed = parseBankAmount(str);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : NaN;
}

async function handleMarketTrade({ message, args, senderID, marketKey, title, priceField, logPrefix }) {
  const db = await loadDB();
  refreshCycles(db);
  const market = db.markets[marketKey];
  const acc = getAccount(db, senderID);

  const raw1 = (args[1] || "list").toLowerCase();
  if (raw1 === "list" || raw1 === "l") {
    let msg = `${HEADER}\n\n${title}\n━━━━━━━━━━`;
    for (const [code, item] of Object.entries(market)) {
      const sign = item.change24h >= 0 ? "📈 +" : "📉 ";
      const owned = (marketKey === "poles" ? acc.poles[code] : acc.tokens[code]) || 0;
      const ownedTxt = owned > 0 ? ` | ${s("Toi")} : ${owned}` : "";
      msg += `\n• ${code} — ${item.label} : $${fmt(item[priceField])} (${sign}${item.change24h}%)${ownedTxt}`;
    }
    const cmdName = marketKey === "poles" ? "invest" : "crypto";
    msg += `\n\n💡 ${s("Achat rapide")} : bank ${cmdName} <CODE> <montant|50%|all>`;
    msg += `\n💡 ${s("Vendre")} : bank ${cmdName} sell <CODE> <montant|all>`;
    return message.reply(msg);
  }

  let action, code, rawAmount;
  if (["buy", "achat", "a", "sell", "vente", "v"].includes(raw1)) {
    action = ["sell", "vente", "v"].includes(raw1) ? "sell" : "buy";
    code = (args[2] || "").toUpperCase();
    rawAmount = args[3];
  } else if (market[raw1.toUpperCase()]) {
    action = "buy";
    code = raw1.toUpperCase();
    rawAmount = args[2];
  } else {
    return message.reply(`${HEADER}\n\n❌ ${s("Code inconnu. Fais list pour voir les codes.")}`);
  }

  const asset = market[code];
  if (!asset) return message.reply(`${HEADER}\n\n❌ ${s(`Actif ${code} introuvable.`)}`);

  try {
    const result = await runWithDB((dbNow) => {
      const a = getAccount(dbNow, senderID);
      const unitPrice = dbNow.markets[marketKey][code][priceField];
      const bag = marketKey === "poles" ? a.poles : a.tokens;

      if (action === "buy") {
        const amount = parseTradeAmount(rawAmount, a.bank);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("BAD_AMOUNT");
        if (a.bank < amount) throw new Error("LOW");
        const qty = Number((amount / unitPrice).toFixed(4));
        a.bank = Number((a.bank - amount).toFixed(2));
        bag[code] = Number(((bag[code] || 0) + qty).toFixed(4));
        logTx(a, `${logPrefix}_buy`, s(`${code} +${qty}`), amount);
        return { qty, amount, bank: a.bank };
      } else {
        const haveQty = bag[code] || 0;
        const maxVal = haveQty * unitPrice;
        const amount = parseTradeAmount(rawAmount, maxVal);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("BAD_AMOUNT");
        const qty = Number((amount / unitPrice).toFixed(4));
        if (haveQty + 0.0001 < qty) throw new Error("NO_QTY");
        const finalQty = Math.min(haveQty, qty);
        const finalVal = Number((finalQty * unitPrice).toFixed(2));
        bag[code] = Number((haveQty - finalQty).toFixed(4));
        if (bag[code] <= 0) delete bag[code];
        a.bank = Number((a.bank + finalVal).toFixed(2));
        logTx(a, `${logPrefix}_sell`, s(`${code} -${finalQty}`), finalVal);
        return { qty: finalQty, amount: finalVal, bank: a.bank };
      }
    });

    const verb = action === "buy" ? "Acheté" : "Vendu";
    return message.reply(
      `${HEADER}\n\n✅ ${s(`${verb} : ${result.qty} ${code} ($${fmt(result.amount)})`)}\n🏦 ${s(`Banque : $${fmt(result.bank)}`)}`
    );
  } catch (e) {
    const errs = {
      BAD_AMOUNT: "Montant invalide (ex: 500, 5Qa, 50% ou all).",
      LOW: "Solde banque insuffisant.",
      NO_QTY: "Quantité détenue insuffisante."
    };
    return message.reply(`${HEADER}\n\n❌ ${s(errs[e.message] || "Erreur transaction.")}`);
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
      "• bank balance | daily | deposit <n> | withdraw <n> | transfer <uid> <n>",
      "• bank interest | history | top",
      "",
      `💳 ${s("CARTE VIP")}`,
      "• bank card create | info | lock | deposit <n> | withdraw <n>",
      "",
      `🏭 ${s("INVESTISSEMENT")}`,
      "• bank invest list | <CODE> <n|50%|all> | sell <CODE> <n|all>",
      "",
      `⚡ ${s("CRYPTO")}`,
      "• bank crypto list | <CODE> <n|50%|all> | sell <CODE> <n|all>",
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
      `💵 ${s("Portefeuille")} : $${fmt(u.money)}`, `🏦 ${s("Banque")} : $${fmt(acc.bank)}`, `💳 ${s("Carte VIP")} : $${fmt(acc.cardBalance)}`,
      `🏭 ${s("Investissement")} : $${fmt(Math.round(polesVal))}`, `⚡ ${s("Crypto")} : $${fmt(Math.round(tokensVal))}`,
      `💎 ${s("Total")} : $${fmt(Math.round(u.money + acc.bank + acc.cardBalance + polesVal + tokensVal))}`
    ].join("\n"));
  },

  daily: async (message, senderID) => withUserLock(senderID, async () => {
    const res = await runWithDB((db) => {
      const a = getAccount(db, senderID);
      const now = Date.now();
      const diff = now - (a.lastDaily || 0);
      if (diff < DAILY_COOLDOWN_MS) {
        const remainingMs = DAILY_COOLDOWN_MS - diff;
        const hours = Math.floor(remainingMs / 3600000);
        const mins = Math.ceil((remainingMs % 3600000) / 60000);
        return { ok: false, hours, mins };
      }
      a.bank += DAILY_REWARD;
      a.lastDaily = now;
      logTx(a, "daily", s("Bonus Daily"), DAILY_REWARD);
      return { ok: true, bank: a.bank };
    });
    if (!res.ok) return message.reply(`${HEADER}\n\n⏳ ${s(`Daily déjà récupéré. Reviens dans ${res.hours}h ${res.mins}min.`)}`);
    return message.reply(`${HEADER}\n\n🎁 ${s(`Daily récupéré : +$${fmt(DAILY_REWARD)}`)}\n🏦 ${s(`Solde Banque : $${fmt(res.bank)}`)}`);
  }),

  deposit: async (message, args, usersData, senderID) => withUserLock(senderID, async () => {
    const amount = Math.floor(parseBankAmount(args[1]));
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
    const amount = Math.floor(parseBankAmount(args[1]));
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
    const target = String(args[1] || "").replace(/[^0-9]/g, ""), amount = Math.floor(parseBankAmount(args[2]));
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
    const action = (args[1] || "info").toLowerCase(), amount = Math.floor(parseBankAmount(args[2]));
    const u = await getWalletUser(usersData, senderID);
    if (action === "create") {
      const a = await runWithDB((db) => {
        const acc = getAccount(db, senderID);
        if (!acc.card) {
          acc.card = { number: genCardNumber(), expiry: genExpiry(), cvv: Math.floor(100 + Math.random() * 900), locked: false, tier: "VIP" };
          acc.vip = true;
          logTx(acc, "card", s("Création carte VIP"), 0);
        } else if (!acc.card.tier) {
          acc.card.tier = "VIP";
          acc.vip = true;
        }
        return { ...acc, card: { ...acc.card } };
      });
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tier: resolveCardTier(a), tag: a.card.locked ? "VERROUILLÉE" : "VIP • PREMIUM" });
      return replySafeImg(message, `${HEADER}\n\n👑 ${s("Carte VIP prête.")}`, img);
    }
    if (action === "lock") {
      const a = await runWithDB((db) => { const acc = getAccount(db, senderID); if (!acc.card) return null; acc.card.locked = !acc.card.locked; return { ...acc, card: { ...acc.card } }; });
      if (!a) return message.reply(`${HEADER}\n\n❌ ${s("Faites : bank card create")}`);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tier: resolveCardTier(a), tag: a.card.locked ? "VERROUILLÉE" : "DÉVERROUILLÉE" });
      return replySafeImg(message, `${HEADER}\n\n🔐 ${s(a.card.locked ? "Carte verrouillée." : "Carte déverrouillée.")}`, img);
    }
    const snap = getAccount(await loadDB(), senderID);
    if (!snap.card) return message.reply(`${HEADER}\n\n❌ ${s("Faites : bank card create")}`);
    if (snap.card.locked && (action === "deposit" || action === "withdraw")) return message.reply(`${HEADER}\n\n🔒 ${s("Carte verrouillée.")}`);
    if (action === "info") {
      const img = await renderCardImage({ holder: u.name, number: snap.card.number, expiry: snap.card.expiry, cvv: snap.card.cvv, balance: snap.cardBalance, locked: Boolean(snap.card.locked), tier: resolveCardTier(snap) });
      return replySafeImg(message, `${HEADER}\n\n💳 ${s(`Solde : $${fmt(snap.cardBalance)}`)}`, img);
    }
    if (action === "deposit") {
      if (!Number.isFinite(amount) || amount <= 0 || u.money < amount) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide ou fonds insuffisants.")}`);
      const a = await runWithDB((db) => { const acc = getAccount(db, senderID); acc.cardBalance += amount; logTx(acc, "card_in", s("Recharge carte"), amount); return { ...acc, card: { ...acc.card } }; });
      await setWalletMoney(usersData, senderID, u.money - amount);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tier: resolveCardTier(a), tag: `+ $${fmt(amount)}` });
      return replySafeImg(message, `${HEADER}\n\n✅ ${s(`Carte rechargée de $${fmt(amount)}.`)}`, img);
    }
    if (action === "withdraw") {
      if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide.")}`);
      const fee = Math.floor(amount * 0.01), need = amount + fee;
      let a;
      try { a = await runWithDB((db) => { const acc = getAccount(db, senderID); if (acc.cardBalance < need) throw new Error("LOW"); acc.cardBalance -= need; logTx(acc, "card_out", s("Retrait carte"), amount); return { ...acc, card: { ...acc.card } }; }); }
      catch (e) { if (e.message === "LOW") return message.reply(`${HEADER}\n\n❌ ${s(`Requis : $${fmt(need)}.`)}`); throw e; }
      await setWalletMoney(usersData, senderID, u.money + amount);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tier: resolveCardTier(a), tag: `- $${fmt(amount)}` });
      return replySafeImg(message, `${HEADER}\n\n✅ ${s(`Retrait carte de $${fmt(amount)}.`)}`, img);
    }
    return message.reply(`${HEADER}\n\n❌ ${s("Usage : bank card <create/info/lock/deposit/withdraw>")}`);
  }),
  invest: (message, args, senderID) => handleMarketTrade({
    message, args, senderID,
    marketKey: "poles",
    title: `🏭 ${s("MARCHÉ INVESTISSEMENT")}`,
    priceField: "unitPrice",
    logPrefix: "inv"
  }),

  crypto: (message, args, senderID) => handleMarketTrade({
    message, args, senderID,
    marketKey: "tokens",
    title: `⚡ ${s("MARCHÉ CRYPTO")}`,
    priceField: "price",
    logPrefix: "tok"
  }),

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
      case "daily": case "dailly": return handlers.daily(message, senderID);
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
