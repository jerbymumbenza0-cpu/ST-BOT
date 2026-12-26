"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

// ============================================================================
// COLLE TA CLE GITHUB ICI (ou utilise process.env.GITHUB_TOKEN)
// ============================================================================
const CMD_GITHUB_TOKEN = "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"; // Ex: "github_pat_..." ou "ghp_..."

const MAX_PUBLIC_LINES = 400;
const PENDING_TTL_MS = 15 * 60 * 1000;

const repoState = new Map();
const pendingChanges = new Map();
const userSettings = new Map();
const inflightLocks = new Set();
const STYLIZED_MAP = {
  a: "ᥲ", b: "ᑲ", c: "ᥴ", d: "ძ", e: "ᥱ", f: "𝖿", g: "ց", h: "һ",
  i: "і", j: "ј", k: "κ", l: "ᥣ", m: "m", n: "ᥒ", o: "᥆", p: "⍴",
  q: "𝗊", r: "r", s: "s", t: "𝗍", u: "ᥙ", v: "᥎", w: "w", x: "x",
  y: "ᥡ", z: "z",
  A: "A", B: "B", C: "C", D: "D", E: "E", F: "F", G: "G", H: "H",
  I: "І", J: "J", K: "K", L: "L", M: "M", N: "N", O: "O", P: "P",
  Q: "Q", R: "R", S: "S", T: "T", U: "U", V: "V", W: "W", X: "X",
  Y: "Y", Z: "Z"
};

function stylize(text = "", enabled = true) {
  if (!enabled) return String(text);
  return Array.from(String(text))
    .map((ch) => (Object.prototype.hasOwnProperty.call(STYLIZED_MAP, ch) ? STYLIZED_MAP[ch] : ch))
    .join("");
}

function makeKey(event = {}) {
  const threadID = event.threadID ?? event.thread_id ?? "default";
  const senderID = event.senderID ?? event.userID ?? event.author ?? "anon";
  return `${threadID}:${senderID}`;
}

function getSettings(key) {
  const saved = userSettings.get(key) || {};
  return {
    pdfMask: saved.pdfMask !== undefined ? Boolean(saved.pdfMask) : true,
    maxPublicLines: Number(saved.maxPublicLines) > 0 ? Number(saved.maxPublicLines) : MAX_PUBLIC_LINES,
    stylized: saved.stylized !== undefined ? Boolean(saved.stylized) : true,
    autoInstall: saved.autoInstall !== undefined ? Boolean(saved.autoInstall) : true,
    viewerUrl: String(saved.viewerUrl || process.env.CODE_VIEWER_URL || "").replace(/\/+$/, "")
  };
}
function resolveToken(agent) {
  const token = String(process.env.GITHUB_TOKEN || CMD_GITHUB_TOKEN || "").trim();
  if (token && agent && typeof agent.setGitHubToken === "function") {
    try {
      agent.setGitHubToken(token);
    } catch (_) {}
  }
  return token;
}

function navLine(repo, branch = "main", filePath = "") {
  const cleanRepo = String(repo || "").trim();
  const cleanBranch = String(branch || "main").trim();
  const cleanPath = String(filePath || "").replace(/^\/+/, "").trim();
  if (!cleanRepo) return "";
  return cleanPath
    ? `➡️ ${cleanRepo} (${cleanBranch}) → ${cleanPath}`
    : `📂 ${cleanRepo} (${cleanBranch})`;
}

function scrub(text = "") {
  return String(text)
    .replace(/github_pat_[A-Za-z0-9_]+/g, "[REDACTED]")
    .replace(/gh[pousr]_[A-Za-z0-9]+/g, "[REDACTED]")
    .replace(/(mongodb(?:\+srv)?:\/\/[^:\s]+:)[^@\s]+(@)/gi, "$1[REDACTED]$2");
}
function toPdfAscii(text = "") {
  return scrub(text)
    .replace(/→/g, "->")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ");
}

function escapePdfLiteral(text = "") {
  return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapPdfLines(text = "", maxCols = 95) {
  const out = [];
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const clean = toPdfAscii(rawLine);
    if (!clean.length) {
      out.push("");
      continue;
    }
    for (let i = 0; i < clean.length; i += maxCols) out.push(clean.slice(i, i + maxCols));
  }
  return out;
}

function buildViewerUrl(repo, branch, filePath, settings) {
  if (!settings || !settings.viewerUrl) return "";
  const params = new URLSearchParams({ repo, ref: branch, path: filePath });
  return `${settings.viewerUrl}/view?${params.toString()}`;
}

