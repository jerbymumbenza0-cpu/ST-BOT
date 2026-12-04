const { createCanvas } = require("canvas");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const BASE_EXP_REWARD = 121;
const SPEED_BONUS_THRESHOLD_MS = 8_000;
const HINT_PENALTY_COINS = 150;
const ROUND_TIMEOUT_MS = 30_000;
const MENU_TIMEOUT_MS = 45_000;
const DEFAULT_FLAGS_PER_GAME = 10;

const LEVEL_CONFIGS = {
  facile: {
    key: "facile",
    choice: "1",
    label: "Facile",
    stars: "★☆☆",
    baseCoins: 500,
    primeCoins: 100,
    speedCoins: 150,
    filter: (f) => f.difficulty === 1
  },
  moyen: {
    key: "moyen",
    choice: "2",
    label: "Moyen",
    stars: "★★☆",
    baseCoins: 750,
    primeCoins: 250,
    speedCoins: 250,
    filter: (f) => f.difficulty === 2
  },
  aisy: {
    key: "aisy",
    choice: "3",
    label: "Aisy",
    stars: "★★★",
    baseCoins: 1100,
    primeCoins: 500,
    speedCoins: 400,
    filter: (f) => f.difficulty === 3
  }
};

const activeSessions = new Map();
const pendingMenus = new Map();
const flagBufferCache = new Map();
    function randomInt(maxExclusive) {
  if (maxExclusive <= 0) return 0;
  if (typeof crypto.randomInt === "function") {
    return crypto.randomInt(0, maxExclusive);
  }
  return Math.floor(Math.random() * maxExclusive);
}

