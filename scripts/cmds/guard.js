const fs = require("fs");
const path = require("path");
const fse = require("fs-extra");
const { createCanvas } = require("canvas");

const DEFAULT_TIMEZONE = "Africa/Kinshasa";
const DEFAULT_FLOOD_LIMIT = 8;
const DEFAULT_FLOOD_WINDOW_MS = 5000;

let interceptedBugs = 0;
let listenersRegistered = false;
const messageTimestamps = new Map();

function loadBotConfig() {
  const candidatePaths = [
    path.resolve(process.cwd(), "config.json"),
    path.resolve(__dirname, "../../config.json")
  ];

  for (const cfgPath of candidatePaths) {
    try {
      if (fs.existsSync(cfgPath)) {
        const raw = fs.readFileSync(cfgPath, "utf8");
        return JSON.parse(raw);
      }
    } catch (_) {
      // Passe au chemin suivant si le fichier est illisible
    }
  }

  return {};
}

function getGuardSettings() {
  const cfg = loadBotConfig();
  const guardCfg = cfg.guard || cfg.guardConfig || {};

  const timeZone =
    (typeof guardCfg.timezone === "string" && guardCfg.timezone.trim()) ||
    (typeof cfg.timezone === "string" && cfg.timezone.trim()) ||
    (typeof cfg.timeZone === "string" && cfg.timeZone.trim()) ||
    DEFAULT_TIMEZONE;

  const enabled =
    typeof guardCfg.enabled === "boolean" ? guardCfg.enabled : true;

  const floodLimit =
    typeof guardCfg.floodLimit === "number" && guardCfg.floodLimit > 0
      ? guardCfg.floodLimit
      : DEFAULT_FLOOD_LIMIT;

  const floodWindowMs =
    typeof guardCfg.floodWindowMs === "number" && guardCfg.floodWindowMs > 0
      ? guardCfg.floodWindowMs
      : DEFAULT_FLOOD_WINDOW_MS;

  const ownerIds = [];
  if (Array.isArray(cfg.adminBot)) ownerIds.push(...cfg.adminBot.map(String));
  if (Array.isArray(cfg.admins)) ownerIds.push(...cfg.admins.map(String));
  if (cfg.ownerID) ownerIds.push(String(cfg.ownerID));
  if (cfg.adminID) ownerIds.push(String(cfg.adminID));
  if (Array.isArray(global.GoatBot?.config?.adminBot)) {
    ownerIds.push(...global.GoatBot.config.adminBot.map(String));
  }

  return {
    enabled,
    timeZone,
    floodLimit,
    floodWindowMs,
    ownerIds: [...new Set(ownerIds)]
  };
}

function saveGuardEnabled(nextEnabled) {
  const candidatePaths = [
    path.resolve(process.cwd(), "config.json"),
    path.resolve(__dirname, "../../config.json")
  ];

  for (const cfgPath of candidatePaths) {
    try {
      if (fs.existsSync(cfgPath)) {
        const raw = fs.readFileSync(cfgPath, "utf8");
        const parsed = JSON.parse(raw);
        parsed.guard = {
          ...(parsed.guard || {}),
          enabled: nextEnabled
        };
        fs.writeFileSync(cfgPath, JSON.stringify(parsed, null, 2), "utf8");
        return;
      }
    } catch (_) {
      // Ignore si l'écriture sur disque est bloquée en lecture seule
    }
  }
}

let currentGuardEnabled = getGuardSettings().enabled;

function formatClock(timeZone) {
  try {
    const formatted = new Intl.DateTimeFormat("fr-FR", {
      timeZone,
      dateStyle: "short",
      timeStyle: "medium"
    }).format(new Date());
    return { zone: timeZone, formatted };
  } catch (_) {
    const fallback = new Intl.DateTimeFormat("fr-FR", {
      timeZone: DEFAULT_TIMEZONE,
      dateStyle: "short",
      timeStyle: "medium"
    }).format(new Date());
    return { zone: DEFAULT_TIMEZONE, formatted: fallback };
  }
}

function buildFrame(title, lines) {
  const body = lines.map((line) => `│ ${line}`).join("\n");
  return [
    `╭─── ${title} ───╮`,
    body,
    `╰────────────────────────╯`
  ].join("\n");
}

function registerErrorHandlers() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  process.on("uncaughtException", (err) => {
    if (!currentGuardEnabled) return;
    interceptedBugs += 1;
    console.error("[GUARD uncaughtException]", err && err.stack ? err.stack : err);
  });

  process.on("unhandledRejection", (reason) => {
    if (!currentGuardEnabled) return;
    interceptedBugs += 1;
    console.error("[GUARD unhandledRejection]", reason);
  });
}

function isFlooding(senderId, floodLimit, floodWindowMs) {
  if (!currentGuardEnabled || !senderId) return false;

  const now = Date.now();
  const recent = (messageTimestamps.get(senderId) || []).filter(
    (ts) => now - ts <= floodWindowMs
  );

  recent.push(now);
  messageTimestamps.set(senderId, recent);

  return recent.length > floodLimit;
}

