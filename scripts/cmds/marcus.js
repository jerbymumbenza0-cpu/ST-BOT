"use strict";

const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { exec } = require("child_process");

const SONIC_URL = "https://sonic-gpt.vercel.app/v1/chat/completions";
const SONIC_MODEL = "sonicgpt-1";
const API_KEY = process.env.SONICGPT_API_KEY || "hg-sonic-CAEG2K7uQn3sxvnso03mHY6uIrsbxjU3RIRLpklX1KM";

const ROOT_DIR = process.cwd();
const CMDS_DIR = path.join(ROOT_DIR, "scripts", "cmds");
const EVENTS_DIR = path.join(ROOT_DIR, "scripts", "events");

const sessions = new Map();
function getSystemPrompt() {
  return [
    "Tu es Marcus, un assistant développeur expert pour un bot Messenger GoatBot V2.",
    "Réponds de façon claire, concise et directe en français.",
    "Quand on te demande de créer ou corriger du code GoatBot (.js), fournis uniquement du code propre et prêt à l'emploi dans un bloc ```javascript ... ```."
  ].join(" ");
}

function extractCodeBlock(text) {
  const match = text.match(/```(?:javascript|js)?\s*([\s\S]*?)```/i);
  return match ? match[1].trim() : text.trim();
}

function resolveSafePath(inputPath) {
  const fullPath = path.resolve(ROOT_DIR, inputPath);
  if (!fullPath.startsWith(ROOT_DIR)) {
    throw new Error("Accès refusé : chemin en dehors du projet.");
  }
  return fullPath;
}

function truncate(str, max = 3500) {
  if (!str) return "";
  return str.length > max ? str.slice(0, max) + "\n... [tronqué]" : str;
}
async function callSonicGPT(messages) {
  const res = await axios.post(
    SONIC_URL,
    {
      model: SONIC_MODEL,
      messages,
      temperature: 0.4
    },
    {
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      timeout: 60000
    }
  );

  const reply = res.data?.choices?.[0]?.message?.content;
  if (!reply) {
    throw new Error("Réponse vide reçue depuis SonicGPT.");
  }
  return reply;
}