function shuffleArray(items) {
  const array = [...items];
  for (let i = array.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function formatMoney(amount) {
  if (isNaN(amount) || amount === null || amount === undefined) return "0$";
  amount = Number(amount);
  if (!isFinite(amount)) return amount > 0 ? "∞$" : "-∞$";

  const scales = [
    { value: 1e18, suffix: "Qi" }, { value: 1e15, suffix: "Qa" },
    { value: 1e12, suffix: "T" },  { value: 1e9, suffix: "B" },
    { value: 1e6, suffix: "M" },  { value: 1e3, suffix: "K" }
  ];

  const scale = scales.find((s) => Math.abs(amount) >= s.value);
  if (scale) {
    const scaled = (amount / scale.value).toFixed(2);
    const clean = scaled.endsWith(".00") ? scaled.slice(0, -3) : scaled;
    return `${amount < 0 ? "-" : ""}${clean}${scale.suffix}$`;
  }

  return `${Math.floor(amount).toLocaleString("en-US")}$`;
}

function normalizeAnswer(text) {
  const cleaned = String(text || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, " ");

  const aliases = {
    "rdc": "republique democratique du congo",
    "dr congo": "republique democratique du congo",
    "drc": "republique democratique du congo",
    "congo kinshasa": "republique democratique du congo",
    "congo-kinshasa": "republique democratique du congo",
    "congo rdc": "republique democratique du congo",
    "congo": "republique democratique du congo",

    "usa": "etats-unis",
    "us": "etats-unis",
    "u.s.a": "etats-unis",
    "etats unis": "etats-unis",
    "etats-unis": "etats-unis",
    "amerique": "etats-unis",

    "uk": "royaume-uni",
    "u.k": "royaume-uni",
    "royaume uni": "royaume-uni",
    "royaume-uni": "royaume-uni",
    "angleterre": "royaume-uni",
    "grande bretagne": "royaume-uni",

    "ci": "cote d'ivoire",
    "cote divoire": "cote d'ivoire",
    "cote d'ivoire": "cote d'ivoire",
    "ivory coast": "cote d'ivoire",

    "coree du sud": "coree du sud",
    "coree": "coree du sud",
    "south korea": "coree du sud",

    "pays bas": "pays-bas",
    "pays-bas": "pays-bas",
    "hollande": "pays-bas",

    "eau": "emirats arabes unis",
    "uae": "emirats arabes unis",
    "emirats": "emirats arabes unis",
    "emirats arabes unis": "emirats arabes unis",

    "rsa": "afrique du sud",
    "south africa": "afrique du sud",

    "ksa": "arabie saoudite",
    "saudi arabia": "arabie saoudite",

    "nz": "nouvelle-zelande",
    "nouvelle zelande": "nouvelle-zelande",
    "new zealand": "nouvelle-zelande"
  };

  return aliases[cleaned] || cleaned;
}

function normalizeCommandWord(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isStopCommand(text) {
  const word = normalizeCommandWord(text);
  return word === "fin" || word === "stop" || word === "quitter";
}

function isHintCommand(text) {
  const word = normalizeCommandWord(text);
  return word === "indice" || word === "hint" || word === "aide";
}

function isRulesArg(arg) {
  const word = normalizeCommandWord(arg);
  return word === "regles" || word === "regle" || word === "rules" || word === "rule" || word === "info";
}

function parseLevelSelection(rawInput) {
  const word = normalizeCommandWord(rawInput);
  if (!word) return null;
  if (word === "1" || word === "facile" || word === "easy" || word === "debutant") {
    return LEVEL_CONFIGS.facile;
  }
  if (word === "2" || word === "moyen" || word === "medium" || word === "normal") {
    return LEVEL_CONFIGS.moyen;
  }
  if (word === "3" || word === "aisy" || word === "hard" || word === "difficile") {
    return LEVEL_CONFIGS.aisy;
  }
  return null;
}

function buildLevelMenuMessage(roundsCount) {
  const f = LEVEL_CONFIGS.facile;
  const m = LEVEL_CONFIGS.moyen;
  const a = LEVEL_CONFIGS.aisy;

  return (
    `🎮 **CHOISIS TON NIVEAU (${roundsCount} drapeaux)**\n` +
    `Réponds à ce message avec **1**, **2** ou **3** (ou le nom du niveau) :\n\n` +
    `**1️⃣ ${f.label}** (${f.stars})\n` +
    `▸ Base : **+${formatMoney(f.baseCoins)}** • Prime : **+${formatMoney(f.primeCoins)}** • Éclair <8s : **+${formatMoney(f.speedCoins)}**\n\n` +
    `**2️⃣ ${m.label}** (${m.stars})\n` +
    `▸ Base : **+${formatMoney(m.baseCoins)}** • Prime : **+${formatMoney(m.primeCoins)}** • Éclair <8s : **+${formatMoney(m.speedCoins)}**\n\n` +
    `**3️⃣ ${a.label}** (${a.stars})\n` +
    `▸ Base : **+${formatMoney(a.baseCoins)}** • Prime : **+${formatMoney(a.primeCoins)}** • Éclair <8s : **+${formatMoney(a.speedCoins)}**\n\n` +
    `💡 Tape \`flag regles\` pour voir toutes les règles • Tape **fin** pour annuler.`
  );
}

function buildRulesMessage(prefix = "flag") {
  const f = LEVEL_CONFIGS.facile;
  const m = LEVEL_CONFIGS.moyen;
  const a = LEVEL_CONFIGS.aisy;

  return (
    `📖 **RÈGLES DU JEU — FLAG GAME**\n` +
    `▸ **Lancer :** \`${prefix}\` ou \`${prefix} 5\` ouvre le menu des niveaux, ou lance directement \`${prefix} facile\`, \`${prefix} moyen\`, \`${prefix} aisy\`.\n` +
    `▸ **Temps :** 30 secondes maximum par drapeau.\n\n` +
    `💰 **Niveaux, bonus & primes :**\n` +
    `• **Facile** : Base **+${formatMoney(f.baseCoins)}** + Prime **+${formatMoney(f.primeCoins)}** + Éclair **+${formatMoney(f.speedCoins)}**\n` +
    `• **Moyen** : Base **+${formatMoney(m.baseCoins)}** + Prime **+${formatMoney(m.primeCoins)}** + Éclair **+${formatMoney(m.speedCoins)}**\n` +
    `• **Aisy** : Base **+${formatMoney(a.baseCoins)}** + Prime **+${formatMoney(a.primeCoins)}** + Éclair **+${formatMoney(a.speedCoins)}**\n` +
    `• **Série** (dès 3 bonnes réponses d'affilée) : jusqu'à **+500$** de bonus.\n\n` +
    `✍️ **Fautes d'orthographe & indices :**\n` +
    `• Accents, majuscules, abréviations courantes et petites fautes de frappe sont tolérés.\n` +
    `• Tape **indice** (-${formatMoney(HINT_PENALTY_COINS)}) pour obtenir continent + lettres ; tape **indice** une 2e fois pour plus de lettres.\n` +
    `• Tape **fin**, **stop** ou **quitter** pour arrêter.`
  );
}

function buildHintText(flagItem, hintLevel = 1) {
  const words = flagItem.country.split(" ");
  const masked = words
    .map((w) => {
      if (w.length <= 2) return w;
      if (hintLevel >= 2) {
        const chars = w.split("");
        return chars
          .map((ch, idx) => {
            if (idx === 0 || idx === chars.length - 1 || idx % 2 === 0) return ch;
            return "_";
          })
          .join(" ");
      }
      return w[0] + " " + Array(w.length - 1).fill("_").join(" ");
    })
    .join("   ");

  const levelLabel = hintLevel >= 2 ? "Indice avancé" : "Indice";
  return `${levelLabel} — Continent : **${flagItem.continent}** | Mot : \`${masked}\` (${flagItem.country.length} lettres)`;
}

function levenshteinDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }

  return dp[m][n];
}

function isAnswerMatch(rawGuess, rawExpected) {
  const guess = normalizeAnswer(rawGuess);
  const expected = normalizeAnswer(rawExpected);
  if (!guess || !expected) return { matched: false, typo: false };

  if (guess === expected) {
    return { matched: true, typo: false };
  }

  const maxLen = Math.max(guess.length, expected.length);
  let maxAllowedDistance = 0;
  if (maxLen >= 9) {
    maxAllowedDistance = 2;
  } else if (maxLen >= 5) {
    maxAllowedDistance = 1;
  }

  if (maxAllowedDistance === 0) {
    return { matched: false, typo: false };
  }

  if (Math.abs(guess.length - expected.length) > maxAllowedDistance) {
    return { matched: false, typo: false };
  }

  const distance = levenshteinDistance(guess, expected);
  if (distance > 0 && distance <= maxAllowedDistance) {
    return { matched: true, typo: true };
  }

  return { matched: false, typo: false };
    }
      function drawStar(ctx, cx, cy, spikes, outerRadius, innerRadius, color) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawThreeVertical(ctx, x, y, w, h, left, mid, right) {
  const sw = w / 3;
  ctx.fillStyle = left;
  ctx.fillRect(x, y, sw + 1, h);
  ctx.fillStyle = mid;
  ctx.fillRect(x + sw, y, sw + 1, h);
  ctx.fillStyle = right;
  ctx.fillRect(x + sw * 2, y, sw + 1, h);
}

function drawThreeHorizontal(ctx, x, y, w, h, top, mid, bot) {
  const sh = h / 3;
  ctx.fillStyle = top;
  ctx.fillRect(x, y, w, sh + 1);
  ctx.fillStyle = mid;
  ctx.fillRect(x, y + sh, w, sh + 1);
  ctx.fillStyle = bot;
  ctx.fillRect(x, y + sh * 2, w, sh + 1);
}

function drawNordicCross(ctx, x, y, w, h, bg, outerCross, innerCross) {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  const posX = x + w * 0.3;
  const posY = y + h * 0.38;
  const outerBar = h * 0.24;
  ctx.fillStyle = outerCross;
  ctx.fillRect(posX, y, outerBar, h);
  ctx.fillRect(x, posY, w, outerBar);

  if (innerCross) {
    const innerBar = h * 0.12;
    ctx.fillStyle = innerCross;
    ctx.fillRect(posX + (outerBar - innerBar) / 2, y, innerBar, h);
    ctx.fillRect(x, posY + (outerBar - innerBar) / 2, w, innerBar);
  }
}

const LOCAL_FLAGS = [
  // Facile (difficulty: 1)
  {
    country: "France",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#0055A4", "#FFFFFF", "#EF4135")
  },
  {
    country: "Italie",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#009246", "#FFFFFF", "#CE2B37")
  },
  {
    country: "Belgique",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#000000", "#FDDA24", "#EF3340")
  },
  {
    country: "Allemagne",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => drawThreeHorizontal(ctx, x, y, w, h, "#000000", "#DD0000", "#FFCE00")
  },
  {
    country: "Espagne",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#AA151B";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#F1BF00";
      ctx.fillRect(x, y + h * 0.25, w, h * 0.5);
    }
  },
  {
    country: "Suisse",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#D52B1E";
      ctx.fillRect(x, y, w, h);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const armW = Math.min(w, h) * 0.16;
      const armL = Math.min(w, h) * 0.52;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(cx - armL / 2, cy - armW / 2, armL, armW);
      ctx.fillRect(cx - armW / 2, cy - armL / 2, armW, armL);
    }
  },
  {
    country: "Ukraine",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#0057B7";
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = "#FFD700";
      ctx.fillRect(x, y + h / 2, w, h / 2);
    }
  },
  {
    country: "Pologne",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = "#DC143C";
      ctx.fillRect(x, y + h / 2, w, h / 2);
    }
  },
  {
    country: "Autriche",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => drawThreeHorizontal(ctx, x, y, w, h, "#ED2939", "#FFFFFF", "#ED2939")
  },
  {
    country: "Islande",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => drawNordicCross(ctx, x, y, w, h, "#02529C", "#FFFFFF", "#DC1E35")
  },
  {
    country: "Luxembourg",
    continent: "Europe",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => drawThreeHorizontal(ctx, x, y, w, h, "#ED2939", "#FFFFFF", "#00A1DE")
  },
  {
    country: "Maroc",
    continent: "Afrique",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#C1272D";
      ctx.fillRect(x, y, w, h);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) * 0.24;
      ctx.save();
      ctx.strokeStyle = "#006233";
      ctx.lineWidth = Math.max(3, Math.min(w, h) * 0.025);
      ctx.beginPath();
      const pts = [];
      for (let i = 0; i < 5; i++) {
        const angle = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
        pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
      }
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  },
  {
    country: "Algérie",
    continent: "Afrique",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#006233";
      ctx.fillRect(x, y, w / 2, h);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x + w / 2, y, w / 2, h);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) * 0.22;
      ctx.fillStyle = "#D21034";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx + r * 0.25, cy, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      drawStar(ctx, cx + r * 0.45, cy, 5, r * 0.35, r * 0.15, "#D21034");
    }
  },
  {
    country: "Tunisie",
    continent: "Afrique",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#E70013";
      ctx.fillRect(x, y, w, h);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) * 0.26;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#E70013";
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx + r * 0.2, cy, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      drawStar(ctx, cx + r * 0.3, cy, 5, r * 0.32, r * 0.13, "#E70013");
    }
  },
  {
    country: "Sénégal",
    continent: "Afrique",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      drawThreeVertical(ctx, x, y, w, h, "#00853F", "#FDEF42", "#E31B23");
      drawStar(ctx, x + w / 2, y + h / 2, 5, Math.min(w, h) * 0.16, Math.min(w, h) * 0.065, "#00853F");
    }
  },
  {
    country: "Côte d'Ivoire",
    continent: "Afrique",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#F77F00", "#FFFFFF", "#009E60")
  },
  {
    country: "Cameroun",
    continent: "Afrique",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      drawThreeVertical(ctx, x, y, w, h, "#007A5E", "#CE1126", "#FCD116");
      drawStar(ctx, x + w / 2, y + h / 2, 5, Math.min(w, h) * 0.15, Math.min(w, h) * 0.06, "#FCD116");
    }
  },
  {
    country: "République Démocratique du Congo",
    continent: "Afrique",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#007FFF";
      ctx.fillRect(x, y, w, h);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.82);
      ctx.lineTo(x + w * 0.82, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h * 0.18);
      ctx.lineTo(x + w * 0.18, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fillStyle = "#F7D618";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.86);
      ctx.lineTo(x + w * 0.86, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h * 0.14);
      ctx.lineTo(x + w * 0.14, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fillStyle = "#CE1021";
      ctx.fill();
      ctx.restore();

      drawStar(ctx, x + w * 0.18, y + h * 0.24, 5, Math.min(w, h) * 0.15, Math.min(w, h) * 0.06, "#F7D618");
    }
  },
  {
    country: "Brésil",
    continent: "Amérique du Sud",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#009B3A";
      ctx.fillRect(x, y, w, h);

      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + h * 0.14);
      ctx.lineTo(x + w * 0.88, y + h / 2);
      ctx.lineTo(x + w / 2, y + h * 0.86);
      ctx.lineTo(x + w * 0.12, y + h / 2);
      ctx.closePath();
      ctx.fillStyle = "#FFDF00";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = "#002776";
      ctx.fill();
    }
  },
  {
    country: "Argentine",
    continent: "Amérique du Sud",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      drawThreeHorizontal(ctx, x, y, w, h, "#74ACDF", "#FFFFFF", "#74ACDF");
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.12, 0, Math.PI * 2);
      ctx.fillStyle = "#F6B40E";
      ctx.fill();
    }
  },
  {
    country: "Canada",
    continent: "Amérique du Nord",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FF0000";
      ctx.fillRect(x, y, w * 0.25, h);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x + w * 0.25, y, w * 0.5, h);
      ctx.fillStyle = "#FF0000";
      ctx.fillRect(x + w * 0.75, y, w * 0.25, h);
      drawStar(ctx, x + w / 2, y + h / 2, 7, Math.min(w, h) * 0.22, Math.min(w, h) * 0.11, "#FF0000");
    }
  },
  {
    country: "Costa Rica",
    continent: "Amérique centrale",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#002B7F";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y + h * (1 / 6), w, h * (4 / 6));
      ctx.fillStyle = "#CE1126";
      ctx.fillRect(x, y + h * (2 / 6), w, h * (2 / 6));
    }
  },
  {
    country: "Japon",
    continent: "Asie",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w, h);
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = "#BC002D";
      ctx.fill();
    }
  },
  {
    country: "Chine",
    continent: "Asie",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#DE2910";
      ctx.fillRect(x, y, w, h);
      drawStar(ctx, x + w * 0.18, y + h * 0.26, 5, Math.min(w, h) * 0.14, Math.min(w, h) * 0.056, "#FFDE00");
      const smallR = Math.min(w, h) * 0.045;
      const smallIn = smallR * 0.4;
      drawStar(ctx, x + w * 0.33, y + h * 0.13, 5, smallR, smallIn, "#FFDE00");
      drawStar(ctx, x + w * 0.38, y + h * 0.22, 5, smallR, smallIn, "#FFDE00");
      drawStar(ctx, x + w * 0.38, y + h * 0.34, 5, smallR, smallIn, "#FFDE00");
      drawStar(ctx, x + w * 0.33, y + h * 0.43, 5, smallR, smallIn, "#FFDE00");
    }
  },
  {
    country: "Vietnam",
    continent: "Asie",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#DA251D";
      ctx.fillRect(x, y, w, h);
      drawStar(ctx, x + w / 2, y + h / 2, 5, Math.min(w, h) * 0.26, Math.min(w, h) * 0.1, "#FFFF00");
    }
  },
  {
    country: "Indonésie",
    continent: "Asie",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FF0000";
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y + h / 2, w, h / 2);
    }
  },
  {
    country: "Bangladesh",
    continent: "Asie",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#006A4E";
      ctx.fillRect(x, y, w, h);
      ctx.beginPath();
      ctx.arc(x + w * 0.45, y + h / 2, Math.min(w, h) * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = "#F42A41";
      ctx.fill();
    }
  },
  {
    country: "Émirats arabes unis",
    continent: "Asie",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      const barW = w * 0.25;
      const rightX = x + barW;
      const rightW = w - barW;
      const sh = h / 3;
      ctx.fillStyle = "#00732F";
      ctx.fillRect(rightX, y, rightW, sh + 1);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(rightX, y + sh, rightW, sh + 1);
      ctx.fillStyle = "#000000";
      ctx.fillRect(rightX, y + sh * 2, rightW, sh + 1);
      ctx.fillStyle = "#FF0000";
      ctx.fillRect(x, y, barW, h);
    }
  },
  {
    country: "Koweït",
    continent: "Asie",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      drawThreeHorizontal(ctx, x, y, w, h, "#007A3D", "#FFFFFF", "#CE1126");
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w * 0.28, y + h * 0.33);
      ctx.lineTo(x + w * 0.28, y + h * 0.67);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fillStyle = "#000000";
      ctx.fill();
    }
  },
  {
    country: "Australie",
    continent: "Océanie",
    difficulty: 1,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#00008B";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w * 0.45, h * 0.45);
      ctx.fillStyle = "#FF0000";
      ctx.fillRect(x + w * 0.2, y, w * 0.05, h * 0.45);
      ctx.fillRect(x, y + h * 0.2, w * 0.45, h * 0.05);
      drawStar(ctx, x + w * 0.225, y + h * 0.72, 7, Math.min(w, h) * 0.13, Math.min(w, h) * 0.06, "#FFFFFF");
      drawStar(ctx, x + w * 0.75, y + h * 0.3, 5, Math.min(w, h) * 0.08, Math.min(w, h) * 0.035, "#FFFFFF");
      drawStar(ctx, x + w * 0.75, y + h * 0.75, 5, Math.min(w, h) * 0.08, Math.min(w, h) * 0.035, "#FFFFFF");
    }
  },
                          // Moyen (difficulty: 2)
  {
    country: "Suède",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawNordicCross(ctx, x, y, w, h, "#006AA7", "#FECC00")
  },
  {
    country: "Finlande",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawNordicCross(ctx, x, y, w, h, "#FFFFFF", "#003580")
  },
  {
    country: "Norvège",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawNordicCross(ctx, x, y, w, h, "#BA0C2F", "#FFFFFF", "#00205B")
  },
  {
    country: "Danemark",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawNordicCross(ctx, x, y, w, h, "#C8102E", "#FFFFFF")
  },
  {
    country: "Pays-Bas",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeHorizontal(ctx, x, y, w, h, "#AE1C28", "#FFFFFF", "#21468B")
  },
  {
    country: "Irlande",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#169B62", "#FFFFFF", "#FF883E")
  },
  {
    country: "Portugal",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#006600";
      ctx.fillRect(x, y, w * 0.4, h);
      ctx.fillStyle = "#FF0000";
      ctx.fillRect(x + w * 0.4, y, w * 0.6, h);
      ctx.beginPath();
      ctx.arc(x + w * 0.4, y + h / 2, Math.min(w, h) * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = "#FFCC00";
      ctx.fill();
    }
  },
  {
    country: "Grèce",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      const stripeH = h / 9;
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#0D5EAF" : "#FFFFFF";
        ctx.fillRect(x, y + i * stripeH, w, stripeH + 1);
      }
      const cantonW = Math.min(w * 0.38, stripeH * 5);
      const cantonH = stripeH * 5;
      ctx.fillStyle = "#0D5EAF";
      ctx.fillRect(x, y, cantonW, cantonH);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x + cantonW * 0.4, y, cantonW * 0.2, cantonH);
      ctx.fillRect(x, y + cantonH * 0.4, cantonW, cantonH * 0.2);
    }
  },
  {
    country: "Roumanie",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#002B7F", "#FCD116", "#CE1126")
  },
  {
    country: "Russie",
    continent: "Europe / Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeHorizontal(ctx, x, y, w, h, "#FFFFFF", "#0039A6", "#D52B1E")
  },
  {
    country: "Nigeria",
    continent: "Afrique",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#008751", "#FFFFFF", "#008751")
  },
  {
    country: "Ghana",
    continent: "Afrique",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      drawThreeHorizontal(ctx, x, y, w, h, "#CE1126", "#FCD116", "#006B3F");
      drawStar(ctx, x + w / 2, y + h / 2, 5, Math.min(w, h) * 0.15, Math.min(w, h) * 0.06, "#000000");
    }
  },
  {
    country: "Mali",
    continent: "Afrique",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#14B53A", "#FCD116", "#CE1126")
  },
  {
    country: "Guinée",
    continent: "Afrique",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#CE1126", "#FCD116", "#009460")
  },
  {
    country: "Égypte",
    continent: "Afrique",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      drawThreeHorizontal(ctx, x, y, w, h, "#CE1126", "#FFFFFF", "#000000");
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = "#C09300";
      ctx.fill();
    }
  },
  {
    country: "Kenya",
    continent: "Afrique",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#000000";
      ctx.fillRect(x, y, w, h * 0.3);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y + h * 0.3, w, h * 0.05);
      ctx.fillStyle = "#BB0000";
      ctx.fillRect(x, y + h * 0.35, w, h * 0.3);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y + h * 0.65, w, h * 0.05);
      ctx.fillStyle = "#006600";
      ctx.fillRect(x, y + h * 0.7, w, h * 0.3);
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, Math.min(w, h) * 0.11, Math.min(w, h) * 0.24, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#BB0000";
      ctx.fill();
    }
  },
  {
    country: "Éthiopie",
    continent: "Afrique",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      drawThreeHorizontal(ctx, x, y, w, h, "#078930", "#FCDD09", "#DA121A");
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = "#0F47AF";
      ctx.fill();
      drawStar(ctx, x + w / 2, y + h / 2, 5, Math.min(w, h) * 0.12, Math.min(w, h) * 0.05, "#FCDD09");
    }
  },
  {
    country: "Colombie",
    continent: "Amérique du Sud",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FCD116";
      ctx.fillRect(x, y, w, h * 0.5);
      ctx.fillStyle = "#003893";
      ctx.fillRect(x, y + h * 0.5, w, h * 0.25);
      ctx.fillStyle = "#CE1126";
      ctx.fillRect(x, y + h * 0.75, w, h * 0.25);
    }
  },
  {
    country: "Pérou",
    continent: "Amérique du Sud",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeVertical(ctx, x, y, w, h, "#D91023", "#FFFFFF", "#D91023")
  },
  {
    country: "Jamaïque",
    continent: "Amérique du Nord",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#009B3A";
      ctx.fillRect(x, y, w, h);

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w / 2, y + h / 2);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fillStyle = "#000000";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w / 2, y + h / 2);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fillStyle = "#000000";
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.strokeStyle = "#FED100";
      ctx.lineWidth = Math.min(w, h) * 0.13;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x, y + h);
      ctx.stroke();
      ctx.restore();
    }
  },
  {
    country: "Mexique",
    continent: "Amérique du Nord",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      drawThreeVertical(ctx, x, y, w, h, "#006847", "#FFFFFF", "#CE1126");
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.13, 0, Math.PI * 2);
      ctx.fillStyle = "#8B4513";
      ctx.fill();
    }
  },
  {
    country: "Turquie",
    continent: "Europe / Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#E30A17";
      ctx.fillRect(x, y, w, h);
      const cx = x + w * 0.42;
      const cy = y + h / 2;
      const r = Math.min(w, h) * 0.24;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#E30A17";
      ctx.beginPath();
      ctx.arc(cx + r * 0.28, cy, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      drawStar(ctx, cx + r * 0.78, cy, 5, r * 0.34, r * 0.14, "#FFFFFF");
    }
  },
  {
    country: "Corée du Sud",
    continent: "Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w, h);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) * 0.24;

      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, 0);
      ctx.fillStyle = "#CD2E3A";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI);
      ctx.fillStyle = "#0047A0";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx - r / 2, cy, r / 2, 0, Math.PI * 2);
      ctx.fillStyle = "#CD2E3A";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx + r / 2, cy, r / 2, 0, Math.PI * 2);
      ctx.fillStyle = "#0047A0";
      ctx.fill();
    }
  },
  {
    country: "Inde",
    continent: "Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      drawThreeHorizontal(ctx, x, y, w, h, "#FF9933", "#FFFFFF", "#138808");
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.13, 0, Math.PI * 2);
      ctx.strokeStyle = "#000080";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  },
  {
    country: "Thaïlande",
    continent: "Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#A51931";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#F4F5F8";
      ctx.fillRect(x, y + h * (1 / 6), w, h * (4 / 6));
      ctx.fillStyle = "#2D2A4A";
      ctx.fillRect(x, y + h * (2 / 6), w, h * (2 / 6));
    }
  },
  {
    country: "Qatar",
    continent: "Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#8D1B3D";
      ctx.fillRect(x, y, w, h);
      const zigW = w * 0.28;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + zigW, y);
      const teeth = 9;
      const stepH = h / teeth;
      for (let i = 0; i < teeth; i++) {
        const yTop = y + i * stepH;
        const yMid = yTop + stepH / 2;
        const yBot = yTop + stepH;
        ctx.lineTo(x + zigW + w * 0.05, yMid);
        ctx.lineTo(x + zigW, yBot);
      }
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
    }
  },
  {
    country: "Bahreïn",
    continent: "Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#CE1126";
      ctx.fillRect(x, y, w, h);
      const zigW = w * 0.28;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + zigW, y);
      const teeth = 5;
      const stepH = h / teeth;
      for (let i = 0; i < teeth; i++) {
        const yTop = y + i * stepH;
        const yMid = yTop + stepH / 2;
        const yBot = yTop + stepH;
        ctx.lineTo(x + zigW + w * 0.05, yMid);
        ctx.lineTo(x + zigW, yBot);
      }
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
    }
  },
  {
    country: "Nouvelle-Zélande",
    continent: "Océanie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#00247D";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w * 0.45, h * 0.45);
      ctx.fillStyle = "#CC142B";
      ctx.fillRect(x + w * 0.2, y, w * 0.05, h * 0.45);
      ctx.fillRect(x, y + h * 0.2, w * 0.45, h * 0.05);
      drawStar(ctx, x + w * 0.74, y + h * 0.28, 5, Math.min(w, h) * 0.09, Math.min(w, h) * 0.04, "#CC142B");
      drawStar(ctx, x + w * 0.74, y + h * 0.76, 5, Math.min(w, h) * 0.09, Math.min(w, h) * 0.04, "#CC142B");
      drawStar(ctx, x + w * 0.60, y + h * 0.52, 5, Math.min(w, h) * 0.08, Math.min(w, h) * 0.035, "#CC142B");
    }
  },

  // Aisy / Difficile (difficulty: 3)
  {
    country: "Madagascar",
    continent: "Afrique",
    difficulty: 3,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w * 0.34, h);
      ctx.fillStyle = "#FC3D32";
      ctx.fillRect(x + w * 0.34, y, w * 0.66, h / 2);
      ctx.fillStyle = "#007E3A";
      ctx.fillRect(x + w * 0.34, y + h / 2, w * 0.66, h / 2);
    }
  },
  {
    country: "Tanzanie",
    continent: "Afrique",
    difficulty: 3,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#1EB53A";
      ctx.fillRect(x, y, w, h);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fillStyle = "#00A3DD";
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = "#FCD116";
      ctx.lineWidth = Math.min(w, h) * 0.22;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y);
      ctx.stroke();

      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.min(w, h) * 0.14;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      ctx.restore();
    }
  },
  {
    country: "Chili",
    continent: "Amérique du Sud",
    difficulty: 3,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = "#D52B1E";
      ctx.fillRect(x, y + h / 2, w, h / 2);
      ctx.fillStyle = "#0039A6";
      ctx.fillRect(x, y, w * 0.34, h / 2);
      drawStar(ctx, x + w * 0.17, y + h * 0.25, 5, Math.min(w, h) * 0.13, Math.min(w, h) * 0.052, "#FFFFFF");
    }
  },
  {
    country: "Fidji",
    continent: "Océanie",
    difficulty: 3,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#68BFE3";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w * 0.45, h * 0.45);
      ctx.fillStyle = "#CF142B";
      ctx.fillRect(x + w * 0.2, y, w * 0.05, h * 0.45);
      ctx.fillRect(x, y + h * 0.2, w * 0.45, h * 0.05);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x + w * 0.64, y + h * 0.34, w * 0.16, h * 0.26);
      ctx.fillStyle = "#CF142B";
      ctx.fillRect(x + w * 0.71, y + h * 0.34, w * 0.02, h * 0.26);
      ctx.fillRect(x + w * 0.64, y + h * 0.45, w * 0.16, h * 0.04);
    }
  }
];
               function drawRoundedRect(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function getCachedFlagBuffer(flagItem, roundNum, totalRounds, levelLabel) {
  const cacheKey = `${flagItem.country}:${roundNum}:${totalRounds}:${levelLabel}`;
  if (flagBufferCache.has(cacheKey)) {
    return flagBufferCache.get(cacheKey);
  }

  const width = 640;
  const height = 430;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#0F172A");
  bgGrad.addColorStop(1, "#1E293B");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  drawRoundedRect(ctx, 22, 16, width - 44, 42, 12);
  ctx.fill();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "bold 18px Sans";
  ctx.textBaseline = "middle";
  ctx.fillText(`FLAG GAME • ${levelLabel.toUpperCase()} • ${roundNum}/${totalRounds}`, 34, 37);

  const stars = "★".repeat(flagItem.difficulty) + "☆".repeat(3 - flagItem.difficulty);
  ctx.fillStyle = "#FACC15";
  ctx.font = "bold 17px Sans";
  ctx.textAlign = "right";
  ctx.fillText(stars, width - 34, 37);
  ctx.textAlign = "left";

  const flagX = 40;
  const flagY = 74;
  const flagW = width - 80;
  const flagH = height - 108;

  ctx.save();
  drawRoundedRect(ctx, flagX, flagY, flagW, flagH, 14);
  ctx.clip();
  flagItem.draw(ctx, flagX, flagY, flagW, flagH);

  const sheen = ctx.createLinearGradient(flagX, flagY, flagX + flagW, flagY + flagH);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.14)");
  sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.0)");
  sheen.addColorStop(1, "rgba(0, 0, 0, 0.16)");
  ctx.fillStyle = sheen;
  ctx.fillRect(flagX, flagY, flagW, flagH);
  ctx.restore();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, flagX, flagY, flagW, flagH, 14);
  ctx.stroke();

  const buffer = canvas.toBuffer("image/png");
  if (!buffer || buffer.length === 0) {
    throw new Error("Buffer PNG vide");
  }

  flagBufferCache.set(cacheKey, buffer);
  return buffer;
}

