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

function countAccounts(db) {
  return db && db.users && typeof db.users === "object" ? Object.keys(db.users).length : 0;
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
    const files = fs.readdirSync(SNAP_DIR)
      .filter((f) => f.startsWith("db_") && f.endsWith(".json"))
      .sort()
      .reverse();
    for (const f of files) {
      const db = tryReadJson(path.join(SNAP_DIR, f));
      if (db) return { db, file: f };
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
  const bak = tryReadJson(BAK_FILE);
  const snap = getLatestSnapshot();

  const candidates = [
    main && { db: main, src: "main" },
    bak && { db: bak, src: "bak" },
    snap && { db: snap.db, src: `snap:${snap.file}` }
  ].filter(Boolean);

  if (candidates.length) {
    candidates.sort((a, b) => {
      const diffUsers = countAccounts(b.db) - countAccounts(a.db);
      if (diffUsers !== 0) return diffUsers;
      return (b.db.lastSnapshot || 0) - (a.db.lastSnapshot || 0);
    });
    const best = candidates[0];
    if (best.src !== "main") {
      saveDB(best.db, { snapshot: false });
      console.log(`[VaultX] Base auto-restaurée depuis ${best.src} (${countAccounts(best.db)} comptes).`);
    }
    return best.db;
  }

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

(() => {
  const db = readFreshDB();
  db.bootCount = (db.bootCount || 0) + 1;
  saveDB(db, { snapshot: countAccounts(db) > 0 });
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
    db.users[key] = { bank: 0, cardBalance: 0, card: null, poles: {}, tokens: {}, lastInterest: 0, trustScore: 650, history: [], createdAt: new Date().toLocaleDateString("fr-FR") };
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

function drawGalaxyBg(ctx, w, h, seed = 1) {
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, "#050712");
  base.addColorStop(0.5, "#110d29");
  base.addColorStop(1, "#060b18");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  const clouds = [
    { x: w * 0.22, y: h * 0.35, r: Math.max(w, h) * 0.45, c: "rgba(139, 92, 246, 0.26)" },
    { x: w * 0.78, y: h * 0.65, r: Math.max(w, h) * 0.42, c: "rgba(14, 165, 233, 0.20)" },
    { x: w * 0.55, y: h * 0.20, r: Math.max(w, h) * 0.30, c: "rgba(230, 198, 101, 0.14)" }
  ];
  for (const cl of clouds) {
    const g = ctx.createRadialGradient(cl.x, cl.y, 10, cl.x, cl.y, cl.r);
    g.addColorStop(0, cl.c);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const count = Math.floor((w * h) / 2400);
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = rand() < 0.12 ? 2.1 : rand() * 1.3 + 0.4;
    ctx.fillStyle = rand() < 0.22 ? "rgba(249, 231, 159, 0.88)" : `rgba(255,255,255,${(0.35 + rand() * 0.65).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}
async function renderDepositCardImage({ title, holder, amount, fee, walletAfter, bankAfter, refId, positive = true }) {
  const W = 980, H = 600;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const space = ctx.createRadialGradient(W * 0.68, H * 0.32, 30, W * 0.5, H * 0.5, W * 0.78);
  space.addColorStop(0, "#1d1446");
  space.addColorStop(0.45, "#090d22");
  space.addColorStop(1, "#03050c");
  ctx.fillStyle = space;
  ctx.fillRect(0, 0, W, H);

  const nebulae = [
    { x: 760, y: 150, r: 290, c: "rgba(56, 189, 248, 0.24)" },
    { x: 240, y: 470, r: 270, c: "rgba(168, 85, 247, 0.24)" },
    { x: 560, y: 320, r: 220, c: "rgba(236, 72, 153, 0.12)" },
    { x: 820, y: 460, r: 190, c: "rgba(245, 158, 11, 0.15)" }
  ];
  for (const n of nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 12, n.x, n.y, n.r);
    g.addColorStop(0, n.c);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  let seed = 1337;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = rand() < 0.06 ? 2.4 : rand() * 1.4 + 0.3;
    const alpha = (0.25 + rand() * 0.75).toFixed(2);
    ctx.fillStyle = rand() < 0.2 ? `rgba(253, 230, 138, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const cx = 85, cy = 78, cw = 810, ch = 444, cr = 34;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 26;
  roundRect(ctx, cx, cy, cw, ch, cr);
  ctx.fillStyle = "#070b18";
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, cx, cy, cw, ch, cr);
  ctx.clip();

  const customBg = await safeLoadAsset(ASSET_FILES.cardTopup);
  if (customBg) {
    ctx.drawImage(customBg, cx, cy, cw, ch);
  } else {
    const cardBg = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
    cardBg.addColorStop(0, "#0b1026");
    cardBg.addColorStop(0.55, "#141033");
    cardBg.addColorStop(1, "#071324");
    ctx.fillStyle = cardBg;
    ctx.fillRect(cx, cy, cw, ch);

    const px = cx + cw - 155, py = cy + 150;
    const planetGrad = ctx.createRadialGradient(px - 28, py - 28, 12, px, py, 105);
    planetGrad.addColorStop(0, "#fde68a");
    planetGrad.addColorStop(0.35, "#c084fc");
    planetGrad.addColorStop(0.75, "#2563eb");
    planetGrad.addColorStop(1, "#090d1e");
    ctx.fillStyle = planetGrad;
    ctx.beginPath();
    ctx.arc(px, py, 96, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.34);
    ctx.strokeStyle = "rgba(249, 231, 159, 0.55)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 168, 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const scrim = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  scrim.addColorStop(0, "rgba(5, 8, 20, 0.72)");
  scrim.addColorStop(0.6, "rgba(7, 11, 24, 0.52)");
  scrim.addColorStop(1, "rgba(5, 8, 20, 0.78)");
  ctx.fillStyle = scrim;
  ctx.fillRect(cx, cy, cw, ch);

  const holo = ctx.createLinearGradient(cx + 40, cy, cx + cw - 40, cy + ch);
  holo.addColorStop(0, "rgba(255,255,255,0)");
  holo.addColorStop(0.46, "rgba(125,211,252,0.08)");
  holo.addColorStop(0.52, "rgba(253,230,138,0.14)");
  holo.addColorStop(0.58, "rgba(255,255,255,0)");
  ctx.fillStyle = holo;
  ctx.fillRect(cx, cy, cw, ch);

  const borderGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  borderGrad.addColorStop(0, "#f9e79f");
  borderGrad.addColorStop(0.5, positive ? "#34d399" : "#fbbf24");
  borderGrad.addColorStop(1, "#d4af37");
  roundRect(ctx, cx, cy, cw, ch, cr);
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = "#f9e79f";
  ctx.font = "bold 30px sans-serif";
  ctx.fillText("VAULTX", cx + 48, cy + 66);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 14px sans-serif";
  ctx.fillText("GALACTIC DEPOSIT CARD  •  WORLD ELITE", cx + 48, cy + 92);

  roundRect(ctx, cx + cw - 285, cy + 36, 237, 44, 22);
  ctx.fillStyle = positive ? "rgba(16, 185, 129, 0.22)" : "rgba(245, 158, 11, 0.22)";
  ctx.fill();
  ctx.strokeStyle = positive ? "#34d399" : "#fbbf24";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = positive ? "#6ee7b7" : "#fcd34d";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText(title || (positive ? "DÉPÔT BANCAIRE" : "RETRAIT BANCAIRE"), cx + cw - 166.5, cy + 64);
  ctx.textAlign = "left";

  const chipGrad = ctx.createLinearGradient(cx + 48, cy + 132, cx + 138, cy + 200);
  chipGrad.addColorStop(0, "#fef08a");
  chipGrad.addColorStop(0.5, "#d4af37");
  chipGrad.addColorStop(1, "#855e14");
  roundRect(ctx, cx + 48, cy + 132, 90, 68, 12);
  ctx.fillStyle = chipGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx + 48, cy + 155); ctx.lineTo(cx + 138, cy + 155);
  ctx.moveTo(cx + 48, cy + 178); ctx.lineTo(cx + 138, cy + 178);
  ctx.moveTo(cx + 78, cy + 132); ctx.lineTo(cx + 78, cy + 200);
  ctx.moveTo(cx + 108, cy + 132); ctx.lineTo(cx + 108, cy + 200);
  ctx.stroke();

  ctx.fillStyle = positive ? "#4ade80" : "#fbbf24";
  ctx.font = "bold 54px sans-serif";
  ctx.fillText(`${positive ? "+" : "-"}$${fmt(amount)}`, cx + 168, cy + 186);

  ctx.textAlign = "right";
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 15px monospace";
  ctx.fillText(`REF • ${refId}`, cx + cw - 48, cy + 266);
  ctx.textAlign = "left";

  const cols = [
    ["TITULAIRE", String(holder || "MEMBRE").slice(0, 20)],
    ["FRAIS", fee > 0 ? `$${fmt(fee)}` : "$0"],
    ["PORTEFEUILLE", `$${fmt(walletAfter)}`],
    ["BANQUE", `$${fmt(bankAfter)}`]
  ];
  const baseY = cy + 332;
  const colW = (cw - 96) / 4;
  cols.forEach(([label, val], i) => {
    const x = cx + 48 + i * colW;
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 12px sans-serif";
    ctx.fillText(label, x, baseY);
    ctx.fillStyle = i === 3 ? "#f9e79f" : "#f8fafc";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(val, x, baseY + 34);
  });

  ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
  ctx.font = "600 12px sans-serif";
  ctx.fillText("VAULTX QUANTUM CLEARING  •  ANTI-RESET VERIFIED", cx + 48, cy + ch - 28);

  ctx.textAlign = "right";
  ctx.strokeStyle = "#f9e79f";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx + cw - 88, cy + ch - 36, 22, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx + cw - 62, cy + ch - 36, 22, 0, Math.PI * 2); ctx.stroke();
  ctx.textAlign = "left";

  ctx.restore();

  const out = path.join(DATA_DIR, `dep_card_${Date.now()}_${Math.floor(Math.random() * 1000)}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}
async function renderCardImage({ holder, number, expiry, cvv, balance, locked, tag, tagColor = "#16a34a" }) {
  const canvas = createCanvas(960, 580);
  const ctx = canvas.getContext("2d");

  drawGalaxyBg(ctx, 960, 580, locked ? 77 : 42);

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
  ctx.shadowBlur = 45;
  ctx.shadowOffsetY = 24;
  roundRect(ctx, 80, 76, 800, 432, 32);
  ctx.fillStyle = "#090d16";
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, 80, 76, 800, 432, 32);
  ctx.clip();

  const cardGrad = ctx.createLinearGradient(80, 76, 880, 508);
  if (locked) {
    cardGrad.addColorStop(0, "rgba(69, 14, 24, 0.95)");
    cardGrad.addColorStop(0.5, "rgba(24, 8, 14, 0.96)");
    cardGrad.addColorStop(1, "rgba(52, 12, 24, 0.95)");
  } else {
    cardGrad.addColorStop(0, "rgba(20, 24, 48, 0.94)");
    cardGrad.addColorStop(0.5, "rgba(10, 14, 28, 0.96)");
    cardGrad.addColorStop(1, "rgba(34, 21, 58, 0.94)");
  }
  ctx.fillStyle = cardGrad;
  ctx.fillRect(80, 76, 800, 432);

  const pts = [[520, 140], [595, 185], [665, 150], [730, 215], [610, 255], [540, 315]];
  ctx.strokeStyle = locked ? "rgba(248, 113, 113, 0.25)" : "rgba(230, 198, 101, 0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  for (const [x, y] of pts) {
    ctx.fillStyle = locked ? "#fca5a5" : "#f9e79f";
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
  }

  const sheen = ctx.createLinearGradient(140, 76, 820, 508);
  sheen.addColorStop(0, "rgba(255,255,255,0)");
  sheen.addColorStop(0.48, "rgba(255,255,255,0.08)");
  sheen.addColorStop(0.55, "rgba(255,255,255,0.01)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(80, 76, 800, 432);
  ctx.restore();

  const borderGrad = ctx.createLinearGradient(80, 76, 880, 508);
  if (locked) {
    borderGrad.addColorStop(0, "#fca5a5");
    borderGrad.addColorStop(0.5, "#dc2626");
    borderGrad.addColorStop(1, "#7f1d1d");
  } else {
    borderGrad.addColorStop(0, "#f9e79f");
    borderGrad.addColorStop(0.4, "#d4af37");
    borderGrad.addColorStop(0.75, "#8a6d1c");
    borderGrad.addColorStop(1, "#f3e5ab");
  }
  roundRect(ctx, 80, 76, 800, 432, 32);
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.fillStyle = borderGrad;
  ctx.font = "bold 30px sans-serif";
  ctx.fillText("VAULTX", 132, 142);
  ctx.font = "600 16px sans-serif";
  ctx.fillStyle = locked ? "#fca5a5" : "#e6c665";
  ctx.fillText("BANK • GALACTIC EDITION", 132, 166);

  ctx.textAlign = "right";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 13px sans-serif";
  ctx.fillText("SOLDE DISPONIBLE", 832, 132);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 32px sans-serif";
  ctx.fillText(`$${fmt(balance)}`, 832, 168);
  ctx.textAlign = "left";

  const chipGrad = ctx.createLinearGradient(132, 214, 218, 280);
  chipGrad.addColorStop(0, "#f9e79f");
  chipGrad.addColorStop(0.5, "#d4af37");
  chipGrad.addColorStop(1, "#9a741c");
  roundRect(ctx, 132, 214, 86, 66, 10);
  ctx.fillStyle = chipGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(132, 236); ctx.lineTo(218, 236);
  ctx.moveTo(132, 258); ctx.lineTo(218, 258);
  ctx.moveTo(160, 214); ctx.lineTo(160, 280);
  ctx.moveTo(190, 214); ctx.lineTo(190, 280);
  ctx.stroke();

  ctx.strokeStyle = "rgba(230, 198, 101, 0.9)";
  ctx.lineWidth = 3;
  for (let r = 10; r <= 26; r += 8) {
    ctx.beginPath();
    ctx.arc(242, 247, r, -Math.PI / 4, Math.PI / 4);
    ctx.stroke();
  }

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = 5;
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 40px monospace";
  ctx.fillText(number, 132, 356);
  ctx.restore();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 11px sans-serif";
  ctx.fillText("TITULAIRE", 132, 422);
  ctx.fillText("VALID THRU", 470, 422);
  ctx.fillText("CVV", 590, 422);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 22px sans-serif";
  ctx.fillText(String(holder).slice(0, 22), 132, 452);
  ctx.font = "bold 21px monospace";
  ctx.fillText(expiry, 470, 452);
  ctx.fillText(String(cvv), 590, 452);

  ctx.strokeStyle = "#f0d27a";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(766, 430, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(798, 430, 26, 0, Math.PI * 2); ctx.stroke();

  ctx.textAlign = "right";
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 11px sans-serif";
  ctx.fillText("PRIVATE BANKING • WORLD ELITE", 832, 482);
  ctx.textAlign = "left";

  if (tag) {
    roundRect(ctx, 290, 34, 380, 44, 22);
    ctx.fillStyle = tagColor;
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(tag, 480, 62);
    ctx.textAlign = "left";
  }

  const out = path.join(DATA_DIR, `card_${Date.now()}_${Math.floor(Math.random() * 1000)}.png`);
  fs.writeFileSync(out, canvas.toBuffer("image/png"));
  return out;
}
async function renderTopImage(list) {
  const W = 900, H = 1080;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  drawGalaxyBg(ctx, W, H, 108);

  roundRect(ctx, 90, 44, 720, 118, 18);
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fill();
  ctx.strokeStyle = "#d4af37";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#f9e79f";
  ctx.font = "bold 40px sans-serif";
  ctx.fillText("CLASSEMENT GÉNÉRAL", W / 2, 102);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 18px sans-serif";
  ctx.fillText("VAULTX BANK  •  GALACTIC TOP 10", W / 2, 136);

  const podium = [
    { idx: 1, x: 70,  y: 210, w: 230, h: 200, color: "#cbd5e1", badge: "2" },
    { idx: 0, x: 325, y: 185, w: 250, h: 225, color: "#f9e79f", badge: "1" },
    { idx: 2, x: 600, y: 210, w: 230, h: 200, color: "#f59e0b", badge: "3" }
  ];
  for (const p of podium) {
    const item = list[p.idx];
    if (!item) continue;
    roundRect(ctx, p.x, p.y, p.w, p.h, 20);
    ctx.fillStyle = "rgba(18, 24, 48, 0.88)";
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(p.x + p.w / 2, p.y + 62, 34, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.fillStyle = "#090d16";
    ctx.font = "bold 32px sans-serif";
    ctx.fillText(p.badge, p.x + p.w / 2, p.y + 73);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(`${p.idx + 1}. ${String(item.name).slice(0, 14).toUpperCase()}`, p.x + p.w / 2, p.y + 132);
    ctx.fillStyle = p.color;
    ctx.font = "bold 26px sans-serif";
    ctx.fillText(`$${fmt(item.total)}`, p.x + p.w / 2, p.y + 174);
  }

  let y = 445;
  for (let i = 3; i < Math.min(10, list.length); i++) {
    const item = list[i];
    roundRect(ctx, 70, y, 760, 68, 16);
    ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#e6c665";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(`#${i + 1}`, 102, y + 42);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(String(item.name).slice(0, 26).toUpperCase(), 170, y + 42);

    ctx.textAlign = "right";
    ctx.fillStyle = "#f9e79f";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(`$${fmt(item.total)}`, 800, y + 42);
    y += 80;
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 14px sans-serif";
  ctx.fillText("MISE À JOUR EN TEMPS RÉEL  •  ANTI-RESET SYSTEM", W / 2, 1044);
  ctx.textAlign = "left";

  const out = path.join(DATA_DIR, `top_${Date.now()}.png`);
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
    const txt = [
      HEADER, "━━━━━━━━━━━━━", `${s("Bonjour")} ${u.name} !`, `${s("Titulaire")} : ${u.name}`, "",
      `💰 ${s("BANQUE")}`, "• bank balance | deposit <n> | withdraw <n> | transfer <uid> <n>", "• bank interest | history | top", "",
      `💳 ${s("CARTE")}`, "• bank card create | info | lock | deposit <n> | withdraw <n>", "",
      `🏭 ${s("INVESTISSEMENT")}`, "• bank invest list | buy <code> <n> | sell <code> <n>", "",
      `⚡ ${s("CRYPTO")}`, "• bank crypto list | buy <code> <n> | sell <code> <n>", "",
      `🛡️ ${s("ADMIN")}`, "• bank backup | bank restore <list|latest|n> | bank status", "━━━━━━━━━━━━━", s("Sauvegarde auto active (anti-reset).")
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
      const a = getAccount(db, senderID); a.bank += amount; a.trustScore = Math.min(850, a.trustScore + 1);
      logTx(a, "dep", s("Dépôt banque"), amount); return { bank: a.bank, refId: a.history[0].id };
    }, { snapshot: amount >= 50000 });
    await setWalletMoney(usersData, senderID, walletAfter);
    const img = await renderDepositCardImage({ title: "DÉPÔT BANCAIRE", holder: u.name, amount, fee: 0, walletAfter, bankAfter: res.bank, refId: res.refId, positive: true });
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
    const img = await renderDepositCardImage({ title: "RETRAIT BANCAIRE", holder: u.name, amount, fee, walletAfter, bankAfter: res.bank, refId: res.refId, positive: false });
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
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: `+ $${fmt(amount)} RECHARGÉ`, tagColor: "#0ea5e9" });
      return replySafeImg(message, `${HEADER}\n\n✅ ${s(`Carte rechargée de $${fmt(amount)}.`)}`, img, true);
    }
    if (action === "withdraw") {
      if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${HEADER}\n\n❌ ${s("Montant invalide.")}`);
      const fee = Math.floor(amount * 0.01), need = amount + fee;
      let a;
      try { a = await runWithDB((db) => { const acc = getAccount(db, senderID); if (acc.cardBalance < need) throw new Error("LOW"); acc.cardBalance -= need; logTx(acc, "card_out", s("Retrait carte"), amount); return acc; }); }
      catch (e) { if (e.message === "LOW") return message.reply(`${HEADER}\n\n❌ ${s(`Requis : $${fmt(need)}.`)}`); throw e; }
      await setWalletMoney(usersData, senderID, u.money + amount);
      const img = await renderCardImage({ holder: u.name, number: a.card.number, expiry: a.card.expiry, cvv: a.card.cvv, balance: a.cardBalance, locked: Boolean(a.card.locked), tag: `- $${fmt(amount)} RETIRÉ`, tagColor: "#d97706" });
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
    const rawList = Object.entries(db.users)
      .map(([id, a]) => ({ id, total: (a.bank || 0) + (a.cardBalance || 0) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
    if (!rawList.length) return message.reply(`${HEADER}\n\n📭 ${s("Aucun compte.")}`);
    let infos = {};
    try { if (api?.getUserInfo) infos = (await api.getUserInfo(rawList.map((x) => x.id))) || {}; } catch {}
    const list = rawList.map((x) => ({ ...x, name: infos[x.id]?.name || x.id }));
    const topImg = await renderTopImage(list);
    return replySafeImg(message, `${HEADER}\n\n🏆 ${s("CLASSEMENT GÉNÉRAL")}`, topImg, true);
  },

  backup: async (message) => {
    saveDB(readFreshDB(), { snapshot: true });
    return message.reply(`${HEADER}\n\n💾 ${s("Snapshot créé.")}`);
  },

  restore: async (message, args) => {
    const sub = (args[1] || "list").toLowerCase();
    const files = fs.existsSync(SNAP_DIR)
      ? fs.readdirSync(SNAP_DIR).filter((f) => f.startsWith("db_") && f.endsWith(".json")).sort().reverse()
      : [];
    if (!files.length) return message.reply(`${HEADER}\n\n📭 ${s("Aucun snapshot disponible.")}`);
    if (sub === "list") {
      const lines = files.slice(0, 10).map((f, i) => `${i + 1}. ${f}`);
      return message.reply(`${HEADER}\n\n♻️ ${s("SNAPSHOTS")}\n${lines.join("\n")}\n\n${s("Usage : bank restore <numéro|latest>")}`);
    }
    const pick = sub === "latest" ? files[0] : files[(parseInt(sub, 10) || 0) - 1];
    if (!pick) return message.reply(`${HEADER}\n\n❌ ${s("Snapshot introuvable.")}`);
    const snapDB = tryReadJson(path.join(SNAP_DIR, pick));
    if (!snapDB) return message.reply(`${HEADER}\n\n❌ ${s("Snapshot corrompu.")}`);
    await runWithDB(async () => {
      const current = tryReadJson(DB_FILE);
      if (current) {
        fs.writeFileSync(path.join(SNAP_DIR, `pre_restore_${Date.now()}.json`), JSON.stringify(current, null, 2), "utf8");
      }
      saveDB(snapDB, { snapshot: false });
    }, { snapshot: false });
    return message.reply(`${HEADER}\n\n✅ ${s(`Base restaurée depuis ${pick}.`)}`);
  },

  status: async (message) => {
    const db = readFreshDB();
    return message.reply([
      HEADER,
      `📊 ${s("Comptes")} : ${countAccounts(db)}`,
      `🔄 ${s("Boots")} : ${db.bootCount || 1}`,
      `💾 ${s("Snapshots")} : ${fs.existsSync(SNAP_DIR) ? fs.readdirSync(SNAP_DIR).length : 0}`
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
      case "top": case "leaderboard": return handlers.top(message, api);
      case "backup": return handlers.backup(message);
      case "restore": return handlers.restore(message, args);
      case "status": return handlers.status(message);
      default: return message.reply(`${HEADER}\n\n❌ ${s("Faites bank help")}`);
    }
  }
};