function buildTextPdfBuffer(title, body, options = {}) {
  const linesPerPage = Number(options.linesPerPage) || 55;
  const maxCols = Number(options.maxCols) || 95;
  const viewerUrl = String(options.viewerUrl || "").trim();

  const allLines = [toPdfAscii(title || "STAgent Export"), "", ...wrapPdfLines(body || "", maxCols)];
  const pages = [];
  for (let i = 0; i < allLines.length; i += linesPerPage) pages.push(allLines.slice(i, i + linesPerPage));
  if (!pages.length) pages.push([""]);

  const fontObjId = 3;
  const objects = new Map();
  const pageEntries = [];
  let nextObjId = 4;

  for (let idx = 0; idx < pages.length; idx++) {
    const pageObjId = nextObjId++;
    const contentObjId = nextObjId++;
    const linkObjId = viewerUrl ? nextObjId++ : null;

    const ops = ["BT", "/F1 10 Tf", "40 752 Td", "13 TL"];
    if (viewerUrl) ops.push("(Ouvrir la vue code ->) Tj", "T*", "");
    for (const line of pages[idx]) ops.push(`(${escapePdfLiteral(toPdfAscii(line))}) Tj`, "T*");
    ops.push(`(--- Page ${idx + 1}/${pages.length} ---) Tj`, "ET");
    const stream = ops.join("\n");

    if (linkObjId) {
      objects.set(
        linkObjId,
        `${linkObjId} 0 obj << /Type /Annot /Subtype /Link /Rect [40 746 230 766] /Border [0 0 0] /A << /S /URI /URI (${escapePdfLiteral(viewerUrl)}) >> >> endobj`
      );
    }
    const annotsPart = linkObjId ? ` /Annots [${linkObjId} 0 R]` : "";
    objects.set(
      pageObjId,
      `${pageObjId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontObjId} 0 R >> >>${annotsPart} /Contents ${contentObjId} 0 R >> endobj`
    );
    objects.set(
      contentObjId,
      `${contentObjId} 0 obj << /Length ${Buffer.byteLength(stream, "utf8")} >> stream\n${stream}\nendstream endobj`
    );
    pageEntries.push({ pageObjId });
  }

  const kidsRefs = pageEntries.map((p) => `${p.pageObjId} 0 R`).join(" ");
  objects.set(1, "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj");
  objects.set(2, `2 0 obj << /Type /Pages /Kids [${kidsRefs}] /Count ${pageEntries.length} >> endobj`);
  objects.set(fontObjId, "3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj");

  const maxObjId = nextObjId - 1;
  let pdf = "%PDF-1.4\n";
  const offsets = new Array(maxObjId + 1).fill(0);

  for (let id = 1; id <= maxObjId; id++) {
    offsets[id] = Buffer.byteLength(pdf, "utf8");
    pdf += objects.get(id) + "\n";
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${maxObjId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxObjId; id++) pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer << /Size ${maxObjId + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, "utf8");
}
async function safeSendMessage(api, payload, threadID, messageID) {
  if (!api || typeof api.sendMessage !== "function") return null;
  try {
    return await api.sendMessage(payload, threadID, messageID);
  } catch (_) {
    if (messageID) {
      try {
        return await api.sendMessage(payload, threadID);
      } catch (_) {}
    }
    if (payload && typeof payload === "object" && payload.body) {
      return api.sendMessage(payload.body, threadID).catch(() => null);
    }
    return null;
  }
}

async function sendCodeAsPdf({ api, event, title, code, caption, viewerUrl }) {
  const tmpFile = path.join(os.tmpdir(), `stagent-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.pdf`);
  fs.writeFileSync(tmpFile, buildTextPdfBuffer(title, code, { viewerUrl }));
  try {
    try {
      await api.sendMessage(
        { body: caption, attachment: fs.createReadStream(tmpFile) },
        event.threadID,
        event.messageID
      );
      return;
    } catch (_) {}

    const pdftotext = process.env.PDFTOTEXT_BIN || "pdftotext";
    await execFileAsync(pdftotext, [tmpFile, "-"]).catch(() => {});
    const fallbackBody = viewerUrl ? `${caption}\n${viewerUrl}` : caption;
    await safeSendMessage(api, fallbackBody, event.threadID, event.messageID);
  } finally {
    fs.unlink(tmpFile, () => {});
  }
}
function getValidPending(key) {
  const draft = pendingChanges.get(key);
  if (!draft) return null;
  if (Date.now() - draft.createdAt > PENDING_TTL_MS) {
    pendingChanges.delete(key);
    return null;
  }
  return draft;
}

function isRetryableGitHubError(err) {
  const status = Number(err?.status || err?.statusCode || 0);
  if ([409, 422, 429, 500, 502, 503, 504].includes(status)) return true;
  return /409|422|conflict|sha|timeout|econnreset|etimedout|rate limit/i.test(String(err?.message || ""));
}

async function upsertWithRetry({ agent, token, draft, maxAttempts = 3 }) {
  let sha = draft.sha ?? null;
  let lastErr = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const latest = await agent.readGitHubFile(draft.repo, draft.filePath, draft.branch, { token }).catch(() => null);
      if (latest && Object.prototype.hasOwnProperty.call(latest, "sha")) {
        sha = latest.sha || null;
      }

      return await agent.upsertGitHubFile({
        token,
        repo: draft.repo,
        branch: draft.branch,
        path: draft.filePath,
        content: draft.content,
        sha,
        message: draft.commitMessage
      });
    } catch (err) {
      lastErr = err;
      if (!isRetryableGitHubError(err) || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, 350 * attempt));
    }
  }

  throw lastErr || new Error("Echec de l'ecriture GitHub.");
}