async function writeTempFlagFile(buffer) {
  const tempFilePath = path.join(
    os.tmpdir(),
    `flag_${Date.now()}_${crypto.randomBytes(3).toString("hex")}.png`
  );
  await fs.promises.writeFile(tempFilePath, buffer);
  return tempFilePath;
}

function safeUnlinkDelayed(filePath, delayMs = 4000) {
  if (!filePath) return;
  setTimeout(() => {
    fs.unlink(filePath, () => {});
  }, delayMs);
}

function clearSessionTimer(session) {
  if (session?.timer) {
    clearTimeout(session.timer);
    session.timer = null;
  }
}

function getSessionKey(threadID, senderID) {
  return `${threadID}:${senderID}`;
}

async function getSafeUserData(usersData, userID) {
  if (!usersData || typeof usersData.get !== "function") {
    return { money: 0, exp: 0, data: { flagStats: { streak: 0, bestStreak: 0, wins: 0 } } };
  }
  try {
    const raw = (await usersData.get(userID)) || {};
    return {
      ...raw,
      money: typeof raw.money === "number" ? raw.money : 0,
      exp: typeof raw.exp === "number" ? raw.exp : 0,
      data: {
        ...(raw.data || {}),
        flagStats: {
          streak: 0,
          bestStreak: 0,
          wins: 0,
          ...((raw.data && raw.data.flagStats) || {})
        }
      }
    };
  } catch (_) {
    return { money: 0, exp: 0, data: { flagStats: { streak: 0, bestStreak: 0, wins: 0 } } };
  }
}

