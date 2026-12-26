"use strict";

const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs-extra");
const path = require("path");
const { exec } = require("child_process");

const WORKDIR = process.cwd();
const COMMANDS_DIR = path.join(WORKDIR, "scripts", "cmds");
const EVENTS_DIR = path.join(WORKDIR, "scripts", "events");
const PROVIDERS = ["sonic", "gemini", "openrouter", "groq", "stfree"];
const DEFAULT_SONIC_URL = "https://sonic-gpt.vercel.app/v1/chat/completions";
const DEFAULT_SITE_URL = "https://github.com/sheikhtamimlover/ST-BOT";
const DEFAULT_SONIC_KEY = process.env.SONICGPT_API_KEY || "hg-sonic-D3_lmfJtI21AewA_zC6JJh72g4Gny0E7FNa9h3gWsng";
const PIN_API_BASE = "https://zetbot-page.onrender.com/api/pinterest";

function normalizeUrl(raw, fallback = "") {
  const s = String(raw ?? "").trim();
  if (!s) return fallback;
  const mdMatch = s.match(/\]\((https?:\/\/[^)\s]+)\)/i);
  let candidate = mdMatch ? mdMatch[1] : s;
  candidate = candidate.replace(/^[[\s(]+|[)\]\s]+$/g, "");
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch (_) {}
  return fallback;
}

const STYLIZED_MAP = {
  a: "ᥲ", b: "ᑲ", c: "ᥴ", d: "ძ", e: "ᥱ", f: "𝖿", g: "𝗀", h: "һ",
  i: "і", j: "ȷ", k: "k", l: "ᥣ", m: "m", n: "ᥒ", o: "᥆", p: "⍴",
  q: "𝗊", r: "r", s: "s", t: "𝗍", u: "ᥙ", v: "᥎", w: "w", x: "x",
  y: "ᥡ", z: "z",
  A: "𝖠", B: "𝖡", C: "𝖢", D: "𝖣", E: "𝖤", F: "𝖥", G: "𝖦", H: "𝖧",
  I: "𝖨", J: "𝖩", K: "𝖪", L: "𝖫", M: "𝖬", N: "𝖭", O: "𝖮", P: "𝖯",
  Q: "𝖰", R: "𝖱", S: "𝖲", T: "𝖳", U: "𝖴", V: "𝖵", W: "𝖶", X: "𝖷",
  Y: "𝖸", Z: "𝖹"
};

function toFancyKeyboard(text) {
  return String(text || "")
    .split(/(`{3}[\s\S]*?`{3}|`[^`\n]+`)/g)
    .map(part => {
      if (part.startsWith("`")) return part;
      return [...part].map(ch => STYLIZED_MAP[ch] || ch).join("");
    })
    .join("");
}

function wantsCodeReveal(prompt = "", replyBody = "") {
  const hay = `${prompt}\n${replyBody}`.toLowerCase();
  return (
    /\b(montr\w*|affich\w*|donn\w*|envo\w*|sort\w*|copi\w*|fais\s+voir|voir|lire)\b[\s\S]{0,45}\b(code|js|javascript|source|script|raw|complet|contenu)\b/i.test(hay) ||
    /\b(show|send|print|dump|reveal)\b[\s\S]{0,35}\b(code|js|source|script)\b/i.test(hay)
  );
}

function redactCodeForChat(text, allowRawCode = false) {
  const raw = String(text || "");
  if (allowRawCode) return raw;
  return raw
    .replace(
      /```(?:javascript|js|typescript|ts)?\s*[\s\S]*?```/gi,
      "[Code JS masqué pour éviter les longs messages. Demande-moi de montrer le code si tu le veux.]"
    )
    .replace(
      /(?:^|\n)(?:module\.exports\s*=[\s\S]*)$/m,
      "\n[Code JS masqué. Demande « montre le code » pour l'afficher.]"
    );
}

function formatOutgoingText(text, { revealCode = false } = {}) {
  const redacted = redactCodeForChat(text, revealCode);
  if (!revealCode) return toFancyKeyboard(redacted);
  return String(redacted)
    .split(/(```[\s\S]*?```)/g)
    .map(part => (part.startsWith("```") ? part : toFancyKeyboard(part)))
    .join("");
}

function wantsImageOrCanvas(prompt = "") {
  return /\b(image|photo|img|picture|canvas|carte|card|banni[eè]re|banner|avatar|profil|rank|affiche|rendu)\b/i.test(
    String(prompt || "")
  );
}

function wantsRealCharacterImage(prompt = "") {
  return /\b(vrai\s+visage|photo\s+r[eé]elle|image\s+r[eé]elle|illustration|artwork|wallpaper|sasuke|naruto|anime|perso)\b/i.test(
    String(prompt || "")
  );
}

function isIdeaPrompt(args = [], prompt = "") {
  const first = String(args[0] || "").toLowerCase();
  if (["idee", "idees", "idée", "idées", "ideas", "idea"].includes(first)) return true;
  return /\b(propose|donne|sugg[eè]re|trouve)\b[\s\S]{0,30}\b(id[eé]e|concept|jeu|cmd|event)\b/i.test(prompt);
}

function buildRealImagePrompt(folder, name, prompt) {
  const wantsMedia = wantsImageOrCanvas(prompt) || wantsRealCharacterImage(prompt);
  const rules = [
    `Crée un module ST-BOT (${folder}) nommé "${name}".`,
    `Demande : ${prompt}.`,
    "Exporte obligatoirement module.exports = { config: { name, version: '1.0.0', role: 0, countDown: 3 }, onStart }.",
    "Protège tout avec try/catch."
  ];
  if (wantsMedia) {
    rules.push(
      `La commande DOIT envoyer une vraie image à l'exécution via ${PIN_API_BASE}?query=...&limit=10 (ou Canvas avec loadImage si nécessaire).`,
      "Télécharge dans cache/stai_cmd_imgs/ en vérifiant content-type image/*, envoie via attachment: fs.createReadStream(filePath), puis supprime le fichier temporaire dans finally.",
      "Ajoute un fallback texte propre si l'API est indisponible."
    );
  }
  return rules.join("\n");
}

