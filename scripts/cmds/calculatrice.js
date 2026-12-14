const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas } = require("canvas");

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

function fitText(ctx, text, maxWidth, startSize, minSize = 18) {
  let size = startSize;
  ctx.font = `bold ${size}px Sans-serif`;
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size -= 2;
    ctx.font = `bold ${size}px Sans-serif`;
  }
  return size;
}

function truncateToWidth(ctx, text, maxWidth) {
  let out = String(text);
  while (ctx.measureText(out).width > maxWidth && out.length > 1) {
    out = out.slice(0, -1);
  }
  return out !== text ? out.trimEnd() + "..." : out;
}

async function generateMathCanvas(expr, answer, userID = "default") {
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  const imgPath = path.join(cacheDir, `calc_${userID}_${Date.now()}.png`);

  const width = 900;
  const height = 400;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  // 1. Fond dégradé sombre
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#090d16");
  bg.addColorStop(0.5, "#111a2e");
  bg.addColorStop(1, "#070b14");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Grille discrète
  ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // 3. Bordure néon et coins
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(14, 14, 24, 7);
  ctx.fillRect(14, 14, 7, 24);
  ctx.fillRect(width - 38, height - 21, 24, 7);
  ctx.fillRect(width - 21, height - 38, 7, 24);

  // 4. Badge supérieur
  ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
  ctx.fillRect(50, 44, 290, 34);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(50, 44, 290, 34);

  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 16px Sans-serif";
  ctx.fillText("🧮 WOLFRAM CALCULATOR", 68, 67);

  // 5. Zone expression
  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 16px Sans-serif";
  ctx.fillText("EXPRESSION :", 50, 115);

  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fillRect(50, 128, 800, 68);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(50, 128, 800, 68);

  const exprFontSize = fitText(ctx, expr, 750, 30, 18);
  ctx.font = `bold ${exprFontSize}px Sans-serif`;
  ctx.fillStyle = "#f8fafc";
  const displayExpr = truncateToWidth(ctx, expr, 750);
  ctx.fillText(displayExpr, 72, 172);

  // 6. Zone résultat
  ctx.fillStyle = "#10b981";
  ctx.font = "bold 16px Sans-serif";
  ctx.fillText("RÉSULTAT :", 50, 235);

  ctx.fillStyle = "rgba(16, 185, 129, 0.08)";
  ctx.fillRect(50, 248, 800, 96);
  ctx.strokeStyle = "rgba(16, 185, 129, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(50, 248, 800, 96);

  const ansFontSize = fitText(ctx, answer, 750, 38, 20);
  ctx.font = `bold ${ansFontSize}px Sans-serif`;
  ctx.fillStyle = "#34d399";
  const displayAns = truncateToWidth(ctx, answer, 750);
  ctx.fillText(displayAns, 72, 308);

  const buffer = canvas.toBuffer("image/png");
  await fs.writeFile(imgPath, buffer);
  return imgPath;
}

const recentExecutions = new Map();

function shouldSkipDuplicate(event, expr) {
  const msgID = event?.messageID || event?.messageId;
  const key = msgID
    ? `msg:${msgID}`
    : `fallback:${event?.threadID || ""}:${event?.senderID || ""}:${expr}`;

  const now = Date.now();
  for (const [k, ts] of recentExecutions.entries()) {
    if (now - ts > 4000) {
      recentExecutions.delete(k);
    }
  }

  if (recentExecutions.has(key)) {
    return true;
  }

  recentExecutions.set(key, now);
  return false;
}

async function solveMathExpression({ event, message, args }) {
  const expr = args.join(" ").trim();
  if (shouldSkipDuplicate(event, expr)) {
    return;
  }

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

    const answer = typeof res.data === "string" ? res.data.trim() : JSON.stringify(res.data);
    const imgPath = await generateMathCanvas(expr, answer, event?.senderID || "user");

    return await message.reply(
      {
        body: `🧮 **Calcul :** \`${expr}\`\n✅ **Résultat :** ${answer}`,
        attachment: fs.createReadStream(imgPath)
      },
      () => {
        fs.remove(imgPath).catch(() => {});
      }
    );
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
    version: "1.3",
    author: "Assistant",
    countDown: 5,
    role: 0,
    shortDescription: "Résoudre un calcul ou une équation",
    longDescription: "Calcule une expression via la clé WOLFRAM dans config.json avec carte Canvas",
    category: "utility",
    guide: "{pn} <expression mathématique>"
  },

  onStart: async function ({ event, message, args }) {
    return solveMathExpression({ event, message, args });
  },

  onChat: async function ({ event, message }) {
    const body = typeof event?.body === "string" ? event.body.trim() : "";
    if (!body) return;

    // Évite le double déclenchement quand la commande est déjà prise par le routeur principal
    if (event?.isCommand || event?.commandName) return;

    const prefixes = [];
    if (typeof event?.prefix === "string" && event.prefix) prefixes.push(event.prefix);
    if (typeof global.config?.prefix === "string" && global.config.prefix) {
      prefixes.push(global.config.prefix);
    }
    prefixes.push("");

    const aliasList = ["math", "calc", "calculatrice"];

    for (const p of [...new Set(prefixes)]) {
      const lower = body.toLowerCase();
      for (const alias of aliasList) {
        const trigger = `${p}${alias}`.toLowerCase();
        if (lower === trigger || lower.startsWith(`${trigger} `)) {
          const rest = body.slice(trigger.length).trim();
          const args = rest ? rest.split(/\s+/) : [];
          return solveMathExpression({ event, message, args });
        }
      }
    }
  }
};