async function createGuardCard({ title, badgeText, enabled, accentColor, metrics, footerText }) {
  const W = 940;
  const H = 500;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#070B14");
  bg.addColorStop(0.55, "#0F172A");
  bg.addColorStop(1, "#1E1B4B");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Lueur latérale
  ctx.save();
  ctx.globalAlpha = 0.2;
  const glow = ctx.createRadialGradient(W - 120, 95, 15, W - 120, 95, 260);
  glow.addColorStop(0, accentColor);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Carte principale
  ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 22);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 22);
  ctx.stroke();

  // Titre & badge d'état
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 28px Sans-Serif";
  ctx.fillText(title, 52, 72);

  ctx.fillStyle = enabled ? "rgba(16, 185, 129, 0.18)" : "rgba(239, 68, 68, 0.18)";
  ctx.beginPath();
  ctx.roundRect(W - 230, 44, 178, 34, 17);
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(W - 230, 44, 178, 34, 17);
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.font = "bold 14px Sans-Serif";
  ctx.fillText(badgeText, W - 208, 66);

  // Grille des métriques
  const cols = 2;
  const gapX = 20;
  const gapY = 18;
  const boxW = (W - 104 - gapX) / cols;
  const boxH = 104;
  const startY = 106;

  metrics.slice(0, 4).forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = 52 + col * (boxW + gapX);
    const y = startY + row * (boxH + gapY);

    ctx.fillStyle = "rgba(30, 41, 59, 0.78)";
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, 14);
    ctx.stroke();

    ctx.fillStyle = "#94A3B8";
    ctx.font = "bold 12px Sans-Serif";
    ctx.fillText(item.label, x + 18, y + 30);

    ctx.fillStyle = item.color || "#FFFFFF";
    ctx.font = "bold 22px Sans-Serif";
    ctx.fillText(String(item.value), x + 18, y + 68);
  });

  // Bandeau date & fuseau en bas
  const infoY = 346;
  ctx.fillStyle = "rgba(30, 41, 59, 0.65)";
  ctx.beginPath();
  ctx.roundRect(52, infoY, W - 104, 68, 12);
  ctx.fill();

  const extraInfo = metrics[4] || { label: "HORLOGE", value: "" };
  ctx.fillStyle = "#94A3B8";
  ctx.font = "bold 12px Sans-Serif";
  ctx.fillText(extraInfo.label, 72, infoY + 25);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "bold 18px Sans-Serif";
  ctx.fillText(String(extraInfo.value), 72, infoY + 52);

  // Pied de page
  ctx.fillStyle = "#64748B";
  ctx.font = "13px Sans-Serif";
  ctx.fillText(footerText || "Powered by 国︱PEDRI ぐ條", 52, H - 34);

  const cacheDir = path.join(process.cwd(), "cache");
  await fse.ensureDir(cacheDir);
  const filePath = path.join(cacheDir, `guard_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
  await fse.writeFile(filePath, canvas.toBuffer("image/png"));
  return filePath;
}

async function sendGuardCardOrText({ api, event, message, title, badgeText, enabled, metrics, fallbackLines }) {
  let imgPath = null;
  const accentColor = enabled ? "#10B981" : "#EF4444";

  try {
    imgPath = await createGuardCard({
      title,
      badgeText,
      enabled,
      accentColor,
      metrics,
      footerText: "Powered by 国︱PEDRI ぐ條"
    });

    const sent = await api.sendMessage(
      {
        body: fallbackLines.join("\n"),
        attachment: fs.createReadStream(imgPath)
      },
      event.threadID,
      event.messageID
    );
    return sent;
  } catch (_) {
    const msg = buildFrame(title, fallbackLines);
    return message.reply(msg);
  } finally {
    if (imgPath) {
      setTimeout(() => {
        fse.remove(imgPath).catch(() => {});
      }, 2000);
    }
  }
}

registerErrorHandlers();

module.exports = {
  config: {
    name: "guard",
    aliases: ["protect", "anti-crash"],
    version: "1.4",
    author: "国︱PEDRI ぐ條",
    role: 2,
    countDown: 3,
    shortDescription: {
      fr: "Bouclier réservé au créateur (anti-flood, anti-crash, statut)"
    },
    longDescription: {
      fr: "Active ou désactive la protection guard et affiche l'état du bot en carte Canvas"
    },
    category: "system"
  },

  onChat: async function ({ api, event, message }) {
    const { floodLimit, floodWindowMs } = getGuardSettings();
    if (!currentGuardEnabled) return;

    const senderId = event.senderID;
    if (isFlooding(senderId, floodLimit, floodWindowMs)) {
      const lines = [
        "⚡ Rythme trop rapide détecté",
        `• Limite : ${floodLimit} msg / ${floodWindowMs / 1000}s`,
        "• Calme un peu l'envoi svp"
      ];
      await sendGuardCardOrText({
        api,
        event,
        message,
        title: "ALERTE ANTI-FLOOD",
        badgeText: "⚠ FLOOD",
        enabled: false,
        metrics: [
          { label: "LIMITE ANTI-FLOOD", value: `${floodLimit} msg / ${floodWindowMs / 1000}s`, color: "#F59E0B" },
          { label: "UTILISATEUR", value: String(senderId), color: "#FFFFFF" },
          { label: "ANTI-CRASH", value: "ACTIF", color: "#10B981" },
          { label: "BUGS BLOQUÉS", value: String(interceptedBugs), color: "#38BDF8" },
          { label: "ACTION", value: "Merci de ralentir l'envoi de messages", color: "#FCA5A5" }
        ],
        fallbackLines: lines
      });
    }
  },

  onStart: async function ({ api, event, args, message }) {
    const settings = getGuardSettings();
    const senderId = String(event.senderID || "");

    if (settings.ownerIds.length > 0 && !settings.ownerIds.includes(senderId)) {
      return message.reply("⛔ Commande réservée au créateur du bot.");
    }

    const subCommand = (args[0] || "status").toLowerCase();
    const { zone, formatted } = formatClock(settings.timeZone);

    if (subCommand === "on") {
      currentGuardEnabled = true;
      saveGuardEnabled(true);
      registerErrorHandlers();

      const lines = [
        "🟢 État : ACTIVÉ",
        `🌊 Anti-flood : ${settings.floodLimit} msg / ${settings.floodWindowMs / 1000}s`,
        "🛡️ Anti-crash : Actif",
        `🐞 Bugs bloqués : ${interceptedBugs}`,
        `🕒 Fuseau : ${zone}`,
        `📅 Heure : ${formatted}`
      ];

      return sendGuardCardOrText({
        api,
        event,
        message,
        title: "ST-BOT GUARD • ON",
        badgeText: "● ACTIVÉ",
        enabled: true,
        metrics: [
          { label: "ÉTAT DU BOUCLIER", value: "ACTIVÉ", color: "#10B981" },
          { label: "ANTI-FLOOD", value: `${settings.floodLimit} msg / ${settings.floodWindowMs / 1000}s`, color: "#38BDF8" },
          { label: "ANTI-CRASH", value: "ACTIF", color: "#10B981" },
          { label: "BUGS BLOQUÉS", value: String(interceptedBugs), color: "#A78BFA" },
          { label: `HORLOGE (${zone})`, value: formatted, color: "#E2E8F0" }
        ],
        fallbackLines: lines
      });
    }

    if (subCommand === "off") {
      currentGuardEnabled = false;
      saveGuardEnabled(false);

      const lines = [
        "🔴 État : DÉSACTIVÉ",
        `🕒 Fuseau : ${zone}`,
        `📅 Heure : ${formatted}`
      ];

      return sendGuardCardOrText({
        api,
        event,
        message,
        title: "ST-BOT GUARD • OFF",
        badgeText: "○ DÉSACTIVÉ",
        enabled: false,
        metrics: [
          { label: "ÉTAT DU BOUCLIER", value: "DÉSACTIVÉ", color: "#EF4444" },
          { label: "ANTI-FLOOD", value: "EN PAUSE", color: "#94A3B8" },
          { label: "ANTI-CRASH", value: "EN PAUSE", color: "#94A3B8" },
          { label: "BUGS BLOQUÉS", value: String(interceptedBugs), color: "#E2E8F0" },
          { label: `HORLOGE (${zone})`, value: formatted, color: "#E2E8F0" }
        ],
        fallbackLines: lines
      });
    }

    const lines = [
      `${currentGuardEnabled ? "🟢" : "🔴"} État : ${currentGuardEnabled ? "ACTIVÉ" : "DÉSACTIVÉ"}`,
      `🌊 Anti-flood : ${settings.floodLimit} msg / ${settings.floodWindowMs / 1000}s`,
      `🐞 Bugs bloqués : ${interceptedBugs}`,
      `🕒 Fuseau : ${zone}`,
      `📅 Heure : ${formatted}`
    ];

    return sendGuardCardOrText({
      api,
      event,
      message,
      title: "ST-BOT GUARD • STATUT",
      badgeText: currentGuardEnabled ? "● ACTIVÉ" : "○ DÉSACTIVÉ",
      enabled: currentGuardEnabled,
      metrics: [
        { label: "ÉTAT DU BOUCLIER", value: currentGuardEnabled ? "ACTIVÉ" : "DÉSACTIVÉ", color: currentGuardEnabled ? "#10B981" : "#EF4444" },
        { label: "ANTI-FLOOD", value: `${settings.floodLimit} msg / ${settings.floodWindowMs / 1000}s`, color: "#38BDF8" },
        { label: "ANTI-CRASH", value: currentGuardEnabled ? "ACTIF" : "EN PAUSE", color: currentGuardEnabled ? "#10B981" : "#94A3B8" },
        { label: "BUGS BLOQUÉS", value: String(interceptedBugs), color: "#A78BFA" },
        { label: `HORLOGE (${zone})`, value: formatted, color: "#E2E8F0" }
      ],
      fallbackLines: lines
    });
  }
};
    
