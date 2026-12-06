const fs = require("fs");
const path = require("path");

const KINSHASA_TZ = "Africa/Kinshasa";
const LOG_FILE = path.join(__dirname, "cache", "guard_crashes.log");

const guardState = {
  enabled: false,
  activatedAt: null,
  crashesCaught: 0,
  lastError: null,
  handlersAttached: false,
  userHits: new Map()
};

function formatKinshasaTime(ts = Date.now()) {
  try {
    return new Date(ts).toLocaleString("fr-CD", {
      timeZone: KINSHASA_TZ,
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
  } catch (_) {
    return new Date(ts).toISOString();
  }
}

function writeCrashLog(entry) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.appendFileSync(LOG_FILE, `${JSON.stringify(entry)}\n`, "utf8");
  } catch (_) {}
}

function isIgnorableNetworkError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  const code = String(err?.code || "").toUpperCase();
  return (
    ["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "EPIPE"].includes(code) ||
    msg.includes("socket hang up") ||
    msg.includes("timed out") ||
    msg.includes("network error")
  );
}

async function notifyAdmins(api, text) {
  const admins = Array.isArray(global?.GoatBot?.config?.adminBot)
    ? global.GoatBot.config.adminBot
    : [];
  if (!api || typeof api.sendMessage !== "function" || !admins.length) return;

  for (const adminID of admins) {
    try {
      await api.sendMessage(text, adminID);
    } catch (_) {}
  }
}

function attachProcessGuards(api) {
  if (guardState.handlersAttached) return;
  guardState.handlersAttached = true;

  let lastAlertTime = 0;

  const handleFatal = async (source, err) => {
    const errMsg = err?.stack || err?.message || String(err);
    console.error(`[GUARD - ${source}]`, errMsg);

    if (!guardState.enabled) return;

    const time = formatKinshasaTime(Date.now());
    const message = String(err?.message || err || "Erreur inconnue").slice(0, 300);

    guardState.crashesCaught += 1;
    guardState.lastError = { source, message, time };
    writeCrashLog({ time, source, message });

    const now = Date.now();
    if (!isIgnorableNetworkError(err) && now - lastAlertTime > 15000) {
      lastAlertTime = now;
      await notifyAdmins(
        api,
        `🛡️ **GUARD — Bug intercepté**\n` +
          `• Source : ${source}\n` +
          `• Heure (Kinshasa) : ${time}\n` +
          `• Détail : ${message}`
      );
    }
  };

  process.on("uncaughtException", (err) => {
    handleFatal("uncaughtException", err);
  });

  process.on("unhandledRejection", (reason) => {
    handleFatal("unhandledRejection", reason);
  });
}

module.exports = {
  config: {
    name: "guard",
    aliases: ["shield", "protect"],
    version: "1.1.0",
    author: "Pedri",
    countDown: 3,
    role: 2,
    description: "Activer manuellement la protection anti-crash et surveillance du bot",
    category: "owner",
    guide: {
      fr:
        "{pn} on [maxMsg] [fenetreSec] — Activer la sécurité (défaut : 8 msg / 5s)\n" +
        "{pn} off — Désactiver la sécurité\n" +
        "{pn} status — Voir l'état et les bugs interceptés\n" +
        "{pn} check — Vérifier la session / API"
    }
  },

  onStart: async function ({ message, args, api }) {
    const sub = String(args[0] || "").toLowerCase().trim();
    const nowStr = formatKinshasaTime(Date.now());

    if (!sub || sub === "status") {
      const statusLabel = guardState.enabled ? "🟢 ACTIVÉ" : "🔴 DÉSACTIVÉ";
      let msg =
        `🛡️ **STATUT GUARD**\n\n` +
        `• État : ${statusLabel}\n` +
        `• Activé le (Kinshasa) : ${guardState.activatedAt || "Non activé"}\n` +
        `• Bugs interceptés : ${guardState.crashesCaught}\n` +
        `• Heure actuelle (Kinshasa) : ${nowStr}`;

      if (guardState.lastError) {
        msg +=
          `\n\n⚠️ **Dernier bug**\n` +
          `• Source : ${guardState.lastError.source}\n` +
          `• Heure : ${guardState.lastError.time}\n` +
          `• Message : ${guardState.lastError.message}`;
      }

      return message.reply(msg);
    }

    if (sub === "on" || sub === "enable" || sub === "start") {
      const maxMsg = Math.max(2, parseInt(args[1], 10) || 8);
      const windowSec = Math.max(1, parseInt(args[2], 10) || 5);

      attachProcessGuards(api);
      guardState.enabled = true;
      guardState.activatedAt = nowStr;
      guardState.maxMsg = maxMsg;
      guardState.windowMs = windowSec * 1000;

      return message.reply(
        `🛡️ **GUARD ACTIVÉ**\n\n` +
          `• Anti-crash : Actif\n` +
          `• Anti-flood : ${maxMsg} msg / ${windowSec}s\n` +
          `• Heure (Kinshasa) : ${nowStr}`
      );
    }

    if (sub === "off" || sub === "disable" || sub === "stop") {
      guardState.enabled = false;
      return message.reply(`⚪ **GUARD DÉSACTIVÉ** (${nowStr})`);
    }

    if (sub === "check") {
      const hasApi = Boolean(api && typeof api.sendMessage === "function");
      const uid = typeof api?.getCurrentUserID === "function" ? api.getCurrentUserID() : "Inconnu";
      return message.reply(
        `🔍 **DIAGNOSTIC**\n\n` +
          `• Guard : ${guardState.enabled ? "Actif" : "Inactif"}\n` +
          `• API : ${hasApi ? "OK" : "Indisponible"}\n` +
          `• Compte ID : ${uid}\n` +
          `• Heure (Kinshasa) : ${nowStr}`
      );
    }

    return message.reply("❌ Paramètre invalide. Utilise : `on`, `off`, `status` ou `check`.");
  },

  onChat: async function ({ event, message }) {
    if (!guardState.enabled) return;

    const senderID = String(event?.senderID || "");
    if (!senderID) return;

    const now = Date.now();
    const windowMs = guardState.windowMs || 5000;
    const maxMsg = guardState.maxMsg || 8;

    const hits = (guardState.userHits.get(senderID) || []).filter((t) => now - t < windowMs);
    hits.push(now);
    guardState.userHits.set(senderID, hits);

    if (hits.length === maxMsg + 1) {
      try {
        await message.reply("⏳ Doucement ! Trop de messages en peu de temps.");
      } catch (_) {}
    }
  }
};
      
