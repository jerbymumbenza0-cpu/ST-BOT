const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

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
const ASSETS_DIR = path.join(DATA_DIR, "assets");
const SNAP_DIR = path.join(DATA_DIR, "snapshots");
const DB_FILE = path.join(DATA_DIR, "vaultx_bank_db.json");
const BAK_FILE = path.join(DATA_DIR, "vaultx_bank_db.bak.json");
const TMP_FILE = path.join(DATA_DIR, "vaultx_bank_db.tmp.json");

const ASSET_FILES = {
  banner: path.join(ASSETS_DIR, "banner.png"),
  card: path.join(ASSETS_DIR, "card.png"),
  receipt: path.join(ASSETS_DIR, "receipt.png"),
  cardTopup: path.join(ASSETS_DIR, "card_topup.png")
};

fs.mkdirSync(ASSETS_DIR, { recursive: true });
fs.mkdirSync(SNAP_DIR, { recursive: true });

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

function tryReadJson(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8").trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validateDB(parsed) ? parsed : null;
  } catch { return null; }
}

function getLatestSnapshot() {
  try {
    const files = fs.readdirSync(SNAP_DIR).filter((f) => f.startsWith("db_") && f.endsWith(".json")).sort().reverse();
    for (const f of files) {
      const db = tryReadJson(path.join(SNAP_DIR, f));
      if (db) return db;
    }
  } catch {}
  return null;
}

function writeAtomic(targetPath, payload) {
  fs.writeFileSync(TMP_FILE, payload, "utf8");
  fs.renameSync(TMP_FILE, targetPath);
}