async function runPostCommitHook({ agent, draft, settings, api, event }) {
  if (!settings.autoInstall || !agent) return "";
  const isCmdFile = /(?:^|\/)(?:cmds?|commands?)\/[^/]+\.js$/i.test(draft.filePath);
  if (!isCmdFile) return "";

  try {
    if (typeof agent.installCommand === "function") {
      await agent.installCommand({
        repo: draft.repo,
        branch: draft.branch,
        path: draft.filePath,
        content: draft.content
      });
      return "Cmd installee nickel.";
    }
    if (typeof agent.reloadCommand === "function") {
      await agent.reloadCommand({ path: draft.filePath });
      return "Cmd rechargee nickel.";
    }
  } catch (err) {
    await safeSendMessage(
      api,
      stylize(`Commit ok, hook cmd a verifier : ${scrub(err?.message || "erreur")}`, settings.stylized),
      event.threadID,
      event.messageID
    );
  }
  return "";
}

async function applyPendingChange({ api, event, agent, token, key, settings }) {
  if (inflightLocks.has(key)) return true;
  const draft = getValidPending(key);
  if (!draft) return false;

  inflightLocks.add(key);
  try {
    const res = await upsertWithRetry({ agent, token, draft });
    pendingChanges.delete(key);

    const commitId = res?.commit?.sha?.slice(0, 7) || "ok";
    const hookStatus = await runPostCommitHook({ agent, draft, settings, api, event });
    const lines = [
      navLine(draft.repo, draft.branch, draft.filePath),
      stylize(`Enregistre sur GitHub (${commitId}) !`, settings.stylized)
    ];
    if (hookStatus) lines.push(stylize(hookStatus, settings.stylized));

    await safeSendMessage(api, lines.join("\n"), event.threadID, event.messageID);
    return true;
  } catch (err) {
    const msg = scrub(err?.message || "erreur inconnue");
    await safeSendMessage(
      api,
      [
        navLine(draft.repo, draft.branch, draft.filePath),
        stylize(`Petit souci (brouillon garde) : ${msg}`, settings.stylized),
        stylize("Reagis avec 👍 ou dis « oui » pour retenter.", settings.stylized)
      ].join("\n"),
      event.threadID,
      event.messageID
    );
    return true;
  } finally {
    inflightLocks.delete(key);
  }
}
function extractReaction(event = {}) {
  return String(
    event.reaction ||
      event.emoji ||
      event.reactionEmoji ||
      (event.data && (event.data.reaction || event.data.emoji)) ||
      ""
  ).trim();
}

function isReactionEvent(event = {}) {
  const type = String(event.type || event.logMessageType || "").toLowerCase();
  return type.includes("reaction") || Boolean(extractReaction(event));
}

async function handleReactionOrReply({ api, event, agent }) {
  const key = makeKey(event);
  const draft = getValidPending(key);
  if (!draft) return false;

  const token = resolveToken(agent);
  const settings = getSettings(key);
  const reaction = extractReaction(event);
  const body = String(event.body || "").trim().toLowerCase();

  const isConfirm =
    ["👍", "❤️", "✅", "👌", "🔥"].includes(reaction) ||
    /^(oui|valide|enregistre|applique|confirme|ok|go)$/i.test(body);

  const isCancel =
    ["👎", "❌", "🗑️"].includes(reaction) ||
    /^(non|annule|cancel|stop)$/i.test(body);

  if (isConfirm) {
    if (!token) {
      await safeSendMessage(
        api,
        stylize("Ajoute ta cle dans CMD_GITHUB_TOKEN ou GITHUB_TOKEN.", settings.stylized),
        event.threadID,
        event.messageID
      );
      return true;
    }
    await applyPendingChange({ api, event, agent, token, key, settings });
    return true;
  }

  if (isCancel) {
    pendingChanges.delete(key);
    await safeSendMessage(api, stylize("C'est annule, tranquil.", settings.stylized), event.threadID, event.messageID);
    return true;
  }

  return false;
}

