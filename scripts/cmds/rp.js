const fs = require("fs");
const path = require("path");

const CACHE_DIR = path.join(__dirname, "cache");
const FIGHTERS_DB = path.join(CACHE_DIR, "rp_fighters.json");

const GAME_TIMEOUT_MS = 15 * 60 * 1000;
const gameState = {};

// Limites anti-abus pour l'achat d'XP
const XP_PACK_AMOUNT = 30;
const XP_PACK_COST = 500;
const MAX_DAILY_BOUGHT_XP = 150;
const DAY_MS = 24 * 60 * 60 * 1000;

// Pagination du classement global
const TOP_GLOBAL_PAGE_SIZE = 15;

// Uniquement 2 transformations définies
const TRANSFORMATIONS = {
  awaken: {
    id: "awaken",
    label: "Éveil / Surpuissance",
    badge: "🔥",
    energyCost: 35,
    turns: 3,
    damageMult: 1.25,
    scanBonus: 10
  },
  fury: {
    id: "fury",
    label: "Furie / Berserk",
    badge: "💢",
    energyCost: 45,
    turns: 2,
    damageMult: 1.35,
    scanBonus: 15
  }
};

const BOSS_ROSTER = [
  { name: "Broly (Colère Légendaire)", levelOffset: 0, hp: 130, energy: 120 },
  { name: "Freezer (Forme Finale)", levelOffset: 1, hp: 140, energy: 125 },
  { name: "Tomura Shigaraki (Éveillé)", levelOffset: 1, hp: 145, energy: 130 },
  { name: "Ryomen Sukuna (Roi des Fléaux)", levelOffset: 2, hp: 160, energy: 140 }
];

