const { createCanvas } = require("canvas");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const BASE_COIN_REWARD = 500;
const BASE_EXP_REWARD = 121;
const SPEED_BONUS_COINS = 200;
const SPEED_BONUS_THRESHOLD_MS = 8_000;
const HINT_PENALTY_COINS = 150;
const ROUND_TIMEOUT_MS = 30_000;
const TOTAL_FLAGS_PER_GAME = 10;

const activeSessions = new Map();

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
    // République Démocratique du Congo
    "rdc": "republique democratique du congo",
    "dr congo": "republique democratique du congo",
    "drc": "republique democratique du congo",
    "congo kinshasa": "republique democratique du congo",
    "congo-kinshasa": "republique democratique du congo",
    "congo rdc": "republique democratique du congo",
    "congo": "republique democratique du congo",

    // États-Unis
    "usa": "etats-unis",
    "us": "etats-unis",
    "u.s.a": "etats-unis",
    "etats unis": "etats-unis",
    "etats-unis": "etats-unis",
    "amerique": "etats-unis",

    // Royaume-Uni
    "uk": "royaume-uni",
    "u.k": "royaume-uni",
    "royaume uni": "royaume-uni",
    "royaume-uni": "royaume-uni",
    "angleterre": "royaume-uni",
    "grande bretagne": "royaume-uni",

    // Côte d'Ivoire
    "ci": "cote d'ivoire",
    "cote divoire": "cote d'ivoire",
    "cote d'ivoire": "cote d'ivoire",
    "ivory coast": "cote d'ivoire",

    // Corée du Sud
    "coree du sud": "coree du sud",
    "coree": "coree du sud",
    "south korea": "coree du sud",

    // Pays-Bas
    "pays bas": "pays-bas",
    "pays-bas": "pays-bas",
    "hollande": "pays-bas",

    // Émirats arabes unis
    "eau": "emirats arabes unis",
    "uae": "emirats arabes unis",
    "emirats": "emirats arabes unis",
    "emirats arabes unis": "emirats arabes unis",

    // Afrique du Sud
    "rsa": "afrique du sud",
    "south africa": "afrique du sud",

    // Arabie saoudite
    "ksa": "arabie saoudite",
    "saudi arabia": "arabie saoudite"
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

function buildHintText(flagItem) {
  const words = flagItem.country.split(" ");
  const masked = words
    .map((w) => {
      if (w.length <= 2) return w;
      return w[0] + " " + Array(w.length - 1).fill("_").join(" ");
    })
    .join("   ");
  return `Continent : **${flagItem.continent}** | Mot : \`${masked}\` (${flagItem.country.length} caractères)`;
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
  // 1-10 : Europe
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

  // 11-16 : Plus d'Europe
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
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = "#DC143C";
      ctx.fillRect(x, y + h / 2, w, h / 2);
    }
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
    country: "Russie",
    continent: "Europe / Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeHorizontal(ctx, x, y, w, h, "#FFFFFF", "#0039A6", "#D52B1E")
  },
  {
    country: "Autriche",
    continent: "Europe",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => drawThreeHorizontal(ctx, x, y, w, h, "#ED2939", "#FFFFFF", "#ED2939")
  },

  // 17-28 : Afrique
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
    difficulty: 2,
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

  // 29-34 : Amériques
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

  // 35-40 : Amérique du Nord & Asie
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
    country: "Chine",
    continent: "Asie",
    difficulty: 2,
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
    country: "Vietnam",
    continent: "Asie",
    difficulty: 2,
    draw: (ctx, x, y, w, h) => {
      ctx.fillStyle = "#DA251D";
      ctx.fillRect(x, y, w, h);
      drawStar(ctx, x + w / 2, y + h / 2, 5, Math.min(w, h) * 0.26, Math.min(w, h) * 0.1, "#FFFF00");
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

async function saveCanvasToTemp(canvas) {
  const tempFilePath = path.join(
    os.tmpdir(),
    `flag_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.png`
  );
  const buffer = canvas.toBuffer("image/png");
  if (!buffer || buffer.length === 0) {
    throw new Error("Buffer PNG vide");
  }
  await fs.promises.writeFile(tempFilePath, buffer);
  return tempFilePath;
}

async function renderLocalFlagCanvas(flagItem, roundNum, totalRounds) {
  const width = 680;
  const height = 460;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#0F172A");
  bgGrad.addColorStop(1, "#1E293B");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  drawRoundedRect(ctx, 24, 18, width - 48, 44, 12);
  ctx.fill();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "bold 20px Sans";
  ctx.textBaseline = "middle";
  ctx.fillText(`FLAG GAME  •  MANCHE ${roundNum}/${totalRounds}`, 42, 40);

  const stars = "★".repeat(flagItem.difficulty) + "☆".repeat(3 - flagItem.difficulty);
  ctx.fillStyle = "#FACC15";
  ctx.font = "bold 18px Sans";
  ctx.textAlign = "right";
  ctx.fillText(`Difficulté : ${stars}`, width - 42, 40);
  ctx.textAlign = "left";

  const flagX = 44;
  const flagY = 82;
  const flagW = width - 88;
  const flagH = height - 118;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, flagX, flagY, flagW, flagH, 14);
  ctx.fillStyle = "#000000";
  ctx.fill();
  ctx.restore();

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

  return saveCanvasToTemp(canvas);
}