async function saveSafeUserData(usersData, userID, userData) {
  if (!usersData || typeof usersData.set !== "function") return;
  try {
    await usersData.set(userID, userData);
  } catch (_) {}
}

function cleanupReplyEntry(messageID) {
  if (messageID && global.GoatBot?.onReply?.delete) {
    global.GoatBot.onReply.delete(messageID);
  }
}

function unsendSafe(api, messageID) {
  if (!messageID || typeof api?.unsendMessage !== "function") return;
  try {
    api.unsendMessage(messageID, () => {});
  } catch (_) {}
}

function clearPendingMenu(sessionKey) {
  const menu = pendingMenus.get(sessionKey);
  if (!menu) return;
  if (menu.timer) {
    clearTimeout(menu.timer);
    menu.timer = null;
  }
  cleanupReplyEntry(menu.messageID);
  pendingMenus.delete(sessionKey);
}

function destroySession(sessionKey, session) {
  if (session) {
    session.ended = true;
    session.processing = true;
    session.roundToken += 1;
    clearSessionTimer(session);
    cleanupReplyEntry(session.activeMessageID);
  }
  activeSessions.delete(sessionKey);
}

async function sendFinalSummary({ api, threadID, replyToMessageID, session, usersData, reason }) {
  const sessionKey = getSessionKey(threadID, session.author);
  destroySession(sessionKey, session);

  let balanceText = "";
  let statsText = "";
  if (usersData) {
    const userRaw = await getSafeUserData(usersData, session.author);
    const flagStats = userRaw.data.flagStats;
    balanceText = `\n▸ Solde actuel : **${formatMoney(userRaw.money)}**`;
    statsText = `\n▸ Record de série : **${flagStats.bestStreak || 0}** | Total victoires : **${flagStats.wins || 0}**`;
  }

  const header =
    reason === "stopped"
      ? "🛑 **Partie arrêtée !**"
      : `🏁 **Partie terminée (${session.totalRounds}/${session.totalRounds}) !**`;

  return api.sendMessage(
    `${header}\n` +
    `▸ Niveau : **${session.levelConfig.label}** (${session.levelConfig.stars})\n` +
    `▸ Score : **${session.correctCount}/${session.totalRounds}**\n` +
    `▸ Gains totaux : **+${formatMoney(session.totalCoins)}** & **+${session.totalExp} EXP**` +
    statsText +
    balanceText,
    threadID,
    replyToMessageID || undefined
  );
}

