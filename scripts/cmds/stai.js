"use strict";

const fs = require("fs");
const path = require("path");

const CANDIDATE_PATHS = [
  path.join(process.cwd(), "bot", "stagent.js"),
  path.join(process.cwd(), "stagent.js"),
  path.join(__dirname, "..", "..", "bot", "stagent.js"),
  path.join(__dirname, "stagent.js")
];

const SONIC_DEFAULTS = {
  url: process.env.SONIC_URL || "https://sonic-gpt.vercel.app/v1/chat/completions",
  model: process.env.SONIC_MODEL || "sonicgpt-1",
  key: process.env.SONICGPT_API_KEY || "hg-sonic-CAEG2K7uQn3sxvnso03mHY6uIrsbxjU3RIRLpklX1KM"
};

function applySonicDefaults(forceProvider = true) {
  if (!process.env.SONIC_URL) process.env.SONIC_URL = SONIC_DEFAULTS.url;
  if (!process.env.SONIC_MODEL) process.env.SONIC_MODEL = SONIC_DEFAULTS.model;
  if (!process.env.SONICGPT_API_KEY) process.env.SONICGPT_API_KEY = SONIC_DEFAULTS.key;
  if (!process.env.OPENROUTER_API_KEY) process.env.OPENROUTER_API_KEY = process.env.SONICGPT_API_KEY;
  if (forceProvider || !process.env.STAI_DEFAULT_PROVIDER) {
    process.env.STAI_DEFAULT_PROVIDER = "sonic";
  }
}

function resolveStagentPath() {
  for (const candidate of CANDIDATE_PATHS) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return CANDIDATE_PATHS[0];
}

function syncStagentProvider(stagent, provider = "sonic") {
  if (!stagent) return;
  const normalized = String(provider || "sonic").trim().toLowerCase();
  if (typeof stagent.setProvider === "function") {
    try { stagent.setProvider(normalized); } catch (_) {}
  }
  if (stagent.activeProvider !== undefined) stagent.activeProvider = normalized;
  if (stagent.provider !== undefined) stagent.provider = normalized;
}

function ensureStagent() {
  applySonicDefaults(true);
  if (!global.GoatBot) global.GoatBot = {};
  if (!global.GoatBot.stagent) {
    const stagentPath = resolveStagentPath();
    delete require.cache[require.resolve(stagentPath)];
    global.GoatBot.stagent = require(stagentPath);
  }
  syncStagentProvider(global.GoatBot.stagent, "sonic");
  return global.GoatBot.stagent;
}

function normalizeProviderArgs(params) {
  const args = params?.args;
  if (!Array.isArray(args)) return;

  const idx = args.findIndex(a => a === "-provider" || a === "--provider");
  if (idx === -1) return;

  const next = args[idx + 1];
  if (!next || next.startsWith("openrouter") || next.includes("|")) {
    args[idx + 1] = "sonic";
  }
  process.env.STAI_PROVIDER = args[idx + 1];
  applySonicDefaults(true);
  if (global.GoatBot?.stagent) {
    syncStagentProvider(global.GoatBot.stagent, args[idx + 1]);
  }
}

async function safeReact(api, messageID, emoji) {
  if (!api?.setMessageReaction || !messageID) return;
  try {
    await api.setMessageReaction(emoji, messageID, null, true);
  } catch (_) {}
}

module.exports = {
  config: {
    name: "stai",
    aliases: ["pedro"],
    version: "2.4.1",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 2,
    description: {
      en: "STAI — assistant unique du projet (idées, jeux, cmds, events, réactions et réponses)."
    },
    category: "ai",
    guide: {
      en: "Commande unique : {pn}\n"
        + "• {pn} <idée ou question> : propose des idées + fichier (réagis 👍 pour installer)\n"
        + "• {pn} jeu <thème> : prépare un jeu prêt à installer par réaction\n"
        + "• {pn} -c nom.js <cmd> / -e nom.js <evt> : crée une commande ou un event\n"
        + "• {pn} -fc fichier.js <fix> / -fe fichier.js <fix> : corrige avec rollback auto\n"
        + "• {pn} -read chemin/fichier.js ou {pn} read @fichier.js : lit un fichier\n"
        + "• {pn} -find <mot> : défile dans le dépôt\n"
        + "• {pn} -sh <commande> : exécute un shell\n"
        + "• {pn} -clear : efface la mémoire du chat\n"
        + "Réponds au message pour continuer, ou demande « montre le code » pour voir le JS."
    }
  },

  onLoad: function () {
    try {
      ensureStagent();
    } catch (err) {
      console.error("[STAI] Erreur lors du chargement de bot/stagent.js :", err.message);
    }
  },

  onStart: async function (params) {
    const msgID = params?.event?.messageID;
    await safeReact(params?.api, msgID, "🔍");
    try {
      normalizeProviderArgs(params);
      const stagent = ensureStagent();
      const res = await stagent.handleCommand(params);
      await safeReact(params?.api, msgID, "✅");
      return res;
    } catch (err) {
      await safeReact(params?.api, msgID, "⚠️");
      throw err;
    }
  },

  onReply: async function (params) {
    const { Reply, event } = params;
    if (!Reply || Reply.commandName !== "stai") return;
    if (Reply.author && event.senderID !== Reply.author && !global.utils?.isAdmin?.(event.senderID)) return;

    const msgID = event?.messageID;
    await safeReact(params?.api, msgID, "🔍");
    try {
      applySonicDefaults(true);
      const stagent = ensureStagent();
      const res = await stagent.handleReply(params);
      await safeReact(params?.api, msgID, "✅");
      return res;
    } catch (err) {
      await safeReact(params?.api, msgID, "⚠️");
      throw err;
    }
  },

  onReaction: async function (params) {
    const { Reaction, reaction, event } = params;
    if (!Reaction || Reaction.commandName !== "stai") return;
    if (Reaction.author && event.userID !== Reaction.author && !global.utils?.isAdmin?.(event.userID)) return;
    if (!["👍", "✅", "💙", "❤️"].includes(reaction)) return;

    const msgID = event?.messageID;
    await safeReact(params?.api, msgID, "🔍");
    try {
      applySonicDefaults(true);
      const stagent = ensureStagent();
      if (typeof stagent.handleReaction !== "function") {
        throw new Error("handleReaction indisponible dans bot/stagent.js");
      }
      const res = await stagent.handleReaction(params);
      await safeReact(params?.api, msgID, "✅");
      return res;
    } catch (err) {
      await safeReact(params?.api, msgID, "⚠️");
      return params.message?.reply?.(`Erreur réaction : ${err.message}`);
    }
  }
};