function safeUnlink(filePath) {
  if (!filePath) return;
  fs.unlink(filePath, () => {});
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

async function sendFinalSummary({ api, threadID, replyToMessageID, session, usersData, reason }) {
  clearSessionTimer(session);
  session.ended = true;
  activeSessions.delete(getSessionKey(threadID, session.author));

  if (session.activeMessageID && global.GoatBot?.onReply?.delete) {
    global.GoatBot.onReply.delete(session.activeMessageID);
  }

  let balanceText = "";
  let statsText = "";
  if (usersData) {
    const userRaw = (await usersData.get(session.author)) || { money: 0, exp: 0, data: {} };
    const flagStats = userRaw.data?.flagStats || { streak: 0, bestStreak: 0, wins: 0 };
    balanceText = `\n▸ Solde actuel : **${formatMoney(userRaw.money || 0)}**`;
    statsText = `\n▸ Record de série : **${flagStats.bestStreak || 0}** | Total victoires : **${flagStats.wins || 0}**`;
  }

  const header =
    reason === "stopped"
      ? "🛑 **Partie arrêtée !**"
      : `🏁 **Partie terminée (${session.totalRounds}/${session.totalRounds}) !**`;

  return api.sendMessage(
    `${header}\n` +
    `▸ Score : **${session.correctCount}/${session.totalRounds}**\n` +
    `▸ Gains totaux : **+${formatMoney(session.totalCoins)}** & **+${session.totalExp} EXP**` +
    statsText +
    balanceText,
    threadID,
    replyToMessageID || undefined
  );
}

async function sendNextFlagRound({ api, threadID, replyToMessageID, session, usersData }) {
  if (session.ended) return;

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

  let tempFilePath = null;
  try {
    const flagItem = session.selectedFlags[session.currentRound];
    const nextRoundNum = session.currentRound + 1;
    tempFilePath = await renderLocalFlagCanvas(flagItem, nextRoundNum, session.totalRounds);

    if (session.ended) {
      safeUnlink(tempFilePath);
      return;
    }

    session.currentRound = nextRoundNum;
    session.currentFlagItem = flagItem;
    session.currentFlag = flagItem.country;
    session.hintUsed = false;
    session.roundStartedAt = Date.now();

    const roundNum = session.currentRound;
    const totalRounds = session.totalRounds;
    const difficultyBonus = (flagItem.difficulty - 1) * 100;
    const potentialCoins = BASE_COIN_REWARD + difficultyBonus;
    const attachmentStream = fs.createReadStream(tempFilePath);

    attachmentStream.on("error", (streamErr) => {
      console.error(`flaggame stream error: ${streamErr.message}`);
      safeUnlink(tempFilePath);
    });

    api.sendMessage(
      {
        body:
          `🌍 **DRAPEAU ${roundNum}/${totalRounds}**\n` +
          `▸ Quel est ce pays ? (**30s**)\n` +
          `▸ Gain : **+${formatMoney(potentialCoins)}** (Bonus éclair <8s : **+${formatMoney(SPEED_BONUS_COINS)}**)\n` +
          `▸ Commandes : **indice** (-${formatMoney(HINT_PENALTY_COINS)}) • **fin** (arrêter)`,
        attachment: attachmentStream
      },
      threadID,
      (error, info) => {
        safeUnlink(tempFilePath);
        if (error) {
          console.error(`flaggame sendMessage error: ${error.message || error}`);
          return;
        }
        if (!info?.messageID || session.ended) return;

        session.activeMessageID = info.messageID;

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
          if (session.ended || session.activeMessageID !== info.messageID) return;

          if (global.GoatBot?.onReply?.has?.(info.messageID)) {
            global.GoatBot.onReply.delete(info.messageID);
          }

          try {
            if (typeof api.unsendMessage === "function") {
              api.unsendMessage(info.messageID, () => {});
            }
          } catch (_) {}

          if (usersData) {
            const userRaw = (await usersData.get(session.author)) || { money: 0, exp: 0, data: {} };
            const userData = {
              ...userRaw,
              money: typeof userRaw.money === "number" ? userRaw.money : 0,
              exp: typeof userRaw.exp === "number" ? userRaw.exp : 0,
              data: { ...(userRaw.data || {}) }
            };
            const flagStats = { ...(userData.data.flagStats || { streak: 0, bestStreak: 0, wins: 0 }) };
            userData.data.flagStats = { ...flagStats, streak: 0 };
            await usersData.set(session.author, userData);
          }

          const isLast = session.currentRound >= session.totalRounds;
          api.sendMessage(
            `⏰ **Temps écoulé (${roundNum}/${totalRounds}) !**\n` +
            `▸ Bonne réponse : **${flagItem.country}** (${flagItem.continent})` +
            (isLast ? "" : "\n▸ Drapeau suivant..."),
            threadID,
            async () => {
              if (session.ended) return;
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
    safeUnlink(tempFilePath);
    activeSessions.delete(getSessionKey(threadID, session.author));
    console.error(`flaggame error: ${error.message}`);
    api.sendMessage(
      `❌ Erreur lors de la génération du drapeau : ${error.message}`,
      threadID,
      replyToMessageID || undefined
    );
  }
}

async function runFlagGame({ api, event, usersData }) {
  const sessionKey = getSessionKey(event.threadID, event.senderID);
  const existingSession = activeSessions.get(sessionKey);

  if (existingSession && !existingSession.ended) {
    return api.sendMessage(
      `⚠️ Tu as déjà une partie en cours (**drapeau ${existingSession.currentRound}/${existingSession.totalRounds}**).\n` +
      `▸ Réponds au drapeau actuel ou écris **fin** pour l'arrêter.`,
      event.threadID,
      event.messageID
    );
  }

  const count = Math.min(TOTAL_FLAGS_PER_GAME, LOCAL_FLAGS.length);
  const selectedFlags = shuffleArray(LOCAL_FLAGS).slice(0, count);

  const session = {
    author: String(event.senderID),
    selectedFlags,
    totalRounds: selectedFlags.length,
    currentRound: 0,
    correctCount: 0,
    totalCoins: 0,
    totalExp: 0,
    currentFlagItem: null,
    currentFlag: null,
    activeMessageID: null,
    hintUsed: false,
    roundStartedAt: 0,
    timer: null,
    ended: false
  };

  activeSessions.set(sessionKey, session);

  return sendNextFlagRound({
    api,
    threadID: event.threadID,
    replyToMessageID: event.messageID,
    session,
    usersData
  });
          }
            async function processPlayerInput({ api, event, session, usersData }) {
  if (!session || session.ended) return;

  if (isStopCommand(event.body)) {
    clearSessionTimer(session);
    if (session.activeMessageID && global.GoatBot?.onReply?.has?.(session.activeMessageID)) {
      global.GoatBot.onReply.delete(session.activeMessageID);
    }
    try {
      if (session.activeMessageID && typeof api.unsendMessage === "function") {
        await api.unsendMessage(session.activeMessageID);
      }
    } catch (_) {}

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
    if (session.hintUsed) {
      return api.sendMessage(
        `💡 Indice déjà utilisé : ${buildHintText(session.currentFlagItem)}`,
        event.threadID,
        event.messageID
      );
    }
    session.hintUsed = true;
    return api.sendMessage(
      `💡 **Indice (-${formatMoney(HINT_PENALTY_COINS)}) :**\n▸ ${buildHintText(session.currentFlagItem)}`,
      event.threadID,
      event.messageID
    );
  }

  clearSessionTimer(session);
  const currentMsgID = session.activeMessageID;
  if (currentMsgID && global.GoatBot?.onReply?.has?.(currentMsgID)) {
    global.GoatBot.onReply.delete(currentMsgID);
  }

  try {
    if (currentMsgID && typeof api.unsendMessage === "function") {
      await api.unsendMessage(currentMsgID);
    }
  } catch (_) {}

  const flagItem = session.currentFlagItem;
  const flag = session.currentFlag;
  const roundNum = session.currentRound;
  const totalRounds = session.totalRounds;
  const isLast = roundNum >= totalRounds;
  const elapsedMs = Date.now() - session.roundStartedAt;

  const userRaw = (await usersData.get(event.senderID)) || { money: 0, exp: 0, data: {} };
  const userData = {
    ...userRaw,
    money: typeof userRaw.money === "number" ? userRaw.money : 0,
    exp: typeof userRaw.exp === "number" ? userRaw.exp : 0,
    data: { ...(userRaw.data || {}) }
  };

  const flagStats = { ...(userData.data.flagStats || { streak: 0, bestStreak: 0, wins: 0 }) };
  const match = isAnswerMatch(event.body, flag);

  if (match.matched) {
    const newStreak = (flagStats.streak || 0) + 1;
    const bestStreak = Math.max(flagStats.bestStreak || 0, newStreak);
    const streakBonus = newStreak >= 3 ? Math.min((newStreak - 2) * 100, 500) : 0;
    const difficultyBonus = ((flagItem?.difficulty || 1) - 1) * 100;
    const isFast = elapsedMs <= SPEED_BONUS_THRESHOLD_MS;
    const speedBonus = isFast ? SPEED_BONUS_COINS : 0;
    const hintMalus = session.hintUsed ? HINT_PENALTY_COINS : 0;

    const totalCoin = Math.max(100, BASE_COIN_REWARD + difficultyBonus + streakBonus + speedBonus - hintMalus);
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

    await usersData.set(event.senderID, userData);

    const badges = [];
    if (isFast) badges.push(`⚡ Éclair (${(elapsedMs / 1000).toFixed(1)}s)`);
    if (match.typo) badges.push("✍️ Orthographe tolérée");
    const badgeLine = badges.length > 0 ? `\n▸ ${badges.join(" • ")}` : "";

    api.sendMessage(
      `🎉 **Bonne réponse (${roundNum}/${totalRounds}) !**${badgeLine}\n` +
      `▸ Pays : **${flag}** (${flagItem.continent})\n` +
      `▸ Gain : **+${formatMoney(totalCoin)}** & **+${totalExp} EXP**\n` +
      `▸ Série : **${newStreak}** (Record : **${bestStreak}**)`,
      event.threadID,
      async () => {
        if (session.ended) return;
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
  await usersData.set(event.senderID, userData);

  api.sendMessage(
    `🥺 **Mauvaise réponse (${roundNum}/${totalRounds}) !**\n` +
    `▸ Bonne réponse : **${flag}** (${flagItem.continent})`,
    event.threadID,
    async () => {
      if (session.ended) return;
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
    version: "6.1.0",
    author: "MahMUD",
    countDown: 10,
    role: 0,
    shortDescription: { en: "Guess 10 random country flags", fr: "Devinez 10 drapeaux aléatoires" },
    longDescription: {
      en: "Guess 10 random country flags out of 40 (30s per flag) with hints, speed bonuses, and streaks.",
      fr: "Devinez 10 drapeaux aléatoires parmi 40 pays (30s par drapeau) avec indices, bonus éclair et séries."
    },
    category: "game",
    guide: {
      en: "{pn}",
      fr: "{pn} — Lance 10 drapeaux aléatoires sur 40 (tapez 'indice' pour de l'aide ou 'fin' pour arrêter)"
    }
  },

  onReply: async function ({ api, event, Reply, usersData }) {
    const { author, session } = Reply || {};
    if (!author || !session || session.ended) return;

    if (String(event.senderID) !== String(author)) {
      return api.sendMessage(
        "𝐓𝐡𝐢𝐬 𝐢𝐬 𝐧𝐨𝐭 𝐲𝐨𝐮𝐫 𝐟𝐥𝐚𝐠 𝐛𝐚𝐛𝐲 >🐸",
        event.threadID,
        event.messageID
      );
    }

    if (Reply.messageID !== session.activeMessageID) return;

    return processPlayerInput({ api, event, session, usersData });
  },

  onChat: async function ({ api, event, usersData }) {
    if (!event?.body) return;
    const sessionKey = getSessionKey(event.threadID, event.senderID);
    const session = activeSessions.get(sessionKey);
    if (!session || session.ended) return;

    if (event.messageReply && event.messageReply.messageID === session.activeMessageID) {
      return;
    }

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