function normalizeKey(name) {
  return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function loadFighters() {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
  if (!fs.existsSync(FIGHTERS_DB)) {
    fs.writeFileSync(FIGHTERS_DB, JSON.stringify({}, null, 2));
  }
  try {
    return JSON.parse(fs.readFileSync(FIGHTERS_DB, "utf8"));
  } catch (_) {
    return {};
  }
}

function saveFighters(data) {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(FIGHTERS_DB, JSON.stringify(data, null, 2));
}

function createDefaultChar(displayName) {
  return {
    name: displayName.trim(),
    level: 1,
    xp: 0,
    xpToNext: 100,
    upgradePoints: 0,
    bonusHp: 0,
    bonusEnergy: 0,
    bonusPower: 0,
    wins: 0,
    losses: 0
  };
}

function getPlayerData(db, userID, fallbackName = null) {
  if (!db[userID]) {
    db[userID] = {
      activeKey: null,
      characters: {},
      threads: [],
      xpPurchase: {
        boughtToday: 0,
        windowStart: Date.now()
      }
    };
  }

  if (!db[userID].characters) db[userID].characters = {};
  if (!Array.isArray(db[userID].threads)) db[userID].threads = [];
  if (!db[userID].xpPurchase) {
    db[userID].xpPurchase = { boughtToday: 0, windowStart: Date.now() };
  }

  if (Date.now() - db[userID].xpPurchase.windowStart >= DAY_MS) {
    db[userID].xpPurchase.boughtToday = 0;
    db[userID].xpPurchase.windowStart = Date.now();
  }

  if (!db[userID].activeKey && fallbackName) {
    const k = normalizeKey(fallbackName);
    db[userID].characters[k] = createDefaultChar(fallbackName);
    db[userID].activeKey = k;
  }

  return db[userID];
}

function registerThread(playerData, threadID) {
  if (!threadID) return;
  const tid = String(threadID);
  if (!Array.isArray(playerData.threads)) playerData.threads = [];
  if (!playerData.threads.includes(tid)) {
    playerData.threads.push(tid);
  }
}

function selectOrCreateCharacter(playerData, rawName) {
  const clean = String(rawName || "").trim().replace(/\s+/g, " ");
  const key = normalizeKey(clean);
  let existed = false;

  if (playerData.characters[key]) {
    existed = true;
  } else {
    playerData.characters[key] = createDefaultChar(clean);
  }

  playerData.activeKey = key;
  return { char: playerData.characters[key], existed };
}

function deleteCharacter(playerData, rawName) {
  const key = normalizeKey(rawName);
  if (!key || !playerData.characters[key]) {
    return null;
  }

  const removed = playerData.characters[key];
  delete playerData.characters[key];

  if (playerData.activeKey === key) {
    const remainingKeys = Object.keys(playerData.characters);
    playerData.activeKey = remainingKeys.length > 0 ? remainingKeys[0] : null;
  }

  return removed;
}

function getActiveCharacter(playerData) {
  if (!playerData.activeKey || !playerData.characters[playerData.activeKey]) {
    const keys = Object.keys(playerData.characters);
    if (keys.length > 0) {
      playerData.activeKey = keys[0];
    } else {
      return null;
    }
  }
  return playerData.characters[playerData.activeKey];
}
function addXP(fighter, amount) {
  fighter.xp += amount;
  let leveledUp = 0;
  while (fighter.xp >= fighter.xpToNext) {
    fighter.xp -= fighter.xpToNext;
    fighter.level += 1;
    fighter.upgradePoints += 1;
    fighter.xpToNext = Math.floor(fighter.xpToNext * 1.25);
    leveledUp += 1;
  }
  return leveledUp;
}

function getMaxHP(fighter) {
  return 100 + (fighter.bonusHp || 0) + ((fighter.level || 1) - 1) * 5;
}

function getMaxEnergy(fighter) {
  return 100 + (fighter.bonusEnergy || 0) + ((fighter.level || 1) - 1) * 5;
}

function clearGame(threadID) {
  if (gameState[threadID]?.timer) {
    clearTimeout(gameState[threadID].timer);
  }
  delete gameState[threadID];
}

function touchGameTimer(threadID) {
  if (!gameState[threadID]) return;
  if (gameState[threadID].timer) {
    clearTimeout(gameState[threadID].timer);
  }
  gameState[threadID].timer = setTimeout(() => {
    delete gameState[threadID];
  }, GAME_TIMEOUT_MS);
}

function getHealthColor(hp, maxHp) {
  const pct = maxHp > 0 ? (hp / maxHp) * 100 : 0;
  if (pct >= 85) return "💚";
  if (pct >= 55) return "💛";
  if (pct >= 25) return "🧡";
  if (pct > 0) return "❤️";
  return "💔";
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function detectHealIntent(actionText) {
  return /\b(soin\w*|soign\w*|reprend\w*\s+(?:mon|son|sa)\s+souffle|récupèr\w*|recuper\w*|recharg\w*|regèn\w*|regen\w*|se\s+repose\w*|me\s+repose\w*)\b/i.test(
    String(actionText || "")
  );
}

function detectTransformation(actionText) {
  const text = String(actionText || "").toLowerCase();

  if (/\b(berserk|furie|colère|colere|rage|bankai|domain)\b/i.test(text)) {
    return TRANSFORMATIONS.fury;
  }

  const directTransform =
    /\b(transform\w*|éveil\w*|eveil\w*|super|ssj|ultra|divin\w*|métamorphos\w*|metamorphos\w*|forme finale)\b/i.test(
      text
    );

  const naturalPhrasing =
    /\b(change\w*\s+de\s+forme|nouvelle\s+forme|autre\s+forme|passe\s+(?:en|à|au|a)\s+(?:un|une|mode|stade|niveau)|mon\s+aura|son\s+aura|l['’]aura|mes\s+cheveux|ses\s+cheveux|mes\s+yeux|ses\s+yeux|libèr\w*\s+(?:mon|ma|mes|son|sa|ses)\s+(?:pouvoir|force|énergie|energie|ki)|dépasse\w*\s+(?:mes|ses)\s+limites|puissance\s+(?:qui\s+)?(?:monte|explose|augmente)|devien\w*\s+(?:doré|dore|blanc|argenté|argente|rouge|bleu|noir|géant|geant))\b/i.test(
      text
    );

  if (directTransform || naturalPhrasing) {
    return TRANSFORMATIONS.awaken;
  }

  return null;
}

function detectCounterOrGuard(actionText) {
  return /(esquiv|pare\b|parade|bloqu|défend|defend|garde\b|contre\b|riposte)/i.test(actionText);
}

function scanRPTechnique(actionText, fighter, activeTransform = null) {
  const text = actionText.toLowerCase();
  const levelBonus = ((fighter?.level || 1) - 1) * 2;
  const powerBonus = fighter?.bonusPower || 0;

  let scanScore = 0;
  let energyCost = 8;
  const traits = [];

  const words = actionText.trim().split(/\s+/).filter(Boolean).length;
  if (words >= 14) {
    scanScore += 32;
    traits.push("Mise en scène détaillée");
  } else if (words >= 8) {
    scanScore += 22;
    traits.push("Action structurée");
  } else {
    scanScore += 10;
    traits.push("Action directe");
  }

  const clauses = actionText
    .split(/[,.;]+|\b(?:puis|ensuite|avant de|tout en)\b/i)
    .filter((s) => s.trim().length > 2).length;
  if (clauses >= 3) {
    scanScore += 24;
    traits.push(`Combo ${clauses} temps`);
  } else if (clauses === 2) {
    scanScore += 14;
    traits.push("Double enchaînement");
  }

  if (/(téléport|teleport|instant|derrière|surgit|disparaît|disparait|vitesse|éclair|eclair)/.test(text)) {
    scanScore += 18;
    energyCost += 6;
    traits.push("Mobilité / Surprise");
  }

  if (/(explos|ki\b|vague|boule|rayon|kaméhaméha|kamehameha|rasengan|flash|impact|foudre|flamme|onde)/.test(text)) {
    scanScore += 20;
    energyCost += 8;
    traits.push("Décharge technique");
  }

  if (/(sol|plaque|hanche|frappe|poing|pied|projette|écrase|ecrase|clé|contre)/.test(text)) {
    scanScore += 15;
    energyCost += 5;
    traits.push("Impact physique");
  }

  if (activeTransform) {
    scanScore += activeTransform.scanBonus;
    traits.push(`${activeTransform.label} (x${activeTransform.damageMult})`);
  }

  let rank = "C";
  let rankLabel = "Rang C • Coup léger";
  let baseDamage = randomBetween(11, 16);

  if (scanScore >= 75) {
    rank = "S";
    rankLabel = "Rang S • Technique d'élite";
    baseDamage = randomBetween(28, 38);
  } else if (scanScore >= 50) {
    rank = "A";
    rankLabel = "Rang A • Technique maîtrisée";
    baseDamage = randomBetween(24, 31);
  } else if (scanScore >= 30) {
    rank = "B";
    rankLabel = "Rang B • Technique solide";
    baseDamage = randomBetween(18, 24);
  }

  let totalDamage = baseDamage + levelBonus + powerBonus;
  if (activeTransform) {
    totalDamage = Math.floor(totalDamage * activeTransform.damageMult);
  }

  const summary = traits.length > 0 ? traits.join(" • ") : "Action RP";

  return {
    scanScore,
    rank,
    rankLabel,
    summary,
    damage: totalDamage,
    energyCost
  };
    }
      function buildLeaderboard(db, filterThreadID = null, limit = null) {
  const entries = [];

  for (const [uid, pData] of Object.entries(db || {})) {
    if (!pData || typeof pData !== "object") continue;
    if (filterThreadID) {
      const threads = Array.isArray(pData.threads) ? pData.threads : [];
      if (!threads.includes(String(filterThreadID))) continue;
    }

    const chars = Object.values(pData.characters || {});
    for (const c of chars) {
      if (!c || !c.name) continue;
      entries.push({
        uid,
        name: c.name,
        level: Number(c.level || 1),
        xp: Number(c.xp || 0),
        wins: Number(c.wins || 0),
        losses: Number(c.losses || 0),
        power: Number(c.bonusPower || 0)
      });
    }
  }

  entries.sort((a, b) => {
    if (b.level !== a.level) return b.level - a.level;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return b.xp - a.xp;
  });

  return typeof limit === "number" ? entries.slice(0, limit) : entries;
}

function formatMainMenu() {
  return (
    `🎭 𝗠𝗘𝗡𝗨 𝗣𝗥𝗜𝗡𝗖𝗜𝗣𝗔𝗟 • 𝗥𝗣\n` +
    `━━━━━━━━━━━━━━\n` +
    `▶️ **start** — Lancer (\`p1\` / \`p2\` ou \`bot\` en solo)\n` +
    `🛑 **fin** — Arrêter la partie\n\n` +
    `⚔️ **COMBATTANT**\n` +
    `• \`/rp persos\` — Liste de tes persos\n` +
    `• \`/rp perso <Nom>\` — Ajouter / charger un perso\n` +
    `• \`/rp del <Nom>\` — Supprimer un perso\n` +
    `• \`/rp up <pv|energie|attaque>\` — Améliorer\n` +
    `• \`/rp buyxp\` — Acheter de l'XP (max 150/24h)\n` +
    `• \`/rp stats\` — Voir tes stats\n\n` +
    `🏆 **CLASSEMENTS & AIDE**\n` +
    `• \`/rp top\` — Top groupe | \`/rp topglobal\` — Top global\n` +
    `• \`/rp aide\` — Règles & détails complets`
  );
}

function formatHelpMenu() {
  return (
    `📖 𝗥𝗘̀𝗚𝗟𝗘𝗦 & 𝗚𝗨𝗜𝗗𝗘 • 𝗥𝗣\n` +
    `━━━━━━━━━━━━━━\n` +
    `🎮 **DÉROULEMENT**\n` +
    `• \`/rp\` → **"start"** → \`p1\` puis \`p2\` (ou **"bot"** en solo).\n` +
    `• Perso : **"ok"** (garder l'actif), un nom de ta liste, ou un nouveau nom (**Nv.1**).\n` +
    `• **"fin"** : arrête la partie à tout moment.\n\n` +
    `⚔️ **ACTIONS & COMBAT**\n` +
    `• **Scanner** : Note ta mise en scène (Rang **C, B, A ou S**) pour fixer les dégâts.\n` +
    `• **2 Transformations** : *Éveil* (35 énergie, 3 tours, **x1.25**) ou *Furie* (45 énergie, 2 tours, **x1.35**) — détection libre.\n` +
    `• **Garde & Contre** : Esquiver/parer réduit de **45%** les dégâts et riposte.\n` +
    `• **Combinaisons** :(ex: *"je change de forme et lance une boule de feu"*, *"je reprends mon souffle et j'esquive"*).\n\n` +
    `📈 **PROGRESSION & COMMANDES**\n` +
    `• **Niveaux** : Départ **Nv.1**, gain d'XP en combat + points d'amélioration.\n` +
    `• **Gestion** : \`/rp persos\`, \`/rp perso <Nom>\`, \`/rp del <Nom>\`, \`/rp up <pv|energie|attaque>\`, \`/rp stats\`.\n` +
    `• **Boutique XP** : \`/rp buyxp\` (+${XP_PACK_AMOUNT} XP pour ${XP_PACK_COST} crédits, max ${MAX_DAILY_BOUGHT_XP} XP/24h).\n` +
    `• **Classements** : \`/rp top\` (groupe) et \`/rp topglobal [page]\``
  );
}

function formatRosterMenu(playerData) {
  const keys = Object.keys(playerData.characters || {});
  const active = getActiveCharacter(playerData);
  const boughtToday = playerData.xpPurchase?.boughtToday || 0;
  const remainingBuyXP = Math.max(0, MAX_DAILY_BOUGHT_XP - boughtToday);

  let listBlock = "▫️ Aucun personnage enregistré pour le moment.";
  if (keys.length > 0) {
    listBlock = keys
      .map((k, idx) => {
        const c = playerData.characters[k];
        const mark = playerData.activeKey === k ? "⭐ [ACTIF]" : "▫️";
        return (
          `${idx + 1}. ${mark} **${c.name}** — **Nv.${c.level}** (${c.xp}/${c.xpToNext} XP)\n` +
          `   🏆 ${c.wins}V / 💀 ${c.losses}D | ❤️ ${getMaxHP(c)} | ⚡ ${getMaxEnergy(c)} | 💥 +${c.bonusPower} | ✨ ${c.upgradePoints} pt(s)`
        );
      })
      .join("\n");
  }

  return (
    `🧭 𝗠𝗘𝗡𝗨 𝗣𝗘𝗥𝗦𝗢𝗡𝗡𝗔𝗚𝗘𝗦 • 𝗥𝗣\n` +
    `━━━━━━━━━━━━━━\n` +
    `🌟 Combattant actif : **${active ? active.name : "Aucun"}**\n` +
    `🛒 Quota achat XP (24h) : **${remainingBuyXP} / ${MAX_DAILY_BOUGHT_XP} XP** (${XP_PACK_COST} crédits / +${XP_PACK_AMOUNT} XP)\n\n` +
    `📜 **LISTE DE TES PERSONNAGES**\n` +
    `━━━━━━━━━━━━━━\n` +
    `${listBlock}\n\n` +
    `🛠️ **GESTION DES PERSONNAGES**\n` +
    `━━━━━━━━━━━━━━\n` +
    `• \`/rp perso <Nom>\` : Ajouter un nouveau perso ou charger un perso existant\n` +
    `• \`/rp del <Nom>\` : Supprimer un personnage existant de ta liste\n` +
    `• \`/rp buyxp\` : Acheter +${XP_PACK_AMOUNT} XP pour ton perso actif\n` +
    `• \`/rp up <pv|energie|attaque>\` : Dépenser 1 point d'amélioration\n` +
    `• \`/rp stats\` : Voir la fiche détaillée de ton perso actif`
  );
}

function formatStatsMenu(c, playerData) {
  const boughtToday = playerData.xpPurchase?.boughtToday || 0;
  const remainingBuyXP = Math.max(0, MAX_DAILY_BOUGHT_XP - boughtToday);

  return (
    `📊 𝗠𝗘𝗡𝗨 𝗦𝗧𝗔𝗧𝗦 • 𝗖𝗢𝗠𝗕𝗔𝗧𝗧𝗔𝗡𝗧\n` +
    `━━━━━━━━━━━━━━\n` +
    `⚡ Personnage : **${c.name}**\n` +
    `📈 Niveau : **Nv.${c.level}** (${c.xp}/${c.xpToNext} XP)\n` +
    `🏆 Victoires : **${c.wins}** | 💀 Défaites : **${c.losses}**\n\n` +
    `⚔️ **ATTRIBUTS & AMÉLIORATIONS**\n` +
    `━━━━━━━━━━━━━━\n` +
    `❤️ PV Max : **${getMaxHP(c)}** (+${c.bonusHp || 0} bonus)\n` +
    `🔋 Énergie Max : **${getMaxEnergy(c)}** (+${c.bonusEnergy || 0} bonus)\n` +
    `💥 Bonus Attaque : **+${c.bonusPower || 0}**\n` +
    `✨ Points d'amélioration : **${c.upgradePoints || 0}**\n` +
    `🛒 Achat XP restant (24h) : **${remainingBuyXP} / ${MAX_DAILY_BOUGHT_XP} XP**`
  );
}

function formatTopMenu(title, entries, page = 1, pageSize = TOP_GLOBAL_PAGE_SIZE, isGlobal = false) {
  const totalEntries = entries.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const slice = entries.slice(startIdx, startIdx + pageSize);

  let bodyList = "▫️ Aucun combattant classé pour le moment.";
  if (slice.length > 0) {
    bodyList = slice
      .map((item, idx) => {
        const rankNumber = startIdx + idx + 1;
        return (
          `${rankNumber}. **${item.name}** — **Nv.${item.level}** (${item.xp} XP)\n` +
          `   🏆 ${item.wins}V / 💀 ${item.losses}D | 💥 +${item.power}`
        );
      })
      .join("\n");
  }

  const pageLine = isGlobal
    ? `📄 Page **${safePage}/${totalPages}** (${totalEntries} combattant(s) au total)\n`
    : "";

  const navLine = isGlobal && totalPages > 1
    ? `• \`/rp topglobal ${safePage < totalPages ? safePage + 1 : 1}\` : Page suivante du top global\n`
    : "";

  return (
    `🏆 ${title}\n` +
    `━━━━━━━━━━━━━━\n` +
    pageLine +
    `${bodyList}\n\n` +
    `🛠️ **CLASSEMENTS & COMMANDES**\n` +
    `━━━━━━━━━━━━━━\n` +
    `• \`/rp top\` : Classement du groupe actuel\n` +
    `• \`/rp topglobal [page]\` : Top global complet (1, 2, 3...)\n` +
    navLine +
    `• \`/rp persos\` : Voir ou gérer tes personnages`
  );
                }
                                              async function safeGetUserName(api, uid, fallback) {
  try {
    if (!api || typeof api.getUserInfo !== "function") return fallback;
    const info = await Promise.race([
      api.getUserInfo(uid),
      new Promise((resolve) => setTimeout(() => resolve(null), 2000))
    ]);
    const name = info?.[uid]?.name;
    return typeof name === "string" && name.trim().length > 0 ? name.trim() : fallback;
  } catch (_) {
    return fallback;
  }
}

function createInitialRuntimeFighter(
  fighterProfile,
  overrideName = null,
  overrideHp = null,
  overrideEnergy = null,
  isBot = false,
  levelOverride = null
) {
  const level = levelOverride || fighterProfile.level || 1;
  const tempProfile = { ...fighterProfile, level };
  const maxHp = overrideHp || getMaxHP(tempProfile);
  const maxEnergy = overrideEnergy || getMaxEnergy(tempProfile);
  return {
    ...tempProfile,
    name: overrideName || fighterProfile.name,
    key: normalizeKey(overrideName || fighterProfile.name),
    uid: isBot ? "BOT_NPC" : fighterProfile.uid,
    isBot,
    hp: maxHp,
    maxHp,
    energy: maxEnergy,
    maxEnergy,
    activeTransform: null,
    transformTurns: 0,
    guardActive: false
  };
}

function applyAttackTurn({ attacker, defender, rawActionText, isBotAction = false }) {
  const lines = [];
  const notes = [];

  if (detectHealIntent(rawActionText)) {
    const beforeEnergy = attacker.energy;
    attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 25);
    const gained = attacker.energy - beforeEnergy;
    notes.push(`🔋 **${attacker.name}** récupère **+${gained} énergie**`);
  }

  const detectedTr = detectTransformation(rawActionText);
  if (detectedTr && attacker.transformTurns <= 0) {
    if (attacker.energy >= detectedTr.energyCost) {
      attacker.energy -= detectedTr.energyCost;
      attacker.activeTransform = detectedTr;
      attacker.transformTurns = detectedTr.turns;
      notes.push(
        `${detectedTr.badge} **${attacker.name}** se transforme en **${detectedTr.label}** (**x${detectedTr.damageMult} dégâts** pendant ${detectedTr.turns} tour(s), -${detectedTr.energyCost} énergie)`
      );
    } else {
      notes.push(
        `⚠️ **${attacker.name}** tente une transformation mais manque d'énergie (${detectedTr.energyCost} requis)`
      );
    }
  }

  const wantsGuard = detectCounterOrGuard(rawActionText);
  if (wantsGuard) {
    attacker.guardActive = true;
    notes.push(`🛡️ **${attacker.name}** prépare une garde / esquive / riposte`);
  }

  const hasAttackOrTech =
    scanRPTechnique(rawActionText, attacker, attacker.transformTurns > 0).scanScore >= 20 ||
    /\b(boule|feu|flamme|explos|frapp\w*|attaqu\w*|lanc\w*|envoie\w*|plaque\w*|téléport\w*|teleport\w*|rayon|vague|coup|poing|pied|ki|rasengan|kaméhaméha|kamehameha)\b/i.test(
      rawActionText
    );

  const currentTransform = attacker.transformTurns > 0 ? attacker.activeTransform : null;
  const scan = scanRPTechnique(rawActionText, attacker, currentTransform);

  let damage = 0;
  let cost = 0;

  if (hasAttackOrTech) {
    damage = scan.damage;
    cost = scan.energyCost;

    if (attacker.energy < cost) {
      damage = Math.max(6, Math.floor(damage / 2));
      cost = Math.min(attacker.energy, 5);
    }

    attacker.energy = Math.max(0, attacker.energy - cost);
  }

  let guardNote = "";
  if (defender.guardActive && damage > 0) {
    damage = Math.max(4, Math.floor(damage * 0.55));
    const riposte = randomBetween(8, 14);
    attacker.hp = Math.max(0, attacker.hp - riposte);
    defender.guardActive = false;
    guardNote = `🛡️ **${defender.name}** pare/esquive et contre-attaque (**-${riposte} PV** sur ${attacker.name}, dégâts subis réduits de 45%) !`;
  }

  if (damage > 0) {
    defender.hp = Math.max(0, defender.hp - damage);
  }

  if (attacker.transformTurns > 0) {
    attacker.transformTurns -= 1;
    if (attacker.transformTurns === 0) {
      const endedLabel = attacker.activeTransform?.label || "Transformation";
      attacker.activeTransform = null;
      notes.push(`⏳ **${endedLabel}** de **${attacker.name}** est terminée`);
    }
  }

  const headerTag = isBotAction ? "🤖 𝗕𝗢𝗦𝗦 𝗜𝗔" : "🎭";
  lines.push(`${headerTag} **${attacker.name}** [Nv.${attacker.level}] :`);
  lines.push(`*"${rawActionText}"*\n`);

  if (notes.length > 0) {
    lines.push(notes.join("\n"));
  }

  if (hasAttackOrTech) {
    lines.push(`🔎 **SCAN TECHNIQUE** : ${scan.rankLabel} (${scan.scanScore}/100)`);
    lines.push(`📌 Analyse : ${scan.summary}`);
    lines.push(`💥 Dégâts : **-${damage} PV** sur **${defender.name}** (-${cost} énergie)`);
  }

  if (guardNote) {
    lines.push(guardNote);
  }

  return lines.join("\n");
}

function formatStatusBlock(p1, p2) {
  const p1Badge = p1.transformTurns > 0 ? ` ${p1.activeTransform?.badge || "🔥"}` : "";
  const p2Badge = p2.transformTurns > 0 ? ` ${p2.activeTransform?.badge || "🔥"}` : "";

  return (
    `━━━━━━━━━━━━━━\n` +
    `${getHealthColor(p1.hp, p1.maxHp)}|${p1.name} (Nv.${p1.level}): HP ${p1.hp}/${p1.maxHp} | ⚡ ${p1.energy}/${p1.maxEnergy}${p1Badge}${p1.guardActive ? " 🛡️" : ""}\n` +
    `${getHealthColor(p2.hp, p2.maxHp)}|${p2.name} (Nv.${p2.level}): HP ${p2.hp}/${p2.maxHp} | ⚡ ${p2.energy}/${p2.maxEnergy}${p2Badge}${p2.guardActive ? " 🛡️" : ""}\n` +
    `━━━━━━━━━━━━━━`
  );
}

function generateBotAction(botFighter) {
  const pool = [
    "je me téléporte derrière l'adversaire et je frappe d'un coup direct",
    "je bloque l'impact, puis je riposte avec une vague d'énergie explosive",
    "mon aura explose et je change de forme avant de plaquer l'adversaire au sol",
    "j'esquive d'un bond rapide et j'enchaîne un coup de poing chargé d'énergie"
  ];
  if (botFighter.energy < 20) {
    return "soin";
  }
  return pool[Math.floor(Math.random() * pool.length)];
    }
  module.exports = {
  config: {
    name: "rp",
    aliases: ["roleplay"],
    version: "4.2",
    author: "国︱PEDRI ぐ條",
    role: 0,
    category: "game",
    shortDescription: "Jeu RP final avec 2 transformations intelligentes, garde/contre, boss IA et top global",
    longDescription: "RP au tour par tour avec scan de technique, 2 transformations détectées naturellement, garde/contre, boss solo et classements",
    guide: {
      fr:
        "{pn} — Menu principal RP\n" +
        "{pn} persos — Menu & liste de tes personnages\n" +
        "{pn} perso <Nom> — Ajouter ou charger un personnage\n" +
        "{pn} del <Nom> — Supprimer un personnage existant\n" +
        "{pn} buyxp — Acheter +30 XP (max 150 XP / 24h)\n" +
        "{pn} up <pv|energie|attaque> — Améliorer ton combattant\n" +
        "{pn} stats — Voir tes victoires, défaites et niveau\n" +
        "{pn} top — Classement du groupe | {pn} topglobal [page] — Top global 1, 2, 3..."
    }
  },

  onStart: async function ({ message, event, args, usersData }) {
    try {
      const threadID = String(event?.threadID || "");
      const userID = String(event?.senderID || "");
      if (!threadID || !userID) return;

      const db = loadFighters();
      const playerData = getPlayerData(db, userID);
      registerThread(playerData, threadID);
      const sub = (args[0] || "").toLowerCase();

      if (sub === "aide" || sub === "help" || sub === "regles") {
        saveFighters(db);
        return message.reply(formatHelpMenu());
      }

      if (sub === "topglobal" || sub === "global") {
        saveFighters(db);
        const requestedPage = parseInt(args[1] || "1", 10);
        const globalList = buildLeaderboard(db, null, null);
        return message.reply(
          formatTopMenu(
            "CLASSEMENT GLOBAL • RP",
            globalList,
            isNaN(requestedPage) ? 1 : requestedPage,
            TOP_GLOBAL_PAGE_SIZE,
            true
          )
        );
      }

      if (sub === "top" || sub === "classement" || sub === "lb") {
        saveFighters(db);
        const groupList = buildLeaderboard(db, threadID, 15);
        return message.reply(formatTopMenu("CLASSEMENT DU GROUPE • RP", groupList, 1, 15, false));
      }

      if (sub === "persos" || sub === "roster" || sub === "liste") {
        saveFighters(db);
        return message.reply(formatRosterMenu(playerData));
      }

      if (sub === "stats" || sub === "stat") {
        const c = getActiveCharacter(playerData);
        saveFighters(db);
        if (!c) {
          return message.reply("❌ Aucun personnage actif. Utilise `/rp perso <Nom>` ou tape `start`.");
        }
        return message.reply(formatStatsMenu(c, playerData));
      }

      if (sub === "perso" || sub === "char") {
        const charName = args.slice(1).join(" ").trim();
        if (!charName) {
          return message.reply("❌ Indique un nom de personnage ! Exemple : `/rp perso Goku`");
        }
        if (charName.length > 40) {
          return message.reply("❌ Nom trop long (40 caractères max).");
        }

        const { char, existed } = selectOrCreateCharacter(playerData, charName);
        saveFighters(db);

        return message.reply(
          `🎭 𝗠𝗘𝗡𝗨 𝗣𝗘𝗥𝗦𝗢𝗡𝗡𝗔𝗚𝗘 • 𝗥𝗣\n` +
          `━━━━━━━━━━━━━━\n` +
          (existed
            ? `📂 **Personnage chargé depuis ta liste !**\n`
            : `✨ **Nouveau personnage ajouté à ta liste !**\n`) +
          `⚡ Combattant : **${char.name}**\n` +
          `📈 Niveau : **Nv.${char.level}** (${char.xp}/${char.xpToNext} XP)\n` +
          `🏆 Bilan : **${char.wins}V / 💀 ${char.losses}D**`
        );
      }

      if (sub === "del" || sub === "suppr" || sub === "delete" || sub === "remove") {
        const targetName = args.slice(1).join(" ").trim();
        if (!targetName) {
          return message.reply("❌ Indique le nom du personnage à supprimer ! Exemple : `/rp del Goku`");
        }

        const removed = deleteCharacter(playerData, targetName);
        saveFighters(db);

        if (!removed) {
          return message.reply(
            `🗑️ 𝗠𝗘𝗡𝗨 𝗦𝗨𝗣𝗣𝗥𝗘𝗦𝗦𝗜𝗢𝗡 • 𝗥𝗣\n` +
            `━━━━━━━━━━━━━━\n` +
            `❌ Aucun personnage nommé **"${targetName}"** trouvé dans ta liste.`
          );
        }

        const nextActive = getActiveCharacter(playerData);
        return message.reply(
          `🗑️ 𝗠𝗘𝗡𝗨 𝗦𝗨𝗣𝗣𝗥𝗘𝗦𝗦𝗜𝗢𝗡 • 𝗥𝗣\n` +
          `━━━━━━━━━━━━━━\n` +
          `✅ **${removed.name}** (Nv.${removed.level}) a été supprimé de ta liste.\n` +
          `🌟 Nouveau perso actif : **${nextActive ? nextActive.name : "Aucun"}**`
        );
            }
                if (sub === "buyxp" || sub === "xp") {
        const char = getActiveCharacter(playerData);
        if (!char) {
          return message.reply("❌ Choisis ou crée d'abord un personnage avec `/rp perso <Nom>`.");
        }

        const remaining = MAX_DAILY_BOUGHT_XP - playerData.xpPurchase.boughtToday;
        if (remaining <= 0) {
          return message.reply(
            `🛒 𝗠𝗘𝗡𝗨 𝗕𝗢𝗨𝗧𝗜𝗤𝗨𝗘 𝗫𝗣 • 𝗥𝗣\n` +
            `━━━━━━━━━━━━━━\n` +
            `⛔ **Limite atteinte !** Tu as déjà acheté **${MAX_DAILY_BOUGHT_XP}/${MAX_DAILY_BOUGHT_XP} XP** sur 24h.`
          );
        }

        const xpToAdd = Math.min(XP_PACK_AMOUNT, remaining);
        const costToPay =
          xpToAdd === XP_PACK_AMOUNT
            ? XP_PACK_COST
            : Math.ceil((xpToAdd / XP_PACK_AMOUNT) * XP_PACK_COST);

        if (usersData && typeof usersData.get === "function" && typeof usersData.set === "function") {
          const uData = await usersData.get(userID);
          const currentMoney = Number(uData?.money ?? 0);
          if (currentMoney < costToPay) {
            return message.reply(
              `🛒 𝗠𝗘𝗡𝗨 𝗕𝗢𝗨𝗧𝗜𝗤𝗨𝗘 𝗫𝗣 • 𝗥𝗣\n` +
              `━━━━━━━━━━━━━━\n` +
              `💸 Solde insuffisant : **${costToPay}** crédits requis pour **+${xpToAdd} XP** (tu as **${currentMoney}** crédits).`
            );
          }
          await usersData.set(userID, {
            money: currentMoney - costToPay,
            data: uData?.data || {}
          });
        }

        playerData.xpPurchase.boughtToday += xpToAdd;
        const levelUps = addXP(char, xpToAdd);
        saveFighters(db);

        return message.reply(
          `🛒 𝗠𝗘𝗡𝗨 𝗕𝗢𝗨𝗧𝗜𝗤𝗨𝗘 𝗫𝗣 • 𝗥𝗣\n` +
          `━━━━━━━━━━━━━━\n` +
          `✅ **+${xpToAdd} XP** ajoutés à **${char.name}** (-${costToPay} crédits)\n` +
          (levelUps > 0
            ? `🎉 **MONTE NIVEAU ${char.level} !** (+${levelUps} pt d'amélioration)\n`
            : `📈 Progression : **${char.xp}/${char.xpToNext} XP**\n`) +
          `⏳ Quota restant (24h) : **${MAX_DAILY_BOUGHT_XP - playerData.xpPurchase.boughtToday}/${MAX_DAILY_BOUGHT_XP} XP**`
        );
      }

      if (sub === "up" || sub === "upgrade") {
        const char = getActiveCharacter(playerData);
        if (!char) {
          return message.reply("❌ Aucun personnage actif. Utilise `/rp perso <Nom>`.");
        }
        if (char.upgradePoints <= 0) {
          return message.reply(
            `✨ 𝗠𝗘𝗡𝗨 𝗔𝗠𝗘́𝗟𝗜𝗢𝗥𝗔𝗧𝗜𝗢𝗡 • 𝗥𝗣\n` +
            `━━━━━━━━━━━━━━\n` +
            `❌ **${char.name}** n'a aucun point d'amélioration disponible.`
          );
        }

        const statChoice = (args[1] || "").toLowerCase();
        if (statChoice === "pv" || statChoice === "hp") {
          char.bonusHp += 15;
          char.upgradePoints -= 1;
          saveFighters(db);
          return message.reply(
            `✨ 𝗠𝗘𝗡𝗨 𝗔𝗠𝗘́𝗟𝗜𝗢𝗥𝗔𝗧𝗜𝗢𝗡 • 𝗥𝗣\n` +
            `━━━━━━━━━━━━━━\n` +
            `❤️ **${char.name}** gagne **+15 PV Max** (Total : **${getMaxHP(char)} PV**)\n` +
            `✨ Points restants : **${char.upgradePoints}**`
          );
        }
        if (statChoice === "energie" || statChoice === "energy") {
          char.bonusEnergy += 15;
          char.upgradePoints -= 1;
          saveFighters(db);
          return message.reply(
            `✨ 𝗠𝗘𝗡𝗨 𝗔𝗠𝗘́𝗟𝗜𝗢𝗥𝗔𝗧𝗜𝗢𝗡 • 𝗥𝗣\n` +
            `━━━━━━━━━━━━━━\n` +
            `🔋 **${char.name}** gagne **+15 Énergie Max** (Total : **${getMaxEnergy(char)} Énergie**)\n` +
            `✨ Points restants : **${char.upgradePoints}**`
          );
        }
        if (statChoice === "attaque" || statChoice === "atk" || statChoice === "power") {
          char.bonusPower += 4;
          char.upgradePoints -= 1;
          saveFighters(db);
          return message.reply(
            `✨ 𝗠𝗘𝗡𝗨 𝗔𝗠𝗘́𝗟𝗜𝗢𝗥𝗔𝗧𝗜𝗢𝗡 • 𝗥𝗣\n` +
            `━━━━━━━━━━━━━━\n` +
            `💥 **${char.name}** gagne **+4 Attaque** (Total : **+${char.bonusPower}**)\n` +
            `✨ Points restants : **${char.upgradePoints}**`
          );
        }

        return message.reply(
          `✨ 𝗠𝗘𝗡𝗨 𝗔𝗠𝗘́𝗟𝗜𝗢𝗥𝗔𝗧𝗜𝗢𝗡 • 𝗥𝗣\n` +
          `━━━━━━━━━━━━━━\n` +
          `🌟 Combattant : **${char.name}** (**${char.upgradePoints}** pt(s) dispo)\n` +
          `• \`/rp up pv\` : +15 PV Max\n` +
          `• \`/rp up energie\` : +15 Énergie Max\n` +
          `• \`/rp up attaque\` : +4 Attaque`
        );
      }

      if (gameState[threadID]) {
        return message.reply("⛔ Une partie RP est déjà en cours dans ce groupe. Tapez 'fin' pour la terminer.");
      }

      gameState[threadID] = {
        step: "menu_ready",
        isSoloBot: false,
        players: {},
        playerNames: {},
        turn: null,
        p1Runtime: null,
        p2Runtime: null,
        timer: null
      };
      touchGameTimer(threadID);

      saveFighters(db);
      return message.reply(formatMainMenu());
    } catch (_) {
      return;
    }
  },
                onChat: async function ({ event, message, api }) {
    try {
      const threadID = String(event?.threadID || "");
      const userID = String(event?.senderID || "");
      const rawBody = typeof event?.body === "string" ? event.body.trim() : "";
      const body = rawBody.toLowerCase();

      if (!threadID || !userID || !rawBody) return;
      const state = gameState[threadID];
      if (!state) return;

      touchGameTimer(threadID);

      if (body === "fin") {
        clearGame(threadID);
        return message.reply("👋 La partie RP a été terminée. Tapez `/rp` puis 'start' pour relancer.");
      }

      if (
        state.step !== "menu_ready" &&
        state.step !== "choose_p1" &&
        state.step !== "choose_p2" &&
        userID !== state.players.p1 &&
        userID !== state.players.p2
      ) {
        return;
      }

      if (state.step === "menu_ready" && body === "start") {
        state.step = "choose_p1";
        state.players.p1 = userID;
        state.playerNames.p1 = await safeGetUserName(api, userID, "Joueur 1");
        const db = loadFighters();
        registerThread(getPlayerData(db, userID, state.playerNames.p1), threadID);
        saveFighters(db);
        return message.reply("🦸 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭\nTapez 'p1' pour vous inscrire");
      }

      if (state.step === "choose_p1" && body === "p1") {
        if (userID !== state.players.p1) return;
        state.step = "choose_p2";
        return message.reply("🦹 𝗝𝗼𝘂𝗲𝘂𝗿 𝟮\nTapez 'p2' pour vous inscrire ou 'bot' pour jouer en solo contre un Boss IA");
      }

      if (state.step === "choose_p2" && (body === "p2" || body === "bot" || body === "ia")) {
        if (body !== "bot" && body !== "ia" && userID === state.players.p1) {
          return message.reply("❌ Vous ne pouvez pas être les deux joueurs !");
        }

        const db = loadFighters();
        const p1Data = getPlayerData(db, state.players.p1, state.playerNames.p1);
        registerThread(p1Data, threadID);

        if (body === "bot" || body === "ia") {
          state.isSoloBot = true;
          state.players.p2 = "BOT_NPC";
          state.playerNames.p2 = "Boss IA";
        } else {
          state.isSoloBot = false;
          state.players.p2 = userID;
          state.playerNames.p2 = await safeGetUserName(api, userID, "Joueur 2");
          registerThread(getPlayerData(db, state.players.p2, state.playerNames.p2), threadID);
        }

        if (!state.playerNames.p1) {
          state.playerNames.p1 = await safeGetUserName(api, state.players.p1, "Joueur 1");
        }

        const activeP1 = getActiveCharacter(p1Data);
        saveFighters(db);

        state.step = "char_p1";
        const p1Name = state.playerNames.p1;
        const savedList = Object.values(p1Data.characters || {})
          .map((c) => `${c.name} (Nv.${c.level})`)
          .join(", ");

        const promptP1 = activeP1
          ? `\n💾 Perso actif : **${activeP1.name}** (Nv.${activeP1.level}) — tape **"ok"** pour le garder ou écris un nom (${savedList ? `liste : *${savedList}*` : "nouveau nom"}) !`
          : `\nÉcris le nom de ton personnage (ex: Goku) :`;

        return message.reply({
          body: `🎭 @${p1Name} (Joueur 1)${promptP1}`,
          mentions: [{ tag: `@${p1Name}`, id: state.players.p1 }]
        });
      }

      if (state.step === "char_p1" && userID === state.players.p1) {
        const db = loadFighters();
        const p1Data = getPlayerData(db, state.players.p1, state.playerNames.p1);
        let chosenChar;
        let statusNote = "";

        if (body === "ok" && getActiveCharacter(p1Data)) {
          chosenChar = getActiveCharacter(p1Data);
          statusNote = "(conservé)";
        } else {
          if (rawBody.length > 40) {
            return message.reply("❌ Nom trop long (40 caractères max).");
          }
          const res = selectOrCreateCharacter(p1Data, rawBody);
          chosenChar = res.char;
          statusNote = res.existed ? "(chargé depuis ta liste)" : "(ajouté à ta liste)";
        }
        saveFighters(db);

        state.p1Runtime = createInitialRuntimeFighter(
          { ...chosenChar, uid: state.players.p1 },
          chosenChar.name
        );

        if (state.isSoloBot) {
          const bossTemplate = BOSS_ROSTER[Math.floor(Math.random() * BOSS_ROSTER.length)];
          const bossLevel = Math.max(1, state.p1Runtime.level + bossTemplate.levelOffset);
          state.p2Runtime = createInitialRuntimeFighter(
            createDefaultChar(bossTemplate.name),
            bossTemplate.name,
            bossTemplate.hp + (bossLevel - 1) * 8,
            bossTemplate.energy + (bossLevel - 1) * 5,
            true,
            bossLevel
          );
          state.step = "rp_play";
          state.turn = "p1";

          const p1Name = state.playerNames.p1 || "Joueur 1";
          return message.reply({
            body:
              `🤖 𝗥𝗣 𝗦𝗢𝗟𝗢 • 𝗕𝗢𝗦𝗦 𝗟𝗔𝗡𝗖𝗘́\n` +
              `━━━━━━━━━━━━━━\n` +
              `✦ **${state.p1Runtime.name}** [Nv.${state.p1Runtime.level}] (${p1Name}) 𝗩𝗦 **${state.p2Runtime.name}** [Nv.${state.p2Runtime.level}] (Boss IA)\n\n` +
              `Écris ton action RP à ton tour !\n` +
              `Exemple : *je me téléporte derrière lui et je frappe*\n` +
              `• Tape "soin" pour récupérer +25 énergie | "fin" pour arrêter\n\n` +
              `@${p1Name}, c'est à toi de jouer !`,
            mentions: [{ tag: `@${p1Name}`, id: state.players.p1 }]
          });
        }

        const p2Data = getPlayerData(db, state.players.p2, state.playerNames.p2);
        const activeP2 = getActiveCharacter(p2Data);
        saveFighters(db);

        state.step = "char_p2";
        const p2Name = state.playerNames.p2 || "Joueur 2";

        const promptP2 = activeP2
          ? `\n💾 Perso actif : **${activeP2.name}** (Nv.${activeP2.level}) — tape **"ok"** pour le garder ou écris un nom de personnage !`
          : `\nÉcris le nom de ton personnage :`;

        return message.reply({
          body:
            `✅ Joueur 1 : **${state.p1Runtime.name}** [Nv.${state.p1Runtime.level}] ${statusNote}\n\n` +
            `🎭 @${p2Name} (Joueur 2)${promptP2}`,
          mentions: [{ tag: `@${p2Name}`, id: state.players.p2 }]
        });
      }

      if (state.step === "char_p2" && !state.isSoloBot && userID === state.players.p2) {
        const db = loadFighters();
        const p2Data = getPlayerData(db, state.players.p2, state.playerNames.p2);
        let chosenChar;

        if (body === "ok" && getActiveCharacter(p2Data)) {
          chosenChar = getActiveCharacter(p2Data);
        } else {
          if (rawBody.length > 40) {
            return message.reply("❌ Nom trop long (40 caractères max).");
          }
          const res = selectOrCreateCharacter(p2Data, rawBody);
          chosenChar = res.char;
        }
        saveFighters(db);

        state.p2Runtime = createInitialRuntimeFighter(
          { ...chosenChar, uid: state.players.p2 },
          chosenChar.name
        );
        state.step = "rp_play";
        state.turn = "p1";

        const p1Name = state.playerNames.p1 || "Joueur 1";
        const p2Name = state.playerNames.p2 || "Joueur 2";

        return message.reply({
          body:
            `🎭 𝗥𝗣 𝗟𝗔𝗡𝗖𝗘́\n` +
            `━━━━━━━━━━━━━━\n` +
            `✦ **${state.p1Runtime.name}** [Nv.${state.p1Runtime.level}] (${p1Name}) 𝗩𝗦 **${state.p2Runtime.name}** [Nv.${state.p2Runtime.level}] (${p2Name})\n\n` +
            `Écris ton action RP à ton tour !\n` +
            `Exemple : *je me téléporte derrière lui et je frappe*\n` +
            `• Tape "soin" pour récupérer +25 énergie | "fin" pour arrêter\n\n` +
            `@${p1Name}, c'est à toi de jouer !`,
          mentions: [{ tag: `@${p1Name}`, id: state.players.p1 }]
        });
          }
                                                            if (state.step === "rp_play") {
        const currentPlayer = state.turn === "p1" ? state.players.p1 : state.players.p2;
        if (userID !== currentPlayer) return;

        const isP1Turn = state.turn === "p1";
        const attacker = isP1Turn ? state.p1Runtime : state.p2Runtime;
        const defender = isP1Turn ? state.p2Runtime : state.p1Runtime;

        let turnReport =
          applyAttackTurn({
            attacker,
            defender,
            rawActionText: rawBody,
            isBotAction: false
          }) + "\n";

        if (state.p1Runtime.hp <= 0 || state.p2Runtime.hp <= 0) {
          const p1Won = state.p1Runtime.hp > 0 && state.p2Runtime.hp <= 0;
          const winner = p1Won ? state.p1Runtime : state.p2Runtime;
          const loser = p1Won ? state.p2Runtime : state.p1Runtime;
          const winnerName = p1Won ? (state.playerNames.p1 || "Joueur 1") : (state.playerNames.p2 || "Joueur 2");
          const loserName = p1Won ? (state.playerNames.p2 || "Joueur 2") : (state.playerNames.p1 || "Joueur 1");

          const db = loadFighters();
          let extraEndText = "";

          if (!winner.isBot && winner.uid) {
            const winPData = getPlayerData(db, winner.uid, winnerName);
            const winChar = winPData.characters[winner.key] || selectOrCreateCharacter(winPData, winner.name).char;
            winChar.wins += 1;
            const xpGain = loser.isBot ? 75 : 60;
            const ups = addXP(winChar, xpGain);
            extraEndText += `📈 ${winChar.name} : +${xpGain} XP${ups > 0 ? ` • 🎉 **MONTE NIVEAU ${winChar.level} !** (+${ups} pt)` : ` (${winChar.xp}/${winChar.xpToNext} XP)`}\n`;
          }

          if (!loser.isBot && loser.uid) {
            const losePData = getPlayerData(db, loser.uid, loserName);
            const loseChar = losePData.characters[loser.key] || selectOrCreateCharacter(losePData, loser.name).char;
            loseChar.losses += 1;
            const ups = addXP(loseChar, 25);
            extraEndText += `📉 ${loseChar.name} : +25 XP${ups > 0 ? ` • 🎉 **MONTE NIVEAU ${loseChar.level} !** (+${ups} pt)` : ` (${loseChar.xp}/${loseChar.xpToNext} XP)`}\n`;
          }

          saveFighters(db);
          clearGame(threadID);

          return message.reply({
            body:
              turnReport +
              formatStatusBlock(state.p1Runtime, state.p2Runtime) +
              `\n🏆 **VICTOIRE DE ${winner.name} (${winnerName}) !**\n` +
              extraEndText +
              `💡 Utilise \`/rp persos\`, \`/rp up pv|energie|attaque\`, \`/rp buyxp\` ou \`/rp topglobal\` puis relance avec \`/rp\` !`
          });
        }

        if (state.isSoloBot && isP1Turn) {
          const botAction = generateBotAction(state.p2Runtime);
          turnReport +=
            `\n` +
            applyAttackTurn({
              attacker: state.p2Runtime,
              defender: state.p1Runtime,
              rawActionText: botAction,
              isBotAction: true
            }) +
            "\n";

          if (state.p1Runtime.hp <= 0 || state.p2Runtime.hp <= 0) {
            const p1Won = state.p1Runtime.hp > 0 && state.p2Runtime.hp <= 0;
            const winner = p1Won ? state.p1Runtime : state.p2Runtime;
            const loser = p1Won ? state.p2Runtime : state.p1Runtime;
            const winnerName = p1Won ? (state.playerNames.p1 || "Joueur 1") : "Boss IA";
            const loserName = p1Won ? "Boss IA" : (state.playerNames.p1 || "Joueur 1");

            const db = loadFighters();
            let extraEndText = "";

            if (!p1Won && state.p1Runtime.uid) {
              const p1Data = getPlayerData(db, state.p1Runtime.uid, state.playerNames.p1);
              const p1Char = p1Data.characters[state.p1Runtime.key] || selectOrCreateCharacter(p1Data, state.p1Runtime.name).char;
              p1Char.losses += 1;
              const ups = addXP(p1Char, 25);
              extraEndText += `📉 ${p1Char.name} : +25 XP${ups > 0 ? ` • 🎉 **MONTE NIVEAU ${p1Char.level} !** (+${ups} pt)` : ` (${p1Char.xp}/${p1Char.xpToNext} XP)`}\n`;
            }

            saveFighters(db);
            clearGame(threadID);

            return message.reply({
              body:
                turnReport +
                formatStatusBlock(state.p1Runtime, state.p2Runtime) +
                `\n🏆 **VICTOIRE DE ${winner.name} (${winnerName}) !** (${loserName} hors combat)\n` +
                extraEndText +
                `💡 Tape \`/rp\` pour relancer une partie !`
            });
          }

          const p1Name = state.playerNames.p1 || "Joueur 1";
          return message.reply({
            body:
              turnReport +
              formatStatusBlock(state.p1Runtime, state.p2Runtime) +
              `\n@${p1Name}, à ton tour !`,
            mentions: [{ tag: `@${p1Name}`, id: state.players.p1 }]
          });
        }

        state.turn = isP1Turn ? "p2" : "p1";
        const nextPlayer = state.turn === "p1" ? state.players.p1 : state.players.p2;
        const nextName = state.playerNames[state.turn] || "Joueur";

        return message.reply({
          body:
            turnReport +
            formatStatusBlock(state.p1Runtime, state.p2Runtime) +
            `\n@${nextName}, à ton tour !`,
          mentions: [{ tag: `@${nextName}`, id: nextPlayer }]
        });
      }
    } catch (_) {
      return;
    }
  }
};
            
