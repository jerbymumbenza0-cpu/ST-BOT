const axios = require("axios");
const fs = require("fs");
const path = require("path");

function getWolframKey() {
  if (global.config?.math?.WOLFRAM) {
    return global.config.math.WOLFRAM;
  }

  try {
    const localConfigPath = path.join(process.cwd(), "config.json");
    if (fs.existsSync(localConfigPath)) {
      const parsed = JSON.parse(fs.readFileSync(localConfigPath, "utf8"));
      if (parsed.math?.WOLFRAM) return parsed.math.WOLFRAM;
    }
  } catch (e) {
    console.error("MATH CONFIG READ ERROR:", e.message);
  }

  return "T8J8YV-H265UQ762K";
}

async function solveMathExpression({ message, args }) {
  const expr = args.join(" ").trim();
  if (!expr) {
    return await message.reply(
      "⚠️ Entre une expression. Exemple : `math 2x + 5 = 15` ou `math sqrt(144)`"
    );
  }

  const appId = getWolframKey();
  if (!appId) {
    return await message.reply("❌ Clé `WOLFRAM` manquante dans `math` (`config.json`).");
  }

  try {
    const res = await axios.get("https://api.wolframalpha.com/v1/result", {
      params: {
        i: expr,
        appid: appId
      },
      timeout: 10000
    });

    const answer = typeof res.data === "string" ? res.data : JSON.stringify(res.data);
    return await message.reply({
      body: `🧮 **Calcul :** \`${expr}\`\n✅ **Résultat :** ${answer}`
    });
  } catch (e) {
    const status = e.response?.status;
    const apiMsg = typeof e.response?.data === "string" ? e.response.data : e.message;
    console.error("MATH ERROR:", status || e.code, apiMsg);
    return await message.reply(
      `❌ Erreur math (${status || e.code || "ERR"}) : ${apiMsg || "Expression non résolue"}`
    );
  }
}

module.exports = {
  config: {
    name: "calculatrice",
    aliases: ["math", "calc", "calculatrice"],
    version: "1.1",
    author: "Assistant",
    countDown: 5,
    role: 0,
    shortDescription: "Résoudre un calcul ou une équation",
    longDescription: "Calcule une expression via la clé WOLFRAM dans config.json",
    category: "utility",
    guide: "{pn} <expression mathématique>"
  },

  onStart: async function ({ message, args }) {
    return solveMathExpression({ message, args });
  },

  onChat: async function ({ event, message }) {
    const body = typeof event?.body === "string" ? event.body.trim() : "";
    if (!body) return;

    const prefixes = [];
    if (typeof event?.prefix === "string" && event.prefix) prefixes.push(event.prefix);
    if (typeof global.config?.prefix === "string" && global.config.prefix) {
      prefixes.push(global.config.prefix);
    }
    prefixes.push(""); // Permet aussi l'appel direct sans préfixe si besoin

    const aliasList = ["math", "calc", "calculatrice"];

    for (const p of [...new Set(prefixes)]) {
      const lower = body.toLowerCase();
      for (const alias of aliasList) {
        const trigger = `${p}${alias}`.toLowerCase();
        if (lower === trigger || lower.startsWith(`${trigger} `)) {
          const rest = body.slice(trigger.length).trim();
          const args = rest ? rest.split(/\s+/) : [];
          return solveMathExpression({ message, args });
        }
      }
    }
  }
};
        
