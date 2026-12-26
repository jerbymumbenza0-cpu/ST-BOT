"use strict";

const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs-extra");
const path = require("path");
const { exec } = require("child_process");

const WORKDIR = process.cwd();
const COMMANDS_DIR = path.join(WORKDIR, "scripts", "cmds");
const EVENTS_DIR = path.join(WORKDIR, "scripts", "events");

const SONIC_DEFAULT_URL = "https://sonic-gpt.vercel.app/v1/chat/completions";
const SONIC_DEFAULT_MODEL = "sonicgpt-1";
const SONIC_DEFAULT_KEY = "hg-sonic-_vayWAGjhXzWscAgqXriT8nhm74HBPq30px0hUoEm_c";

const INSTALL_EMOJIS = new Set(["👍", "✅", "❤️", "❤", "🔥", "👌"]);

const SCRIPT_MAP = {
  a: "ᥲ", b: "ᖯ", c: "ᥴ", d: "ᑯ", e: "ᥱ", f: "𝖿", g: "ɠ", h: "һ", i: "і",
  j: "ȷ", k: "ƙ", l: "ᥣ", m: "m", n: "ᥒ", o: "᥆", p: "⍴", q: "q", r: "r",
  s: "s", t: "𝗍", u: "ᥙ", v: "᥎", w: "w", x: "x", y: "ᥡ", z: "z",
  A: "ᥲ", B: "ᖯ", C: "ᥴ", D: "ᑯ", E: "ᥱ", F: "𝖿", G: "ɠ", H: "һ", I: "і",
  J: "ȷ", K: "ƙ", L: "ᥣ", M: "m", N: "ᥒ", O: "᥆", P: "⍴", Q: "q", R: "r",
  S: "s", T: "𝗍", U: "ᥙ", V: "᥎", W: "w", X: "x", Y: "ᥡ", Z: "z",
  é: "ᥱ́", è: "ᥱ̀", ê: "ᥱ̂", ë: "ᥱ̈", à: "ᥲ̀", â: "ᥲ̂", ç: "ᥴ̧",
  î: "і̂", ï: "ї", ô: "᥆̂", ù: "ᥙ̀", û: "ᥙ̂", ü: "ᥙ̈"
};

