const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const REPO_URL = "https://github.com/sheikhtamimlover/ST-BOT";

function readPackageInfo() {
  const candidates = [
    path.join(process.cwd(), "package.json"),
    path.join(__dirname, "..", "..", "package.json")
  ];

  for (const pkgPath of candidates) {
    try {
      if (fs.existsSync(pkgPath)) {
        return JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      }
    } catch (_) {}
  }
  return {};
}

function getGitInfo() {
  const info = {
    branch: "n/a",
    commit: "n/a",
    dirty: false
  };

  try {
    info.branch = execSync("git rev-parse --abbrev-ref HEAD", {
      stdio: ["ignore", "pipe", "ignore"]
    })
      .toString()
      .trim();
  } catch (_) {}

  try {
    info.commit = execSync("git rev-parse --short HEAD", {
      stdio: ["ignore", "pipe", "ignore"]
    })
      .toString()
      .trim();
  } catch (_) {}

  try {
    const status = execSync("git status --porcelain", {
      stdio: ["ignore", "pipe", "ignore"]
    })
      .toString()
      .trim();
    info.dirty = status.length > 0;
  } catch (_) {}

  return info;
}

function formatUptime(seconds) {
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const parts = [];
  if (d) parts.push(`${d}j`);
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  parts.push(`${rem}s`);
  return parts.join(" ");
}

module.exports = {
  config: {
    name: "fork",
    aliases: ["repo", "source", "git"],
    version: "1.2",
    author: "Pedri",
    countDown: 3,
    role: 0,
    shortDescription: {
      fr: "Infos sur le fork et le dépôt du bot."
    },
    longDescription: {
      fr: "Affiche les informations du fork ST-BOT, de la branche Git, de la version et de l'état du bot."
    },
    category: "utility",
    guide: {
      fr: "• fork → Affiche les infos du fork et du dépôt."
    }
  },

  onChat: async function ({ api, event, message }) {
    if (!event.body) return;

    const prefix = global.utils?.getPrefix?.(event.threadID) || global.GoatBot?.config?.prefix || "";
    const rawBody = event.body.trim();

    // Si le message commence déjà par le préfixe, GoatBot appellera onStart tout seul
    if (prefix && rawBody.startsWith(prefix)) return;

    const trigger = rawBody.toLowerCase().split(/\s+/)[0];
    const aliasesLower = (this.config.aliases || []).map(a => a.toLowerCase());

    if (trigger === this.config.name.toLowerCase() || aliasesLower.includes(trigger)) {
      // Anti-doublon sur le même messageID
      global.forkProcessedMessages ??= new Set();
      if (event.messageID && global.forkProcessedMessages.has(event.messageID)) return;
      if (event.messageID) {
        global.forkProcessedMessages.add(event.messageID);
        setTimeout(() => global.forkProcessedMessages.delete(event.messageID), 15000);
      }

      return this.onStart({ api, event, message });
    }
  },

  onStart: async function ({ api, event, message }) {
    const threadID = event.threadID;
    const senderID = String(event.senderID);

    // Anti-doublon si onStart est déclenché deux fois pour le même event
    global.forkRunningKeys ??= new Set();
    const lockKey = `${threadID}:${event.messageID || senderID}`;
    if (global.forkRunningKeys.has(lockKey)) return;
    global.forkRunningKeys.add(lockKey);

    try {
      const pkg = readPackageInfo();
      const git = getGitInfo();
      const memMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);

      const text =
        "🍴 **Infos Fork / Dépôt**\n" +
        "━━━━━━━━━━━━━━\n" +
        `• **Projet :** ${pkg.name || "ST-BOT"} (v${pkg.version || "n/a"})\n` +
        `• **Auteur :** ${this.config.author}\n` +
        `• **Branche :** \`${git.branch}\`\n` +
        `• **Commit :** \`${git.commit}\`${git.dirty ? " *(modifié)*" : ""}\n` +
        `• **Dépôt :** ${REPO_URL}\n` +
        `• **Node.js :** ${process.version}\n` +
        `• **Uptime :** ${formatUptime(process.uptime())}\n` +
        `• **RAM (RSS) :** ${memMb} MB`;

      if (message?.reply) {
        return await message.reply(text);
      }
      return await api.sendMessage(text, threadID, event.messageID);
    } finally {
      setTimeout(() => global.forkRunningKeys.delete(lockKey), 3000);
    }
  }
};
      