async function sendNextFlagRound({ api, threadID, replyToMessageID, session, usersData }) {
  if (!session || session.ended) return;

  if (session.currentRound >= session.totalRounds) {
    return sendFinalSummary({
      api,
      threadID,
      replyToMessageID,
      session,
      usersData,
      reason: "completed"
    });
  }

  const token = session.roundToken + 1;
  session.roundToken = token;
  session.processing = true;
  clearSessionTimer(session);

  let tempFilePath = null;
  try {
    const flagItem = session.selectedFlags[session.currentRound];
    const nextRoundNum = session.currentRound + 1;
    const pngBuffer = getCachedFlagBuffer(
      flagItem,
      nextRoundNum,
      session.totalRounds,
      session.levelConfig.label
    );
    tempFilePath = await writeTempFlagFile(pngBuffer);

    if (session.ended || session.roundToken !== token) {
      safeUnlinkDelayed(tempFilePath, 0);
      return;
    }

    session.currentRound = nextRoundNum;
    session.currentFlagItem = flagItem;
    session.currentFlag = flagItem.country;
    session.hintCount = 0;
    session.roundStartedAt = Date.now();

    const roundNum = session.currentRound;
    const totalRounds = session.totalRounds;
    const lvl = session.levelConfig;
    const rewardPerRound = lvl.baseCoins + lvl.primeCoins;
    const attachmentStream = fs.createReadStream(tempFilePath);

    attachmentStream.on("error", () => {
      safeUnlinkDelayed(tempFilePath, 0);
    });

    const rulesBlock =
      roundNum === 1
        ? `📜 **Rappel :** Fautes d'orthographe & accents tolérés • Tape **indice** (-${formatMoney(HINT_PENALTY_COINS)}) pour de l'aide.\n`
        : "";

    api.sendMessage(
      {
        body:
          `🌍 **DRAPEAU ${roundNum}/${totalRounds}** • *${lvl.label}*\n` +
          rulesBlock +
          `▸ Quel est ce pays ? (**30s**)\n` +
          `▸ Gain : **+${formatMoney(rewardPerRound)}** *(Base ${formatMoney(lvl.baseCoins)} + Prime ${formatMoney(lvl.primeCoins)})* • Éclair <8s : **+${formatMoney(lvl.speedCoins)}**\n` +
          `▸ Commandes : **indice** • **fin**`,
        attachment: attachmentStream
      },
      threadID,
      (error, info) => {
        safeUnlinkDelayed(tempFilePath, 4000);

        if (session.ended || session.roundToken !== token) return;

        if (error) {
          console.error(`flaggame sendMessage error: ${error.message || error}`);
          session.processing = false;
          return;
        }
        if (!info?.messageID) {
          session.processing = false;
          return;
        }

        cleanupReplyEntry(session.activeMessageID);
        session.activeMessageID = info.messageID;
        session.processing = false;

        if (global.GoatBot?.onReply && typeof global.GoatBot.onReply.set === "function") {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: module.exports.config.name,
            type: "reply",
            messageID: info.messageID,
            author: session.author,
            session
          });
        }

        clearSessionTimer(session);
        session.timer = setTimeout(async () => {
          if (
            session.ended ||
            session.processing ||
            session.roundToken !== token ||
            session.activeMessageID !== info.messageID
          ) {
            return;
          }

          session.processing = true;
          cleanupReplyEntry(info.messageID);
          unsendSafe(api, info.messageID);

          const userData = await getSafeUserData(usersData, session.author);
          userData.data.flagStats.streak = 0;
          await saveSafeUserData(usersData, session.author, userData);

          if (session.ended || session.roundToken !== token) return;

          const isLast = session.currentRound >= session.totalRounds;
          api.sendMessage(
            `⏰ **Temps écoulé (${roundNum}/${totalRounds}) !**\n` +
            `▸ Bonne réponse : **${flagItem.country}** (${flagItem.continent})` +
            (isLast ? "" : "\n▸ Drapeau suivant..."),
            threadID,
            async () => {
              if (session.ended || session.roundToken !== token) return;
              await sendNextFlagRound({
                api,
                threadID,
                replyToMessageID: null,
                session,
                usersData
              });
            }
          );
        }, ROUND_TIMEOUT_MS);
      },
      replyToMessageID || undefined
    );
  } catch (error) {
    safeUnlinkDelayed(tempFilePath, 0);
    const sessionKey = getSessionKey(threadID, session.author);
    destroySession(sessionKey, session);
    console.error(`flaggame error: ${error.message}`);
    api.sendMessage(
      `❌ Erreur lors de la génération du drapeau : ${error.message}`,
      threadID,
      replyToMessageID || undefined
    );
  }
}
  async function startGameWithLevel({ api, threadID, senderID, replyToMessageID, levelConfig, roundsCount, usersData }) {
  const sessionKey = getSessionKey(threadID, senderID);
  clearPendingMenu(sessionKey);

  const pool = LOCAL_FLAGS.filter(levelConfig.filter);
  const sourcePool = pool.length > 0 ? pool : LOCAL_FLAGS;
  const count = Math.min(roundsCount, sourcePool.length);
  const selectedFlags = shuffleArray(sourcePool).slice(0, count);

  const session = {
    author: String(senderID),
    levelConfig,
    selectedFlags,
    totalRounds: selectedFlags.length,
    currentRound: 0,
    correctCount: 0,
    totalCoins: 0,
    totalExp: 0,
    currentFlagItem: null,
    currentFlag: null,
    activeMessageID: null,
    hintCount: 0,
    processing: false,
    roundToken: 0,
    roundStartedAt: 0,
    timer: null,
    ended: false
  };

  activeSessions.set(sessionKey, session);

  return sendNextFlagRound({
    api,
    threadID,
    replyToMessageID,
    session,
    usersData
  });
}

