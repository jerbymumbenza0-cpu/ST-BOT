"use strict";

const path = require("path");

// Adapte ce chemin selon l'endroit où tu as mis stagent.js
// Exemple si stagent.js est à la racine du bot : path.join(process.cwd(), "stagent.js")
// Exemple si stagent.js est dans le même dossier scripts/cmds/ : path.join(__dirname, "stagent.js")
const STAGENT_PATH = path.join(process.cwd(), "stagent.js");

function ensureStagent() {
  if (!global.GoatBot) global.GoatBot = {};
  if (!global.GoatBot.stagent) {
    global.GoatBot.stagent = require(STAGENT_PATH);
  }
  return global.GoatBot.stagent;
}

module.exports = {
  config: {
    name: "stai",
    aliases: ["tamimai", "codex", "stagent"],
    version: "2.1.0",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 2,
    description: {
      en: "STAI — full project AI agent. Shell, files, web, GIF, auto-install, full bot API, multi-provider."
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
        + "{pn} -provider gemini|openrouter|groq|stfree\n"
        + "{pn} -clear\n"
        + "Reply to any STAI message to continue same chat."
    }
  },

  onLoad: function() {
    try {
      ensureStagent();
    } catch (err) {
      console.error("[STAI] Erreur lors du chargement de stagent.js :", err.message);
    }
  },

  onStart: async function(params) {
    const stagent = ensureStagent();
    return stagent.handleCommand(params);
  },

  onReply: async function(params) {
    const { Reply, event } = params;
    if (!Reply || Reply.commandName !== "stai") return;
    if (Reply.author && event.senderID !== Reply.author && !global.utils?.isAdmin?.(event.senderID)) return;

    const stagent = ensureStagent();
    return stagent.handleReply(params);
  }
};
  
