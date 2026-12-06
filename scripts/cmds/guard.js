const fs = require("fs");
const path = require("path");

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

  return {
    enabled,
    timeZone,
    floodLimit,
    floodWindowMs,
    ownerIds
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

registerErrorHandlers();

module.exports = {
  config: {
    name: "guard",
    aliases: ["protect", "anti-crash"],
    version: "1.3",
    role: 2,
    countDown: 3,
    shortDescription: {
      fr: "Bouclier réservé au créateur (anti-flood, anti-crash, statut)"
    },
    longDescription: {
      fr: "Active ou désactive la protection guard et affiche l'état du bot"
    },
    category: "system"
  },

  onChat: async function ({ api, event }) {
    const { floodLimit, floodWindowMs } = getGuardSettings();
    if (!currentGuardEnabled) return;

    const senderId = event.senderID;
    if (isFlooding(senderId, floodLimit, floodWindowMs)) {
      const msg = buildFrame("ALERTE ANTI-FLOOD", [
        "⚡ Rythme trop rapide détecté",
        `• Limite : ${floodLimit} msg / ${floodWindowMs / 1000}s`,
        "• Calme un peu l'envoi svp"
      ]);
      await api.sendMessage(msg, event.threadID, event.messageID);
    }
  },

  onStart: async function ({ api, event, args }) {
    const settings = getGuardSettings();
    const senderId = String(event.senderID || "");

    if (settings.ownerIds.length > 0 && !settings.ownerIds.includes(senderId)) {
      return api.sendMessage(
        "⛔ Commande réservée au créateur du bot.",
        event.threadID,
        event.messageID
      );
    }

    const subCommand = (args[0] || "status").toLowerCase();
    const { zone, formatted } = formatClock(settings.timeZone);

    if (subCommand === "on") {
      currentGuardEnabled = true;
      saveGuardEnabled(true);
      registerErrorHandlers();
      const msg = buildFrame("ST-BOT GUARD • ON", [
        "🟢 État : ACTIVÉ",
        `🌊 Anti-flood : ${settings.floodLimit} msg / ${settings.floodWindowMs / 1000}s`,
        "🛡️ Anti-crash : Actif",
        `🐞 Bugs bloqués : ${interceptedBugs}`,
        `🕒 Fuseau : ${zone}`,
        `📅 Heure : ${formatted}`
      ]);
      return api.sendMessage(msg, event.threadID, event.messageID);
    }

    if (subCommand === "off") {
      currentGuardEnabled = false;
      saveGuardEnabled(false);
      const msg = buildFrame("ST-BOT GUARD • OFF", [
        "🔴 État : DÉSACTIVÉ",
        `🕒 Fuseau : ${zone}`,
        `📅 Heure : ${formatted}`
      ]);
      return api.sendMessage(msg, event.threadID, event.messageID);
    }

    const msg = buildFrame("ST-BOT GUARD • STATUT", [
      `${currentGuardEnabled ? "🟢" : "🔴"} État : ${currentGuardEnabled ? "ACTIVÉ" : "DÉSACTIVÉ"}`,
      `🌊 Anti-flood : ${settings.floodLimit} msg / ${settings.floodWindowMs / 1000}s`,
      `🐞 Bugs bloqués : ${interceptedBugs}`,
      `🕒 Fuseau : ${zone}`,
      `📅 Heure : ${formatted}`
    ]);
    return api.sendMessage(msg, event.threadID, event.messageID);
  }
};
      