function runShell(cmd) {
  return new Promise((resolve) => {
    exec(cmd, { cwd: ROOT_DIR, timeout: 20000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      const output = [stdout, stderr, err ? err.message : ""].filter(Boolean).join("\n").trim();
      resolve(output || "(aucune sortie)");
    });
  });
}
module.exports = {
  config: {
    name: "marcus",
    aliases: ["mrc", "sgpt"],
    version: "1.0.0",
    author: "Toi",
    countDown: 3,
    role: 2,
    description: {
      fr: "Marcus — agent IA propulsé par SonicGPT (chat, lecture, création/fix de cmds, shell)."
    },
    category: "ai",
    guide: {
      fr: "{pn} <question>\n"
        + "{pn} -read <chemin/fichier>\n"
        + "{pn} -c <nom.js> <description> (créer une cmd)\n"
        + "{pn} -e <nom.js> <description> (créer un event)\n"
        + "{pn} -fc <nom.js> <problème> (corriger une cmd)\n"
        + "{pn} -fe <nom.js> <problème> (corriger un event)\n"
        + "{pn} -sh <commande shell>\n"
        + "{pn} -clear (réinitialiser la mémoire)\n"
        + "Réponds à un message de Marcus pour continuer la conversation."
    }
  },

  onStart: async function ({ message, event, args }) {
    const senderID = event.senderID;
    const raw = args.join(" ").trim();

    if (!raw) {
      return message.reply("Usage : /marcus <prompt> | -read | -c | -e | -fc | -fe | -sh | -clear");
    }

    try {
      if (raw === "-clear") {
        sessions.delete(senderID);
        return message.reply("Mémoire de Marcus réinitialisée.");
      }

      if (raw.startsWith("-sh ")) {
        const shellCmd = raw.slice(4).trim();
        if (!shellCmd) return message.reply("Indique une commande shell.");
        const out = await runShell(shellCmd);
        return message.reply(`$ ${shellCmd}\n\n${truncate(out)}`);
      }

      if (raw.startsWith("-read ")) {
        const relPath = raw.slice(6).trim();
        const target = resolveSafePath(relPath);
        if (!fs.existsSync(target)) return message.reply(`Fichier introuvable : ${relPath}`);
        const content = fs.readFileSync(target, "utf8");
        return message.reply(`Contenu de ${relPath} :\n\n${truncate(content)}`);
      }

      if (raw.startsWith("-c ") || raw.startsWith("-e ")) {
        const isEvent = raw.startsWith("-e ");
        const parts = raw.slice(3).trim().split(/\s+/);
        const fileName = parts.shift();
        const prompt = parts.join(" ");

        if (!fileName || !fileName.endsWith(".js") || !prompt) {
          return message.reply(`Usage : /marcus ${isEvent ? "-e" : "-c"} nom.js <description>`);
        }

        const dir = isEvent ? EVENTS_DIR : CMDS_DIR;
        const filePath = path.join(dir, path.basename(fileName));

        const aiCode = await callSonicGPT([
          { role: "system", content: getSystemPrompt() },
          {
            role: "user",
            content: `Crée un fichier ${isEvent ? "event" : "commande"} GoatBot V2 complet nommé "${fileName}". Consigne : ${prompt}`
          }
        ]);

        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(filePath, extractCodeBlock(aiCode), "utf8");
        return message.reply(`Fichier créé avec succès : ${path.relative(ROOT_DIR, filePath)}`);
      }

      if (raw.startsWith("-fc ") || raw.startsWith("-fe ")) {
        const isEvent = raw.startsWith("-fe ");
        const parts = raw.slice(4).trim().split(/\s+/);
        const fileName = parts.shift();
        const issue = parts.join(" ");

        if (!fileName || !fileName.endsWith(".js") || !issue) {
          return message.reply(`Usage : /marcus ${isEvent ? "-fe" : "-fc"} nom.js <problème à corriger>`);
        }

        const dir = isEvent ? EVENTS_DIR : CMDS_DIR;
        const filePath = path.join(dir, path.basename(fileName));
        if (!fs.existsSync(filePath)) {
          return message.reply(`Fichier introuvable : ${path.relative(ROOT_DIR, filePath)}`);
        }

        const currentCode = fs.readFileSync(filePath, "utf8");
        const aiCode = await callSonicGPT([
          { role: "system", content: getSystemPrompt() },
          {
            role: "user",
            content: `Corrige ce fichier GoatBot V2 (${fileName}). Problème : ${issue}\n\nCode actuel :\n\`\`\`javascript\n${currentCode}\n\`\`\``
          }
        ]);

        fs.writeFileSync(filePath, extractCodeBlock(aiCode), "utf8");
        return message.reply(`Fichier corrigé : ${path.relative(ROOT_DIR, filePath)}`);
      }

      const history = sessions.get(senderID) || [{ role: "system", content: getSystemPrompt() }];
      history.push({ role: "user", content: raw });

      const trimmed = [history[0], ...history.slice(-12)];
      const answer = await callSonicGPT(trimmed);
      trimmed.push({ role: "assistant", content: answer });
      sessions.set(senderID, trimmed);

      return message.reply(truncate(answer), (err, info) => {
        if (!err && info?.messageID) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: "marcus",
            author: senderID,
            messageID: info.messageID
          });
        }
      });
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(`[Marcus Erreur] ${apiErr}`);
    }
  },
  onReply: async function ({ message, event, Reply }) {
    if (!Reply || Reply.commandName !== "marcus") return;
    if (event.senderID !== Reply.author && !global.utils?.isAdmin?.(event.senderID)) return;

    const text = (event.body || "").trim();
    if (!text) return;

    try {
      const history = sessions.get(event.senderID) || [{ role: "system", content: getSystemPrompt() }];
      history.push({ role: "user", content: text });

      const trimmed = [history[0], ...history.slice(-12)];
      const answer = await callSonicGPT(trimmed);
      trimmed.push({ role: "assistant", content: answer });
      sessions.set(event.senderID, trimmed);

      return message.reply(truncate(answer), (err, info) => {
        if (!err && info?.messageID) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: "marcus",
            author: event.senderID,
            messageID: info.messageID
          });
        }
      });
    } catch (err) {
      const apiErr = err.response?.data?.error?.message || err.message;
      return message.reply(`[Marcus Erreur] ${apiErr}`);
    }
  }
};