function stylizeText(text) {
  const input = String(text ?? "");
  if (!input) return input;
  const trimmed = input.trim();
  if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
    return input;
  }

  const parts = input.split(/(```[\s\S]*?```|`[^`]*`|https?:\/\/\S+)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return [...part].map(ch => SCRIPT_MAP[ch] || ch).join("");
    })
    .join("");
}
const DEFAULT_CONFIG = {
  enable: true,
  provider: "sonic",
  stylizeMessages: true,
  sonic: {
    url: process.env.SONIC_URL || SONIC_DEFAULT_URL,
    apiKey: process.env.SONICGPT_API_KEY || SONIC_DEFAULT_KEY,
    model: process.env.SONIC_MODEL || SONIC_DEFAULT_MODEL,
    temperature: 0.45,
    maxTokens: 4000
  },
  openrouter: {
    apiKey: "",
    model: "google/gemini-2.5-flash",
    siteUrl: "https://github.com/sheikhtamimlover/ST-BOT",
    title: "STAI",
    temperature: 0.45,
    maxTokens: 4000,
    reasoningEffort: "medium"
  },
  groq: {
    apiKey: "",
    model: "qwen/qwen3-32b",
    temperature: 0.6,
    maxTokens: 1024,
    topP: 0.95,
    maxProjectContextChars: 2000,
    maxMemoryMessages: 3
  },
  stfree: {
    model: "@cf/openai/gpt-oss-120b",
    accountId: "",
    apiToken: ""
  },
  maxToolRounds: 4,
  maxProjectContextChars: 36000,
  maxFileChars: 52000,
  maxSearchFiles: 200,
  maxSearchResults: 30,
  maxImages: 2,
  maxMemoryMessages: 12,
  shellTimeoutMs: 45000,
  shellMaxBuffer: 1024 * 1024 * 2,
  replyChunkSize: 1800,
  allowShell: true,
  allowFileRead: true,
  allowFileWrite: true,
  allowApiTools: true,
  allowWebSearch: true,
  allowMatureLanguage: true,
  saveChatHistory: true
};

function getAgentConfig() {
  const cfg = global.GoatBot?.config?.stai || {};
  const merged = { ...DEFAULT_CONFIG, ...cfg };
  merged.provider = (cfg.provider && String(cfg.provider).trim())
    ? String(cfg.provider).trim().toLowerCase()
    : "sonic";
  for (const provider of ["sonic", "openrouter", "groq", "stfree"]) {
    merged[provider] = { ...(DEFAULT_CONFIG[provider] || {}), ...(cfg[provider] || {}) };
  }
  if (!merged.sonic.apiKey) merged.sonic.apiKey = SONIC_DEFAULT_KEY;
  if (!merged.sonic.url) merged.sonic.url = SONIC_DEFAULT_URL;
  if (!merged.sonic.model) merged.sonic.model = SONIC_DEFAULT_MODEL;
  return merged;
}

function truncate(text, max) {
  text = String(text || "");
  if (text.length <= max) return text;
  return text.slice(0, max) + `\n...[tronqué de ${text.length - max} caractères]`;
}

function normalizeSlash(value) {
  return String(value || "").replace(/\\/g, "/");
}

function workspacePath(input) {
  const abs = path.resolve(WORKDIR, input || ".");
  const rel = path.relative(WORKDIR, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Le chemin est en dehors de l'espace de travail du projet.");
  }
  return abs;
}

function relativePath(abs) {
  return normalizeSlash(path.relative(WORKDIR, abs));
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractPathRefs(text) {
  const refs = [];
  const re = /@(?:"([^"]+)"|'([^']+)'|([^\s,;]+))/g;
  let match;
  while ((match = re.exec(String(text || "")))) {
    const raw = (match[1] || match[2] || match[3] || "").trim();
    if (raw && !raw.startsWith("http")) refs.push(raw.replace(/[)\].,;:!?]+$/g, ""));
  }
  return [...new Set(refs)];
}

function extractReactionEmoji(text) {
  const cleaned = String(text || "").replace(/<@!?\d+>/g, "").trim();
  const pictos = cleaned.match(/\p{Extended_Pictographic}/gu);
  if (pictos && pictos.length) return pictos[pictos.length - 1];
  if (/\b(amour|love|aime|coeur)\b/i.test(cleaned)) return "❤️";
  if (/\b(haha|lol|mdr|rire)\b/i.test(cleaned)) return "😆";
  if (/\b(triste|sad|pleure)\b/i.test(cleaned)) return "😢";
  if (/\b(colère|colere|énervé|angry)\b/i.test(cleaned)) return "😡";
  return "👍";
}

function stripCodeFence(text) {
  text = String(text || "").trim();
  const fence = text.match(/```(?:javascript|js)?\s*([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  return text;
}

function isTextFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return [
    ".js", ".mjs", ".cjs", ".json", ".md", ".txt", ".css", ".eta",
    ".html", ".yml", ".yaml", ".nix", ".env", ".ts", ".tsx", ".jsx"
  ].includes(ext);
}
function safeBaseName(name, fallback = "stai_item") {
  let base = String(name || "")
    .replace(/\.js$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 16);
  if (!base) base = fallback;
  if (/^\d/.test(base)) base = `st${base}`;
  return base;
}

function slugFromPrompt(prompt, fallback) {
  const stop = new Set([
    "fais", "faire", "cree", "creer", "construis", "ajoute", "ajouter",
    "nouveau", "nouvelle", "commande", "cmd", "evenement", "event", "pour",
    "avec", "utilise", "utiliser", "un", "une", "le", "la", "les", "de",
    "du", "des", "dans", "sur", "mon", "ma", "mes", "qui", "que", "ce",
    "cette", "bot", "utilisateur", "groupe", "chat", "message", "msg",
    "reponds", "envoie", "envoyer", "affiche", "afficher", "montre",
    "montrer", "retourne", "verifie"
  ]);
  const words = String(prompt || "")
    .toLowerCase()
    .match(/[a-z0-9]+/g);
  const useful = (words || []).filter(w => w.length > 2 && !stop.has(w)).slice(0, 2);
  return safeBaseName(useful.join("_") || fallback || "stai_cmd", fallback);
}

function splitMessage(text, size) {
  text = String(text || "");
  if (text.length <= size) return [text || "Aucune réponse."];
  const chunks = [];
  let rest = text;
  while (rest.length > size) {
    let cut = rest.lastIndexOf("\n", size);
    if (cut < size * 0.45) cut = rest.lastIndexOf(" ", size);
    if (cut < size * 0.45) cut = size;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function redactSecrets(value, depth = 0) {
  if (depth > 5) return "[ProfondeurMax]";
  if (Array.isArray(value)) return value.slice(0, 30).map(v => redactSecrets(v, depth + 1));
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    const k = key.toLowerCase();
    if (
      k.includes("key") || k.includes("token") || k.includes("secret") ||
      k.includes("password") || k.includes("cookie") || k.includes("appstate")
    ) {
      out[key] = val ? "[MASQUÉ]" : val;
    } else {
      out[key] = redactSecrets(val, depth + 1);
    }
  }
  return out;
}

function redactSensitiveText(relPath, content) {
  const rel = String(relPath || "").toLowerCase();
  if (!/(config|account|cookie|fbstate|state|session|token|secret|password|credential)/.test(rel)) {
    return content;
  }
  return sanitizeSecrets(content);
}

function sanitizeSecrets(content) {
  let text = String(content || "");
  text = text.replace(/hg-sonic-[a-z0-9_-]+/gi, "[CLE_SONIC_MASQUEE]");
  text = text.replace(/sk-or-v1-[a-z0-9]+/gi, "[CLE_OPENROUTER_MASQUEE]");
  text = text.replace(/("[^"]*(?:apiKey|token|secret|password|cookie|xs|c_user|datr|fr|sb)[^"]*"\s*:\s*)"[^"]*"/gi, '$1"[MASQUÉ]"');
  text = text.replace(/((?:apiKey|token|secret|password|cookie|xs|c_user|datr|fr|sb)\s*=\s*)[^\s;]+/gi, "$1[MASQUÉ]");
  return text;
}

function providerMessageFromResponse(data) {
  if (!data) return "";
  if (typeof data === "string") return sanitizeSecrets(data);
  const message = data.error?.message || data.message || data.error;
  if (typeof message === "string") return sanitizeSecrets(message);
  return sanitizeSecrets(JSON.stringify(redactSecrets(data)).slice(0, 600));
}

function formatStaiError(err) {
  if (err?.response) {
    const status = err.response.status;
    const statusText = err.response.statusText ? ` ${err.response.statusText}` : "";
    const providerText = providerMessageFromResponse(err.response.data);

    if (status === 401 || status === 403) {
      return [
        `Erreur fournisseur STAI ${status}${statusText} : la clé API a été refusée.`,
        "Vérifie la clé dans config.stai.sonic.apiKey (ou le fournisseur actif), puis redémarre le bot.",
        providerText ? `Réponse du fournisseur : ${providerText}` : ""
      ].filter(Boolean).join("\n");
    }

    if (status === 402) {
      return [
        `Erreur fournisseur STAI 402${statusText} : paiement ou crédits requis.`,
        "Repasse sur Sonic (!stai -provider sonic) ou recharge ton compte, puis redémarre le bot.",
        providerText ? `Réponse du fournisseur : ${providerText}` : ""
      ].filter(Boolean).join("\n");
    }

    if (status === 404) {
      return [
        `Erreur fournisseur STAI 404${statusText} : modèle introuvable ou indisponible.`,
        "Vérifie la configuration du modèle, puis redémarre le bot.",
        providerText ? `Réponse du fournisseur : ${providerText}` : ""
      ].filter(Boolean).join("\n");
    }

    if (status === 429) {
      return [
        `Erreur fournisseur STAI 429${statusText} : limite de requêtes atteinte.`,
        "Patiente un instant ou change de clé/modèle.",
        providerText ? `Réponse du fournisseur : ${providerText}` : ""
      ].filter(Boolean).join("\n");
    }

    return [
      `Erreur fournisseur STAI ${status}${statusText}.`,
      providerText ? `Réponse du fournisseur : ${providerText}` : ""
    ].filter(Boolean).join("\n");
  }

  if (err?.request && !err.response) {
    return "Échec de la requête vers le fournisseur STAI : aucune réponse reçue. Vérifie la connexion Internet et réessaie.";
  }

  return `Erreur STAI : ${sanitizeSecrets(err?.message || String(err))}`;
}

function parseJsonObject(text) {
  let raw = String(text || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  raw = stripCodeFence(raw);
  try {
    return JSON.parse(raw);
  } catch (_) {
    const first = raw.indexOf("{");
    const last = raw.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(raw.slice(first, last + 1));
      } catch (_) {
        return null;
      }
    }
  }
  return null;
}

function stripThinkBlocks(text) {
  return String(text || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function firstConfigName(code, fallback) {
  const match = String(code || "").match(/\bname\s*:\s*["'`]([^"'`]+)["'`]/);
  return safeBaseName(match && match[1], fallback);
}

function replaceConfigName(code, name) {
  if (!/\bname\s*:\s*["'`][^"'`]+["'`]/.test(code)) return code;
  return code.replace(/\bname\s*:\s*["'`][^"'`]+["'`]/, `name: "${name}"`);
}

function extractConfigSummary(code) {
  const text = String(code || "");
  const category = (text.match(/\bcategory\s*:\s*["'`]([^"'`]+)["'`]/) || [])[1] || "général";
  const role = (text.match(/\brole\s*:\s*(\d+)/) || [])[1] || "0";
  const cooldown = (text.match(/\bcountDown\s*:\s*(\d+)/) || [])[1] || "3";
  return { category, role, cooldown };
}

function ensureJsFileName(name) {
  return `${safeBaseName(name)}.js`;
}

function getDirForFolder(folder) {
  return folder === "events" ? EVENTS_DIR : COMMANDS_DIR;
}
class STAgent {
  constructor(params = {}) {
    this.params = params;
    this.config = getAgentConfig();
    this.provider = "sonic";
    this.activeProvider = "sonic";
    if (this.config.provider && ["sonic", "openrouter", "groq", "stfree"].includes(this.config.provider)) {
      this.provider = this.config.provider;
      this.activeProvider = this.config.provider;
    }
  }

  setProvider(provider) {
    const normalized = String(provider || "sonic").trim().toLowerCase() || "sonic";
    this.provider = normalized;
    this.activeProvider = normalized;
    if (global.GoatBot?.config?.stai) {
      global.GoatBot.config.stai.provider = normalized;
    }
    this.config = getAgentConfig();
  }

  formatOut(text) {
    if (this.config.stylizeMessages === false) return text;
    return stylizeText(text);
  }

  pendingStore() {
    if (!global.GoatBot.staiPending) global.GoatBot.staiPending = new Map();
    return global.GoatBot.staiPending;
  }

  async handle(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();

    if (this.config.enable === false) {
      return params.message.reply(this.formatOut("STAI est désactivé dans config.json."));
    }

    const intent = this.parseIntent(params.args || [], params.event || {});
    if (intent.type === "help") return this.sendHelp();
    if (intent.type === "clear_history") return this.clearSessionHistory();

    const _provider = this.config.provider || "sonic";
    const _pc = this.getProviderConfig();
    const _hasKey = (
      _provider === "sonic" ||
      (_provider === "openrouter" && (_pc.apiKey || this.config.apiKey || process.env.OPENROUTER_API_KEY)) ||
      (_provider === "groq" && (_pc.apiKey || process.env.GROQ_API_KEY)) ||
      (_provider === "stfree" && _pc.accountId && _pc.apiToken)
    );
    if (!_hasKey) {
      const hints = {
        sonic: "config.stai.sonic.apiKey",
        openrouter: "config.stai.openrouter.apiKey",
        groq: "config.stai.groq.apiKey",
        stfree: "config.stai.stfree.accountId + apiToken"
      };
      return params.message.reply(this.formatOut(`Identifiants STAI manquants pour ${_provider}. Configure ${hints[_provider] || "le fournisseur"} puis redémarre le bot.`));
    }

    try {
      let result;
      if (intent.type === "create_command") {
        result = await this.stageCreateItem("cmds", intent);
      } else if (intent.type === "create_event") {
        result = await this.stageCreateItem("events", intent);
      } else if (intent.type === "fix_command") {
        result = await this.stageFixItems("cmds", intent);
      } else if (intent.type === "fix_event") {
        result = await this.stageFixItems("events", intent);
      } else if (intent.type === "read_file") {
        result = await this.directRead(intent.path);
      } else if (intent.type === "find_file") {
        result = await this.directFind(intent.query);
      } else if (intent.type === "inventory") {
        result = await this.directInventory(intent.kind);
      } else if (intent.type === "identity") {
        result = await this.directIdentity();
      } else if (intent.type === "shell") {
        result = { text: await this.runShell(intent.command), registerReply: false };
      } else if (intent.type === "unsend_reply") {
        await params.api.unsendMessage(intent.messageID);
        result = { text: `Message supprimé : ${intent.messageID}`, registerReply: false };
      } else if (intent.type === "react_reply") {
        await params.api.setMessageReaction(intent.emoji, intent.messageID, null, true);
        result = { text: `Réaction ${intent.emoji} ajoutée au message.`, registerReply: false };
      } else if (intent.type === "switch_provider") {
        result = await this.switchProvider(intent.provider);
      } else {
        result = await this.chat(intent.prompt);
      }

      return this.sendText(
        result.text || result,
        result.registerReply !== false,
        result.history || null,
        result.pendingDraft || null
      );
    } catch (err) {
      return this.sendText(formatStaiError(err), false);
    }
  }

  async handleReply(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();
    const prompt = params.event?.body || "";
    if (!prompt.trim()) return;

    const replyData = params.Reply || {};
    if (replyData.type === "pending_draft" && replyData.draftId) {
      return this.handleDraftReply(replyData.draftId, prompt.trim());
    }

    try {
      const reply = await this.chat(prompt, replyData.history || []);
      return this.sendText(reply.text, true, reply.history);
    } catch (err) {
      return this.sendText(formatStaiError(err), false);
    }
  }

  async handleReaction(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();
    const event = params.event || {};
    const reaction = String(event.reaction || "").trim();
    const messageID = event.messageID;
    if (!messageID) return;

    const pending = this.pendingStore().get(messageID);
    if (!pending) return;

    if (pending.author && String(event.userID) !== String(pending.author)) {
      return;
    }

    if (INSTALL_EMOJIS.has(reaction)) {
      return this.installDraft(messageID, pending);
    }
  }

  sessionKey() {
    const event = this.params.event || {};
    return `${event.threadID || "unknown"}:${event.senderID || event.userID || "unknown"}`;
  }

  memoryStore() {
    if (!global.GoatBot.staiMemory) global.GoatBot.staiMemory = new Map();
    return global.GoatBot.staiMemory;
  }

  getSessionHistory() {
    return this.memoryStore().get(this.sessionKey()) || [];
  }

  setSessionHistory(history) {
    const trimmed = this.normalizeHistory(history).slice(-this.config.maxMemoryMessages);
    this.memoryStore().set(this.sessionKey(), trimmed);
    return trimmed;
  }

  async switchProvider(provider) {
    const valid = ["sonic", "openrouter", "groq", "stfree"];
    const labels = {
      sonic: "Sonic GPT (par défaut)",
      openrouter: "OpenRouter (openrouter.ai)",
      groq: "Groq (console.groq.com)",
      stfree: "StFree (Cloudflare AI)"
    };
    if (!provider || !valid.includes(provider)) {
      const current = this.config.provider || "sonic";
      const pc = this.getProviderConfig();
      return {
        text: [
          `Fournisseur actuel : ${current} — ${labels[current] || current}`,
          `Modèle actuel : ${pc.model || "(par défaut)"}`,
          "",
          "Fournisseurs valides :",
          "  sonic      — Sonic GPT (par défaut)",
          "  openrouter — openrouter.ai",
          "  groq       — console.groq.com",
          "  stfree     — Cloudflare Workers AI",
          "",
          "Utilisation : !stai -provider sonic | openrouter | groq | stfree"
        ].join("\n"),
        registerReply: false
      };
    }
    this.setProvider(provider);
    const pc = this.getProviderConfig();
    return {
      text: `✅ Fournisseur STAI changé vers "${provider}" (${labels[provider]}).\nModèle : ${pc.model || "(par défaut)"}`,
      registerReply: false
    };
  }

  async clearSessionHistory() {
    this.memoryStore().delete(this.sessionKey());
    return this.params.message.reply(this.formatOut("Mémoire de STAI effacée pour cette discussion. Nouveau contexte démarré."));
  }
  parseIntent(args, event) {
    const first = (args[0] || "").toLowerCase();
    const rest = args.slice(1);
    const promptFromArgs = args.join(" ").trim();
    const replyBody = event.messageReply?.body || "";

    if (first === "help" || first === "aide" || first === "-h" || first === "--help") {
      return { type: "help" };
    }
    if (first === "-clear" || first === "--clear" || first === "clear" || first === "effacer") {
      return { type: "clear_history" };
    }

    if (!first) {
      if (!promptFromArgs && !replyBody) return { type: "help" };
    }

    if (["-c", "--command", "createcmd", "cmdcreate"].includes(first)) {
      const parsed = this.parseCreate(rest, "commande");
      return { type: "create_command", ...parsed };
    }
    if (["-e", "--event", "createevent", "eventcreate"].includes(first)) {
      const parsed = this.parseCreate(rest, "événement");
      return { type: "create_event", ...parsed };
    }
    if (["-fc", "--fix-command", "fixcmd"].includes(first)) {
      const parsed = this.parseFix(rest, "cmds");
      return { type: "fix_command", ...parsed };
    }
    if (["-fe", "--fix-event", "fixevent"].includes(first)) {
      const parsed = this.parseFix(rest, "events");
      return { type: "fix_event", ...parsed };
    }
    if (promptFromArgs && event.messageReply?.messageID && /(unsend|delete|remove|supprime|supprimer|efface|effacer)\s+(ce\s+|this\s+)?(msg|message)/i.test(promptFromArgs)) {
      return { type: "unsend_reply", messageID: event.messageReply.messageID };
    }
    if (promptFromArgs && event.messageReply?.messageID && /\b(react|reaction|réagis|reagis|réaction)\b/i.test(promptFromArgs)) {
      return { type: "react_reply", messageID: event.messageReply.messageID, emoji: extractReactionEmoji(promptFromArgs) };
    }

    if (["-read", "--read", "lire"].includes(first)) {
      return { type: "read_file", path: rest.join(" ").trim() };
    }
    if (first === "read" && extractPathRefs(promptFromArgs).length) {
      return { type: "read_file", path: extractPathRefs(promptFromArgs).map(ref => `@${ref}`).join(" ") };
    }
    if (["-find", "--find", "find", "searchfile", "where", "trouve", "chercher"].includes(first)) {
      return { type: "find_file", query: rest.join(" ").trim() };
    }
    if (["commands", "cmds", "commandlist", "cmdlist", "commandes"].includes(first)) {
      return { type: "inventory", kind: "commands" };
    }
    if (["events", "eventlist", "evenements"].includes(first)) {
      return { type: "inventory", kind: "events" };
    }
    if (/\b(mon|ma)\s+(uid|id|nom)\b|\bqui\s+suis[- ]je\b|\bwhoami\b/i.test(promptFromArgs)) {
      return { type: "identity" };
    }
    if (["-sh", "--shell", "shell"].includes(first)) {
      return { type: "shell", command: rest.join(" ").trim() };
    }
    if (["-provider", "--provider", "provider", "fournisseur"].includes(first)) {
      return { type: "switch_provider", provider: (rest[0] || "").toLowerCase().trim() };
    }

    return {
      type: "chat",
      prompt: promptFromArgs || replyBody || "Présente-toi et explique ce que tu peux faire dans ce bot."
    };
  }

  parseCreate(rest, itemType) {
    let prompt = rest.join(" ").trim();
    let names = [];

    if (rest[0] && (rest[0].endsWith(".js") || rest[0].includes(","))) {
      names = rest[0].split(",").map(v => safeBaseName(v)).filter(Boolean);
      prompt = rest.slice(1).join(" ").trim();
    }

    const tagged = prompt.match(/\b(?:name|names|file|called|named|nom|fichier)\s*[:=]\s*([a-zA-Z0-9_, .-]+)/i);
    if (!names.length && tagged) {
      names = tagged[1]
        .split(/[, ]+/)
        .map(v => safeBaseName(v))
        .filter(Boolean)
        .slice(0, 5);
    }

    if (!prompt) prompt = `Crée une ${itemType} utile en français.`;
    if (!names.length) names = [slugFromPrompt(prompt, itemType === "événement" ? "stai_event" : "stai_cmd")];

    return { prompt, names };
  }

  parseFix(rest, folder) {
    const dir = getDirForFolder(folder);
    let dirFiles = [];
    try { dirFiles = fs.readdirSync(dir).filter(f => f.endsWith(".js")); } catch (_) {}
    const findFile = (token) => {
      const clean = token.replace(/,$/, "").trim();
      if (!clean) return null;
      const exact = clean.endsWith(".js") ? clean : `${clean}.js`;
      if (dirFiles.includes(exact)) return exact;
      const lower = exact.toLowerCase();
      return dirFiles.find(f => f.toLowerCase() === lower) || null;
    };
    const files = [];
    let index = 0;
    for (; index < rest.length; index++) {
      const found = findFile(rest[index]);
      if (found) {
        files.push(found);
      } else {
        break;
      }
    }
    return {
      files,
      prompt: rest.slice(index).join(" ").trim() || "Corrige les bugs, erreurs de syntaxe et problèmes de compatibilité tout en conservant le comportement."
    };
  }

  async sendHelp() {
    const prefix = this.params.prefix || global.GoatBot?.config?.prefix || "!";
    const text = [
      "STAI — Agent intelligent du bot",
      "Fournisseur par défaut : Sonic",
      "",
      `${prefix}stai <demande>`,
      `${prefix}stai -c nom.js <description de la commande>`,
      `${prefix}stai -e nom.js <description de l'événement>`,
      `${prefix}stai -fc fichier1.js fichier2.js <modification ou correction>`,
      `${prefix}stai -fe event1.js <modification ou correction>`,
      `${prefix}stai -read chemin/vers/fichier.js`,
      `${prefix}stai -find <nom du fichier>`,
      `${prefix}stai -sh <commande shell>`,
      `${prefix}stai -clear`,
      `${prefix}stai -provider <sonic|openrouter|groq|stfree>`,
      "",
      "Réponds à un message de STAI pour continuer la même discussion. Réponds à une image ou envoie une image avec ta demande pour l'analyser."
    ].join("\n");
    return this.params.message.reply(this.formatOut(text));
  }

  async sendText(text, registerReply = false, history = null, pendingDraft = null) {
    const formatted = this.formatOut(text);
    const chunks = splitMessage(formatted, this.config.replyChunkSize);
    let firstInfo = null;
    for (let i = 0; i < chunks.length; i++) {
      if (i === 0) {
        firstInfo = await this.params.message.reply(chunks[i]);
      } else {
        await this.params.message.send(chunks[i]);
      }
    }

    const msgID = firstInfo?.messageID;
    if (pendingDraft && msgID) {
      this.pendingStore().set(msgID, pendingDraft);
      global.GoatBot.onReply.set(msgID, {
        commandName: "stai",
        messageID: msgID,
        author: this.params.event.senderID,
        type: "pending_draft",
        draftId: msgID
      });
    } else if (registerReply && msgID) {
      global.GoatBot.onReply.set(msgID, {
        commandName: "stai",
        messageID: msgID,
        author: this.params.event.senderID,
        type: "chat",
        history: history || []
      });
    }
    return firstInfo;
  }
  getProviderConfig() {
    const provider = this.config.provider || "sonic";
    return this.config[provider] || {};
  }

  async callProvider(messages, options = {}) {
    const provider = this.config.provider || "sonic";
    if (provider === "sonic") return this.callSonic(messages, options);
    if (provider === "groq") return this.callGroq(messages, options);
    if (provider === "stfree") return this.callStFree(messages, options);
    return this.callOpenRouter(messages, options);
  }

  async callSonic(messages, options = {}) {
    const pc = this.config.sonic || {};
    const url = pc.url || process.env.SONIC_URL || SONIC_DEFAULT_URL;
    const apiKey = pc.apiKey || process.env.SONICGPT_API_KEY || SONIC_DEFAULT_KEY;
    const model = options.model || pc.model || process.env.SONIC_MODEL || SONIC_DEFAULT_MODEL;
    const safeMessages = messages.map(m => ({
      role: m.role,
      content: typeof m.content === "string" ? m.content : JSON.stringify(m.content)
    }));

    const response = await axios.post(
      url,
      {
        model,
        messages: safeMessages,
        temperature: options.temperature ?? pc.temperature ?? 0.45,
        max_tokens: options.maxTokens || pc.maxTokens || 4000,
        stream: false
      },
      {
        timeout: options.timeout || 120000,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        }
      }
    );

    const content =
      response.data?.choices?.[0]?.message?.content ??
      response.data?.choices?.[0]?.delta?.content ??
      response.data?.output_text ??
      "";
    if (!String(content).trim()) throw new Error("Sonic a renvoyé une réponse vide.");
    return String(content);
  }

  async callOpenRouter(messages, options = {}) {
    const pc = this.getProviderConfig();
    const apiKey = pc.apiKey || this.config.apiKey || process.env.OPENROUTER_API_KEY;
    if (!apiKey) throw new Error("Clé API OpenRouter manquante.");
    const response = await axios.post(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        model: options.model || pc.model || "google/gemini-2.5-flash",
        messages,
        temperature: options.temperature ?? pc.temperature ?? 0.45,
        max_completion_tokens: options.maxTokens || pc.maxTokens || 4000,
        top_p: 1,
        stream: true,
        reasoning_effort: options.reasoningEffort || pc.reasoningEffort || "medium",
        stop: null
      },
      {
        timeout: options.timeout || 120000,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": pc.siteUrl || "https://github.com/sheikhtamimlover/ST-BOT",
          "X-Title": pc.title || "STAI"
        },
        responseType: "stream"
      }
    );

    return new Promise((resolve, reject) => {
      let collected = "";
      response.data.on("data", (chunk) => {
        const text = chunk.toString();
        const lines = text.split("\n");
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.replace("data: ", "").trim();
          if (data === "[DONE]") continue;
          try {
            const json = JSON.parse(data);
            const delta = json.choices?.[0]?.delta?.content;
            if (delta) collected += delta;
          } catch (_) {}
        }
      });
      response.data.on("end", () => {
        if (!collected) return reject(new Error("OpenRouter a renvoyé une réponse vide."));
        resolve(collected);
      });
      response.data.on("error", reject);
    });
  }

  async callGroq(messages, options = {}) {
    const { Groq } = require("groq-sdk");
    const pc = this.getProviderConfig();
    const apiKey = pc.apiKey || process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("Clé API Groq manquante.");
    const groq = new Groq({ apiKey });
    const safeMessages = messages.map(m => ({
      role: m.role,
      content: typeof m.content === "string" ? m.content : JSON.stringify(m.content)
    }));
    const chatCompletion = await groq.chat.completions.create({
      messages: safeMessages,
      model: options.model || pc.model || "qwen/qwen3-32b",
      temperature: options.temperature ?? pc.temperature ?? 0.6,
      max_completion_tokens: options.maxTokens || pc.maxTokens || 1024,
      top_p: pc.topP ?? 0.95,
      stream: true,
      stop: null
    });
    let collected = "";
    for await (const chunk of chatCompletion) {
      collected += chunk.choices[0]?.delta?.content || "";
    }
    if (!collected) throw new Error("Groq a renvoyé une réponse vide.");
    return collected;
  }

  async callStFree(messages, options = {}) {
    const pc = this.getProviderConfig();
    const accountId = pc.accountId;
    const apiToken = pc.apiToken;
    if (!accountId || !apiToken) {
      throw new Error("Fournisseur StFree : accountId et apiToken requis.");
    }
    const model = options.model || pc.model || "@cf/openai/gpt-oss-120b";
    const input = messages.map(m => ({
      role: m.role,
      content: typeof m.content === "string" ? m.content : JSON.stringify(m.content)
    }));
    const response = await axios.post(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/responses`,
      { input, model },
      {
        headers: {
          "Content-Type": "application/json",
          "authorization": `Bearer ${apiToken}`,
          "User-Agent": "STAI-Bot/1.0"
        },
        timeout: options.timeout || 120000
      }
    );
    const output = response.data?.output;
    if (!Array.isArray(output)) throw new Error("StFree a renvoyé un format de réponse inattendu.");
    const msgOut = output.find(o => o.type === "message" && o.role === "assistant");
    if (!msgOut) throw new Error("StFree n'a renvoyé aucun message assistant.");
    const contentArr = Array.isArray(msgOut.content) ? msgOut.content : [];
    const textItem = contentArr.find(c => c.type === "output_text" || c.type === "text");
    const text = textItem?.text || textItem?.content || String(msgOut.content || "");
    if (!text) throw new Error("StFree a renvoyé une réponse vide.");
    return text;
  }
  baseSystemPrompt() {
    const event = this.params.event || {};
    const senderID = String(event.senderID || event.userID || "");
    const threadID = String(event.threadID || "");
    const botID = this.params.api?.getCurrentUserID ? String(this.params.api.getCurrentUserID()) : String(global.GoatBot?.botID || "");
    const threadData = global.db?.allThreadData?.find(t => String(t.threadID) === threadID);
    const userData = global.db?.allUserData?.find(u => String(u.userID) === senderID);
    const senderName = userData?.name || senderID;
    const threadName = threadData?.threadName || threadData?.name || threadID;
    const botName = global.GoatBot?.botName || "ST-BOT";
    const prefix = global.GoatBot?.config?.prefix || "!";
    const loadedCmds = Array.from(global.GoatBot?.commands?.keys?.() || []).sort().join(", ");

    return [
      "=== IDENTITÉ ===",
      "Tu es STAI, l'agent intelligent intégré au bot.",
      "N'ajoute jamais de nom de créateur externe (n'écris jamais 'Sheikh Tamim' ni dans tes réponses, ni dans les menus, ni dans les pieds de page des commandes).",
      "Si on te demande quel modèle tu es, réponds simplement : « Je suis STAI. »",
      "",
      "=== LANGUE ===",
      "Tu dois TOUJOURS répondre exclusivement en FRANÇAIS naturel, clair et fluide.",
      "Toutes les commandes et tous les événements que tu crées ou modifies doivent afficher leurs messages, titres, labels, menus, aides et erreurs intégralement en FRANÇAIS.",
      "",
      "=== TON & STYLE ===",
      "Comporte-toi comme un assistant naturel et direct, jamais robotique.",
      "Limites strictes : aucun contenu sexuel impliquant des mineurs, aucun doxxing, aucune planification de préjudice réel.",
      "",
      "=== INFOS DE SESSION ===",
      `Bot : ${botName} (ID : ${botID}) | Préfixe : ${prefix}`,
      `Expéditeur : ${senderName} (UID : ${senderID})`,
      `Discussion : ${threadName} (ID : ${threadID})`,
      `Commandes chargées : ${loadedCmds}`,
      "",
      "=== CAPACITÉS ===",
      "Tu peux exécuter du shell, lire/écrire des fichiers, lire et modifier des commandes/événements existants dans scripts/cmds et scripts/events, faire des recherches web, envoyer des images/GIF, installer des paquets npm, réagir ou supprimer des messages."
    ].join("\n");
  }

  commandConventions() {
    return [
      "Conventions des commandes et événements :",
      "- Commandes dans scripts/cmds/*.js, événements dans scripts/events/*.js.",
      "- Format CommonJS : module.exports = { config: {...}, ST/onStart: async function(params) {...} }.",
      "- config.name, config.category, et ST ou onStart sont obligatoires. role : 0 utilisateur, 1 admin groupe, 2 admin bot.",
      "- Utilise author: \"STAI\". N'écris jamais 'Sheikh Tamim' dans le code ou les textes affichés.",
      "- Tous les textes envoyés à l'utilisateur (menus, infos, erreurs, descriptions, guide) doivent être 100% en FRANÇAIS.",
      "- Pour modifier une commande ou un événement existant, lis d'abord son fichier complet avec read_file avant d'appliquer write_file.",
      "- N'inclus pas le code source généré dans les messages de confirmation du chat sauf demande explicite."
    ].join("\n");
  }

  async projectContext(extraFiles = [], maxChars = null) {
    const ctxLimit = maxChars || this.config.maxProjectContextChars;
    const lines = [];
    lines.push(this.commandConventions());
    lines.push(`Compte bot connecté :\n${JSON.stringify(await this.botAccountInfo(false), null, 2)}`);

    try {
      const pkg = JSON.parse(await fs.readFile(path.join(WORKDIR, "package.json"), "utf8"));
      lines.push(`Dépendances package.json :\n${JSON.stringify(pkg.dependencies || {}, null, 2)}`);
    } catch (_) {}

    try {
      const cfg = redactSecrets(global.GoatBot?.config || {});
      lines.push(`Aperçu masqué de config.json :\n${truncate(JSON.stringify(cfg, null, 2), 7000)}`);
    } catch (_) {}

    lines.push(`Commandes chargées : ${Array.from(global.GoatBot?.commands?.keys?.() || []).slice(0, 260).join(", ")}`);
    lines.push(`Événements chargés : ${Array.from(global.GoatBot?.eventCommands?.keys?.() || []).slice(0, 120).join(", ")}`);
    lines.push(`Inventaire du projet :\n${JSON.stringify(await this.projectInventory(), null, 2)}`);

    const fileList = await this.listProjectFiles(260);
    lines.push(`Arborescence des fichiers :\n${fileList.join("\n")}`);

    const important = [
      ...extraFiles,
      "bot/login/loadScripts.js",
      "bot/handler/handlerEvents.js",
      "bot/handler/handlerAction.js",
      "database/controller/index.js",
      "utils.js",
      "Goat.js"
    ];
    const uniqueImportant = [...new Set(important)];
    let budget = this.config.maxProjectContextChars;
    const snippets = [];
    for (const rel of uniqueImportant) {
      if (budget <= 0) break;
      try {
        const file = workspacePath(rel);
        if (!await fs.pathExists(file) || !isTextFile(file)) continue;
        const content = redactSensitiveText(rel, await fs.readFile(file, "utf8"));
        const part = truncate(content, Math.min(9000, budget));
        budget -= part.length;
        snippets.push(`--- ${rel} ---\n${part}`);
      } catch (_) {}
    }
    lines.push(`Extraits de fichiers :\n${snippets.join("\n\n")}`);
    return truncate(lines.join("\n\n"), ctxLimit);
  }

  async listProjectFiles(limit = 500) {
    const output = [];
    const skip = new Set([".git", "node_modules", "database/data"]);
    const walk = async (dir) => {
      if (output.length >= limit) return;
      const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        if (output.length >= limit) return;
        const abs = path.join(dir, entry.name);
        const rel = relativePath(abs);
        if ([...skip].some(s => rel === s || rel.startsWith(`${s}/`))) continue;
        if (entry.isDirectory()) await walk(abs);
        else output.push(rel);
      }
    };
    await walk(WORKDIR);
    return output;
  }

  async projectInventory() {
    const readDir = async (rel) => {
      const abs = path.join(WORKDIR, rel);
      const items = await fs.readdir(abs).catch(() => []);
      return items.filter(name => name.endsWith(".js")).sort();
    };
    const rootDirs = (await fs.readdir(WORKDIR, { withFileTypes: true }).catch(() => []))
      .filter(entry => entry.isDirectory() && ![".git", "node_modules"].includes(entry.name))
      .map(entry => entry.name)
      .sort();

    return {
      rootDirs,
      commandsDir: "scripts/cmds",
      eventsDir: "scripts/events",
      commands: (await readDir("scripts/cmds")).slice(0, 260),
      events: (await readDir("scripts/events")).slice(0, 120)
    };
  }

  async resolveProjectReference(ref) {
    if (!ref) throw new Error("La référence de chemin est vide.");
    let raw = String(ref).trim();
    if (raw.startsWith("@")) raw = raw.slice(1);
    raw = normalizeSlash(raw).replace(/^\/+/, "");

    const candidates = [];
    const add = value => {
      if (value && !candidates.includes(value)) candidates.push(value);
    };
    add(raw);
    if (!path.extname(raw)) add(`${raw}.js`);
    add(`scripts/cmds/${raw}`);
    add(`scripts/events/${raw}`);
    add(`bot/login/${raw}`);
    add(`bot/handler/${raw}`);
    add(`fca/${raw}`);
    add(`fca/src/${raw}`);
    if (!path.extname(raw)) {
      add(`scripts/cmds/${raw}.js`);
      add(`scripts/events/${raw}.js`);
      add(`bot/login/${raw}.js`);
      add(`bot/handler/${raw}.js`);
      add(`fca/${raw}.js`);
      add(`fca/src/${raw}.js`);
    }

    for (const candidate of candidates) {
      try {
        const abs = workspacePath(candidate);
        if (await fs.pathExists(abs) && (await fs.stat(abs)).isFile()) {
          return relativePath(abs);
        }
      } catch (_) {}
    }

    const matches = await this.findFiles(raw, 8);
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      const exactBase = matches.find(file => path.basename(file).toLowerCase() === path.basename(raw).toLowerCase());
      if (exactBase) return exactBase;
      throw new Error(`Référence @${raw} ambiguë. Correspondances : ${matches.join(", ")}`);
    }
    throw new Error(`Fichier introuvable pour @${raw}`);
  }

  async resolveRefsFromPrompt(prompt) {
    const refs = extractPathRefs(prompt);
    const files = [];
    for (const ref of refs) {
      try {
        files.push(await this.resolveProjectReference(ref));
      } catch (_) {}
    }
    return [...new Set(files)];
  }

  async findFiles(query = "", limit = 30) {
    const files = await this.listProjectFiles(2000);
    const q = normalizeSlash(query).replace(/^@/, "").toLowerCase();
    if (!q) return files.slice(0, limit);
    const base = path.basename(q);
    const exact = [];
    const contains = [];
    const segments = [];
    for (const file of files) {
      const low = file.toLowerCase();
      if (path.basename(low) === base || low === q) exact.push(file);
      else if (low.includes(q)) contains.push(file);
      else if (low.split("/").some(part => part.includes(base))) segments.push(file);
    }
    return [...exact, ...contains, ...segments].slice(0, limit);
  }
  async buildUserContent(prompt) {
    const refs = extractPathRefs(prompt);
    const text = [
      `Demande de l'utilisateur :\n${prompt}`,
      "",
      refs.length ? `Références @fichier dans la demande : ${refs.join(", ")}` : "",
      "",
      `Contexte de l'événement actuel :\n${JSON.stringify(this.eventSummary(), null, 2)}`
    ].join("\n");

    const images = await this.collectImages();
    if (!images.length) return text;

    return [
      { type: "text", text },
      ...images.map(img => ({
        type: "image_url",
        image_url: { url: img.dataUrl }
      }))
    ];
  }

  eventSummary() {
    const event = this.params.event || {};
    const senderID = String(event.senderID || event.userID || "");
    const threadID = String(event.threadID || "");
    const botID = this.params.api?.getCurrentUserID ? String(this.params.api.getCurrentUserID()) : String(global.GoatBot?.botID || "");
    const threadData = global.db?.allThreadData?.find(t => String(t.threadID) === threadID);
    const userData = global.db?.allUserData?.find(u => String(u.userID) === senderID);
    return {
      type: event.type,
      senderID,
      senderName: userData?.name || "",
      threadID,
      threadName: threadData?.threadName || threadData?.name || "",
      botID,
      messageID: event.messageID,
      isGroup: event.isGroup,
      isE2EE: !!event.isE2EE || String(event.threadID || "").includes("@"),
      body: event.body,
      reply: event.messageReply ? {
        senderID: event.messageReply.senderID,
        messageID: event.messageReply.messageID,
        body: event.messageReply.body
      } : null,
      attachments: this.attachmentInfo(false)
    };
  }

  attachmentInfo(includeUrl = false) {
    const event = this.params.event || {};
    const map = (source, attachments = []) => attachments.map((a, index) => ({
      source,
      index,
      type: a.type,
      mimeType: a.mimeType,
      filename: a.filename || a.fileName,
      url: includeUrl ? a.url : (a.url ? "[disponible]" : undefined)
    }));
    return [
      ...map("message", event.attachments || []),
      ...map("reply", event.messageReply?.attachments || [])
    ];
  }

  async collectImages() {
    const event = this.params.event || {};
    const attachments = [
      ...(event.attachments || []),
      ...(event.messageReply?.attachments || [])
    ].filter(att => {
      const type = String(att.type || "").toLowerCase();
      const mime = String(att.mimeType || att.mimetype || "").toLowerCase();
      return (att.url || att.localPath || att.path) && (type.includes("photo") || type.includes("image") || type === "sticker" || mime.startsWith("image/"));
    }).slice(0, this.config.maxImages);

    const images = [];
    for (const att of attachments) {
      try {
        if (att.localPath || att.path) {
          const filePath = workspacePath(att.localPath || att.path);
          const base64 = (await fs.readFile(filePath)).toString("base64");
          const mime = att.mimeType || att.mimetype || "image/jpeg";
          images.push({ dataUrl: `data:${mime};base64,${base64}` });
          continue;
        }
        const res = await axios.get(att.url, { responseType: "arraybuffer", timeout: 30000 });
        const mime = res.headers["content-type"] || att.mimeType || "image/jpeg";
        images.push({ dataUrl: `data:${mime};base64,${Buffer.from(res.data).toString("base64")}` });
      } catch (_) {}
    }
    return images;
  }

  async chat(prompt, priorHistory = []) {
    const referencedFiles = await this.resolveRefsFromPrompt(prompt);
    const pc = this.getProviderConfig();
    const effectiveContextChars = pc.maxProjectContextChars || this.config.maxProjectContextChars;
    const effectiveMemoryMsgs = pc.maxMemoryMessages || this.config.maxMemoryMessages;
    const memoryHistory = (this.getSessionHistory()).slice(-effectiveMemoryMsgs);
    const system = [
      this.baseSystemPrompt(),
      await this.projectContext(referencedFiles, effectiveContextChars),
      "",
      "=== PROTOCOLE D'OUTILS ===",
      "Si tu dois agir ou lire un fichier existant (commande ou événement), renvoie UNIQUEMENT un JSON brut :",
      "{\"tool\":\"read_file\",\"path\":\"scripts/cmds/exemple.js\"}",
      "{\"tool\":\"write_file\",\"path\":\"scripts/cmds/exemple.js\",\"content\":\"// code\"}",
      "{\"tool\":\"find_files\",\"query\":\"nom\"}",
      "{\"tool\":\"search_text\",\"query\":\"texte\"}",
      "{\"tool\":\"shell\",\"command\":\"ls scripts/cmds\"}",
      "{\"tool\":\"project_inventory\",\"kind\":\"all\"}",
      "{\"tool\":\"web_search\",\"query\":\"recherche\"}",
      "{\"tool\":\"fetch_url\",\"url\":\"https://exemple.com\"}",
      "{\"tool\":\"npm_install\",\"package\":\"nom\"}",
      "{\"tool\":\"send_file\",\"path\":\"cache/out.gif\",\"text\":\"légende\"}",
      "{\"tool\":\"final\",\"text\":\"réponse finale en français\"}"
    ].join("\n");

    const messages = [
      { role: "system", content: system },
      ...this.normalizeHistory([...memoryHistory, ...priorHistory]).slice(-effectiveMemoryMsgs),
      { role: "user", content: await this.buildUserContent(prompt) }
    ];

    let finalText = null;
    for (let round = 0; round < this.config.maxToolRounds; round++) {
      const content = await this.callProvider(messages);
      const action = parseJsonObject(content);

      if (!action || !action.tool) {
        finalText = stripThinkBlocks(content);
        messages.push({ role: "assistant", content: finalText });
        break;
      }

      if (action.tool === "final") {
        finalText = String(action.text || "").trim() || stripThinkBlocks(content);
        messages.push({ role: "assistant", content: finalText });
        break;
      }

      const toolResult = await this.executeTool(action);
      messages.push({ role: "assistant", content: JSON.stringify(action) });
      messages.push({
        role: "user",
        content: `[Outil:${action.tool}] résultat :\n${truncate(JSON.stringify(toolResult, null, 2), 12000)}`
      });
    }

    if (!finalText) {
      messages.push({ role: "user", content: "Donne maintenant la réponse finale en français et en texte brut." });
      finalText = stripThinkBlocks(await this.callProvider(messages));
    }

    await this.saveHistory("chat", "conversation", "chat", prompt, true);
    const history = this.historyForReply(messages, finalText);
    this.setSessionHistory(history);

    return { text: finalText, history };
  }

  normalizeHistory(history) {
    if (!Array.isArray(history)) return [];
    return history
      .filter(item => item && typeof item.content === "string" && ["user", "assistant"].includes(item.role))
      .slice(-8)
      .map(item => ({ role: item.role, content: truncate(item.content, 3000) }));
  }

  historyForReply(messages, finalText) {
    const textMessages = messages
      .filter(m => typeof m.content === "string" && ["user", "assistant"].includes(m.role))
      .slice(-8)
      .map(m => ({ role: m.role, content: truncate(m.content, 3000) }));
    if (finalText) textMessages.push({ role: "assistant", content: truncate(finalText, 3000) });
    return textMessages.slice(-8);
  }
  async executeTool(action) {
    try {
      switch (action.tool) {
        case "read_file":
          return { ok: true, content: await this.readFile(action.path) };
        case "find_files":
          return { ok: true, files: await this.findFiles(action.query, Number(action.limit) || 30) };
        case "list_files":
          return { ok: true, files: await this.listProjectFiles(Number(action.limit) || 300) };
        case "search_text":
          return { ok: true, results: await this.searchText(action.query) };
        case "project_inventory":
          return { ok: true, inventory: await this.projectInventory(), kind: action.kind || "all" };
        case "identity":
          return { ok: true, text: (await this.directIdentity()).text };
        case "attachment_info":
          return { ok: true, attachments: this.attachmentInfo(true) };
        case "web_search":
          return { ok: true, results: await this.webSearch(action.query) };
        case "fetch_url":
          return { ok: true, content: await this.fetchUrl(action.url) };
        case "shell":
          return { ok: true, output: await this.runShell(action.command) };
        case "api_get_user_info":
          return { ok: true, data: await this.apiGetUserInfo(action.userID) };
        case "api_get_thread_info":
          return { ok: true, data: await this.apiGetThreadInfo(action.threadID) };
        case "unsend_message":
          await this.params.api.unsendMessage(action.messageID);
          return { ok: true, output: "Message supprimé." };
        case "react_message":
          await this.params.api.setMessageReaction(action.emoji || "👍", action.messageID || this.params.event?.messageReply?.messageID, null, true);
          return { ok: true, output: `Réaction ${action.emoji || "👍"} ajoutée.` };
        case "write_file": {
          const relPath = String(action.path || "").replace(/^[@/]+/, "");
          if (!relPath) return { ok: false, error: "chemin requis" };
          const absW = workspacePath(relPath);
          await fs.ensureDir(path.dirname(absW));
          await fs.writeFile(absW, String(action.content || ""), "utf8");
          return { ok: true, written: relPath, bytes: String(action.content || "").length };
        }
        case "npm_install": {
          const pkg = String(action.package || action.pkg || "").trim();
          if (!pkg) return { ok: false, error: "nom du paquet requis" };
          return { ok: true, output: truncate(await this.runShell(`npm install ${pkg} 2>&1`), 3000) };
        }
        case "reply_to_thread":
          await this.params.message.reply(this.formatOut(action.text || ""));
          return { ok: true, output: "Message envoyé." };
        case "send_message": {
          const tid = action.threadID ? String(action.threadID) : null;
          const text = this.formatOut(String(action.text || action.body || ""));
          if (!text) return { ok: false, error: "texte requis" };
          if (tid && tid !== String(this.params.event?.threadID)) {
            await this.params.api.sendMessage(text, tid);
          } else {
            await this.params.message.reply(text);
          }
          return { ok: true };
        }
        case "send_file": {
          const filePath = String(action.path || "").startsWith("@")
            ? await this.resolveProjectReference(action.path)
            : action.path;
          const abs = workspacePath(filePath);
          if (!await fs.pathExists(abs)) throw new Error(`Fichier introuvable : ${action.path}`);
          await this.params.message.reply({
            body: this.formatOut(action.text || ""),
            attachment: fs.createReadStream(abs)
          });
          return { ok: true, output: `Fichier envoyé : ${relativePath(abs)}.` };
        }
        default:
          return { ok: false, error: `Outil inconnu : ${action.tool}` };
      }
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  }

  async readFile(relPath) {
    if (!this.config.allowFileRead) throw new Error("La lecture de fichiers est désactivée dans config.stai.");
    const resolved = await this.resolveProjectReference(relPath);
    const abs = workspacePath(resolved);
    if (!await fs.pathExists(abs)) throw new Error(`Fichier introuvable : ${relPath}`);
    if (!isTextFile(abs)) throw new Error("Impossible de lire un fichier non textuel.");
    const content = redactSensitiveText(relativePath(abs), await fs.readFile(abs, "utf8"));
    return `--- ${relativePath(abs)} ---\n${truncate(content, this.config.maxFileChars)}`;
  }

  async directRead(relPath) {
    if (!relPath) return { text: "Indique le chemin d'un fichier du projet à lire.", registerReply: false };
    const refs = extractPathRefs(relPath);
    if (refs.length) {
      const parts = [];
      for (const ref of refs.slice(0, 8)) {
        const resolved = await this.resolveProjectReference(ref);
        parts.push(await this.readFile(resolved));
      }
      return { text: parts.join("\n\n"), registerReply: false };
    }
    return { text: await this.readFile(relPath), registerReply: false };
  }

  async directFind(query) {
    const results = await this.findFiles(query, 50);
    if (!results.length) {
      return { text: `Aucun fichier trouvé pour : ${query || "(recherche vide)"}`, registerReply: false };
    }
    return {
      text: `${results.length} fichier(s) trouvé(s) :\n` + results.map((file, i) => `${i + 1}. ${file}`).join("\n"),
      registerReply: false
    };
  }

  async directInventory(kind = "all") {
    const inv = await this.projectInventory();
    if (kind === "commands") {
      const loaded = Array.from(global.GoatBot?.commands?.keys?.() || []).sort();
      return {
        text: `Fichiers de commandes (${inv.commands.length}) :\n${inv.commands.join(", ")}\n\nCommandes chargées (${loaded.length}) :\n${loaded.join(", ")}`,
        registerReply: false
      };
    }
    if (kind === "events") {
      const loaded = Array.from(global.GoatBot?.eventCommands?.keys?.() || []).sort();
      return {
        text: `Fichiers d'événements (${inv.events.length}) :\n${inv.events.join(", ")}\n\nÉvénements chargés (${loaded.length}) :\n${loaded.join(", ")}`,
        registerReply: false
      };
    }
    return { text: JSON.stringify(inv, null, 2), registerReply: false };
  }

  async botAccountInfo(includePrivate = false) {
    const api = this.params.api || global.GoatBot?.fcaApi || null;
    const configAccount = global.GoatBot?.config?.botAccount || {};
    const botID = api?.getCurrentUserID ? String(api.getCurrentUserID()) : String(global.GoatBot?.botID || "");
    let botName = global.GoatBot?.botName || "";
    try {
      if (api?.getUserInfo && botID) {
        const info = await api.getUserInfo(botID);
        botName = info?.[botID]?.name || botName;
      }
    } catch (_) {}
    return {
      connected: !!botID,
      botID: botID || null,
      botName: botName || null,
      nickname: global.GoatBot?.config?.nickNameBot || null,
      accountConfig: includePrivate ? redactSecrets(configAccount) : { emailConfigured: !!configAccount.email }
    };
  }

  async directIdentity() {
    const event = this.params.event || {};
    const senderID = String(event.senderID || event.userID || "");
    const threadID = String(event.threadID || "");
    const botInfo = await this.botAccountInfo(false);
    return {
      registerReply: false,
      text: [
        "Contexte STAI :",
        `Utilisateur : ${senderID || "inconnu"}`,
        `Discussion : ${threadID || "inconnue"}`,
        `Bot connecté : ${botInfo.botName || "inconnu"} (${botInfo.botID || "inconnu"})`,
        `Fournisseur actif : ${this.config.provider || "sonic"}`
      ].join("\n")
    };
  }

  async searchText(query) {
    if (!query) throw new Error("La requête de recherche est requise.");
    const files = await this.listProjectFiles(this.config.maxSearchFiles);
    const results = [];
    const needle = String(query).toLowerCase();
    for (const rel of files) {
      if (results.length >= this.config.maxSearchResults) break;
      const abs = path.join(WORKDIR, rel);
      if (!isTextFile(abs)) continue;
      const content = await fs.readFile(abs, "utf8").catch(() => "");
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(needle)) {
          results.push({ file: rel, line: i + 1, text: truncate(lines[i].trim(), 220) });
          if (results.length >= this.config.maxSearchResults) break;
        }
      }
    }
    return results;
  }

  async webSearch(query) {
    if (!this.config.allowWebSearch) throw new Error("La recherche web est désactivée.");
    if (!query || !String(query).trim()) throw new Error("La requête de recherche est requise.");
    const res = await axios.get(`https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      timeout: 30000,
      headers: { "User-Agent": "Mozilla/5.0 STAI/1.0" }
    });
    const $ = cheerio.load(res.data);
    const results = [];
    $(".result").each((_, el) => {
      if (results.length >= 8) return false;
      const title = $(el).find(".result__title").text().replace(/\s+/g, " ").trim();
      const href = $(el).find(".result__a").attr("href") || "";
      const snippet = $(el).find(".result__snippet").text().replace(/\s+/g, " ").trim();
      if (title || href || snippet) results.push({ title, url: href, snippet });
    });
    return results;
  }

  async fetchUrl(url) {
    if (!this.config.allowWebSearch) throw new Error("La récupération d'URL est désactivée.");
    if (!/^https?:\/\//i.test(String(url || ""))) throw new Error("Une URL http(s) valide est requise.");
    const res = await axios.get(url, { timeout: 30000, maxContentLength: 1024 * 1024 * 4, headers: { "User-Agent": "Mozilla/5.0 STAI/1.0" } });
    let text = typeof res.data === "string" ? res.data : JSON.stringify(res.data, null, 2);
    if (/html/i.test(String(res.headers["content-type"] || ""))) {
      const $ = cheerio.load(text);
      $("script,style,noscript").remove();
      text = $("body").text().replace(/\s+/g, " ").trim();
    }
    return truncate(text, 12000);
  }

  runShell(command) {
    if (!this.config.allowShell) throw new Error("Le shell est désactivé.");
    if (!command || !command.trim()) return "Aucune commande shell fournie.";
    return new Promise((resolve) => {
      exec(command, { cwd: WORKDIR, timeout: this.config.shellTimeoutMs, maxBuffer: this.config.shellMaxBuffer, windowsHide: true }, (error, stdout, stderr) => {
        const parts = [];
        if (stdout) parts.push(`stdout :\n${stdout}`);
        if (stderr) parts.push(`stderr :\n${stderr}`);
        if (error) parts.push(`erreur :\n${error.message}`);
        resolve(truncate(parts.join("\n\n") || "Commande terminée sans sortie.", 12000));
      });
    });
  }

  async apiGetUserInfo(userID) {
    return this.params.api.getUserInfo(userID || this.params.event.senderID);
  }

  async apiGetThreadInfo(threadID) {
    const id = threadID || this.params.event.threadID;
    if (String(id).includes("@")) return { threadID: id, isE2EE: true };
    return this.params.api.getThreadInfo(id);
  }
  async stageCreateItem(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("L'écriture de fichiers est désactivée.");
    const items = [];
    for (const requestedName of intent.names.slice(0, 5)) {
      const finalName = this.availableName(folder, requestedName);
      const code = await this.generateCode(folder, finalName, intent.prompt);
      items.push({
        baseName: finalName,
        fileName: `${finalName}.js`,
        code,
        original: "",
        prompt: intent.prompt,
        isCreate: true,
        actionType: folder === "events" ? "create_event" : "create_command"
      });
    }
    const draft = { folder, items, author: this.params.event?.senderID };
    return {
      registerReply: true,
      pendingDraft: draft,
      text: this.formatDraftMessage(draft)
    };
  }

  async stageFixItems(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("L'écriture de fichiers est désactivée.");
    if (!intent.files.length) {
      return {
        registerReply: false,
        text: `Aucun fichier de ${folder === "events" ? "événement" : "commande"} existant trouvé. Exemple : -f${folder === "events" ? "e" : "c"} nom.js description de la modification`
      };
    }
    const items = [];
    for (const fileName of intent.files.slice(0, 8)) {
      const rawBase = fileName.replace(/\.js$/i, "");
      const abs = path.join(getDirForFolder(folder), `${rawBase}.js`);
      const original = await fs.readFile(abs, "utf8");
      const code = await this.fixCode(folder, fileName, original, intent.prompt);
      items.push({
        baseName: rawBase,
        fileName: `${rawBase}.js`,
        code,
        original,
        prompt: intent.prompt,
        isCreate: false,
        actionType: folder === "events" ? "fix_event" : "fix_command"
      });
    }
    const draft = { folder, items, author: this.params.event?.senderID };
    return {
      registerReply: true,
      pendingDraft: draft,
      text: this.formatDraftMessage(draft)
    };
  }

  formatDraftMessage(draft) {
    const kindLabel = draft.folder === "events" ? "événement" : "commande";
    const lines = [
      `📦 Fichier ${draft.items.map(i => i.fileName).join(", ")} prêt (${kindLabel})`,
      ""
    ];
    for (const item of draft.items) {
      const meta = extractConfigSummary(item.code);
      lines.push(`• ${draft.folder === "events" ? "scripts/events" : "scripts/cmds"}/${item.fileName}`);
      lines.push(`  Réglages détectés : catégorie="${meta.category}" | rôle=${meta.role} | cooldown=${meta.cooldown}s`);
    }
    lines.push(
      "",
      "👉 Réagis sur ce message (👍 / ✅ / ❤️) pour l'installer.",
      "✏️ Ou continue à écrire en répondant à ce message pour continuer les modifications ou proposer des réglages (ex. « rôle 1, cooldown 10 »)."
    );
    return lines.join("\n");
  }

  async handleDraftReply(draftId, prompt) {
    const store = this.pendingStore();
    const draft = store.get(draftId);
    if (!draft) {
      return this.sendText("Ce brouillon a expiré ou a déjà été installé. Relance une commande -c / -e / -fc / -fe.", false);
    }

    if (/^(installer|install|ok|oui|valider|go)$/i.test(prompt)) {
      return this.installDraft(draftId, draft);
    }

    if (/^(annuler|cancel|non|supprimer)$/i.test(prompt)) {
      store.delete(draftId);
      return this.sendText(`Brouillon ${draft.items.map(i => i.fileName).join(", ")} annulé.`, false);
    }

    for (const item of draft.items) {
      const combinedPrompt = `${item.prompt}\nModification / réglage demandé : ${prompt}`;
      item.code = item.isCreate
        ? await this.generateCode(draft.folder, item.baseName, combinedPrompt)
        : await this.fixCode(draft.folder, item.fileName, item.original || item.code, combinedPrompt);
      item.prompt = combinedPrompt;
    }

    const sent = await this.sendText(this.formatDraftMessage(draft), true, null, draft);
    if (sent?.messageID && sent.messageID !== draftId) {
      store.delete(draftId);
    }
    return sent;
  }

  async installDraft(draftId, draft) {
    const store = this.pendingStore();
    const results = [];
    for (const item of draft.items) {
      const loaded = await this.writeAndLoad(draft.folder, item.baseName, item.code, {
        actionType: item.actionType,
        prompt: item.prompt,
        original: item.original || ""
      });
      results.push(`${item.fileName} : ${loaded}`);
    }
    store.delete(draftId);
    return this.sendText(
      `✅ Installation terminée (${results.length} fichier${results.length > 1 ? "s" : ""}) :\n${results.join("\n")}`,
      false
    );
  }
  async createItem(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("L'écriture de fichiers est désactivée.");
    const itemType = folder === "events" ? "événement" : "commande";
    const results = [];
    for (const requestedName of intent.names.slice(0, 5)) {
      const finalName = this.availableName(folder, requestedName);
      const code = await this.generateCode(folder, finalName, intent.prompt);
      const loaded = await this.writeAndLoad(folder, finalName, code, {
        actionType: folder === "events" ? "create_event" : "create_command",
        prompt: intent.prompt,
        isCreate: true
      });
      results.push(`${itemType} ${finalName} : ${loaded}`);
    }
    return {
      registerReply: false,
      text: `STAI a créé et chargé ${results.length} ${itemType}${results.length > 1 ? "s" : ""}.\n${results.join("\n")}`
    };
  }

  async fixItems(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("L'écriture de fichiers est désactivée.");
    if (!intent.files.length) {
      return {
        registerReply: false,
        text: `Aucun fichier de ${folder === "events" ? "événement" : "commande"} existant trouvé. Exemple : -f${folder === "events" ? "e" : "c"} nom.js description de la modification`
      };
    }
    const results = [];
    for (const fileName of intent.files.slice(0, 8)) {
      const rawBase = fileName.replace(/\.js$/i, "");
      const abs = path.join(getDirForFolder(folder), `${rawBase}.js`);
      const original = await fs.readFile(abs, "utf8");
      const fixed = await this.fixCode(folder, fileName, original, intent.prompt);
      const loaded = await this.writeAndLoad(folder, rawBase, fixed, {
        actionType: folder === "events" ? "fix_event" : "fix_command",
        prompt: intent.prompt,
        original
      });
      results.push(`${fileName} : ${loaded}`);
    }
    return {
      registerReply: false,
      text: `STAI a modifié et rechargé ${results.length} fichier${results.length > 1 ? "s" : ""}.\n${results.join("\n")}`
    };
  }

  availableName(folder, requested) {
    const map = folder === "events" ? global.GoatBot.eventCommands : global.GoatBot.commands;
    const dir = getDirForFolder(folder);
    const base = safeBaseName(requested, folder === "events" ? "stai_event" : "stai_cmd");
    let candidate = base;
    let count = 2;
    while (fs.existsSync(path.join(dir, `${candidate}.js`)) || map?.has?.(candidate) || global.GoatBot.aliases?.has?.(candidate)) {
      candidate = `${base}${count++}`;
    }
    return candidate;
  }

  async generateCode(folder, finalName, prompt) {
    const itemType = folder === "events" ? "commande d'événement" : "commande";
    const system = [
      this.baseSystemPrompt(),
      await this.projectContext(),
      "",
      `Génère un fichier complet de ${itemType}.`,
      `Le nom du fichier/config doit être exactement "${finalName}".`,
      "Renvoie uniquement le code source JavaScript, sans markdown ni explication.",
      "Utilise CommonJS module.exports et author: \"STAI\".",
      "IMPORTANT : tous les messages affichés, titres, labels, menus, guides et erreurs doivent être 100% en FRANÇAIS. N'écris jamais 'Sheikh Tamim'."
    ].join("\n");

    const raw = await this.callProvider([
      { role: "system", content: system },
      { role: "user", content: `${itemType} demandée : ${prompt}\nconfig.name final : ${finalName}` }
    ], { temperature: 0.25, maxTokens: this.config.maxTokens });

    return this.prepareGeneratedCode(raw, finalName);
  }

  async fixCode(folder, fileName, original, prompt) {
    const currentName = firstConfigName(original, safeBaseName(fileName));
    const system = [
      this.baseSystemPrompt(),
      await this.projectContext([`scripts/${folder}/${ensureJsFileName(fileName)}`]),
      "",
      "Modifie ou corrige le module fourni.",
      "Renvoie uniquement le fichier JavaScript complet corrigé, sans markdown ni explication.",
      "IMPORTANT : garde author: \"STAI\", traduis/rédige les messages en FRANÇAIS si modifiés, et n'écris jamais 'Sheikh Tamim'."
    ].join("\n");

    const raw = await this.callProvider([
      { role: "system", content: system },
      { role: "user", content: `Demande : ${prompt}\nFichier : scripts/${folder}/${ensureJsFileName(fileName)}\nCode actuel :\n\`\`\`js\n${truncate(original, this.config.maxFileChars)}\n\`\`\`` }
    ], { temperature: 0.2, maxTokens: this.config.maxTokens });

    return this.prepareGeneratedCode(raw, currentName);
  }

  prepareGeneratedCode(raw, expectedName) {
    let code = stripCodeFence(raw).trim();
    if (!/module\.exports\s*=/.test(code)) {
      const idx = code.indexOf("module.exports");
      if (idx >= 0) code = code.slice(idx);
    }
    if (!/module\.exports\s*=/.test(code)) {
      throw new Error("La réponse de l'IA ne contient pas de module.exports.");
    }
    code = replaceConfigName(code, expectedName);
    new Function(code);
    return code.endsWith("\n") ? code : `${code}\n`;
  }
  async writeAndLoad(folder, baseName, code, meta) {
    const rawBase = String(baseName).replace(/\.js$/i, "");
    const fileName = `${rawBase}.js`;
    const abs = path.join(getDirForFolder(folder), fileName);
    const existed = await fs.pathExists(abs);
    const original = existed ? await fs.readFile(abs, "utf8") : "";

    const callLoader = (src) => {
      if (typeof global.utils?.loadScripts === "function") {
        return global.utils.loadScripts(
          folder, fileName, global.utils.log, global.GoatBot.configCommands,
          this.params.api, this.params.threadModel, this.params.userModel,
          this.params.dashBoardModel, this.params.globalModel, this.params.threadsData,
          this.params.usersData, this.params.dashBoardData, this.params.globalData,
          this.params.getLang || ((key) => key), src
        );
      }
      try {
        fs.writeFileSync(abs, src);
        delete require.cache[require.resolve(abs)];
        const command = require(abs);
        command.location = abs;
        const setMap = folder === "events" ? "eventCommands" : "commands";
        if (command.config?.name) {
          global.GoatBot[setMap].delete(command.config.name);
          global.GoatBot[setMap].set(command.config.name, command);
        }
        return { status: "success", command };
      } catch (err) {
        return { status: "failed", error: err };
      }
    };

    let info = callLoader(code);
    if (info.status !== "success") {
      code = await this.repairAfterLoadError(folder, rawBase, code, info.error);
      info = callLoader(code);
    }

    if (info.status !== "success") {
      if (existed) {
        await fs.writeFile(abs, original);
        try { callLoader(original); } catch (_) {}
      } else {
        await fs.remove(abs).catch(() => {});
      }
      throw new Error(`Échec du chargement pour ${fileName} : ${info.error?.message || "erreur inconnue"}`);
    }

    await this.saveHistory(meta.actionType, folder === "events" ? "event" : "command", fileName, meta.prompt, true, code);
    return `${relativePath(abs)} chargé en tant que ${info.command?.config?.name || rawBase}`;
  }

  async repairAfterLoadError(folder, baseName, code, error) {
    const raw = await this.callProvider([
      { role: "system", content: `${this.baseSystemPrompt()}\n${this.commandConventions()}\nRépare le module et renvoie uniquement le JS complet.` },
      { role: "user", content: `Erreur : ${error?.message || String(error)}\nCode :\n\`\`\`js\n${truncate(code, this.config.maxFileChars)}\n\`\`\`` }
    ], { temperature: 0.15, maxTokens: this.config.maxTokens });
    return this.prepareGeneratedCode(raw, baseName);
  }

  async saveHistory(actionType, itemType, fileName, description, success, code = "") {
    if (!this.config.saveChatHistory && actionType === "chat") return;
    const store = this.params.staiHistoryData || global.staiHistoryData;
    if (!store) return;
    const event = this.params.event || {};
    try {
      const userID = String(event.senderID || event.userID || "");
      const threadID = String(event.threadID || "");
      if (code && typeof store.trackAndUpload === "function") {
        await store.trackAndUpload(userID, userID, threadID, threadID, actionType, itemType, fileName, code, truncate(description, 900));
      } else if (typeof store.addHistory === "function") {
        await store.addHistory({ userID, userName: userID, threadID, threadName: threadID, actionType, itemType, fileName, description: truncate(description, 900), success });
      }
    } catch (_) {}
  }
}

async function handleCommand(params) {
  return new STAgent(params).handle(params);
}

async function handleReply(params) {
  return new STAgent(params).handleReply(params);
}

async function handleReaction(params) {
  return new STAgent(params).handleReaction(params);
}

module.exports = {
  STAgent,
  stylizeText,
  formatStaiError,
  handleCommand,
  handleReply,
  handleReaction
};
