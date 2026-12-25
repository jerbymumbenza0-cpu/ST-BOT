"use strict";

const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs-extra");
const path = require("path");
const { exec } = require("child_process");

const WORKDIR = process.cwd();
const COMMANDS_DIR = path.join(WORKDIR, "scripts", "cmds");
const EVENTS_DIR = path.join(WORKDIR, "scripts", "events");
const PROVIDERS = ["gemini", "openrouter", "groq", "stfree", "sonic"];

const DEFAULT_CONFIG = {
  enable: true,
  provider: "sonic",
  sonic: {
    apiKey: "",
    url: "https://sonic-gpt.vercel.app/v1/chat/completions",
    model: "sonicgpt-1",
    temperature: 0.45,
    maxTokens: 4000
  },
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
  for (const provider of PROVIDERS) {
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
  if (!apiKey) throw new Error("Missing Gemini API key in config.stai.gemini.apiKey");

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
    contents.push({ role, parts: [{ text: String(msg.content) }] });
  }

  const payload = { contents, generationConfig: { temperature, maxOutputTokens } };
  if (sysText) payload.systemInstruction = { parts: [{ text: sysText }] };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const { data } = await axios.post(url, payload, { headers: { "Content-Type": "application/json" }, timeout: 60000 });
  const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p?.text || "").join("").trim();
  if (!text) throw new Error("Gemini returned an empty response");
  return text;
}

function truncate(text, max) {
  text = String(text || "");
  return text.length <= max ? text : `${text.slice(0, max)}\n...[truncated ${text.length - max} chars]`;
}

function normalizeSlash(value) {
  return String(value || "").replace(/\\/g, "/");
}

function workspacePath(input) {
  const abs = path.resolve(WORKDIR, input || ".");
  const rel = path.relative(WORKDIR, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("Path is outside the project workspace");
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
  return fence ? fence[1].trim() : text;
}

function isTextFile(filePath) {
  return [".js", ".mjs", ".cjs", ".json", ".md", ".txt", ".css", ".eta", ".html", ".yml", ".yaml", ".nix", ".env", ".ts", ".tsx", ".jsx"]
    .includes(path.extname(filePath).toLowerCase());
}

function safeBaseName(name, fallback = "stai_item") {
  let base = String(name || "").replace(/\.js$/i, "").toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 16);
  if (!base) base = fallback;
  if (/^\d/.test(base)) base = `st${base}`;
  return base;
}

function slugFromPrompt(prompt, fallback) {
  const stop = new Set(["make", "create", "build", "add", "new", "command", "cmd", "event", "for", "with", "using", "use", "a", "an", "the", "to", "in", "on", "bot", "user", "group", "chat", "message", "msg", "reply", "send", "get", "show"]);
  const words = String(prompt || "").toLowerCase().match(/[a-z0-9]+/g) || [];
  const useful = words.filter(w => w.length > 2 && !stop.has(w)).slice(0, 2);
  return safeBaseName(useful.join("_") || fallback || "stai_cmd", fallback);
}

function splitMessage(text, size) {
  text = String(text || "");
  if (text.length <= size) return [text || "No response."];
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
  if (depth > 5) return "[MaxDepth]";
  if (Array.isArray(value)) return value.slice(0, 30).map(v => redactSecrets(v, depth + 1));
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    const k = key.toLowerCase();
    out[key] = (k.includes("key") || k.includes("token") || k.includes("secret") || k.includes("password") || k.includes("cookie") || k.includes("appstate"))
      ? (val ? "[REDACTED]" : val)
      : redactSecrets(val, depth + 1);
  }
  return out;
}

function sanitizeSecrets(content, relPath = "") {
  let text = String(content || "");
  if (relPath && !/(config|account|cookie|fbstate|state|session|token|secret|password|credential)/i.test(relPath)) return text;
  text = text.replace(/sk-or-v1-[a-z0-9]+/gi, "[REDACTED_OPENROUTER_KEY]");
  text = text.replace(/hg-sonic-[a-z0-9_-]+/gi, "[REDACTED_SONIC_KEY]");
  text = text.replace(/("[^"]*(?:apiKey|token|secret|password|cookie|xs|c_user|datr|fr|sb)[^"]*"\s*:\s*)"[^"]*"/gi, '$1"[REDACTED]"');
  text = text.replace(/((?:apiKey|token|secret|password|cookie|xs|c_user|datr|fr|sb)\s*=\s*)[^\s;]+/gi, "$1[REDACTED]");
  return text;
}

function providerMessageFromResponse(data) {
  if (!data) return "";
  if (typeof data === "string") return sanitizeSecrets(data);
  const message = data.error?.message || data.message || data.error;
  return typeof message === "string" ? sanitizeSecrets(message) : sanitizeSecrets(JSON.stringify(redactSecrets(data)).slice(0, 600));
}