async function openLevelMenu({ api, event, roundsCount }) {
  const sessionKey = getSessionKey(event.threadID, event.senderID);
  clearPendingMenu(sessionKey);

  return api.sendMessage(
    buildLevelMenuMessage(roundsCount),
    event.threadID,
    (error, info) => {
      if (error || !info?.messageID) return;

      const menuState = {
        author: String(event.senderID),
        threadID: String(event.threadID),
        messageID: info.messageID,
        roundsCount,
        resolved: false,
        timer: null
      };

      pendingMenus.set(sessionKey, menuState);

      if (global.GoatBot?.onReply && typeof global.GoatBot.onReply.set === "function") {
        global.GoatBot.onReply.set(info.messageID, {
          commandName: module.exports.config.name,
          type: "menu",
          messageID: info.messageID,
          author: menuState.author,
          menuState
        });
      }

      menuState.timer = setTimeout(() => {
        if (menuState.resolved) return;
        menuState.resolved = true;
        cleanupReplyEntry(info.messageID);
        pendingMenus.delete(sessionKey);
      }, MENU_TIMEOUT_MS);
    },
    event.messageID
  );
}

async function runFlagGame({ api, event, usersData, args = [] }) {
  const firstArg = args[0];
  const secondArg = args[1];

  if (isRulesArg(firstArg)) {
    return api.sendMessage(buildRulesMessage("flag"), event.threadID, event.messageID);
  }

  const sessionKey = getSessionKey(event.threadID, event.senderID);
  const existingSession = activeSessions.get(sessionKey);

  if (existingSession && !existingSession.ended) {
    return api.sendMessage(
      `⚠️ Tu as déjà une partie en cours (**${existingSession.levelConfig.label} • drapeau ${existingSession.currentRound}/${existingSession.totalRounds}**).\n` +
      `▸ Réponds au drapeau actuel ou écris **fin** pour l'arrêter.`,
      event.threadID,
      event.messageID
    );
  }

  let requestedRounds = DEFAULT_FLAGS_PER_GAME;
  for (const candidate of [firstArg, secondArg]) {
    if (candidate !== undefined) {
      const parsed = parseInt(String(candidate), 10);
      if (!isNaN(parsed) && parsed >= 1 && parsed <= 20) {
        requestedRounds = parsed;
        break;
      }
    }
  }

  const directLevel = parseLevelSelection(firstArg) || parseLevelSelection(secondArg);
  if (directLevel) {
    return startGameWithLevel({
      api,
      threadID: event.threadID,
      senderID: event.senderID,
      replyToMessageID: event.messageID,
      levelConfig: directLevel,
      roundsCount: requestedRounds,
      usersData
    });
  }

  return openLevelMenu({
    api,
    event,
    roundsCount: requestedRounds
  });
}

