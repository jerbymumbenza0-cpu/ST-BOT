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

module.exports = {
  config: {
    name: "stai",
    aliases: ["tamimai", "codex", "stagent"],
    version: "2.2.1",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 2,
    description: {
      en: "STAI — full project AI agent. Shell, files, web, GIF, auto-install, full bot API, multi-provider (default: sonic)."
    },
    category: "ai",
    guide: {
      en: "{pn} <prompt>\n"
        + "{pn} read @login.js @account.txt\n"
        + "{pn} find <filename>\n"
        + "{pn} commands | events\n"
        + "{pn} -c name.js <create command>\n"
        + "{pn} -e name.js <create event>\n"
        + "{pn} -fc file.js <fix command>\n"
        + "{pn} -fe file.js <fix event>\n"
        + "{pn} -sh <shell command>\n"
        + "{pn} -read path/to/file\n"
        + "{pn} -provider sonic|gemini|openrouter|groq|stfree\n"
        + "{pn} -clear\n"
        + "Reply to any STAI message to continue same chat."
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
    normalizeProviderArgs(params);
    const stagent = ensureStagent();
    return stagent.handleCommand(params);
  },

  onReply: async function (params) {
    const { Reply, event } = params;
    if (!Reply || Reply.commandName !== "stai") return;
    if (Reply.author && event.senderID !== Reply.author && !global.utils?.isAdmin?.(event.senderID)) return;

    applySonicDefaults(true);
    const stagent = ensureStagent();
    return stagent.handleReply(params);
  }
};