const DEFAULT_CONFIG = {
  enable: true,
  provider: "sonic",
  sonic: {
    apiKey: "",
    url: DEFAULT_SONIC_URL,
    model: "sonicgpt-1",
    temperature: 0.45,
    maxTokens: 4000
  },
  openrouter: {
    apiKey: "",
    model: "openrouter/free",
    siteUrl: DEFAULT_SITE_URL,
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
  gemini: {
    apiKey: "",
    model: "gemini-2.5-flash",
    temperature: 0.45,
    maxTokens: 4000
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
  const merged = { ...DEFAULT_CONFIG, ...cfg, provider: "sonic" };
  for (const provider of PROVIDERS) {
    merged[provider] = { ...(DEFAULT_CONFIG[provider] || {}), ...(cfg[provider] || {}) };
  }
  merged.sonic.url = normalizeUrl(merged.sonic.url, DEFAULT_SONIC_URL);
  merged.openrouter.siteUrl = normalizeUrl(merged.openrouter.siteUrl, DEFAULT_SITE_URL);
  return merged;
}

function isE2EEThread(event = {}) {
  const tid = String(event.threadID || "");
  return Boolean(event.isE2EE || event.threadIsE2EE || tid.includes("@"));
}

async function safeApiCall(fn, fallbackErrorPrefix = "E2EE/API call failed") {
  if (typeof fn !== "function") throw new Error(`${fallbackErrorPrefix}: method unavailable`);
  try { return await fn(); } catch (err) { throw new Error(`${fallbackErrorPrefix}: ${err?.message || String(err)}`); }
}

function truncate(text, max) {
  text = String(text || "");
  return text.length <= max ? text : `${text.slice(0, max)}\n...[truncated ${text.length - max} chars]`;
}

function normalizeSlash(value) { return String(value || "").replace(/\\/g, "/"); }

function workspacePath(input) {
  const abs = path.resolve(WORKDIR, input || ".");
  const rel = path.relative(WORKDIR, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("Path is outside the project workspace");
  return abs;
}

function relativePath(abs) { return normalizeSlash(path.relative(WORKDIR, abs)); }

function getSafePinExtension(rawUrl) {
  try {
    const ext = new URL(rawUrl).pathname.split(".").pop().toLowerCase();
    if (["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) return ext;
  } catch (_) {}
  return "jpg";
}

async function searchPinImages(query, limit = 10) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return [];
  const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 30));
  const url = `${PIN_API_BASE}?query=${encodeURIComponent(cleanQuery)}&limit=${safeLimit}`;
  const { data } = await axios.get(url, { timeout: 20000 });
  const pins = Array.isArray(data?.pins) ? data.pins : [];
  return pins.filter(p => p && typeof p.image === "string" && p.image.startsWith("http")).slice(0, safeLimit);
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
  if (/\blove\b/i.test(cleaned)) return "❤️";
  if (/\bhaha\b|\blol\b/i.test(cleaned)) return "😆";
  if (/\bsad\b/i.test(cleaned)) return "😢";
  if (/\bangry\b/i.test(cleaned)) return "😡";
  return "👍";
}

function stripCodeFence(text) {
  text = String(text || "").trim();
  const fence = text.match(/```(?:javascript|js)?\s*([\s\S]*?)```/i);
  return fence ? fence[1].trim() : text;
}

function isTextFile(filePath) {
  return [".js", ".mjs", ".cjs", ".json", ".md", ".txt", ".css", ".eta", ".html", ".yml", ".yaml", ".nix", ".env", ".ts", ".tsx", ".jsx"]
    .includes(path.extname(filePath).toLowerCase());
}

function safeBaseName(name, fallback = "stai_item") {
  let base = String(name || "")
    .replace(/\.js$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 16);
  if (!base) base = fallback;
  if (/^\d/.test(base)) base = `st${base}`; return base; }  function slugFromPrompt(prompt, fallback) { const stop = new Set([ "make", "create", "build", "add", "new", "command", "cmd", "event", "for", "with", "using", "use", "a", "an", "the", "to", "in", "on", "bot", "user", "group", "chat", "message", "msg", "reply", "send", "get", "show", "jeu", "game", "idee", "idée", "propose" ]); const words = String(prompt \vert{}\vert{} "").toLowerCase().match(/[a-z0-9]+/g) \vert{}\vert{} []; const useful = words.filter(w => w.length > 2 && !stop.has(w)).slice(0, 2); return safeBaseName(useful.join("_") \vert{}\vert{} fallback \vert{}\vert{} "stai_cmd", fallback); }  function splitMessage(text, size) { text = String(text \vert{}\vert{} ""); if (text.length <= size) return [text \vert{}\vert{} "No response."]; const chunks = []; let rest = text; while (rest.length > size) { let cut = rest.lastIndexOf("\n", size); if (cut < size * 0.45) cut = rest.lastIndexOf(" ", size); if (cut < size * 0.45) cut = size; chunks.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim(); } if (rest) chunks.push(rest); return chunks; }  function redactSecrets(value, depth = 0) { if (depth > 5) return "[MaxDepth]"; if (Array.isArray(value)) return value.slice(0, 30).map(v => redactSecrets(v, depth + 1)); if (!value \vert{}\vert{} typeof value !== "object") return value; const out = {}; for (const [key, val] of Object.entries(value)) { const k = key.toLowerCase(); out[key] = ( k.includes("key") \vert{}\vert{} k.includes("token") \vert{}\vert{} k.includes("secret") \vert{}\vert{} k.includes("password") \vert{}\vert{} k.includes("cookie") \vert{}\vert{} k.includes("appstate") ) ? (val ? "[REDACTED]" : val) : redactSecrets(val, depth + 1); } return out; }  function sanitizeSecrets(content, relPath = "") { let text = String(content \vert{}\vert{} ""); if (relPath && !/(config\vert{}account\vert{}cookie\vert{}fbstate\vert{}state\vert{}session\vert{}token\vert{}secret\vert{}password\vert{}credential)/i.test(relPath)) { return text; } text = text.replace(/sk-or-v1-[a-z0-9]+/gi, "[REDACTED_OPENROUTER_KEY]"); text = text.replace(/hg-sonic-[a-z0-9_-]+/gi, "[REDACTED_SONIC_KEY]"); text = text.replace(/("[^"]*(?:apiKey\vert{}token\vert{}secret\vert{}password\vert{}cookie\vert{}xs\vert{}c_user\vert{}datr\vert{}fr\vert{}sb)[^"]*"\s*:\s*)"[^"]*"/gi, '$1"[REDACTED]"'); text = text.replace(/((?:apiKey\vert{}token\vert{}secret\vert{}password\vert{}cookie\vert{}xs\vert{}c_user\vert{}datr\vert{}fr\vert{}sb)\s*=\s*)[^\s;]+/gi, "$1[REDACTED]"); return text; }  function providerMessageFromResponse(data) { if (!data) return ""; if (typeof data === "string") return sanitizeSecrets(data); const message = data.error?.message \vert{}\vert{} data.message \vert{}\vert{} data.error; return typeof message === "string" ? sanitizeSecrets(message) : sanitizeSecrets(JSON.stringify(redactSecrets(data)).slice(0, 600)); }  function formatStaiError(err) { if (err?.response) { const status = err.response.status; const statusText = err.response.statusText ? ` ${err.response.statusText}` : "";
    const providerText = providerMessageFromResponse(err.response.data);
    const hints = {
      401: "Clé API rejetée.",
      402: "Paiement/crédits requis.",
      403: "Clé API rejetée.",
      404: "Modèle introuvable.",
      429: "Limite de requêtes atteinte."
    };
    return [
      `Erreur provider STAI ${status}${statusText}${hints[status] ? `: ${hints[status]}` : "."}`, providerText ? `Détail : ${providerText}` : ""
    ].filter(Boolean).join("\n");
  }
  if (err?.request && !err.response) return "Aucune réponse du provider STAI.";
  return `Erreur STAI : ${sanitizeSecrets(err?.message || String(err))}`;
}

function parseJsonObject(text) {
  const raw = stripCodeFence(String(text || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim());
  try { return JSON.parse(raw); } catch (_) {}
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first !== -1 && last > first) {
    try { return JSON.parse(raw.slice(first, last + 1)); } catch (_) {}
  }
  return null;
}

const stripThinkBlocks = (text) => String(text || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
const firstConfigName = (code, fallback) => safeBaseName((String(code || "").match(/\bname\s*:\s*["'`]([^"'`]+)["'`]/) || [])[1], fallback);
const replaceConfigName = (code, name) => /\bname\s*:\s*["'`][^"'`]+["'`]/.test(code) ? code.replace(/\bname\s*:\s*["'`][^"'`]+["'`]/, `name: "${name}"`) : code;
const getDirForFolder = (folder) => folder === "events" ? EVENTS_DIR : COMMANDS_DIR;

class STAgent {
  constructor(params = {}) {
    this.params = params;
    this.config = getAgentConfig();
  }

  hasProviderKey(provider) {
    const pc = this.config[provider] || {};
    if (provider === "sonic") return Boolean(pc.apiKey || process.env.SONICGPT_API_KEY || DEFAULT_SONIC_KEY);
    if (provider === "gemini") return Boolean(pc.apiKey || process.env.GEMINI_API_KEY);
    if (provider === "openrouter") return Boolean(pc.apiKey || this.config.apiKey || process.env.OPENROUTER_API_KEY);
    if (provider === "groq") return Boolean(pc.apiKey || process.env.GROQ_API_KEY);
    if (provider === "stfree") return Boolean(pc.accountId && pc.apiToken);
    return false;
  }
  }

  async handle(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();
    if (this.config.enable === false) return this.sendText("STAI est désactivé dans config.json.", false);

    const intent = this.parseIntent(params.args || [], params.event || {});
    const revealCode = wantsCodeReveal(intent.prompt || "", params.event?.messageReply?.body || "");

    if (intent.type === "help") return this.sendHelp();
    if (intent.type === "clear_history") return this.clearSessionHistory();
    if (intent.type === "switch_provider") {
      const result = await this.switchProvider("sonic");
      return this.sendText(result.text, false, null, { revealCode });
    }

    if (!this.hasProviderKey("sonic")) {
      return this.sendText("Clé API Sonic manquante. Configure config.stai.sonic puis redémarre.", false);
    }

    try {
      const handlers = {
        create_command: () => this.createItem("cmds", intent),
        create_event: () => this.createItem("events", intent),
        fix_command: () => this.fixItems("cmds", intent),
        fix_event: () => this.fixItems("events", intent),
        propose_game: () => this.proposeInstall("cmds", slugFromPrompt(intent.prompt, "jeu"), intent.prompt, true),
        propose_ideas: () => this.proposeIdeas(intent.prompt),
        read_file: () => this.directRead(intent.path),
        find_file: () => this.directFind(intent.query),
        inventory: () => this.directInventory(intent.kind),
        identity: () => this.directIdentity(),
        shell: async () => ({ text: await this.runShell(intent.command), registerReply: false, rawText: true }),
        unsend_reply: async () => {
          await safeApiCall(() => params.api.unsendMessage(intent.messageID), "unsendMessage");
          return { text: `Message supprimé : ${intent.messageID}`, registerReply: false };
        },
        react_reply: async () => {
          await safeApiCall(() => params.api.setMessageReaction(intent.emoji, intent.messageID, null, true), "setMessageReaction");
          return { text: `Réaction ${intent.emoji} envoyée.`, registerReply: false };
        },
        chat: () => this.chat(intent.prompt, [], revealCode)
      };

      const result = await (handlers[intent.type] || handlers.chat)();
      return this.sendText(
        result.text || result,
        result.registerReply !== false,
        result.history || null,
        {
          revealCode: revealCode || Boolean(result.revealCode),
          rawText: Boolean(result.rawText),
          pendingAction: result.pendingAction || null
        }
      );
    } catch (err) {
      return this.sendText(formatStaiError(err), false);
    }
  }

  async handleReply(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();
    const prompt = (params.event?.body || "").trim();
    if (!prompt) return;
    const revealCode = wantsCodeReveal(prompt, params.Reply?.text || "");
    try {
      const reply = await this.chat(prompt, params.Reply?.history || [], revealCode);
      return this.sendText(reply.text, true, reply.history, {
        revealCode,
        pendingAction: reply.pendingAction || null
      });
    } catch (err) {
      return this.sendText(formatStaiError(err), false);
    }
  }

  async handleReaction(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();
    const pending = params.Reaction?.pendingAction;
    if (!pending) return this.sendText("Aucune installation en attente sur ce message.", false);

    const folder = pending.folder === "events" ? "events" : "cmds";
    const fileName = pending.fileName || (folder === "events" ? "stai_event" : "stai_cmd");
    const prompt = pending.prompt || "Créer un module ST-BOT propre et sans erreur.";

    const res = pending.mode === "fix"
      ? await this.fixItems(folder, { files: [fileName], prompt })
      : await this.createItem(folder, { names: [fileName], prompt });

    return this.sendText(res.text || res, true, params.Reaction?.history || [], { revealCode: false });
  }

  sessionKey() {
    const e = this.params.event || {};
    return `${e.threadID || "unknown"}:${e.senderID || e.userID || "unknown"}`;
  }

  memoryStore() {
    if (!global.GoatBot) global.GoatBot = {};
    if (!global.GoatBot.staiMemory) global.GoatBot.staiMemory = new Map();
    return global.GoatBot.staiMemory;
  }

  getSessionHistory = () => this.memoryStore().get(this.sessionKey()) || [];
  setSessionHistory(history) {
    const trimmed = this.normalizeHistory(history).slice(-this.config.maxMemoryMessages);
    this.memoryStore().set(this.sessionKey(), trimmed);
    return trimmed;
  }

  getProviderConfig = () => this.config.sonic || {};

  async switchProvider() {
    if (global.GoatBot?.config?.stai) global.GoatBot.config.stai.provider = "sonic";
    this.config = getAgentConfig();
    return { text: `Fournisseur actif : sonic (${this.getProviderConfig().model || "sonicgpt-1"})`, registerReply: false };
  }

  async clearSessionHistory() {
    this.memoryStore().delete(this.sessionKey());
    return this.sendText("Mémoire STAI effacée pour ce chat.", false);
  }

  parseIntent(args, event) {
    const first = (args[0] || "").toLowerCase();
    const rest = args.slice(1);
    const promptFromArgs = args.join(" ").trim();
    const replyBody = event.messageReply?.body || "";
    if (!first && !promptFromArgs && !replyBody) return { type: "help" };
    if (["help", "-h", "--help"].includes(first)) return { type: "help" };
    if (["-clear", "--clear", "clear"].includes(first)) return { type: "clear_history" };
    if (isIdeaPrompt(args, promptFromArgs)) return { type: "propose_ideas", prompt: promptFromArgs };
    if (["jeu", "game", "mini-jeu"].includes(first)) return { type: "propose_game", prompt: rest.join(" ").trim() || "mini-jeu interactif" };
    if (["-c", "--command", "createcmd", "cmdcreate"].includes(first)) return { type: "create_command", ...this.parseCreate(rest, "command") };
    if (["-e", "--event", "createevent", "eventcreate"].includes(first)) return { type: "create_event", ...this.parseCreate(rest, "event") };
    if (["-fc", "--fix-command", "fixcmd"].includes(first)) return { type: "fix_command", ...this.parseFix(rest, "cmds") };
    if (["-fe", "--fix-event", "fixevent"].includes(first)) return { type: "fix_event", ...this.parseFix(rest, "events") };

    if (promptFromArgs && event.messageReply?.messageID && /(unsend|delete|remove)\s+(this\s+)?(msg|message)/i.test(promptFromArgs)) {
      return { type: "unsend_reply", messageID: event.messageReply.messageID };
    }
    if (promptFromArgs && event.messageReply?.messageID && /\breact\b|\breaction\b/i.test(promptFromArgs)) {
      return { type: "react_reply", messageID: event.messageReply.messageID, emoji: extractReactionEmoji(promptFromArgs) };
    }

    if (["-read", "--read"].includes(first)) return { type: "read_file", path: rest.join(" ").trim() };
    if (first === "read" && extractPathRefs(promptFromArgs).length) {
      return { type: "read_file", path: extractPathRefs(promptFromArgs).map(ref => `@${ref}`).join(" ") };
    }
    if (["-find", "--find", "find", "searchfile", "where"].includes(first)) return { type: "find_file", query: rest.join(" ").trim() };
    if (["commands", "cmds", "commandlist", "cmdlist"].includes(first)) return { type: "inventory", kind: "commands" };
    if (["events", "eventlist"].includes(first)) return { type: "inventory", kind: "events" };
    if (/\b(my|amar)\s+(uid|id|name)\b|\bwho\s+am\s+i\b|\bwhoami\b/i.test(promptFromArgs)) return { type: "identity" };
    if (["-sh", "--shell", "shell"].includes(first)) return { type: "shell", command: rest.join(" ").trim() };
    if (["-provider", "--provider", "provider"].includes(first)) return { type: "switch_provider", provider: "sonic" };

    return { type: "chat", prompt: promptFromArgs || replyBody || "Présente-toi." };
  }

  parseCreate(rest, itemType) {
    let prompt = rest.join(" ").trim();
    let names = [];
    if (rest[0] && (rest[0].endsWith(".js") || rest[0].includes(","))) {
      names = rest[0].split(",").map(v => safeBaseName(v)).filter(Boolean);
      prompt = rest.slice(1).join(" ").trim();
    }
    if (!prompt) prompt = `Créer un ${itemType} ST-BOT propre et sans erreur.`;
    if (!names.length) names = [slugFromPrompt(prompt, itemType === "event" ? "stai_event" : "stai_cmd")];
    return { prompt, names };
  }

  parseFix(rest, folder) {
    const dir = getDirForFolder(folder);
    let dirFiles = [];
    try { dirFiles = fs.readdirSync(dir).filter(f => f.endsWith(".js")); } catch (_) {}
    const files = [];
    let index = 0;
    for (; index < rest.length; index++) {
      const clean = rest[index].replace(/,$/, "").trim();
      const exact = clean.endsWith(".js") ? clean : `${clean}.js`;
      const found = dirFiles.includes(exact) ? exact : dirFiles.find(f => f.toLowerCase() === exact.toLowerCase());
      if (found) files.push(found);
      else break;
    }
    return { files, prompt: rest.slice(index).join(" ").trim() || "Corriger les bugs et erreurs de syntaxe." };
  }

  async sendHelp() {
    const prefix = this.params.prefix || global.GoatBot?.config?.prefix || "!";
    const helpText = [
      "STAI — Assistant unique",
      `${prefix}stai <idée> : idée + fichier (réagis 👍 pour installer)`,
      `${prefix}stai jeu <thème> : prépare un jeu prêt à installer`,
      `${prefix}stai -c nom.js <cmd> : crée une commande`,
      `${prefix}stai -e nom.js <evt> : crée un event`,
      `${prefix}stai -fc fichier.js <fix> : corrige une commande`,
      `${prefix}stai -fe fichier.js <fix> : corrige un event`,
      `${prefix}stai -read chemin/fichier.js ou read @fichier.js : lit un fichier`,
      `${prefix}stai -find <mot> : défile dans le dépôt`,
      `${prefix}stai -sh <cmd> : shell`,
      `${prefix}stai -clear : efface la mémoire`,
      "Réponds au message pour continuer, ou demande « montre le code »."
    ].join("\n");
    return this.sendText(helpText, false, null, { revealCode: false });
  }

  async sendText(text, registerReply = false, history = null, opts = {}) {
    const revealCode = Boolean(opts.revealCode);
    const chunkSize = revealCode ? Math.max(this.config.replyChunkSize, 3200) : this.config.replyChunkSize;
    const formatted = opts.rawText ? String(text || "") : formatOutgoingText(text, { revealCode });
    const chunks = splitMessage(formatted, chunkSize);

    let firstInfo = null;
    for (let i = 0; i < chunks.length; i++) {
      firstInfo = i === 0 ? await this.params.message.reply(chunks[i]) : await this.params.message.send(chunks[i]);
    }

    if (firstInfo?.messageID) {
      const author = this.params.event?.senderID;
      if (registerReply && global.GoatBot?.onReply) {
        global.GoatBot.onReply.set(firstInfo.messageID, {
          commandName: "stai",
          messageID: firstInfo.messageID,
          author,
          type: "chat",
          text: String(text || ""),
          history: history || [],
          pendingAction: opts.pendingAction || null
        });
      }
      if (opts.pendingAction && global.GoatBot?.onReaction) {
        global.GoatBot.onReaction.set(firstInfo.messageID, {
          commandName: "stai",
          messageID: firstInfo.messageID,
          author,
          pendingAction: opts.pendingAction,
          history: history || []
        });
      }
    }
    return firstInfo;
  }

  async proposeInstall(folder, fileName, prompt, isGame = false) {
    const rel = `${folder === "events" ? "scripts/events" : "scripts/cmds"}/${fileName}.js`;
    const text = [
      isGame ? `Jeu proposé : ${prompt}` : `Proposition : ${prompt}`,
      `Fichier cible : ${rel}`,
      "Réagis 👍 ou ✅ pour installer et charger, ou réponds pour ajuster."
    ].join("\n");
    return { registerReply: true, text, pendingAction: { mode: "create", folder, fileName, prompt } };
  }

  async proposeIdeas(prompt) {
    const raw = await this.callProvider([{
      role: "user",
      content: `Propose 3 idées courtes et originales en français pour un bot Messenger GoatBot/ST-BOT selon : "${prompt}". Pas de code JS.`
    }], { temperature: 0.6 });
    const fileName = slugFromPrompt(prompt, "stai_idee");
    const text = [
      stripThinkBlocks(raw),
      `Fichier cible pour la 1re idée : scripts/cmds/${fileName}.js`,
      "Réagis 👍 ou ✅ pour l'installer, ou réponds pour modifier l'idée."
    ].join("\n\n");
    return { registerReply: true, text, pendingAction: { mode: "create", folder: "cmds", fileName, prompt } };
  }

  async callProvider(messages, options = {}) {
    return this.callSonic(messages, options);
  }

  async callSonic(messages, options = {}) {
    const pc = this.getProviderConfig();
    const apiKey = (pc.apiKey || process.env.SONICGPT_API_KEY || DEFAULT_SONIC_KEY).trim();
    if (!apiKey) throw new Error("Sonic API key missing.");
    const url = normalizeUrl(pc.url || process.env.SONIC_URL, DEFAULT_SONIC_URL);
    const model = (options.model || pc.model || process.env.SONIC_MODEL || "sonicgpt-1").trim();
    const formatted = (messages || []).map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content : JSON.stringify(m.content) }));
    const { data } = await axios.post(url, { model, messages: formatted, temperature: options.temperature ?? pc.temperature ?? 0.45, max_tokens: options.maxTokens || pc.maxTokens || 4000 }, {
      timeout: options.timeout || 60000,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" }
    });
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error("Sonic returned an empty response");
    return String(text).trim();
  }

  baseSystemPrompt() {
    const event = this.params.event || {};
    const senderID = String(event.senderID || event.userID || "");
    const threadID = String(event.threadID || "");
    const botID = this.params.api?.getCurrentUserID ? String(this.params.api.getCurrentUserID()) : String(global.GoatBot?.botID || "");
    const threadData = global.db?.allThreadData?.find(t => String(t.threadID) === threadID);
    const userData = global.db?.allUserData?.find(u => String(u.userID) === senderID);
    return `Tu es STAI — agent unique ST-BOT. Propose des idées, indique le fichier cible, et évite d'envoyer du code JS sauf si demandé.\nSource d'images réelles : ${PIN_API_BASE}?query=...&limit=10\nBot: ${global.GoatBot?.botName || "ST-BOT"} (${botID}) | Prefix: ${global.GoatBot?.config?.prefix || "!"}\nSender: ${userData?.name || senderID} (${senderID}) | Thread: ${threadData?.threadName || threadID} (${threadID})`;
  }

  async projectContext(extraFiles = [], maxChars = null) {
    const ctxLimit = maxChars || this.config.maxProjectContextChars;
    const lines = ["Commands: scripts/cmds/*.js | Events: scripts/events/*.js"];
    const important = ["bot/login/loadScripts.js", "bot/handler/handlerEvents.js", "bot/handler/handlerAction.js", ...extraFiles];
    let budget = ctxLimit;
    for (const rel of [...new Set(important)]) {
      if (budget <= 0) break;
      try {
        const file = workspacePath(rel);
        if (!await fs.pathExists(file) || !isTextFile(file)) continue;
        const part = truncate(sanitizeSecrets(await fs.readFile(file, "utf8"), rel), Math.min(9000, budget));
        budget -= part.length;
        lines.push(`--- ${rel} ---\n${part}`);
      } catch (_) {}
    }
    return truncate(lines.join("\n\n"), ctxLimit);
  }

  async listProjectFiles(limit = 500) {
    const output = [];
    const skip = new Set([".git", "node_modules", "database/data", "cache", "temp", ".next", "dist", "build"]);
    const walk = async (dir, depth = 0) => {
      if (output.length >= limit || depth > 8) return;
      let entries = [];
      try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch (_) { return; }
      for (const entry of entries) {
        if (output.length >= limit) return;
        if (entry.name.endsWith(".bak")) continue;
        const abs = path.join(dir, entry.name);
        const rel = relativePath(abs);
        if ([...skip].some(s => rel === s || rel.startsWith(`${s}/`))) continue;
        if (entry.isDirectory()) await walk(abs, depth + 1);
        else if (isTextFile(abs)) output.push(rel);
      }
    };
    await walk(WORKDIR, 0);
    return output;
  }

  async findFiles(query = "", limit = 30) {
    const files = await this.listProjectFiles(2000);
    const q = normalizeSlash(query).replace(/^@/, "").toLowerCase();
    return q ? files.filter(f => f.toLowerCase().includes(q)).slice(0, limit) : files.slice(0, limit);
  }

  async resolveProjectReference(ref) {
    const raw = normalizeSlash(String(ref || "").replace(/^@/, "")).replace(/^\/+/, "");
    if (!raw) throw new Error("Path reference is empty");
    for (const c of [raw, `scripts/cmds/${raw}`, `scripts/events/${raw}`, `bot/login/${raw}`, `bot/handler/${raw}`]) {
      try {
        const abs = workspacePath(c);
        if (await fs.pathExists(abs) && (await fs.stat(abs)).isFile()) return relativePath(abs);
      } catch (_) {}
    }
    const matches = await this.findFiles(raw, 8);
    if (matches.length === 1) return matches[0];
    throw new Error(`File not found for @${raw}`);
  }

  async resolveRefsFromPrompt(prompt) {
    const files = [];
    for (const ref of extractPathRefs(prompt)) {
      try { files.push(await this.resolveProjectReference(ref)); } catch (_) {}
    }
    return [...new Set(files)];
  }

  async collectImages() {
    const e = this.params.event || {};
    const atts = [...(e.attachments || []), ...(e.messageReply?.attachments || [])].slice(0, this.config.maxImages);
    const images = [];
    for (const att of atts) {
      if (!att?.url) continue;
      try {
        const res = await axios.get(att.url, { responseType: "arraybuffer", timeout: 30000 });
        images.push({ dataUrl: `data:${res.headers["content-type"] || "image/jpeg"};base64,${Buffer.from(res.data).toString("base64")}` });
      } catch (_) {}
    }
    return images;
  }

  async buildUserContent(prompt) {
    const e = this.params.event || {};
    const text = `User prompt:\n${prompt}\n\nEvent: ${JSON.stringify({ senderID: e.senderID, threadID: e.threadID, messageID: e.messageID, isE2EE: isE2EEThread(e) })}`;
    const images = await this.collectImages();
    return images.length ? [{ type: "text", text }, ...images.map(img => ({ type: "image_url", image_url: { url: img.dataUrl } }))] : text;
  }

  normalizeHistory = (history) => Array.isArray(history) ? history.filter(i => i && typeof i.content === "string" && ["user", "assistant"].includes(i.role)).slice(-8).map(i => ({ role: i.role, content: truncate(i.content, 3000) })) : [];
  historyForReply = (messages, finalText) => [...this.normalizeHistory(messages), ...(finalText ? [{ role: "assistant", content: truncate(finalText, 3000) }] : [])].slice(-8);

  async chat(prompt, priorHistory = [], revealCode = false) {
    const referencedFiles = await this.resolveRefsFromPrompt(prompt);
    const pc = this.getProviderConfig();
    const system = [this.baseSystemPrompt(), await this.projectContext(referencedFiles, pc.maxProjectContextChars || this.config.maxProjectContextChars), 'Return JSON tool calls or {"tool":"final","text":"..."}.'].join("\n\n");
    const messages = [
      { role: "system", content: system },
      ...this.normalizeHistory([...this.getSessionHistory(), ...priorHistory]).slice(-(pc.maxMemoryMessages || this.config.maxMemoryMessages)),
      { role: "user", content: await this.buildUserContent(prompt) }
    ];

    let finalText = null;
    for (let round = 0; round < this.config.maxToolRounds; round++) {
      const content = await this.callProvider(messages, { systemPrompt: system });
      const action = parseJsonObject(content);
      if (!action || !action.tool) { finalText = stripThinkBlocks(content); break; }
      if (action.tool === "final") { finalText = String(action.text || "").trim() || stripThinkBlocks(content); break; }
      const toolResult = await this.executeTool(action);
      messages.push({ role: "assistant", content: JSON.stringify(action) }, { role: "user", content: `[Tool:${action.tool}] result:\n${truncate(JSON.stringify(toolResult), 12000)}` });
    }
    if (!finalText) finalText = stripThinkBlocks(await this.callProvider(messages, { systemPrompt: system }));
    await this.saveHistory("chat", "conversation", "chat", prompt, true);
    const history = this.historyForReply(messages, finalText);
    this.setSessionHistory(history);

    const fileMatch = String(finalText).match(/scripts\/(cmds|events)\/([a-z0-9_-]+)\.js/i);
    let pendingAction = null;
    if (fileMatch) {
      const folder = fileMatch[1].toLowerCase();
      const fileName = fileMatch[2];
      const exists = await fs.pathExists(path.join(getDirForFolder(folder), `${fileName}.js`));
      if (exists) pendingAction = { mode: "fix", folder, fileName, prompt };
    }

    return { text: finalText, history, revealCode, pendingAction };
  }

  async executeTool(action) {
    try {
      const api = this.params.api;
      const tid = String(action.threadID || this.params.event?.threadID || "");
      switch (action.tool) {
        case "read_file": return { ok: true, content: await this.readFile(action.path) };
        case "find_files": return { ok: true, files: await this.findFiles(action.query, Number(action.limit) || 30) };
        case "list_files": return { ok: true, files: await this.listProjectFiles(Number(action.limit) || 300) };
        case "search_text": return { ok: true, results: await this.searchText(action.query) };
        case "search_pin_images": return { ok: true, pins: await searchPinImages(action.query, Number(action.limit) || 10) };
        case "identity": return { ok: true, text: (await this.directIdentity()).text };
        case "web_search": return { ok: true, results: await this.webSearch(action.query) };
        case "fetch_url": return { ok: true, content: await this.fetchUrl(normalizeUrl(action.url, "")) };
        case "shell": return { ok: true, output: await this.runShell(action.command) };
        case "api_get_user_info": return { ok: true, data: await safeApiCall(() => api.getUserInfo(action.userID || this.params.event.senderID), "getUserInfo") };
        case "api_get_thread_info": return { ok: true, data: tid.includes("@") ? { threadID: tid, isE2EE: true } : await safeApiCall(() => api.getThreadInfo(tid), "getThreadInfo") };
        case "unsend_message": await safeApiCall(() => api.unsendMessage(action.messageID), "unsendMessage"); return { ok: true };
        case "react_message": await safeApiCall(() => api.setMessageReaction(action.emoji || "👍", action.messageID || this.params.event?.messageReply?.messageID, null, true), "setMessageReaction"); return { ok: true };
        case "send_message": {
          const text = String(action.text || action.body || "");
          if (!text) return { ok: false, error: "text required" };
          if (action.threadID && tid !== String(this.params.event?.threadID)) await safeApiCall(() => api.sendMessage(text, tid), "sendMessage");
          else await this.params.message.reply(text);
          return { ok: true };
        }
        default: return { ok: false, error: `Unknown tool: ${action.tool}` };
      }
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  }

  async readFile(relPath) {
    if (!this.config.allowFileRead) throw new Error("File read is disabled in config.stai.");
    const abs = workspacePath(await this.resolveProjectReference(relPath));
    if (!await fs.pathExists(abs) || !isTextFile(abs)) throw new Error(`Invalid or missing text file: ${relPath}`);
    const rel = relativePath(abs);
    return `--- ${rel} ---\n${truncate(sanitizeSecrets(await fs.readFile(abs, "utf8"), rel), this.config.maxFileChars)}`;
  }

  directRead = async (relPath) => ({ text: relPath ? await this.readFile(relPath) : "Indique un chemin de fichier.", registerReply: false, rawText: true });
  directFind = async (query) => { const r = await this.findFiles(query, 50); return { text: r.length ? r.map((f, i) => `${i + 1}. ${f}`).join("\n") : `Aucun fichier trouvé pour : ${query}`, registerReply: false, rawText: true }; };
  directInventory = async (kind = "all") => {
    const readDir = async (rel) => (await fs.readdir(path.join(WORKDIR, rel)).catch(() => [])).filter(n => n.endsWith(".js") && !n.endsWith(".bak")).sort();
    const inv = { commands: (await readDir("scripts/cmds")).slice(0, 260), events: (await readDir("scripts/events")).slice(0, 120) };
    return { text: JSON.stringify(kind === "all" ? inv : inv[kind] || inv, null, 2), registerReply: false, rawText: true };
  };

  async botAccountInfo(includePrivate = false) {
    const api = this.params.api || global.GoatBot?.fcaApi || null;
    const botID = api?.getCurrentUserID ? String(api.getCurrentUserID()) : String(global.GoatBot?.botID || "");
    return { connected: !!botID, botID: botID || null, botName: global.GoatBot?.botName || null, accountConfig: includePrivate ? redactSecrets(global.GoatBot?.config?.botAccount || {}) : undefined };
  }

  async directIdentity() {
    const e = this.params.event || {};
    const b = await this.botAccountInfo(false);
    return { registerReply: false, text: [`You: ${e.senderID || "unknown"}`, `Thread: ${e.threadID || "unknown"}`, `Bot: ${b.botID || "unknown"}`, `E2EE: ${isE2EEThread(e) ? "yes" : "no"}`].join("\n") };
  }

  async searchText(query) {
    const files = await this.listProjectFiles(this.config.maxSearchFiles);
    const needle = String(query || "").toLowerCase();
    const results = [];
    for (const rel of files) {
      if (results.length >= this.config.maxSearchResults) break;
      const lines = (await fs.readFile(path.join(WORKDIR, rel), "utf8").catch(() => "")).split(/\r?\n/);
      lines.forEach((line, i) => {
        if (results.length < this.config.maxSearchResults && line.toLowerCase().includes(needle)) results.push({ file: rel, line: i + 1, text: truncate(line.trim(), 220) });
      });
    }
    return results;
  }

  async webSearch(query) {
    if (!this.config.allowWebSearch) throw new Error("Web search is disabled in config.stai.");
    const cleanQuery = String(query || "").trim();
    if (!cleanQuery) return [];
    const url = `[https://duckduckgo.com/html/?q=$](https://duckduckgo.com/html/?q=$){encodeURIComponent(cleanQuery)}`;
    const res = await axios.get(url, { timeout: 30000, headers: { "User-Agent": "Mozilla/5.0 STAI/1.0" } });
    const $ = cheerio.load(String(res.data || ""));
    return $(".result")
      .slice(0, 8)
      .map((_, el) => {
        const anchor = $(el).find(".result__a").first();
        const rawHref = anchor.attr("href") || "";
        let finalUrl = rawHref;
        try {
          const parsed = new URL(rawHref, "[https://duckduckgo.com](https://duckduckgo.com)");
          finalUrl = parsed.searchParams.get("uddg") || rawHref;
        } catch (_) {}
        return {
          title: ($(el).find(".result__title").text() || anchor.text() || "").replace(/\s+/g, " ").trim(),
          url: finalUrl,
          snippet: ($(el).find(".result__snippet").text() || "").replace(/\s+/g, " ").trim()
        };
      })
      })
      .get()
      .filter(item => item.title || item.url);
  }

  async fetchUrl(url) {
    if (!this.config.allowWebSearch) throw new Error("URL fetching is disabled in config.stai.");
    const cleanUrl = normalizeUrl(url, "");
    if (!cleanUrl) throw new Error("Invalid URL");
    const res = await axios.get(cleanUrl, { timeout: 30000, maxContentLength: 1024 * 1024 * 4, headers: { "User-Agent": "Mozilla/5.0 STAI/1.0" } });
    return truncate(typeof res.data === "string" ? res.data : JSON.stringify(res.data), 12000);
  }

  runShell(command) {
    if (!this.config.allowShell) throw new Error("Shell is disabled in config.stai.");
    if (!command || !command.trim()) return "No shell command provided.";
    return new Promise(resolve => exec(command, { cwd: WORKDIR, timeout: this.config.shellTimeoutMs, maxBuffer: this.config.shellMaxBuffer, windowsHide: true }, (err, stdout, stderr) => {
      resolve(truncate([stdout && `stdout:\n${stdout}`, stderr && `stderr:\n${stderr}`, err && `error:\n${err.message}`].filter(Boolean).join("\n\n") || "OK", 12000));
    }));
  }

  async createItem(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("File write is disabled in config.stai.");
    const results = [];
    for (const requestedName of intent.names.slice(0, 5)) {
      const finalName = this.availableName(folder, requestedName);
      const raw = await this.callProvider([{ role: "user", content: buildRealImagePrompt(folder, finalName, intent.prompt) }], { temperature: 0.25 });
      results.push(await this.writeAndLoad(folder, finalName, this.prepareGeneratedCode(raw, finalName), { actionType: "create", prompt: intent.prompt }));
    }
    return { registerReply: true, text: results.join("\n") };
  }

  async fixItems(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("File write is disabled in config.stai.");
    const results = [];
    for (const fileName of intent.files.slice(0, 8)) {
      const rawBase = fileName.replace(/\.js$/i, "");
      const original = await fs.readFile(path.join(getDirForFolder(folder), `${rawBase}.js`), "utf8");
      const raw = await this.callProvider([{ role: "user", content: `${buildRealImagePrompt(folder, rawBase, intent.prompt)}\nCode actuel :\n${truncate(original, this.config.maxFileChars)}` }], { temperature: 0.2 });
      results.push(await this.writeAndLoad(folder, rawBase, this.prepareGeneratedCode(raw, firstConfigName(original, safeBaseName(fileName))), { actionType: "fix", prompt: intent.prompt }));
    }
    return { registerReply: true, text: results.join("\n") };
  }

  availableName(folder, requested) {
    const map = folder === "events" ? global.GoatBot?.eventCommands : global.GoatBot?.commands;
    const dir = getDirForFolder(folder);
    const base = safeBaseName(requested, folder === "events" ? "stai_event" : "stai_cmd");
    let candidate = base;
    let count = 2;
    while (fs.existsSync(path.join(dir, `${candidate}.js`)) || map?.has?.(candidate)) candidate = `${base}${count++}`;
    return candidate;
  }

  prepareGeneratedCode(raw, expectedName) {
    let code = stripCodeFence(raw).trim();
    if (!/module\.exports\s*=/.test(code)) throw new Error("AI response did not contain module.exports");
    code = replaceConfigName(code, expectedName);
    new Function("exports", "require", "module", "__filename", "__dirname", code);
    return code.endsWith("\n") ? code : `${code}\n`;
  }

  async writeAndLoad(folder, baseName, code, meta) {
    const normalizedFolder = folder === "events" ? "events" : "cmds";
    const rawBase = String(baseName).replace(/\.js$/i, "");
    const abs = path.join(getDirForFolder(normalizedFolder), `${rawBase}.js`);
    const bakAbs = `${abs}.bak`;

    await fs.ensureDir(getDirForFolder(normalizedFolder));
    let hadOriginal = false;
    let originalContent = "";
    if (await fs.pathExists(abs)) {
      hadOriginal = true;
      originalContent = await fs.readFile(abs, "utf8");
      await fs.writeFile(bakAbs, originalContent, "utf8");
    }

    try {
      await fs.writeFile(abs, code, "utf8");
      const resolved = require.resolve(abs);
      delete require.cache[resolved];
      const loaded = require(abs);

      if (!loaded || typeof loaded !== "object" || !loaded.config?.name) {
        throw new Error("Module invalide : config.name manquant.");
      }
      if (normalizedFolder === "cmds" && typeof loaded.onStart !== "function") {
        throw new Error("Commande invalide : onStart manquant.");
      }
      if (normalizedFolder === "events" && typeof loaded.onStart !== "function" && typeof loaded.run !== "function") {
        throw new Error("Event invalide : onStart/run manquant.");
      }

      loaded.location = abs;
      const mapName = normalizedFolder === "events" ? "eventCommands" : "commands";
      if (!global.GoatBot) global.GoatBot = {};
      if (!global.GoatBot[mapName]) global.GoatBot[mapName] = new Map();
      global.GoatBot[mapName].set(loaded.config.name, loaded);

      await this.saveHistory(meta.actionType, normalizedFolder, `${rawBase}.js`, meta.prompt, true, "");
      return `${relativePath(abs)} installé et chargé (${loaded.config.name})`;
    } catch (err) {
      try {
        if (hadOriginal) {
          await fs.writeFile(abs, originalContent, "utf8");
          delete require.cache[require.resolve(abs)];
          const restored = require(abs);
          restored.location = abs;
          const mapName = normalizedFolder === "events" ? "eventCommands" : "commands";
          if (!global.GoatBot) global.GoatBot = {};
          if (!global.GoatBot[mapName]) global.GoatBot[mapName] = new Map();
          if (restored.config?.name) global.GoatBot[mapName].set(restored.config.name, restored);
        } else if (await fs.pathExists(abs)) {
          await fs.remove(abs);
        }
      } catch (_) {}
      throw new Error(`Rollback effectué sur ${normalizedFolder}/${rawBase}.js : ${err.message}`);
    }
  }

  async saveHistory(actionType, itemType, fileName, description, success, code = "") {
    if (!this.config.saveChatHistory && actionType === "chat") return;
    const store = this.params.staiHistoryData || global.staiHistoryData;
    if (!store?.addHistory) return;
    try { await store.addHistory({ actionType, itemType, fileName, description: truncate(description, 900), success, code }); } catch (_) {}
  }
}

const handleCommand = (params) => new STAgent(params).handle(params);
const handleReply = (params) => new STAgent(params).handleReply(params);
const handleReaction = (params) => new STAgent(params).handleReaction(params);

module.exports = { STAgent, formatStaiError, handleCommand, handleReply, handleReaction };