async function handleMenuSelection({ api, event, menuState, usersData }) {
  if (!menuState || menuState.resolved) return false;
  if (String(event.senderID) !== String(menuState.author)) return false;

  const sessionKey = getSessionKey(event.threadID, event.senderID);

  if (isStopCommand(event.body)) {
    menuState.resolved = true;
    clearPendingMenu(sessionKey);
    api.sendMessage("❌ Choix de niveau annulé.", event.threadID, event.messageID);
    return true;
  }

  const selectedLevel = parseLevelSelection(event.body);
  if (!selectedLevel) return false;

  menuState.resolved = true;
  clearPendingMenu(sessionKey);

  await startGameWithLevel({
    api,
    threadID: event.threadID,
    senderID: event.senderID,
    replyToMessageID: event.messageID,
    levelConfig: selectedLevel,
    roundsCount: menuState.roundsCount,
    usersData
  });
  return true;
}

async function processPlayerInput({ api, event, session, usersData }) {
  if (!session || session.ended || session.processing) return;

  if (isStopCommand(event.body)) {
    session.processing = true;
    session.roundToken += 1;
    clearSessionTimer(session);
    cleanupReplyEntry(session.activeMessageID);
    unsendSafe(api, session.activeMessageID);

    return sendFinalSummary({
      api,
      threadID: event.threadID,
      replyToMessageID: event.messageID,
      session,
      usersData,
      reason: "stopped"
    });
  }

  if (isHintCommand(event.body)) {
    session.hintCount = (session.hintCount || 0) + 1;
    const level = session.hintCount >= 2 ? 2 : 1;
    const penaltyText =
      session.hintCount === 1
        ? ` (-${formatMoney(HINT_PENALTY_COINS)})`
        : " (déjà décompté)";

    return api.sendMessage(
      `💡 **${level === 2 ? "Indice avancé" : "Indice"}${penaltyText} :**\n▸ ${buildHintText(session.currentFlagItem, level)}`,
      event.threadID,
      event.messageID
    );
  }

  session.processing = true;
  session.roundToken += 1;
  const nextToken = session.roundToken;
  clearSessionTimer(session);

  const currentMsgID = session.activeMessageID;
  cleanupReplyEntry(currentMsgID);
  unsendSafe(api, currentMsgID);

  const flagItem = session.currentFlagItem;
  const flag = session.currentFlag;
  const roundNum = session.currentRound;
  const totalRounds = session.totalRounds;
  const isLast = roundNum >= totalRounds;
  const elapsedMs = Date.now() - session.roundStartedAt;
  const lvl = session.levelConfig;

  const userData = await getSafeUserData(usersData, event.senderID);
  if (session.ended || session.roundToken !== nextToken) return;

  const flagStats = userData.data.flagStats;
  const match = isAnswerMatch(event.body, flag);

  if (match.matched) {
    const newStreak = (flagStats.streak || 0) + 1;
    const bestStreak = Math.max(flagStats.bestStreak || 0, newStreak);
    const streakBonus = newStreak >= 3 ? Math.min((newStreak - 2) * 100, 500) : 0;
    const isFast = elapsedMs <= SPEED_BONUS_THRESHOLD_MS;
    const speedBonus = isFast ? lvl.speedCoins : 0;
    const hintMalus = (session.hintCount || 0) > 0 ? HINT_PENALTY_COINS : 0;

    const totalCoin = Math.max(100, lvl.baseCoins + lvl.primeCoins + streakBonus + speedBonus - hintMalus);
    const totalExp = BASE_EXP_REWARD + (newStreak >= 2 ? 25 : 0) + (isFast ? 20 : 0);

    userData.money += totalCoin;
    userData.exp += totalExp;
    userData.data.flagStats = {
      streak: newStreak,
      bestStreak,
      wins: (flagStats.wins || 0) + 1
    };

    session.correctCount += 1;
    session.totalCoins += totalCoin;
    session.totalExp += totalExp;

    await saveSafeUserData(usersData, event.senderID, userData);
    if (session.ended || session.roundToken !== nextToken) return;

    const badges = [];
    if (isFast) badges.push(`⚡ Éclair (${(elapsedMs / 1000).toFixed(1)}s)`);
    if (match.typo) badges.push("✍️ Faute d'orthographe tolérée");
    if (hintMalus > 0) badges.push(`💡 Indice (-${formatMoney(hintMalus)})`);
    const badgeLine = badges.length > 0 ? `\n▸ ${badges.join(" • ")}` : "";

    api.sendMessage(
      `🎉 **Bonne réponse (${roundNum}/${totalRounds}) !**${badgeLine}\n` +
      `▸ Pays : **${flag}** (${flagItem.continent})\n` +
      `▸ Gain : **+${formatMoney(totalCoin)}** *(Base ${formatMoney(lvl.baseCoins)} + Prime ${formatMoney(lvl.primeCoins)})* & **+${totalExp} EXP**\n` +
      `▸ Série : **${newStreak}** (Record : **${bestStreak}**)`,
      event.threadID,
      async () => {
        if (session.ended || session.roundToken !== nextToken) return;
        if (isLast) {
          return sendFinalSummary({
            api,
            threadID: event.threadID,
            replyToMessageID: null,
            session,
            usersData,
            reason: "completed"
          });
        }
        return sendNextFlagRound({
          api,
          threadID: event.threadID,
          replyToMessageID: null,
          session,
          usersData
        });
      },
      event.messageID
    );
    return;
  }

  userData.data.flagStats = {
    ...flagStats,
    streak: 0
  };
  await saveSafeUserData(usersData, event.senderID, userData);
  if (session.ended || session.roundToken !== nextToken) return;

  api.sendMessage(
    `🥺 **Mauvaise réponse (${roundNum}/${totalRounds}) !**\n` +
    `▸ Bonne réponse : **${flag}** (${flagItem.continent})`,
    event.threadID,
    async () => {
      if (session.ended || session.roundToken !== nextToken) return;
      if (isLast) {
        return sendFinalSummary({
          api,
          threadID: event.threadID,
          replyToMessageID: null,
          session,
          usersData,
          reason: "completed"
        });
      }
      return sendNextFlagRound({
        api,
        threadID: event.threadID,
        replyToMessageID: null,
        session,
        usersData
      });
    },
    event.messageID
  );
}