function formatStaiError(err) {
  if (err?.response) {
    const status = err.response.status;
    const statusText = err.response.statusText ? ` ${err.response.statusText}` : "";
    const providerText = providerMessageFromResponse(err.response.data);
    const hints = {
      401: "API key was rejected.",
      402: "Payment/credits required.",
      403: "API key was rejected.",
      404: "Selected model was not found.",
      429: "Rate limit reached."
    };
    return [
      `STAI provider error ${status}${statusText}${hints[status] ? `: ${hints[status]}` : "."}`,
      providerText ? `Provider says: ${providerText}` : ""
    ].filter(Boolean).join("\n");
  }
  if (err?.request && !err.response) return "STAI provider request failed: no response received.";
  return `STAI error: ${sanitizeSecrets(err?.message || String(err))}`;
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
    const pc = this.getProviderConfig();
    if (provider === "sonic") return Boolean(pc.apiKey || process.env.SONICGPT_API_KEY);
    if (provider === "gemini") return Boolean(pc.apiKey || process.env.GEMINI_API_KEY);
    if (provider === "openrouter") return Boolean(pc.apiKey || this.config.apiKey || process.env.OPENROUTER_API_KEY);
    if (provider === "groq") return Boolean(pc.apiKey || process.env.GROQ_API_KEY);
    if (provider === "stfree") return Boolean(pc.accountId && pc.apiToken);
    return false;
  }

  async handle(params = this.params) {
    this.params = params;
    this.config = getAgentConfig();
    if (this.config.enable === false) return params.message.reply("STAI is disabled in config.json.");

    const intent = this.parseIntent(params.args || [], params.event || {});
    if (intent.type === "help") return this.sendHelp();
    if (intent.type === "clear_history") return this.clearSessionHistory();

    const provider = this.config.provider || "sonic";
    if (!this.hasProviderKey(provider)) {
      return params.message.reply(`STAI ${provider} credentials missing. Set config.stai.${provider} or env var, then restart bot.`);
    }

    try {
      const handlers = {
        create_command: () => this.createItem("cmds", intent),
        create_event: () => this.createItem("events", intent),
        fix_command: () => this.fixItems("cmds", intent),
        fix_event: () => this.fixItems("events", intent),
        read_file: () => this.directRead(intent.path),
        find_file: () => this.directFind(intent.query),
        inventory: () => this.directInventory(intent.kind),
        identity: () => this.directIdentity(),
        shell: async () => ({ text: await this.runShell(intent.command), registerReply: false }),
        unsend_reply: async () => {
          await safeApiCall(() => params.api.unsendMessage(intent.messageID), "unsendMessage");
          return { text: `Unsent replied message: ${intent.messageID}`, registerReply: false };
        },
        react_reply: async () => {
          await safeApiCall(() => params.api.setMessageReaction(intent.emoji, intent.messageID, null, true), "setMessageReaction");
          return { text: `Reacted ${intent.emoji} to replied message.`, registerReply: false };
        },
        switch_provider: () => this.switchProvider(intent.provider),
        chat: () => this.chat(intent.prompt)
      };
      const result = await (handlers[intent.type] || handlers.chat)();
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
    const e = this.params.event || {};
    return `${e.threadID || "unknown"}:${e.senderID || e.userID || "unknown"}`;
  }

  memoryStore() {
    if (!global.GoatBot.staiMemory) global.GoatBot.staiMemory = new Map();
    return global.GoatBot.staiMemory;
  }

  getSessionHistory = () => this.memoryStore().get(this.sessionKey()) || [];
  setSessionHistory(history) {
    const trimmed = this.normalizeHistory(history).slice(-this.config.maxMemoryMessages);
    this.memoryStore().set(this.sessionKey(), trimmed);
    return trimmed;
  }

  getProviderConfig = () => this.config[this.config.provider || "sonic"] || {};

  async switchProvider(provider) {
    const labels = {
      sonic: "Sonic v1 (sonic-gpt.vercel.app)",
      gemini: "Google Gemini (aistudio.google.com)",
      openrouter: "OpenRouter (openrouter.ai)",
      groq: "Groq (console.groq.com)",
      stfree: "StFree (Cloudflare AI)"
    };
    if (!provider || !PROVIDERS.includes(provider)) {
      const current = this.config.provider || "sonic";
      return { text: `Current provider: ${current} — ${labels[current]}\nModel: ${this.getProviderConfig().model || "(default)"}`, registerReply: false };
    }
    if (global.GoatBot?.config?.stai) global.GoatBot.config.stai.provider = provider;
    this.config = getAgentConfig();
    return { text: `STAI provider switched to "${provider}" (${labels[provider]}).\nModel: ${this.getProviderConfig().model || "(default)"}`, registerReply: false };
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

    if (!first && !promptFromArgs && !replyBody) return { type: "help" };
    if (["help", "-h", "--help"].includes(first)) return { type: "help" };
    if (["-clear", "--clear", "clear"].includes(first)) return { type: "clear_history" };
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
    if (!prompt) prompt = `Create a useful ${itemType}.`;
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
    return { files, prompt: rest.slice(index).join(" ").trim() || "Fix bugs and syntax errors while preserving behavior." };
  }

  async sendHelp() {
    const prefix = this.params.prefix || global.GoatBot?.config?.prefix || "!";
    return this.params.message.reply([
      "STAI - project agent",
      `${prefix}stai <prompt>`,
      `${prefix}stai -c name.js <command request>`,
      `${prefix}stai -e name.js <event request>`,
      `${prefix}stai -fc file1.js <fix request>`,
      `${prefix}stai -read path/to/file.js`,
      `${prefix}stai -sh <shell command>`,
      `${prefix}stai -clear`,
      `${prefix}stai -provider <sonic|gemini|openrouter|groq|stfree>`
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
    const provider = this.config.provider || "sonic";
    if (provider === "gemini") return callGeminiProvider(this.config.gemini, messages, options.systemPrompt || "");
    if (provider === "groq") return this.callGroq(messages, options);
    if (provider === "stfree") return this.callStFree(messages, options);
    if (provider === "openrouter") return this.callOpenRouter(messages, options);
    return this.callSonic(messages, options);
  }

  async callSonic(messages, options = {}) {
    const pc = this.getProviderConfig();
    const apiKey = (pc.apiKey || process.env.SONICGPT_API_KEY || "").trim();
    if (!apiKey) throw new Error("Sonic API key missing.");
    const url = (pc.url || process.env.SONIC_URL || "https://sonic-gpt.vercel.app/v1/chat/completions").trim();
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

  async callOpenRouter(messages, options = {}) {
    const pc = this.getProviderConfig();
    const apiKey = pc.apiKey || this.config.apiKey || process.env.OPENROUTER_API_KEY;
    if (!apiKey) throw new Error("OpenRouter API key missing.");
    const response = await axios.post("https://openrouter.ai/api/v1/chat/completions", {
      model: options.model || pc.model || "openrouter/free",
      messages,
      temperature: options.temperature ?? pc.temperature ?? 0.45,
      max_completion_tokens: options.maxTokens || pc.maxTokens || 4000,
      top_p: 1,
      stream: true,
      reasoning_effort: options.reasoningEffort || pc.reasoningEffort || "medium"
    }, {
      timeout: options.timeout || 120000,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "HTTP-Referer": pc.siteUrl || "https://github.com/sheikhtamimlover/ST-BOT", "X-Title": pc.title || "STAI" },
      responseType: "stream"
    });
    return new Promise((resolve, reject) => {
      let collected = "";
      response.data.on("data", chunk => {
        for (const line of chunk.toString().split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const data = line.replace("data: ", "").trim();
          if (data === "[DONE]") continue;
          try { const delta = JSON.parse(data).choices?.[0]?.delta?.content; if (delta) collected += delta; } catch (_) {}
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
    const stream = await groq.chat.completions.create({
      messages: messages.map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content : JSON.stringify(m.content) })),
      model: options.model || pc.model || "qwen/qwen3-32b",
      temperature: options.temperature ?? pc.temperature ?? 0.6,
      max_completion_tokens: options.maxTokens || pc.maxTokens || 1024,
      top_p: pc.topP ?? 0.95,
      stream: true
    });
    let collected = "";
    for await (const chunk of stream) collected += chunk.choices[0]?.delta?.content || "";
    if (!collected) throw new Error("Groq returned an empty response");
    return collected;
  }

  async callStFree(messages, options = {}) {
    const pc = this.getProviderConfig();
    if (!pc.accountId || !pc.apiToken) throw new Error("StFree provider: accountId and apiToken required.");
    const { data } = await axios.post(`https://api.cloudflare.com/client/v4/accounts/${pc.accountId}/ai/v1/responses`, {
      input: messages.map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content : JSON.stringify(m.content) })),
      model: options.model || pc.model || "@cf/openai/gpt-oss-120b"
    }, { headers: { "Content-Type": "application/json", authorization: `Bearer ${pc.apiToken}`, "User-Agent": "STAI-Bot/1.0" }, timeout: options.timeout || 120000 });
    const msgOut = Array.isArray(data?.output) ? data.output.find(o => o.type === "message" && o.role === "assistant") : null;
    const text = (msgOut?.content || []).find(c => c.type === "output_text" || c.type === "text")?.text || "";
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
    return `Tumi STAI — ST BOT project AI agent.\nBot: ${global.GoatBot?.botName || "ST-BOT"} (${botID}) | Prefix: ${global.GoatBot?.config?.prefix || "!"}\nSender: ${userData?.name || senderID} (${senderID}) | Thread: ${threadData?.threadName || threadID} (${threadID})`;
  }

  async projectContext(extraFiles = [], maxChars = null) {
    const ctxLimit = maxChars || this.config.maxProjectContextChars;
    const lines = [`Commands: scripts/cmds/*.js | Events: scripts/events/*.js`, `Bot account: ${JSON.stringify(await this.botAccountInfo(false))}`];
    const important = ["bot/login/loadScripts.js", "bot/handler/handlerEvents.js", "bot/handler/handlerAction.js", "utils.js", "Goat.js", ...extraFiles];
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

  async chat(prompt, priorHistory = []) {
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
    return { text: finalText, history };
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
        case "identity": return { ok: true, text: (await this.directIdentity()).text };
        case "web_search": return { ok: true, results: await this.webSearch(action.query) };
        case "fetch_url": return { ok: true, content: await this.fetchUrl(action.url) };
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

  directRead = async (relPath) => ({ text: relPath ? await this.readFile(relPath) : "Provide a project file path.", registerReply: false });
  directFind = async (query) => { const r = await this.findFiles(query, 50); return { text: r.length ? r.map((f, i) => `${i + 1}. ${f}`).join("\n") : `No files found for: ${query}`, registerReply: false }; };
  directInventory = async (kind = "all") => {
    const readDir = async (rel) => (await fs.readdir(path.join(WORKDIR, rel)).catch(() => [])).filter(n => n.endsWith(".js")).sort();
    const inv = { commands: (await readDir("scripts/cmds")).slice(0, 260), events: (await readDir("scripts/events")).slice(0, 120) };
    return { text: JSON.stringify(kind === "all" ? inv : inv[kind] || inv, null, 2), registerReply: false };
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
    const res = await axios.get(`https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`, { timeout: 30000, headers: { "User-Agent": "Mozilla/5.0 STAI/1.0" } });
    const $ = cheerio.load(res.data);
    return $(".result").slice(0, 8).map((_, el) => ({ title: $(el).find(".result__title").text().trim(), url: $(el).find(".result__a").attr("href") || "", snippet: $(el).find(".result__snippet").text().trim() })).get();
  }

  async fetchUrl(url) {
    if (!this.config.allowWebSearch) throw new Error("URL fetching is disabled in config.stai.");
    const res = await axios.get(url, { timeout: 30000, maxContentLength: 1024 * 1024 * 4, headers: { "User-Agent": "Mozilla/5.0 STAI/1.0" } });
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
      const raw = await this.callProvider([{ role: "user", content: `Create ST-BOT ${folder} named ${finalName}: ${intent.prompt}` }], { temperature: 0.25 });
      results.push(await this.writeAndLoad(folder, finalName, this.prepareGeneratedCode(raw, finalName), { actionType: "create", prompt: intent.prompt }));
    }
    return { registerReply: false, text: results.join("\n") };
  }

  async fixItems(folder, intent) {
    if (!this.config.allowFileWrite) throw new Error("File write is disabled in config.stai.");
    const results = [];
    for (const fileName of intent.files.slice(0, 8)) {
      const rawBase = fileName.replace(/\.js$/i, "");
      const original = await fs.readFile(path.join(getDirForFolder(folder), `${rawBase}.js`), "utf8");
      const raw = await this.callProvider([{ role: "user", content: `Fix ${fileName} (${intent.prompt}):\n${truncate(original, this.config.maxFileChars)}` }], { temperature: 0.2 });
      results.push(await this.writeAndLoad(folder, rawBase, this.prepareGeneratedCode(raw, firstConfigName(original, safeBaseName(fileName))), { actionType: "fix", prompt: intent.prompt }));
    }
    return { registerReply: false, text: results.join("\n") };
  }

  availableName(folder, requested) {
    const map = folder === "events" ? global.GoatBot.eventCommands : global.GoatBot.commands;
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
    try { await store.addHistory({ actionType, itemType, fileName, description: truncate(description, 900), success, code }); } catch (_) {}
  }
}

const handleCommand = (params) => new STAgent(params).handle(params);
const handleReply = (params) => new STAgent(params).handleReply(params);

module.exports = { STAgent, formatStaiError, handleCommand, handleReply };