function saveDB(db, { snapshot = false } = {}) {
  db.schemaVersion = 4;
  const payload = JSON.stringify(db, null, 2);
  if (fs.existsSync(DB_FILE) && validateDB(tryReadJson(DB_FILE))) {
    try { fs.copyFileSync(DB_FILE, BAK_FILE); } catch {}
  }
  writeAtomic(DB_FILE, payload);
  try { fs.copyFileSync(DB_FILE, BAK_FILE); } catch {}
  const now = Date.now();
  if (snapshot || !db.lastSnapshot || now - db.lastSnapshot > 15 * 60 * 1000) {
    db.lastSnapshot = now;
    try {
      const snapName = `db_${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      fs.writeFileSync(path.join(SNAP_DIR, snapName), payload, "utf8");
      const files = fs.readdirSync(SNAP_DIR).filter((f) => f.startsWith("db_") && f.endsWith(".json")).sort();
      while (files.length > 12) fs.unlink(path.join(SNAP_DIR, files.shift()), () => {});
    } catch {}
  }
}

function readFreshDB() {
  const main = tryReadJson(DB_FILE);
  if (main) return main;
  const bak = tryReadJson(BAK_FILE);
  if (bak) { saveDB(bak, { snapshot: true }); return bak; }
  const snap = getLatestSnapshot();
  if (snap) { saveDB(snap, { snapshot: true }); return snap; }
  const fresh = { schemaVersion: 4, users: {}, markets: getInitialMarkets(), lastMarketCycle: Date.now(), lastSnapshot: 0, bootCount: 1 };
  saveDB(fresh, { snapshot: true });
  return fresh;
}

let ioQueue = Promise.resolve();
function runWithDB(mutator, { snapshot = false } = {}) {
  const job = ioQueue.then(async () => {
    const db = readFreshDB();
    refreshCycles(db);
    const out = await mutator(db);
    saveDB(db, { snapshot });
    return out;
  });
  ioQueue = job.catch(() => {});
  return job;
}

(() => { const db = readFreshDB(); db.bootCount = (db.bootCount || 0) + 1; saveDB(db); })();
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
    db.users[key] = { bank: 0, cardBalance: 0, card: null, poles: {}, tokens: {}, lastInterest: 0, trustScore: 650, history: [], createdAt: new Date().toLocaleDateString("fr-FR") };
  }
  const acc = db.users[key];
  acc.poles = acc.poles || {};
  acc.tokens = acc.tokens || {};
  acc.history = Array.isArray(acc.history) ? acc.history : [];
  return acc;
}

function logTx(acc, kind, label, amount) {
  acc.history.unshift({ id: "VX-" + Math.random().toString(36).substring(2, 8).toUpperCase(), kind, label, amount, at: new Date().toLocaleString("fr-FR") });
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
  if (!usersData?.get) return { name: "Membre", money: 0 };
  const raw = (await usersData.get(senderID).catch(() => null)) || {};
  const money = Number(raw?.money ?? raw?.data?.money ?? 0);
  return { name: raw?.name || raw?.userName || raw?.data?.name || "Membre", money: Number.isFinite(money) ? Math.max(0, money) : 0 };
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

async function safeLoadAsset(assetPath) {
  try { if (assetPath && fs.existsSync(assetPath)) return await loadImage(assetPath); } catch {}
  return null;
}

async function renderBannerImage() {
  if (await safeLoadAsset(ASSET_FILES.banner)) return ASSET_FILES.banner;
  const canvas = createCanvas(1024, 340);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0b101b"; ctx.fillRect(0, 0, 1024, 340);
  ctx.fillStyle = "#e6c665"; ctx.font = "bold 54px sans-serif"; ctx.fillText("VAULTX BANK", 64, 165);
  ctx.fillStyle = "#cbd5e1"; ctx.font = "600 22px sans-serif"; ctx.fillText("PRIVATE BANKING • ANTI-RESET", 64, 215);
  const out = path.join(DATA_DIR, `banner_${Date.now()}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}

async function renderCardImage({ holder, number, expiry, cvv, balance, locked, tag, tagColor = "#16a34a", topup = false }) {
  const canvas = createCanvas(960, 580);
  const ctx = canvas.getContext("2d");
  const bgAsset = await safeLoadAsset(topup ? ASSET_FILES.cardTopup : ASSET_FILES.card);
  if (bgAsset) {
    ctx.drawImage(bgAsset, 0, 0, 960, 580);
    ctx.fillStyle = "rgba(9, 12, 18, 0.72)"; roundRect(ctx, 42, 42, 876, 496, 26); ctx.fill();
  } else {
    ctx.fillStyle = "#0b101b"; ctx.fillRect(0, 0, 960, 580);
  }
  roundRect(ctx, 80, 72, 800, 436, 32);
  ctx.fillStyle = locked ? "rgba(45, 23, 28, 0.92)" : "rgba(18, 24, 38, 0.92)"; ctx.fill();
  ctx.strokeStyle = locked ? "#f87171" : "#e6c665"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = locked ? "#f87171" : "#e6c665"; ctx.font = "bold 34px sans-serif"; ctx.fillText("VAULTX BANK", 128, 140);
  ctx.textAlign = "right"; ctx.fillStyle = "#94a3b8"; ctx.font = "600 14px sans-serif"; ctx.fillText("SOLDE CARTE", 832, 128);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 34px sans-serif"; ctx.fillText(`$${fmt(balance)}`, 832, 166);
  ctx.textAlign = "left"; ctx.fillStyle = "#f8fafc"; ctx.font = "bold 40px monospace"; ctx.fillText(number, 128, 358);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 22px sans-serif";
  ctx.fillText(String(holder).toUpperCase().slice(0, 22), 128, 458); ctx.fillText(expiry, 500, 458); ctx.fillText(String(cvv), 640, 458);
  if (tag) {
    roundRect(ctx, 280, 36, 400, 46, 23); ctx.fillStyle = tagColor; ctx.fill();
    ctx.textAlign = "center"; ctx.fillStyle = "#ffffff"; ctx.font = "bold 20px sans-serif"; ctx.fillText(tag, 480, 66); ctx.textAlign = "left";
  }
  const out = path.join(DATA_DIR, `card_${Date.now()}_${Math.floor(Math.random() * 1000)}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}

async function renderReceiptImage({ title, holder, amount, fee, walletAfter, bankAfter, refId, positive }) {
  const canvas = createCanvas(760, 560);
  const ctx = canvas.getContext("2d");
  const asset = await safeLoadAsset(ASSET_FILES.receipt);
  if (asset) { ctx.drawImage(asset, 0, 0, 760, 560); ctx.fillStyle = "rgba(10, 14, 22, 0.84)"; ctx.fillRect(0, 0, 760, 560); }
  else { ctx.fillStyle = "#080b11"; ctx.fillRect(0, 0, 760, 560); }
  roundRect(ctx, 50, 40, 660, 480, 22); ctx.fillStyle = "#121824"; ctx.fill();
  ctx.strokeStyle = positive ? "#22c55e" : "#f59e0b"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = positive ? "#22c55e" : "#f59e0b"; ctx.font = "bold 28px sans-serif"; ctx.fillText("VAULTX BANK", 90, 102);
  ctx.textAlign = "right"; ctx.fillStyle = "#94a3b8"; ctx.font = "600 15px monospace"; ctx.fillText(`REF: ${refId}`, 670, 96);
  ctx.textAlign = "left"; ctx.fillStyle = "#ffffff"; ctx.font = "bold 24px sans-serif"; ctx.fillText(title, 90, 148);
  ctx.fillStyle = positive ? "#4ade80" : "#fbbf24"; ctx.font = "bold 46px sans-serif"; ctx.fillText(`${positive ? "+" : "-"} $${fmt(amount)}`, 90, 250);
  const lines = [["Titulaire", holder], ["Frais", fee > 0 ? `$${fmt(fee)}` : "$0"], ["Portefeuille", `$${fmt(walletAfter)}`], ["Banque", `$${fmt(bankAfter)}`]];
  let y = 325;
  for (const [k, v] of lines) {
    ctx.fillStyle = "#94a3b8"; ctx.font = "500 19px sans-serif"; ctx.fillText(k, 90, y);
    ctx.textAlign = "right"; ctx.fillStyle = "#f8fafc"; ctx.font = "bold 19px sans-serif"; ctx.fillText(String(v), 670, y);
    ctx.textAlign = "left"; y += 42;
  }
  const out = path.join(DATA_DIR, `rcpt_${Date.now()}_${Math.floor(Math.random() * 1000)}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}

async function replySafeImg(message, body, filePath, deleteAfter = true) {
  try { await message.reply({ body, attachment: fs.createReadStream(filePath) }); }
  catch { await message.reply(body); }
  finally { if (deleteAfter && filePath && fs.existsSync(filePath) && !filePath.startsWith(ASSETS_DIR)) fs.unlink(filePath, () => {}); }
}
const handlers = {
  help: async (message, usersData, senderID) => {
    const u = await getWalletUser(usersData, senderID);
    const db = readFreshDB();
    const bannerPath = await renderBannerImage();
    await replySafeImg(message, `🏦 | ${BANK_NAME}`, bannerPath, !bannerPath.startsWith(ASSETS_DIR));
    const txt = [
      HEADER, "━━━━━━━━━━━━━", s(`Bonjour ${u.name} !`), "",
      `💰 ${s("BANQUE")}`, "• bank balance | deposit <n> | withdraw <n> | transfer <uid> <n>", "• bank interest | history | top", "",
      `💳 ${s("CARTE")}`, "• bank card create | info | lock | deposit <n> | withdraw <n>", "",
      `🏭 ${s("INVESTISSEMENT")}`, "• bank invest list | buy <code> <n> | sell <code> <n>", "",
      `⚡ ${s("CRYPTO")}`, "• bank crypto list | buy <code> <n> | sell <code> <n>", "",
      `🛡️ ${s("ADMIN")}`, "• bank backup | bank status", "━━━━━━━━━━━━━", s("Sauvegarde auto active (anti-reset).")
    ].join("\n");
    return message.reply(txt);
  },

  balance: async (message, senderID, usersData) => {
    const db = readFreshDB(); refreshCycles(db);
    const acc = getAccount(db, senderID); const u = await getWalletUser(usersData, senderID);
    let polesVal = 0, tokensVal = 0;
    for (const [c, q] of Object.entries(acc.poles)) if (db.markets.poles[c]) polesVal += db.markets.poles[c].unitPrice * Number(q || 0);
    for (const [c, q] of Object.entries(acc.tokens)) if (db.markets.tokens[c]) tokensVal += db.markets.tokens[c].price * Number(q || 0);
    return message.reply([
      HEADER, "━━━━━━━━━━━━━", s(`Titulaire : ${u.name}`),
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
      const a = getAccount(db, senderID); a.bank += amount; a.trustScore = Math.min(850, a.trustScore + 1);
      logTx(a, "dep", s("Dépôt banque"), amount); return { bank: a.bank, refId: a.history[0].id };
    }, { snapshot: amount >= 50000 });
    await setWalletMoney(usersData, senderID, walletAfter);
    const img = await renderReceiptImage({ title: "DÉPÔT BANCAIRE", holder: u.name, amount, fee: 0, walletAfter, bankAfter: res.bank, refId: res.refId, positive: true });
    return replySafeImg(message, `${HEADER}\n\n✅ ${s(`+$${fmt(amount)} déposé.`)}`, img, true);
  }),

  withdraw: async (message, args, usersData, senderID) => withUserLock(senderID, async () => {
    const amount = parseInt(args[1], 10);
    if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide.")}`);
    const fee = Math.floor(amount * 0.02), need = amount + fee;
    const u = await getWalletUser(usersData, senderID);
    let res;
    try {
      res = await runWithDB((db) => {
        const a = getAccount(db, senderID); if (a.bank < need) throw new Error("LOW");
        a.bank -= need; logTx(a, "wd", s("Retrait banque"), amount); return { bank: a.bank, refId: a.history[0].id };
      }, { snapshot: amount >= 50000 });
    } catch (e) { if (e.message === "LOW") return message.reply(`${HEADER}\n\n❌ ${s(`Requis : $${fmt(need)}.`)}`); throw e; }
    const walletAfter = u.money + amount;
    await setWalletMoney(usersData, senderID, walletAfter);
    const img = await renderReceiptImage({ title: "RETRAIT BANCAIRE", holder: u.name, amount, fee, walletAfter, bankAfter: res.bank, refId: res.refId, positive: false });
    return replySafeImg(message, `${HEADER}\n\n✅ ${s(`-$${fmt(amount)} retiré.`)}`, img, true);
  }),

  transfer: async (message, args, senderID) => withUserLock(senderID, async () => {
    const target = String(args[1] || "").replace(/[^0-9]/g, ""), amount = parseInt(args[2], 10);
    if (!target || target === String(senderID) || !Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Usage : bank transfer <uid> <montant>")}`);
    try {
      await runWithDB((db) => {
        const sAcc = getAccount(db, senderID); if (sAcc.bank < amount) throw new Error("LOW");
        const rAcc = getAccount(db, target); sAcc.bank -= amount; rAcc.bank += amount;
        logTx(sAcc, "tr_out", s(`Virement -> ${target}`), amount); logTx(rAcc, "tr_in", s(`Virement <- ${senderID}`), amount);
      }, { snapshot: true });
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
      }, { snapshot: true });
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: "CARTE ACTIVE" });
      return replySafeImg(message, `${HEADER}\n\n💳 ${s("Carte prête.")}`, img, true);
    }
    if (action === "lock") {
      const a = await runWithDB((db) => { const acc = getAccount(db, senderID); if (!acc.card) return null; acc.card.locked = !acc.card.locked; return acc; });
      if (!a) return message.reply(`${HEADER}\n\n❌ ${s("Faites : bank card create")}`);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: a.card.locked ? "VERROUILLÉE" : "DÉVERROUILLÉE", tagColor: a.card.locked ? "#dc2626" : "#16a34a" });
      return replySafeImg(message, `${HEADER}\n\n🔐 ${s(a.card.locked ? "Carte verrouillée." : "Carte déverrouillée.")}`, img, true);
    }
    const snap = getAccount(readFreshDB(), senderID);
    if (!snap.card) return message.reply(`${HEADER}\n\n❌ ${s("Faites : bank card create")}`);
    if (snap.card.locked && (action === "deposit" || action === "withdraw")) return message.reply(`${HEADER}\n\n🔒 ${s("Carte verrouillée.")}`);
    if (action === "info") {
      const img = await renderCardImage({ holder: u.name, number: snap.card.number, expiry: snap.card.expiry, cvv: snap.card.cvv, balance: snap.cardBalance, locked: Boolean(snap.card.locked) });
      return replySafeImg(message, `${HEADER}\n\n💳 ${s(`Solde : $${fmt(snap.cardBalance)}`)}`, img, true);
    }
    if (action === "deposit") {
      if (!Number.isFinite(amount) || amount <= 0 || u.money < amount) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide ou fonds insuffisants.")}`);
      const a = await runWithDB((db) => { const acc = getAccount(db, senderID); acc.cardBalance += amount; logTx(acc, "card_in", s("Recharge carte"), amount); return acc; });
      await setWalletMoney(usersData, senderID, u.money - amount);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: `+ $${fmt(amount)} RECHARGÉ`, topup: true });
      return replySafeImg(message, `${HEADER}\n\n✅ ${s(`Carte rechargée de $${fmt(amount)}.`)}`, img, true);
    }
    if (action === "withdraw") {
      if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide.")}`);
      const fee = Math.floor(amount * 0.01), need = amount + fee;
      let a;
      try { a = await runWithDB((db) => { const acc = getAccount(db, senderID); if (acc.cardBalance < need) throw new Error("LOW"); acc.cardBalance -= need; logTx(acc, "card_out", s("Retrait carte"), amount); return acc; }); }
      catch (e) { if (e.message === "LOW") return message.reply(`${HEADER}\n\n❌ ${s(`Requis : $${fmt(need)}.`)}`); throw e; }
      await setWalletMoney(usersData, senderID, u.money + amount);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: `- $${fmt(amount)} RETIRÉ`, tagColor: "#d97706", topup: true });
      return replySafeImg(message, `${HEADER}\n\n✅ ${s(`Retrait carte de $${fmt(amount)}.`)}`, img, true);
    }
    return message.reply(`${HEADER}\n\n❌ ${s("Usage : bank card <create/info/lock/deposit/withdraw>")}`);
  }),
    invest: async (message, args, senderID) => {
    const action = (args[1] || "list").toLowerCase(), db = readFreshDB(); refreshCycles(db);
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
    const action = (args[1] || "list").toLowerCase(), db = readFreshDB(); refreshCycles(db);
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
    const acc = getAccount(readFreshDB(), senderID);
    if (!acc.history.length) return message.reply(`${HEADER}\n\n📭 ${s("Aucune transaction.")}`);
    let msg = `${HEADER}\n\n📋 ${s("HISTORIQUE")}\n━━━━━━━━━━`;
    acc.history.slice(0, 10).forEach((tx) => { msg += `\n• ${tx.label} : $${fmt(tx.amount)} (${tx.id})`; });
    return message.reply(msg);
  },

  top: async (message, api) => {
    const db = readFreshDB();
    const list = Object.entries(db.users).map(([id, a]) => ({ id, total: (a.bank || 0) + (a.cardBalance || 0) })).sort((a, b) => b.total - a.total).slice(0, 10);
    if (!list.length) return message.reply(`${HEADER}\n\n📭 ${s("Aucun compte.")}`);
    let infos = {};
    try { if (api?.getUserInfo) infos = (await api.getUserInfo(list.map((x) => x.id))) || {}; } catch {}
    let msg = `${HEADER}\n\n🏆 ${s("CLASSEMENT")}\n━━━━━━━━━━`;
    list.forEach((x, i) => { msg += `\n${i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`} ${s(infos[x.id]?.name || x.id)} — $${fmt(x.total)}`; });
    return message.reply(msg);
  },

  backup: async (message) => { saveDB(readFreshDB(), { snapshot: true }); return message.reply(`${HEADER}\n\n💾 ${s("Snapshot créé.")}`); },
  status: async (message) => {
    const db = readFreshDB();
    return message.reply([HEADER, `📊 ${s("Comptes")} : ${Object.keys(db.users || {}).length}`, `🔄 ${s("Boots")} : ${db.bootCount || 1}`, `💾 ${s("Snapshots")} : ${fs.existsSync(SNAP_DIR) ? fs.readdirSync(SNAP_DIR).length : 0}`].join("\n"));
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
      case "top": case "leaderboard": return handlers.top(message, api);
      case "backup": return handlers.backup(message);
      case "status": return handlers.status(message);
      default: return message.reply(`${HEADER}\n\n❌ ${s("Faites bank help")}`);
    }
  }
};