module.exports = {
  config: {
    name: "flaggame",
    aliases: ["flag"],
    version: "7.0.0",
    author: "国︱PEDRI ぐ條",
    countDown: 5,
    role: 0,
    shortDescription: { en: "Guess country flags with difficulty menu", fr: "Devinez des drapeaux avec menu de niveaux" },
    longDescription: {
      en: "Choose Facile, Moyen, or Aisy from a menu or command args, with distinct base rewards, primes, speed bonuses, hints, and typo tolerance.",
      fr: "Choisis Facile, Moyen ou Aisy via le menu ou en argument, avec gains de base, primes, bonus éclair, indices et tolérance aux fautes."
    },
    category: "game",
    guide: {
      en: "{pn} [facile|moyen|aisy|rules] [count]",
      fr: "{pn} ou {pn} 5 — Ouvre le menu des niveaux\n{pn} facile / {pn} moyen / {pn} aisy — Lance directement un niveau\n{pn} regles — Voir les règles"
    }
  },

  onReply: async function ({ api, event, Reply, usersData }) {
    if (!Reply) return;

    if (Reply.type === "menu" && Reply.menuState) {
      if (String(event.senderID) !== String(Reply.author)) {
        return api.sendMessage(
          "𝐓𝐡𝐢𝐬 𝐢𝐬 𝐧𝐨𝐭 𝐲𝐨𝐮𝐫 𝐦𝐞𝐧𝐮 𝐛𝐚𝐛𝐲 >🐸",
          event.threadID,
          event.messageID
        );
      }
      await handleMenuSelection({ api, event, menuState: Reply.menuState, usersData });
      return;
    }

    const { author, session } = Reply;
    if (!author || !session || session.ended) return;

    if (String(event.senderID) !== String(author)) {
      return api.sendMessage(
        "𝐓𝐡𝐢𝐬 𝐢𝐬 𝐧𝐨𝐭 𝐲𝐨𝐮𝐫 𝐟𝐥𝐚𝐠 𝐛𝐚𝐛𝐲 >🐸",
        event.threadID,
        event.messageID
      );
    }

    if (Reply.messageID !== session.activeMessageID || session.processing) return;

    return processPlayerInput({ api, event, session, usersData });
  },

  onChat: async function ({ api, event, usersData }) {
    if (!event?.body) return;
    const sessionKey = getSessionKey(event.threadID, event.senderID);

    const menuState = pendingMenus.get(sessionKey);
    if (menuState && !menuState.resolved) {
      const handled = await handleMenuSelection({ api, event, menuState, usersData });
      if (handled) return;
    }

    const session = activeSessions.get(sessionKey);
    if (!session || session.ended || session.processing) return;

    if (isStopCommand(event.body)) {
      return processPlayerInput({ api, event, session, usersData });
    }
  },

  onStart: async function (ctx) {
    return runFlagGame(ctx);
  },

  ST: async function (ctx) {
    return runFlagGame(ctx);
  }
};
                           
