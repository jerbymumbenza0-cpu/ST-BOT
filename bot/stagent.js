"use strict";

const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs-extra");
const path = require("path");
const { exec } = require("child_process");

const WORKDIR = process.cwd();
const COMMANDS_DIR = path.join(WORKDIR, "scripts", "cmds");
const EVENTS_DIR = path.join(WORKDIR, "scripts", "events");

const DEFAULT_CONFIG = {
  enable: true,
  provider: "openrouter",
  openrouter: {
    apiKey: "",
    model: "openrouter/free",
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
  const merged = { ...DEFAULT_CONFIG, ...cfg };
  for (const provider of ["gemini", "openrouter", "groq", "stfree"]) {
    merged[provider] = { ...(DEFAULT_CONFIG[provider] || {}), ...(cfg[provider] || {}) };
  }
  return merged;
}

function isE2EEThread(event = {}) {
  const tid = String(event.threadID || "");
  return Boolean(event.isE2EE || event.threadIsE2EE || tid.includes("@"));
}

async function safeApiCall(fn, fallbackErrorPrefix = "E2EE/API call failed") {
  if (typeof fn !== "function") {
    throw new Error(`${fallbackErrorPrefix}: method unavailable`);
  }
  try {
    return await fn();
  } catch (err) {
    const msg = err?.message || String(err);
    throw new Error(`${fallbackErrorPrefix}: ${msg}`);
  }
}

async function callGeminiProvider(geminiCfg, messages, systemPrompt = "") {
  const apiKey = (geminiCfg?.apiKey || process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("Missing Gemini API key in config.stai.gemini.apiKey");
  }

  const rawModel = (geminiCfg?.model || "gemini-2.5-flash").trim();
  const model = rawModel === "gemini-3.8-flash" ? "gemini-2.5-flash" : rawModel;
  const temperature = typeof geminiCfg?.temperature === "number" ? geminiCfg.temperature : 0.45;
  const maxOutputTokens = typeof geminiCfg?.maxTokens === "number" ? geminiCfg.maxTokens : 4000;

  let sysText = String(systemPrompt || "").trim();
  const contents = [];

  for (const msg of (messages || [])) {
    if (!msg || !msg.content) continue;
    if (msg.role === "system") {
      sysText = sysText ? `${sysText}\n${msg.content}` : String(msg.content);
      continue;
    }
    const role = (msg.role === "assistant" || msg.role === "model") ? "model" : "user";
    contents.push({
      role,
      parts: [{ text: String(msg.content) }]
    });
  }

  const payload = {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens
    }
  };

  if (sysText) {
    payload.systemInstruction = { parts: [{ text: sysText }] };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const { data } = await axios.post(url, payload, {
    headers: { "Content-Type": "application/json" },
    timeout: 60000
  });

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.map(p => p?.text || "").join("").trim();
  if (!text) {
    throw new Error("Gemini returned an empty response");
  }
  return text;
}
function truncate(text, max) {
  text = String(text || "");
  if (text.length <= max) return text;
  return text.slice(0, max) + `\n...[truncated ${text.length - max} chars]`;
}

function normalizeSlash(value) {
  return String(value || "").replace(/\\/g, "/");
}

function workspacePath(input) {
  const abs = path.resolve(WORKDIR, input || ".");
  const rel = path.relative(WORKDIR, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Path is outside the project workspace");
  }
  return abs;
}

function relativePath(abs) {
  return normalizeSlash(path.relative(WORKDIR, abs));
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
  if (/^\d/.test(base)) base = `st${base}`; return base; }  function slugFromPrompt(prompt, fallback) { const stop = new Set([ "make", "create", "build", "add", "new", "command", "cmd", "event", "for", "with", "using", "use", "a", "an", "the", "to", "in", "on", "koro", "kore", "dao", "de", "banaw", "banao", "amar", "my", "that", "which", "this", "bot", "user", "group", "chat", "message", "msg", "reply", "send", "get", "show", "display", "print", "return", "check" ]); const words = String(prompt \vert{}\vert{} "").toLowerCase().match(/[a-z0-9]+/g); const useful = (words \vert{}\vert{} []).filter(w => w.length > 2 && !stop.has(w)).slice(0, 2); return safeBaseName(useful.join("_") \vert{}\vert{} fallback \vert{}\vert{} "stai_cmd", fallback); }  function splitMessage(text, size) { text = String(text \vert{}\vert{} ""); if (text.length <= size) return [text \vert{}\vert{} "No response."]; const chunks = []; let rest = text; while (rest.length > size) { let cut = rest.lastIndexOf("\n", size); if (cut < size * 0.45) cut = rest.lastIndexOf(" ", size); if (cut < size * 0.45) cut = size; chunks.push(rest.slice(0, cut).trim()); rest = rest.slice(cut).trim(); } if (rest) chunks.push(rest); return chunks; }  function redactSecrets(value, depth = 0) { if (depth > 5) return "[MaxDepth]"; if (Array.isArray(value)) return value.slice(0, 30).map(v => redactSecrets(v, depth + 1)); if (!value \vert{}\vert{} typeof value !== "object") return value; const out = {}; for (const [key, val] of Object.entries(value)) { const k = key.toLowerCase(); if ( k.includes("key") \vert{}\vert{} k.includes("token") \vert{}\vert{} k.includes("secret") \vert{}\vert{} k.includes("password") \vert{}\vert{} k.includes("cookie") \vert{}\vert{} k.includes("appstate") ) { out[key] = val ? "[REDACTED]" : val; } else { out[key] = redactSecrets(val, depth + 1); } } return out; }  function redactSensitiveText(relPath, content) { const rel = String(relPath \vert{}\vert{} "").toLowerCase(); if (!/(config\vert{}account\vert{}cookie\vert{}fbstate\vert{}state\vert{}session\vert{}token\vert{}secret\vert{}password\vert{}credential)/.test(rel)) { return content; } let text = String(content \vert{}\vert{} ""); text = text.replace(/sk-or-v1-[a-z0-9]+/gi, "[REDACTED_OPENROUTER_KEY]"); text = text.replace(/("[^"]*(?:apiKey\vert{}token\vert{}secret\vert{}password\vert{}cookie\vert{}xs\vert{}c_user\vert{}datr\vert{}fr\vert{}sb)[^"]*"\s*:\s*)"[^"]*"/gi, '$1"[REDACTED]"'); text = text.replace(/((?:apiKey\vert{}token\vert{}secret\vert{}password\vert{}cookie\vert{}xs\vert{}c_user\vert{}datr\vert{}fr\vert{}sb)\s*=\s*)[^\s;]+/gi, "$1[REDACTED]"); return text; }  function sanitizeSecrets(content) { let text = String(content \vert{}\vert{} ""); text = text.replace(/sk-or-v1-[a-z0-9]+/gi, "[REDACTED_OPENROUTER_KEY]"); text = text.replace(/("[^"]*(?:apiKey\vert{}token\vert{}secret\vert{}password\vert{}cookie\vert{}xs\vert{}c_user\vert{}datr\vert{}fr\vert{}sb)[^"]*"\s*:\s*)"[^"]*"/gi, '$1"[REDACTED]"'); text = text.replace(/((?:apiKey\vert{}token\vert{}secret\vert{}password\vert{}cookie\vert{}xs\vert{}c_user\vert{}datr\vert{}fr\vert{}sb)\s*=\s*)[^\s;]+/gi, "$1[REDACTED]"); return text; }  function providerMessageFromResponse(data) { if (!data) return ""; if (typeof data === "string") return sanitizeSecrets(data); const message = data.error?.message \vert{}\vert{} data.message \vert{}\vert{} data.error; if (typeof message === "string") return sanitizeSecrets(message); return sanitizeSecrets(JSON.stringify(redactSecrets(data)).slice(0, 600)); }  function formatStaiError(err) { if (err?.response) { const status = err.response.status; const statusText = err.response.statusText ? ` ${err.response.statusText}` : "";
    const providerText = providerMessageFromResponse(err.response.data);
    if (status === 401 || status === 403) {
      return [`STAI provider error ${status}${statusText}: API key was rejected.`, "Check config.stai apiKey or environment variable, then restart/reload the bot.", providerText ? `Provider says: ${providerText}` : ""].filter(Boolean).join("\n");
    }
    if (status === 402) {
      return [`STAI provider error 402${statusText}: payment/credits required.`, providerText ? `Provider says: ${providerText}` : ""].filter(Boolean).join("\n");
    }
    if (status === 404) {
      return [`STAI provider error 404${statusText}: selected model was not found.`, providerText ? `Provider says: ${providerText}` : ""].filter(Boolean).join("\n");
    }
    if (status === 429) {
      return [`STAI provider error 429${statusText}: rate limit reached.`, providerText ? `Provider says: ${providerText}` : ""].filter(Boolean).join("\n");
    }
    return [`STAI provider error ${status}${statusText}.`, providerText ? `Provider says: ${providerText}` : ""].filter(Boolean).join("\n");
  }
  if (err?.request && !err.response) {
    return "STAI provider request failed: no response received. Check internet/DNS/firewall, then try again.";
  }
  return `STAI error: ${sanitizeSecrets(err?.message || String(err))}`;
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
  }

  async handle(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();

    if (this.config.enable === false) {
      return params.message.reply("STAI is disabled in config.json.");
    }

    const intent = this.parseIntent(params.args || [], params.event || {});
    if (intent.type === "help") return this.sendHelp();
    if (intent.type === "clear_history") return this.clearSessionHistory();

    const _provider = this.config.provider || "openrouter";
    const _pc = this.getProviderConfig();
    const _hasKey = (
      (_provider === "gemini" && (_pc.apiKey || process.env.GEMINI_API_KEY)) ||
      (_provider === "openrouter" && (_pc.apiKey || this.config.apiKey || process.env.OPENROUTER_API_KEY)) ||
      (_provider === "groq" && (_pc.apiKey || process.env.GROQ_API_KEY)) ||
      (_provider === "stfree" && _pc.accountId && _pc.apiToken)
    );
    if (!_hasKey) {
      const hints = {
        gemini: "config.stai.gemini.apiKey",
        openrouter: "config.stai.openrouter.apiKey",
        groq: "config.stai.groq.apiKey",
        stfree: "config.stai.stfree.accountId + apiToken"
      };
      return params.message.reply(`STAI ${_provider} credentials missing. Set ${hints[_provider] || "provider config"} then restart bot.`);
    }

    try {
      let result;
      if (intent.type === "create_command") result = await this.createItem("cmds", intent);
      else if (intent.type === "create_event") result = await this.createItem("events", intent);
      else if (intent.type === "fix_command") result = await this.fixItems("cmds", intent);
      else if (intent.type === "fix_event") result = await this.fixItems("events", intent);
      else if (intent.type === "read_file") result = await this.directRead(intent.path);
      else if (intent.type === "find_file") result = await this.directFind(intent.query);
      else if (intent.type === "inventory") result = await this.directInventory(intent.kind);
      else if (intent.type === "identity") result = await this.directIdentity();
      else if (intent.type === "shell") result = { text: await this.runShell(intent.command), registerReply: false };
      else if (intent.type === "unsend_reply") {
        await safeApiCall(() => params.api.unsendMessage(intent.messageID), "unsendMessage");
        result = { text: `Unsent replied message: ${intent.messageID}`, registerReply: false };
      } else if (intent.type === "react_reply") {
        await safeApiCall(() => params.api.setMessageReaction(intent.emoji, intent.messageID, null, true), "setMessageReaction");
        result = { text: `Reacted ${intent.emoji} to replied message.`, registerReply: false };
      } else if (intent.type === "switch_provider") {
        result = await this.switchProvider(intent.provider);
      } else {
        result = await this.chat(intent.prompt);
      }

      return this.sendText(result.text || result, result.registerReply !== false, result.history || null);
    } catch (err) {
      return this.sendText(formatStaiError(err), false);
    }
  }

  async handleReply(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();
    const prompt = params.event?.body || "";
    if (!prompt.trim()) return;
    try {
      const reply = await this.chat(prompt, params.Reply?.history || []);
      return this.sendText(reply.text, true, reply.history);
    } catch (err) {
      return this.sendText(formatStaiError(err), false);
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

  getProviderConfig() {
    const provider = this.config.provider || "openrouter";
    return this.config[provider] || {};
  }

  async switchProvider(provider) {
    const valid = ["gemini", "openrouter", "groq", "stfree"];
    const labels = {
      gemini: "Google Gemini (aistudio.google.com)",
      openrouter: "OpenRouter (openrouter.ai)",
      groq: "Groq (console.groq.com)",
      stfree: "StFree (Cloudflare AI)"
    };
    if (!provider || !valid.includes(provider)) {
      const current = this.config.provider || "openrouter";
      const pc = this.getProviderConfig();
      return {
        text: [`Current provider: ${current} — ${labels[current] || current}`, `Current model: ${pc.model || "(default)"}`].join("\n"),
        registerReply: false
      };
    }
    if (global.GoatBot?.config?.stai) global.GoatBot.config.stai.provider = provider;
    this.config = getAgentConfig();
    const pc = this.getProviderConfig();
    return { text: `STAI provider switched to "${provider}" (${labels[provider]}).\nModel: ${pc.model || "(default)"}`, registerReply: false };
  }

  async clearSessionHistory() {
    this.memoryStore().delete(this.sessionKey());
    return this.params.message.reply("STAI memory cleared for this chat. New context started.");
  }
  parseIntent(args, event) {
    const first = (args[0] || "").toLowerCase();
    const rest = args.slice(1);
    const promptFromArgs = args.join(" ").trim();
    const replyBody = event.messageReply?.body || "";

    if (first === "help" || first === "-h" || first === "--help") return { type: "help" };
    if (first === "-clear" || first === "--clear" || first === "clear") return { type: "clear_history" };
    if (!first && !promptFromArgs && !replyBody) return { type: "help" };

    if (["-c", "--command", "createcmd", "cmdcreate"].includes(first)) return { type: "create_command", ...this.parseCreate(rest, "command") };
    if (["-e", "--event", "createevent", "eventcreate"].includes(first)) return { type: "create_event", ...this.parseCreate(rest, "event") };
    if (["-fc", "--fix-command", "fixcmd"].includes(first)) return { type: "fix_command", ...this.parseFix(rest, "cmds") };
    if (["-fe", "--fix-event", "fixevent"].includes(first)) return { type: "fix_event", ...this.parseFix(rest, "events") };

    if (promptFromArgs && event.messageReply?.messageID && /(unsend|delete|remove)\s+(this\s+)?(msg|message)|message\s+(unsend|delete|remove)/i.test(promptFromArgs)) {
      return { type: "unsend_reply", messageID: event.messageReply.messageID };
    }
    if (promptFromArgs && event.messageReply?.messageID && /\breact\b|\breaction\b|রিয়েক্ট|react\s+kor|react\s+koro/i.test(promptFromArgs)) {
      return { type: "react_reply", messageID: event.messageReply.messageID, emoji: extractReactionEmoji(promptFromArgs) };
    }

    if (["-read", "--read"].includes(first)) return { type: "read_file", path: rest.join(" ").trim() };
    if (first === "read" && extractPathRefs(promptFromArgs).length) {
      return { type: "read_file", path: extractPathRefs(promptFromArgs).map(ref => `@${ref}`).join(" ") };
    }
    if (["-find", "--find", "find", "searchfile", "where"].includes(first)) return { type: "find_file", query: rest.join(" ").trim() };
    if (["commands", "cmds", "commandlist", "cmdlist"].includes(first)) return { type: "inventory", kind: "commands" };
    if (["events", "eventlist"].includes(first)) return { type: "inventory", kind: "events" };
    if (/\b(my|amar|আমার)\s+(uid|id|name)\b|\bwho\s+am\s+i\b|\bwhoami\b/i.test(promptFromArgs)) return { type: "identity" };
    if (["-sh", "--shell", "shell"].includes(first)) return { type: "shell", command: rest.join(" ").trim() };
    if (["-provider", "--provider", "provider"].includes(first)) return { type: "switch_provider", provider: (rest[0] || "").toLowerCase().trim() };

    return { type: "chat", prompt: promptFromArgs || replyBody || "Introduce yourself and explain what you can do in this bot." };
  }

  parseCreate(rest, itemType) {
    let prompt = rest.join(" ").trim();
    let names = [];
    if (rest[0] && (rest[0].endsWith(".js") || rest[0].includes(","))) {
      names = rest[0].split(",").map(v => safeBaseName(v)).filter(Boolean);
      prompt = rest.slice(1).join(" ").trim();
    }
    const tagged = prompt.match(/\b(?:name|names|file|called|named)\s*[:=]\s*([a-zA-Z0-9_, .-]+)/);
    if (!names.length && tagged) {
      names = tagged[1].split(/[, ]+/).map(v => safeBaseName(v)).filter(Boolean).slice(0, 5);
    }
    if (!prompt) prompt = `Create a useful ${itemType}.`;
    if (!names.length) names = [slugFromPrompt(prompt, itemType === "event" ? "stai_event" : "stai_cmd")];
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
      return dirFiles.find(f => f.toLowerCase() === exact.toLowerCase()) || null;
    };
    const files = [];
    let index = 0;
    for (; index < rest.length; index++) {
      const found = findFile(rest[index]);
      if (found) files.push(found);
      else break;
    }
    return { files, prompt: rest.slice(index).join(" ").trim() || "Fix bugs, syntax errors, and loader compatibility issues while preserving behavior." };
  }

  async sendHelp() {
    const prefix = this.params.prefix || global.GoatBot?.config?.prefix || "!";
    return this.params.message.reply([
      "STAI - Sheikh Tamim project agent",
      `${prefix}stai <prompt>`,
      `${prefix}stai -c name.js <command request>`,
      `${prefix}stai -e name.js <event request>`,
      `${prefix}stai -fc file1.js <fix request>`,
      `${prefix}stai -read path/to/file.js`,
      `${prefix}stai -sh <shell command>`,
      `${prefix}stai -clear`,
      `${prefix}stai -provider <gemini|openrouter|groq|stfree>`
    ].join("\n"));
  }

  async sendText(text, registerReply = false, history = null) {
    const chunks = splitMessage(text, this.config.replyChunkSize);
    let firstInfo = null;
    for (let i = 0; i < chunks.length; i++) {
      firstInfo = i === 0 ? await this.params.message.reply(chunks[i]) : await this.params.message.send(chunks[i]);
    }
    if (registerReply && firstInfo?.messageID) {
      global.GoatBot.onReply.set(firstInfo.messageID, {
        commandName: "stai",
        messageID: firstInfo.messageID,
        author: this.params.event.senderID,
        type: "chat",
        history: history || []
      });
    }
    return firstInfo;
  }
  async callProvider(messages, options = {}) {
    const provider = this.config.provider || "openrouter";
    if (provider === "gemini") return callGeminiProvider(this.config.gemini, messages, options.systemPrompt || "");
    if (provider === "groq") return this.callGroq(messages, options);
    if (provider === "stfree") return this.callStFree(messages, options);
    return this.callOpenRouter(messages, options);
  }

  async callOpenRouter(messages, options = {}) {
    const pc = this.getProviderConfig();
    const apiKey = pc.apiKey || this.config.apiKey || process.env.OPENROUTER_API_KEY;
    if (!apiKey) throw new Error("OpenRouter API key missing.");
    const response = await axios.post(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        model: options.model || pc.model || "openrouter/free",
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
        for (const line of chunk.toString().split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const data = line.replace("data: ", "").trim();
          if (data === "[DONE]") continue;
          try {
            const delta = JSON.parse(data).choices?.[0]?.delta?.content;
            if (delta) collected += delta;
          } catch (_) {}
        }
      });
      response.data.on("end", () => collected ? resolve(collected) : reject(new Error("OpenRouter returned an empty response")));
      response.data.on("error", reject);
    });
  }

  async callGroq(messages, options = {}) {
    const { Groq } = require("groq-sdk");
    const pc = this.getProviderConfig();
    const apiKey = pc.apiKey || process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("Groq API key missing.");
    const groq = new Groq({ apiKey });
    const chatCompletion = await groq.chat.completions.create({
      messages: messages.map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content : JSON.stringify(m.content) })),
      model: options.model || pc.model || "qwen/qwen3-32b",
      temperature: options.temperature ?? pc.temperature ?? 0.6,
      max_completion_tokens: options.maxTokens || pc.maxTokens || 1024,
      top_p: pc.topP ?? 0.95,
      stream: true,
      stop: null
    });
    let collected = "";
    for await (const chunk of chatCompletion) collected += chunk.choices[0]?.delta?.content || "";
    if (!collected) throw new Error("Groq returned an empty response");
    return collected;
  }

  async callStFree(messages, options = {}) {
    const pc = this.getProviderConfig();
    if (!pc.accountId || !pc.apiToken) throw new Error("StFree provider: accountId and apiToken required.");
    const response = await axios.post(
      `https://api.cloudflare.com/client/v4/accounts/${pc.accountId}/ai/v1/responses`,
      {
        input: messages.map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content : JSON.stringify(m.content) })),
        model: options.model || pc.model || "@cf/openai/gpt-oss-120b"
      },
      { headers: { "Content-Type": "application/json", authorization: `Bearer ${pc.apiToken}`, "User-Agent": "STAI-Bot/1.0" }, timeout: options.timeout || 120000 }
    );
    const msgOut = Array.isArray(response.data?.output) ? response.data.output.find(o => o.type === "message" && o.role === "assistant") : null;
    const contentArr = Array.isArray(msgOut?.content) ? msgOut.content : [];
    const text = (contentArr.find(c => c.type === "output_text" || c.type === "text")?.text) || "";
    if (!text) throw new Error("StFree returned an empty response");
    return text;
  }

  baseSystemPrompt() {
    const event = this.params.event || {};
    const senderID = String(event.senderID || event.userID || "");
    const threadID = String(event.threadID || "");
    const botID = this.params.api?.getCurrentUserID ? String(this.params.api.getCurrentUserID()) : String(global.GoatBot?.botID || "");
    const threadData = global.db?.allThreadData?.find(t => String(t.threadID) === threadID);
    const userData = global.db?.allUserData?.find(u => String(u.userID) === senderID);
    return [
      "Tumi STAI — Sheikh Tamim er banano ST BOT project er AI agent.",
      `Bot: ${global.GoatBot?.botName || "ST-BOT"} (${botID}) | Prefix: ${global.GoatBot?.config?.prefix || "!"}`,
      `Sender: ${userData?.name || senderID} (${senderID}) | Thread: ${threadData?.threadName || threadID} (${threadID})`
    ].join("\n");
  }
  commandConventions() {
    return [
      "ST-BOT command/event conventions:",
      "- Command files live in scripts/cmds/*.js. Event command files live in scripts/events/*.js.",
      "- E2EE thread IDs contain '@'. Route sendMessage, reaction, edit, unsend through the E2EE bridge where possible."
    ].join("\n");
  }

  async projectContext(extraFiles = [], maxChars = null) {
    const ctxLimit = maxChars || this.config.maxProjectContextChars;
    const lines = [this.commandConventions(), `Connected bot account:\n${JSON.stringify(await this.botAccountInfo(false), null, 2)}`];
    try {
      const pkg = JSON.parse(await fs.readFile(path.join(WORKDIR, "package.json"), "utf8"));
      lines.push(`package.json dependencies:\n${JSON.stringify(pkg.dependencies || {}, null, 2)}`);
    } catch (_) {}
    const important = ["bot/login/loadScripts.js", "bot/handler/handlerEvents.js", "bot/handler/handlerAction.js", "bot/login/login.js", "utils.js", "Goat.js", ...extraFiles];
    let budget = this.config.maxProjectContextChars;
    const snippets = [];
    for (const rel of [...new Set(important)]) {
      if (budget <= 0) break;
      try {
        const file = workspacePath(rel);
        if (!await fs.pathExists(file) || !isTextFile(file)) continue;
        const part = truncate(redactSensitiveText(rel, await fs.readFile(file, "utf8")), Math.min(9000, budget));
        budget -= part.length;
        snippets.push(`--- ${rel} ---\n${part}`);
      } catch (_) {}
    }
    lines.push(`Relevant source excerpts:\n${snippets.join("\n\n")}`);
    return truncate(lines.join("\n\n"), ctxLimit);
  }

  async listProjectFiles(limit = 500) {
    const output = [];
    const skip = new Set([".git", "node_modules", "database/data"]);
    const walk = async (dir) => {
      if (output.length >= limit) return;
      for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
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
    const readDir = async (rel) => (await fs.readdir(path.join(WORKDIR, rel)).catch(() => [])).filter(n => n.endsWith(".js")).sort();
    return { commands: (await readDir("scripts/cmds")).slice(0, 260), events: (await readDir("scripts/events")).slice(0, 120) };
  }

  async resolveProjectReference(ref) {
    if (!ref) throw new Error("Path reference is empty");
    let raw = normalizeSlash(String(ref).replace(/^@/, "")).replace(/^\/+/, "");
    const candidates = [raw, `scripts/cmds/${raw}`, `scripts/events/${raw}`, `bot/login/${raw}`, `bot/handler/${raw}`];
    for (const c of candidates) {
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

  async findFiles(query = "", limit = 30) {
    const files = await this.listProjectFiles(2000);
    const q = normalizeSlash(query).replace(/^@/, "").toLowerCase();
    if (!q) return files.slice(0, limit);
    return files.filter(f => f.toLowerCase().includes(q)).slice(0, limit);
  }

  async buildUserContent(prompt) {
    const text = [`User prompt:\n${prompt}`, `Current event context:\n${JSON.stringify(this.eventSummary(), null, 2)}`].join("\n\n");
    const images = await this.collectImages();
    if (!images.length) return text;
    return [{ type: "text", text }, ...images.map(img => ({ type: "image_url", image_url: { url: img.dataUrl } }))];
  }

  eventSummary() {
    const event = this.params.event || {};
    const senderID = String(event.senderID || event.userID || "");
    const threadID = String(event.threadID || "");
    const botID = this.params.api?.getCurrentUserID ? String(this.params.api.getCurrentUserID()) : String(global.GoatBot?.botID || "");
    return {
      type: event.type,
      senderID,
      threadID,
      botID,
      messageID: event.messageID,
      isGroup: event.isGroup,
      isE2EE: isE2EEThread(event),
      body: event.body,
      attachments: this.attachmentInfo(false)
    };
  }

  attachmentInfo(includeUrl = false) {
    const event = this.params.event || {};
    const map = (source, list = []) => list.map((a, index) => ({ source, index, type: a.type, url: includeUrl ? a.url : (a.url ? "[available]" : undefined), isE2EE: !!a.isE2EE }));
    return [...map("message", event.attachments || []), ...map("reply", event.messageReply?.attachments || [])];
  }

  async collectImages() {
    const event = this.params.event || {};
    const atts = [...(event.attachments || []), ...(event.messageReply?.attachments || [])].slice(0, this.config.maxImages);
    const images = [];
    for (const att of atts) {
      try {
        if (att.url) {
          const res = await axios.get(att.url, { responseType: "arraybuffer", timeout: 30000 });
          images.push({ dataUrl: `data:${res.headers["content-type"] || "image/jpeg"};base64,${Buffer.from(res.data).toString("base64")}` });
        }
      } catch (_) {}
    }
    return images;
  }
  async chat(prompt, priorHistory = []) {
    const referencedFiles = await this.resolveRefsFromPrompt(prompt);
    const pc = this.getProviderConfig();
    const effectiveContextChars = pc.maxProjectContextChars || this.config.maxProjectContextChars;
    const effectiveMemoryMsgs = pc.maxMemoryMessages || this.config.maxMemoryMessages;
    const memoryHistory = this.getSessionHistory().slice(-effectiveMemoryMsgs);
    const system = [this.baseSystemPrompt(), await this.projectContext(referencedFiles, effectiveContextChars), 'Return JSON tool calls or {"tool":"final","text":"..."}.'].join("\n\n");

    const messages = [
      { role: "system", content: system },
      ...this.normalizeHistory([...memoryHistory, ...priorHistory]).slice(-effectiveMemoryMsgs),
      { role: "user", content: await this.buildUserContent(prompt) }
    ];

    let finalText = null;
    for (let round = 0; round < this.config.maxToolRounds; round++) {
      const content = await this.callProvider(messages, { systemPrompt: system });
      const action = parseJsonObject(content);
      if (!action || !action.tool) {
        finalText = stripThinkBlocks(content);
        break;
      }
      if (action.tool === "final") {
        finalText = String(action.text || "").trim() || stripThinkBlocks(content);
        break;
      }
      const toolResult = await this.executeTool(action);
      messages.push({ role: "assistant", content: JSON.stringify(action) });
      messages.push({ role: "user", content: `[Tool:${action.tool}] result:\n${truncate(JSON.stringify(toolResult, null, 2), 12000)}` });
    }

    if (!finalText) finalText = stripThinkBlocks(await this.callProvider(messages, { systemPrompt: system }));
    await this.saveHistory("chat", "conversation", "chat", prompt, true);
    const history = this.historyForReply(messages, finalText);
    this.setSessionHistory(history);
    return { text: finalText, history };
  }

  normalizeHistory(history) {
    if (!Array.isArray(history)) return [];
    return history.filter(item => item && typeof item.content === "string" && ["user", "assistant"].includes(item.role)).slice(-8).map(item => ({ role: item.role, content: truncate(item.content, 3000) }));
  }

  historyForReply(messages, finalText) {
    const out = messages.filter(m => typeof m.content === "string" && ["user", "assistant"].includes(m.role)).slice(-8).map(m => ({ role: m.role, content: truncate(m.content, 3000) }));
    if (finalText) out.push({ role: "assistant", content: truncate(finalText, 3000) });
    return out.slice(-8);
  }

  async executeTool(action) {
    try {
      switch (action.tool) {
        case "read_file": return { ok: true, content: await this.readFile(action.path) };
        case "find_files": return { ok: true, files: await this.findFiles(action.query, Number(action.limit) || 30) };
        case "list_files": return { ok: true, files: await this.listProjectFiles(Number(action.limit) || 300) };
        case "search_text": return { ok: true, results: await this.searchText(action.query) };
        case "identity": return { ok: true, text: (await this.directIdentity()).text };
        case "web_search": return { ok: true, results: await this.webSearch(action.query) };
        case "fetch_url": return { ok: true, content: await this.fetchUrl(action.url) };
        case "shell": return { ok: true, output: await this.runShell(action.command) };
        case "api_get_user_info": return { ok: true, data: await this.apiGetUserInfo(action.userID) };
        case "api_get_thread_info": return { ok: true, data: await this.apiGetThreadInfo(action.threadID) };
        case "unsend_message":
          await safeApiCall(() => this.params.api.unsendMessage(action.messageID), "unsendMessage");
          return { ok: true, output: "Message unsent." };
        case "react_message":
          await safeApiCall(() => this.params.api.setMessageReaction(action.emoji || "👍", action.messageID || this.params.event?.messageReply?.messageID, null, true), "setMessageReaction");
          return { ok: true, output: `Reacted ${action.emoji || "👍"}.` };
        case "send_message": {
          const tid = action.threadID ? String(action.threadID) : null;
          const text = String(action.text || action.body || "");
          if (!text) return { ok: false, error: "text required" };
          if (tid && tid !== String(this.params.event?.threadID)) await safeApiCall(() => this.params.api.sendMessage(text, tid), "sendMessage");
          else await this.params.message.reply(text);
          return { ok: true };
        }
        case "kick_user":
          await safeApiCall(() => this.params.api.removeUserFromGroup(String(action.userID || ""), String(action.threadID || this.params.event?.threadID || "")), "removeUserFromGroup");
          return { ok: true };
        case "add_user":
          await safeApiCall(() => this.params.api.addUserToGroup(String(action.userID || ""), String(action.threadID || this.params.event?.threadID || "")), "addUserToGroup");
          return { ok: true };
        case "change_nickname":
          await safeApiCall(() => this.params.api.changeNickname(String(action.nickname || ""), String(action.threadID || this.params.event?.threadID || ""), String(action.userID || this.params.event?.senderID || "")), "changeNickname");
          return { ok: true };
        default:
          return { ok: false, error: `Unknown tool: ${action.tool}` };
      }
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  }
  async readFile(relPath) {
    if (!this.config.allowFileRead) throw new Error("File read is disabled in config.stai.");
    const abs = workspacePath(await this.resolveProjectReference(relPath));
    if (!await fs.pathExists(abs)) throw new Error(`File not found: ${relPath}`);
    if (!isTextFile(abs)) throw new Error("Refusing to read non-text file");
    return `--- ${relativePath(abs)} ---\n${truncate(redactSensitiveText(relativePath(abs), await fs.readFile(abs, "utf8")), this.config.maxFileChars)}`;
  }

  async directRead(relPath) {
    if (!relPath) return { text: "Provide a project file path to read.", registerReply: false };
    return { text: await this.readFile(relPath), registerReply: false };
  }

  async directFind(query) {
    const results = await this.findFiles(query, 50);
    return { text: results.length ? results.map((f, i) => `${i + 1}. ${f}`).join("\n") : `No files found for: ${query}`, registerReply: false };
  }

  async directInventory(kind = "all") {
    const inv = await this.projectInventory();
    return { text: JSON.stringify(kind === "all" ? inv : inv[kind] || inv, null, 2), registerReply: false };
  }

  async botAccountInfo(includePrivate = false) {
    const api = this.params.api || global.GoatBot?.fcaApi || null;
    const botID = api?.getCurrentUserID ? String(api.getCurrentUserID()) : String(global.GoatBot?.botID || "");
    return { connected: !!botID, botID: botID || null, botName: global.GoatBot?.botName || null, accountConfig: includePrivate ? redactSecrets(global.GoatBot?.config?.botAccount || {}) : undefined };
  }

  async directIdentity() {
    const event = this.params.event || {};
    const botInfo = await this.botAccountInfo(false);
    return {
      registerReply: false,
      text: [`You: ${event.senderID || "unknown"}`, `Thread: ${event.threadID || "unknown"}`, `Bot: ${botInfo.botID || "unknown"}`, `E2EE: ${isE2EEThread(event) ? "yes" : "no"}`].join("\n")
    };
  }

  async searchText(query) {
    const files = await this.listProjectFiles(this.config.maxSearchFiles);
    const needle = String(query || "").toLowerCase();
    const results = [];
    for (const rel of files) {
      if (results.length >= this.config.maxSearchResults) break;
      const content = await fs.readFile(path.join(WORKDIR, rel), "utf8").catch(() => "");
      content.split(/\r?\n/).forEach((line, i) => {
        if (results.length < this.config.maxSearchResults && line.toLowerCase().includes(needle)) {
          results.push({ file: rel, line: i + 1, text: truncate(line.trim(), 220) });
        }
      });
    }
    return results;
  }
  async webSearch(query) {
    if (!this.config.allowWebSearch) throw new Error("Web search is disabled in config.stai.");
    const res = await axios.get(`https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`, { timeout: 30000, headers: { "User-Agent": "Mozilla/5.0 STAI/1.0" } });
    const $ = cheerio.load(res.data);
    const results = [];
    $(".result").each((_, el) => {
      if (results.length >= 8) return false;
      results.push({ title: $(el).find(".result__title").text().trim(), url: $(el).find(".result__a").attr("href") || "", snippet: $(el).find(".result__snippet").text().trim() });
    });
    return results;
  }

  async fetchUrl(url) {
    if (!this.config.allowWebSearch) throw new Error("URL fetching is disabled in config.stai.");
    const res = await axios.get(url, { timeout: 30000, maxContentLength: 1024 * 1024 * 4, headers: { "User-Agent": "Mozilla/5.0 STAI/1.0" } });
    return truncate(typeof res.data === "string" ? res.data : JSON.stringify(res.data), 12000);
  }

  runShell(command) {
    if (!this.config.allowShell) throw new Error("Shell is disabled in config.stai.");
    if (!command || !command.trim()) return "No shell command provided.";
    return new Promise((resolve) => {
      exec(command, { cwd: WORKDIR, timeout: this.config.shellTimeoutMs, maxBuffer: this.config.shellMaxBuffer, windowsHide: true }, (error, stdout, stderr) => {
        resolve(truncate([stdout && `stdout:\n${stdout}`, stderr && `stderr:\n${stderr}`, error && `error:\n${error.message}`].filter(Boolean).join("\n\n") || "OK", 12000));
      });
    });
  }

  async apiGetUserInfo(userID) {
    return safeApiCall(() => this.params.api.getUserInfo(userID || this.params.event.senderID), "getUserInfo");
  }

  async apiGetThreadInfo(threadID) {
    const id = threadID || this.params.event.threadID;
    if (String(id).includes("@")) return { threadID: id, isE2EE: true, note: "E2EE JIDs do not support normal getThreadInfo." };
    return safeApiCall(() => this.params.api.getThreadInfo(id), "getThreadInfo");
  }

  async createItem(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("File write is disabled in config.stai.");
    const results = [];
    for (const requestedName of intent.names.slice(0, 5)) {
      const finalName = this.availableName(folder, requestedName);
      const code = await this.generateCode(folder, finalName, intent.prompt);
      results.push(await this.writeAndLoad(folder, finalName, code, { actionType: "create", prompt: intent.prompt }));
    }
    return { registerReply: false, text: results.join("\n") };
  }

  async fixItems(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("File write is disabled in config.stai.");
    const results = [];
    for (const fileName of intent.files.slice(0, 8)) {
      const rawBase = fileName.replace(/\.js$/i, "");
      const original = await fs.readFile(path.join(getDirForFolder(folder), `${rawBase}.js`), "utf8");
      const fixed = await this.fixCode(folder, fileName, original, intent.prompt);
      results.push(await this.writeAndLoad(folder, rawBase, fixed, { actionType: "fix", prompt: intent.prompt }));
    }
    return { registerReply: false, text: results.join("\n") };
  }
  availableName(folder, requested) {
    const map = folder === "events" ? global.GoatBot.eventCommands : global.GoatBot.commands;
    const dir = getDirForFolder(folder);
    let base = safeBaseName(requested, folder === "events" ? "stai_event" : "stai_cmd");
    let candidate = base;
    let count = 2;
    while (fs.existsSync(path.join(dir, `${candidate}.js`)) || map?.has?.(candidate)) {
      candidate = `${base}${count++}`;
    }
    return candidate;
  }

  async generateCode(folder, finalName, prompt) {
    const raw = await this.callProvider([{ role: "user", content: `Create ST-BOT ${folder} named ${finalName}: ${prompt}` }], { temperature: 0.25 });
    return this.prepareGeneratedCode(raw, finalName);
  }

  async fixCode(folder, fileName, original, prompt) {
    const raw = await this.callProvider([{ role: "user", content: `Fix ${fileName} (${prompt}):\n${truncate(original, this.config.maxFileChars)}` }], { temperature: 0.2 });
    return this.prepareGeneratedCode(raw, firstConfigName(original, safeBaseName(fileName)));
  }

  prepareGeneratedCode(raw, expectedName) {
    let code = stripCodeFence(raw).trim();
    if (!/module\.exports\s*=/.test(code)) throw new Error("AI response did not contain module.exports");
    code = replaceConfigName(code, expectedName);
    new Function(code);
    return code.endsWith("\n") ? code : `${code}\n`;
  }

  async writeAndLoad(folder, baseName, code, meta) {
    const rawBase = String(baseName).replace(/\.js$/i, "");
    const abs = path.join(getDirForFolder(folder), `${rawBase}.js`);
    await fs.writeFile(abs, code, "utf8");
    delete require.cache[require.resolve(abs)];
    const command = require(abs);
    command.location = abs;
    const mapName = folder === "events" ? "eventCommands" : "commands";
    if (command.config?.name) global.GoatBot[mapName].set(command.config.name, command);
    await this.saveHistory(meta.actionType, folder, `${rawBase}.js`, meta.prompt, true, code);
    return `${relativePath(abs)} loaded`;
  }

  async saveHistory(actionType, itemType, fileName, description, success, code = "") {
    if (!this.config.saveChatHistory && actionType === "chat") return;
    const store = this.params.staiHistoryData || global.staiHistoryData;
    if (!store?.addHistory) return;
    try {
      await store.addHistory({ actionType, itemType, fileName, description: truncate(description, 900), success, code });
    } catch (_) {}
  }
}

async function handleCommand(params) {
  return new STAgent(params).handle(params);
}

async function handleReply(params) {
  return new STAgent(params).handleReply(params);
}

module.exports = { STAgent, formatStaiError, handleCommand, handleReply };