async function handleEvent({ api, event, agent }) {
  if (!event) return false;
  if (isReactionEvent(event)) {
    return handleReactionOrReply({ api, event, agent });
  }

  const key = makeKey(event);
  const settings = getSettings(key);
  const state = repoState.get(key);
  const logType = String(event.logMessageType || event.type || "").toLowerCase();

  if (state && state.active && /log:thread-name|thread_name/i.test(logType)) {
    const newName = String(event.logMessageData?.name || event.name || "").trim();
    if (newName) {
      await safeSendMessage(
        api,
        [navLine(state.active.repo, state.active.branch), stylize(`Salon renomme : ${newName}`, settings.stylized)].join("\n"),
        event.threadID
      );
      return true;
    }
  }
  return false;
}
async function handleCommand({ api, event, args = [], agent }) {
  const key = makeKey(event);
  const settings = getSettings(key);

  if (await handleEvent({ api, event, agent })) return;

  const token = resolveToken(agent);
  if (!token) {
    return safeSendMessage(
      api,
      stylize("Ajoute ta nouvelle cle dans CMD_GITHUB_TOKEN ou dans GITHUB_TOKEN.", settings.stylized),
      event.threadID,
      event.messageID
    );
  }

  const state = repoState.get(key) || { list: [], active: null };
  const raw = (Array.isArray(args) ? args.join(" ") : String(args || event.body || "")).trim();
  const lower = raw.toLowerCase();

  if (/^reglages?$/i.test(lower)) {
    return safeSendMessage(
      api,
      `pdfMask: ${settings.pdfMask} | maxPublicLines: ${settings.maxPublicLines} | stylized: ${settings.stylized} | autoInstall: ${settings.autoInstall} | viewerUrl: ${settings.viewerUrl || "none"}`,
      event.threadID,
      event.messageID
    );
  }
  const limitMatch = lower.match(/^reglage\s+limite\s+(\d+)$/i);
  if (limitMatch) {
    const val = Math.max(50, Number(limitMatch[1]));
    userSettings.set(key, { ...settings, maxPublicLines: val });
    return safeSendMessage(api, stylize(`Limite public : ${val} lignes.`, settings.stylized), event.threadID, event.messageID);
  }
  const pdfMatch = lower.match(/^reglage\s+pdf\s+(on|off)$/i);
  if (pdfMatch) {
    userSettings.set(key, { ...settings, pdfMask: pdfMatch[1] === "on" });
    return safeSendMessage(api, stylize(`Masquage PDF : ${pdfMatch[1]}.`, settings.stylized), event.threadID, event.messageID);
  }
  const styleMatch = lower.match(/^reglage\s+style\s+(on|off)$/i);
  if (styleMatch) {
    userSettings.set(key, { ...settings, stylized: styleMatch[1] === "on" });
    return safeSendMessage(api, stylize(`Clavier stylise : ${styleMatch[1]}.`, settings.stylized), event.threadID, event.messageID);
  }
  const installMatch = lower.match(/^reglage\s+install\s+(on|off)$/i);
  if (installMatch) {
    userSettings.set(key, { ...settings, autoInstall: installMatch[1] === "on" });
    return safeSendMessage(api, stylize(`Auto-install cmd : ${installMatch[1]}.`, settings.stylized), event.threadID, event.messageID);
  }
  const viewerMatch = raw.match(/^reglage\s+viewer\s+(https?:\/\/\S+)$/i);
  if (viewerMatch) {
    userSettings.set(key, { ...settings, viewerUrl: viewerMatch[1].replace(/\/+$/, "") });
    return safeSendMessage(api, stylize("URL /view mise a jour.", settings.stylized), event.threadID, event.messageID);
  }

  if (/^(montre|liste|affiche|voir)\s+(mes\s+)?(d[ée]p[ôo]ts?|repos?)/i.test(lower)) {
    const repos = await agent.listAllGitHubRepos({ token });
    state.list = (repos || []).map((r) => ({
      repo: r.full_name,
      branch: r.default_branch || "main",
      private: Boolean(r.private)
    }));
    repoState.set(key, state);
    if (!state.list.length) {
      return safeSendMessage(api, stylize("Aucun depot trouve.", settings.stylized), event.threadID, event.messageID);
    }
    const out = state.list.map((r, i) => `${i + 1}. ${r.private ? "🔒" : "🌐"} ${r.repo} (${r.branch})`);
    return safeSendMessage(api, [stylize("Depots :", settings.stylized), ...out].join("\n"), event.threadID, event.messageID);
  }

  const num = lower.match(/^(?:repo|d[ée]p[ôo]t|ouvre|choisis)?\s*(\d+)$/i);
  if (num && state.list.length) {
    const chosen = state.list[Number(num[1]) - 1];
    if (!chosen) {
      return safeSendMessage(api, stylize("Numero invalide.", settings.stylized), event.threadID, event.messageID);
    }
    state.active = { repo: chosen.repo, branch: chosen.branch };
    repoState.set(key, state);
    const tree = await agent.browseGitHubTree(chosen.repo, { ref: chosen.branch, token });
    const entries = (tree?.entries || tree || []).slice(0, 40).map((e) => `- ${e.path || e}`);
    return safeSendMessage(api, [navLine(chosen.repo, chosen.branch), ...entries].join("\n"), event.threadID, event.messageID);
  }

  const modMatch = raw.match(/^(?:modifie|ecris|cree|remplace)\s+([^\s]+)\s+([\s\S]+)$/i);
  if (modMatch) {
    if (!state.active || !state.active.repo) {
      return safeSendMessage(api, stylize("Choisis d abord un depot.", settings.stylized), event.threadID, event.messageID);
    }
    const filePath = modMatch[1].replace(/^\/+/, "");
    const nextContent = scrub(modMatch[2].replace(/^```[a-z]*\s*|\s*```$/g, ""));
    const { repo, branch } = state.active;
    const current = await agent.readGitHubFile(repo, filePath, branch, { token }).catch(() => null);

    pendingChanges.set(key, {
      repo,
      branch,
      filePath,
      content: nextContent,
      sha: current ? current.sha || null : null,
      commitMessage: `feat(cmd): ${current ? "update" : "create"} ${filePath}`,
      createdAt: Date.now()
    });

    const header = navLine(repo, branch, filePath);
    const caption = [
      header,
      stylize(current ? "Modif prete (SHA ok)." : "Creation prete.", settings.stylized),
      stylize("Reagis avec 👍 ou dis « oui » pour enregistrer, ❌ pour annuler.", settings.stylized)
    ].join("\n");

    return sendCodeAsPdf({
      api,
      event,
      title: `APERCU -> ${repo} (${branch}) -> ${filePath}`,
      code: nextContent,
      caption,
      viewerUrl: buildViewerUrl(repo, branch, filePath, settings)
    });
  }

  const fileMatch = raw.match(/^(?:vas?\s+sur|ouvre|lis|affiche)\s+([^\s]+\.[a-z0-9_-]+)$/i);
  if (fileMatch) {
    if (!state.active || !state.active.repo) {
      return safeSendMessage(api, stylize("Choisis d abord un depot.", settings.stylized), event.threadID, event.messageID);
    }
    const filePath = fileMatch[1].replace(/^\/+/, "");
    const { repo, branch } = state.active;
    const file = await agent.readGitHubFile(repo, filePath, branch, { token });
    const safeContent = scrub(file?.content || "");
    const totalLines = safeContent ? safeContent.split(/\r?\n/).length : 0;
    const wantsDisplay = /\b(affiche|montre\s+le\s+code|en\s+clair|public)\b/i.test(lower);
    const header = navLine(repo, branch, filePath);

    if (wantsDisplay && totalLines <= settings.maxPublicLines) {
      return safeSendMessage(api, [header, "```", safeContent, "```"].join("\n"), event.threadID, event.messageID);
    }

    const reason =
      wantsDisplay && totalLines > settings.maxPublicLines
        ? `Refus en clair (${totalLines} > ${settings.maxPublicLines} lignes) -> PDF texte.`
        : "Code masque en PDF texte.";

    return sendCodeAsPdf({
      api,
      event,
      title: `${repo} (${branch}) -> ${filePath} (${totalLines} lignes)`,
      code: safeContent,
      caption: `${header}\n${stylize(reason, settings.stylized)}`,
      viewerUrl: buildViewerUrl(repo, branch, filePath, settings)
    });
  }

  return safeSendMessage(
    api,
    stylize("Commandes : montre mes depots, numero, vas sur fichier, modifie fichier <code/texte>, reglages.", settings.stylized),
    event.threadID,
    event.messageID
  );
}

module.exports = {
  handleCommand,
  handleEvent,
  handleReactionOrReply,
  sendCodeAsPdf,
  buildTextPdfBuffer
};
