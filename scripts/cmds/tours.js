const fs = require("fs-extra");
const path = require("path");

let Canvas = null;
try {
  Canvas = require("canvas");
} catch (_) {
  Canvas = null;
}

const activeAttackMenus = new Map();
const CACHE_DIR = path.join(__dirname, "cache");

// Convertisseur vers la police stylisée : 𝗣ᥲs ᥱᥒᥴ᥆rᥱ ძ'ᥲ᥎ᥱᥒ𝗍ᥙrᥱ
function stylizeText(text = "") {
  const map = {
    A: "𝗔", B: "𝗕", C: "𝗖", D: "𝗗", E: "𝗘", F: "𝗙", G: "𝗚", H: "𝗛", I: "𝗜", J: "𝗝",
    K: "𝗞", L: "𝗟", M: "𝗠", N: "𝗡", O: "𝗢", P: "𝗣", Q: "𝗤", R: "𝗥", S: "𝗦", T: "𝗧",
    U: "𝗨", V: "𝗩", W: "𝗪", X: "𝗫", Y: "𝗬", Z: "𝗭",
    a: "ᥲ", b: "ᑲ", c: "ᥴ", d: "ძ", e: "ᥱ", f: "𝖿", g: "g", h: "һ", i: "і", j: "ȷ",
    k: "k", l: "ᥣ", m: "m", n: "ᥒ", o: "᥆", p: "⍴", q: "𝗊", r: "r", s: "s", t: "𝗍",
    u: "ᥙ", v: "᥎", w: "ᥕ", x: "x", y: "ᥡ", z: "z",
    "é": "ᥱ́", "è": "ᥱ̀", "ê": "ᥱ̂", "à": "ᥲ̀", "â": "ᥲ̂", "î": "і̂", "ï": "ї",
    "ô": "᥆̂", "ù": "ᥙ̀", "û": "ᥙ̂", "ç": "ᥴ̧",
    "É": "𝗘́", "È": "𝗘̀", "Ê": "𝗘̂", "À": "𝗔̀", "Ç": "𝗖̧"
  };

  return Array.from(text)
    .map((ch) => map[ch] || ch)
    .join("");
}

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDefaultKingdom(name = "Seigneur") {
  return {
    name,
    castleLv: 1,
    landLv: 1,
    armyLv: 1,
    securityLv: 1,
    points: 20,
    wins: 0,
    losses: 0,
    defensesWon: 0,
    defensesLost: 0,
    lastBuyDate: getTodayKey(),
    dailyBuysCount: 0,
    dailyBuysLimit: 1,
    lastHarvestDate: null,
    shieldUntil: 0,
    lastThreadID: null,
    attackHistory: []
  };
}

async function getKingdom(usersData, userID) {
  const userDoc = await usersData.get(userID);
  const fallbackName = userDoc?.name || "Joueur";
  const raw = userDoc?.data?.toursKingdom;
  const kingdom = {
    ...getDefaultKingdom(fallbackName),
    ...(raw || {}),
    name: raw?.name || fallbackName,
    attackHistory: Array.isArray(raw?.attackHistory) ? raw.attackHistory : []
  };

  const today = getTodayKey();
  if (kingdom.lastBuyDate !== today) {
    kingdom.lastBuyDate = today;
    kingdom.dailyBuysCount = 0;
  }

  return { kingdom, userDoc };
}

async function saveKingdom(usersData, userID, kingdom) {
  await usersData.set(userID, kingdom, "data.toursKingdom");
}

function getAttackPower(k) {
  return k.armyLv * 18 + k.castleLv * 8 + Math.floor(k.points * 0.25);
}

function getDefensePower(k) {
  return k.securityLv * 20 + k.castleLv * 10 + k.landLv * 4;
}

function hasActiveShield(k) {
  return Date.now() < (k.shieldUntil || 0);
}

function pushHistory(kingdom, entry) {
  kingdom.attackHistory.unshift(entry);
  if (kingdom.attackHistory.length > 8) {
    kingdom.attackHistory = kingdom.attackHistory.slice(0, 8);
  }
}

function drawBadge(ctx, x, y, label, bgColor = "#1f2937", borderColor = "#f59e0b") {
  ctx.save();
  ctx.font = "bold 18px Sans";
  const w = Math.max(92, ctx.measureText(label).width + 26);
  const h = 34;

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fef3c7";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, y + 1);
  ctx.restore();
}

async function generateKingdomCanvas(kingdom, userID) {
  if (!Canvas) return null;

  await fs.ensureDir(CACHE_DIR);
  const imgPath = path.join(CACHE_DIR, `tours_${userID}_${Date.now()}.png`);

  const width = 1024;
  const height = 576;
  const canvas = Canvas.createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, "#4d7c0f");
  skyGrad.addColorStop(1, "#365314");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  const fieldColors = ["#a16207", "#ca8a04", "#854d0e"];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = fieldColors[i % fieldColors.length];
    const fx = 40 + (i % 3) * 310;
    const fy = i < 3 ? 68 : 458;
    ctx.beginPath();
    ctx.roundRect(fx, fy, 240, 56, 8);
    ctx.fill();

    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 2;
    for (let s = 12; s < 235; s += 16) {
      ctx.beginPath();
      ctx.moveTo(fx + s, fy + 6);
      ctx.lineTo(fx + s, fy + 50);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = "#d6d3d1";
  ctx.lineWidth = 10;
  ctx.strokeRect(110, 110, 804, 356);

  const towerCoords = [
    [110, 110],
    [914, 110],
    [110, 466],
    [914, 466]
  ];
  for (const [tx, ty] of towerCoords) {
    ctx.fillStyle = "#78716c";
    ctx.beginPath();
    ctx.arc(tx, ty, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const houseCoords = [
    [250, 165], [320, 155], [700, 160], [770, 175],
    [255, 395], [765, 395]
  ];
  for (const [hx, hy] of houseCoords) {
    ctx.fillStyle = "#e7e5e4";
    ctx.fillRect(hx - 16, hy - 10, 32, 22);
    ctx.fillStyle = "#b45309";
    ctx.beginPath();
    ctx.moveTo(hx - 20, hy - 10);
    ctx.lineTo(hx, hy - 24);
    ctx.lineTo(hx + 20, hy - 10);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = "#a8a29e";
  ctx.fillRect(432, 210, 160, 125);
  ctx.fillStyle = "#1d4ed8";
  ctx.beginPath();
  ctx.moveTo(424, 210);
  ctx.lineTo(512, 150);
  ctx.lineTo(600, 210);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#d6d3d1";
  ctx.fillRect(487, 175, 50, 65);
  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.moveTo(482, 175);
  ctx.lineTo(512, 135);
  ctx.lineTo(542, 175);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#991b1b";
  ctx.fillRect(175, 295, 110, 75);
  ctx.fillStyle = "#fef08a";
  ctx.font = "bold 15px Sans";
  ctx.textAlign = "center";
  ctx.fillText("CASERNE", 230, 338);

  ctx.fillStyle = "#334155";
  ctx.fillRect(735, 215, 115, 70);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText("SÉCURITÉ", 792, 255);

  ctx.fillStyle = "#854d0e";
  ctx.fillRect(725, 315, 130, 75);
  ctx.fillStyle = "#fef3c7";
  ctx.fillText("TERRES", 790, 358);

  drawBadge(ctx, 512, 272, `Château Nv.${kingdom.castleLv}`, "#1e3a8a", "#60a5fa");
  drawBadge(ctx, 230, 272, `Armée Nv.${kingdom.armyLv}`, "#7f1d1d", "#f87171");
  drawBadge(ctx, 792, 192, `Sécurité Nv.${kingdom.securityLv}`, "#0f172a", "#38bdf8");
  drawBadge(ctx, 790, 412, `Terres Nv.${kingdom.landLv}`, "#713f12", "#facc15");

  ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(212, 14, 600, 44, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 22px Sans";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(stylizeText("Pas encore d'aventure"), 512, 36);

  ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(24, 520, 976, 42, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 17px Sans";
  ctx.textAlign = "left";
  ctx.fillText(`Joueur : ${kingdom.name}  |  ⭐ ${kingdom.points} pts`, 42, 541);

  ctx.textAlign = "right";
  ctx.fillStyle = "#fcd34d";
  ctx.fillText("Créateur : 国︱PEDRI ぐ條", 982, 541);

  const buffer = canvas.toBuffer("image/png");
  await fs.writeFile(imgPath, buffer);
  return imgPath;
    }
    async function sendWithCanvas(api, text, threadID, replyToMessageID, kingdom, userID) {
  let imgPath = null;
  try {
    imgPath = await generateKingdomCanvas(kingdom, userID);
    if (imgPath && fs.existsSync(imgPath)) {
      const sent = await api.sendMessage(
        {
          body: text,
          attachment: fs.createReadStream(imgPath)
        },
        threadID,
        replyToMessageID
      );
      setTimeout(() => fs.remove(imgPath).catch(() => {}), 15000);
      return sent;
    }
  } catch (_) {
    if (imgPath) fs.remove(imgPath).catch(() => {});
  }
  return api.sendMessage(text, threadID, replyToMessageID);
}

async function executeSingleAttack(api, usersData, attackerID, defenderID, currentThreadID) {
  const { kingdom: atk } = await getKingdom(usersData, attackerID);
  const { kingdom: def } = await getKingdom(usersData, defenderID);

  atk.lastThreadID = currentThreadID;

  if (hasActiveShield(def)) {
    return {
      skippedShield: true,
      attackerName: atk.name,
      defenderName: def.name
    };
  }

  const atkRoll = getAttackPower(atk) * (0.85 + Math.random() * 0.3);
  const defRoll = getDefensePower(def) * (0.85 + Math.random() * 0.3);

  const attackerWon = atkRoll >= defRoll;
  const nowLabel = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

  let lootPoints = 0;

  if (attackerWon) {
    lootPoints = Math.min(def.points, Math.max(5, Math.floor(def.points * 0.2) + atk.armyLv * 3));
    def.points = Math.max(0, def.points - lootPoints);
    atk.points += lootPoints + 5;
    atk.wins += 1;
    def.defensesLost += 1;
    def.losses += 1;
    def.shieldUntil = Date.now() + 30 * 60 * 1000;
  } else {
    lootPoints = Math.min(atk.points, Math.max(3, Math.floor(atk.points * 0.1) + def.securityLv * 2));
    atk.points = Math.max(0, atk.points - lootPoints);
    def.points += lootPoints;
    atk.losses += 1;
    def.defensesWon += 1;
  }

  pushHistory(atk, {
    type: "out",
    opponentName: def.name,
    won: attackerWon,
    pointsDelta: attackerWon ? lootPoints + 5 : -lootPoints,
    time: nowLabel
  });

  pushHistory(def, {
    type: "in",
    opponentName: atk.name,
    won: !attackerWon,
    pointsDelta: attackerWon ? -lootPoints : lootPoints,
    time: nowLabel
  });

  await saveKingdom(usersData, attackerID, atk);
  await saveKingdom(usersData, defenderID, def);

  const alertBody = attackerWon
    ? `🚨 *${stylizeText("ALERTE ATTAQUE")}*\n` +
      `⚔️ *${stylizeText(atk.name)}* ${stylizeText("a attaqué votre royaume et a percé vos défenses !")} (${nowLabel})\n` +
      `💥 ${stylizeText(`Perte : -${lootPoints} pts | Bouclier activé : 30 min`)}\n` +
      `🛡️ ${stylizeText("Renforcez votre sécurité et votre armée avec la commande tours.")}`
    : `🛡️ *${stylizeText("DÉFENSE RÉUSSIE")}*\n` +
      `⚔️ *${stylizeText(atk.name)}* ${stylizeText("a tenté d'attaquer votre royaume, mais vos tours ont tenu bon !")} (${nowLabel})\n` +
      `✨ ${stylizeText(`Butin défensif : +${lootPoints} pts`)}`;

  const targetThread = def.lastThreadID || currentThreadID;
  try {
    await api.sendMessage(alertBody, targetThread);
  } catch (_) {}

  return {
    skippedShield: false,
    attackerName: atk.name,
    defenderName: def.name,
    attackerWon,
    lootPoints,
    time: nowLabel
  };
}

function formatKingdomCard(k) {
  const remainingBuys = Math.max(0, k.dailyBuysLimit - k.dailyBuysCount);
  const harvestReady = k.lastHarvestDate !== getTodayKey();
  const shieldStatus = hasActiveShield(k)
    ? `${Math.ceil((k.shieldUntil - Date.now()) / 60000)} min`
    : "Inactif";

  return (
    `🏰 *${stylizeText(`Royaume de ${k.name}`)}*\n` +
    `⭐ ${stylizeText("Points")} : *${k.points}* | ⚔️ ${stylizeText("Attaque")} : *${getAttackPower(k)}* | 🛡️ ${stylizeText("Défense")} : *${getDefensePower(k)}*\n` +
    `🛒 ${stylizeText(`Achats points aujourd'hui : ${remainingBuys}/${k.dailyBuysLimit}`)} | 🌾 ${stylizeText(`Récolte : ${harvestReady ? "Prête" : "Déjà prise"}`)}\n` +
    `🔰 ${stylizeText(`Bouclier : ${shieldStatus}`)}\n\n` +
    `🏯 ${stylizeText("Château")} : *Nv.${k.castleLv}* (${stylizeText("Améliorer")} : ${k.castleLv * 35} pts)\n` +
    `🌾 ${stylizeText("Terres")} : *Nv.${k.landLv}* (${stylizeText("Améliorer")} : ${k.landLv * 25} pts)\n` +
    `⚔️ ${stylizeText("Armée")} : *Nv.${k.armyLv}* (${stylizeText("Améliorer")} : ${k.armyLv * 30} pts)\n` +
    `🧱 ${stylizeText("Sécurité")} : *Nv.${k.securityLv}* (${stylizeText("Améliorer")} : ${k.securityLv * 30} pts)`
  );
}
module.exports = {
  config: {
    name: "tours",
    version: "1.4.0",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 0,
    description: "Jeu de châteaux, terres, sécurité, récolte journalière, classement et attaques entre joueurs (Canvas)",
    category: "game",
    guide: {
      fr:
        "{pn} — Carte Canvas & royaume\n" +
        "{pn} recolte — Récolte les récompenses du jour\n" +
        "{pn} buy [montant] — Achète des points avec l'argent du bot (1 achat / jour)\n" +
        "{pn} up <terres|chateau|armee|securite> — Améliore avec vos points\n" +
        "{pn} stats — Statistiques et attaques reçues/lancées\n" +
        "{pn} top — Classement des meilleurs royaumes\n" +
        "{pn} attaque — Choisit un joueur (1, 2, 3...) ou `{pn} attaque aleatoire` pour 3 joueurs"
    }
  },

  onStart: async function ({ api, event, args, usersData, currency }) {
    const sub = (args[0] || "").toLowerCase();
    const { kingdom } = await getKingdom(usersData, event.senderID);
    kingdom.lastThreadID = event.threadID;
    await saveKingdom(usersData, event.senderID, kingdom);

    if (sub === "recolte" || sub === "récolte" || sub === "harvest" || sub === "claim") {
      const today = getTodayKey();
      if (kingdom.lastHarvestDate === today) {
        return api.sendMessage(
          `⏳ *${stylizeText("Récolte déjà effectuée")}*\n` +
          `${stylizeText("Tu as déjà récupéré tes récompenses du jour. Reviens demain !")} 🌾`,
          event.threadID,
          event.messageID
        );
      }

      const rewardPoints = 15 + kingdom.landLv * 8 + kingdom.castleLv * 5;
      const rewardMoney = 100 + kingdom.landLv * 50;

      kingdom.points += rewardPoints;
      kingdom.lastHarvestDate = today;
      await saveKingdom(usersData, event.senderID, kingdom);

      if (currency && typeof currency.addMoney === "function") {
        await currency.addMoney(event.senderID, rewardMoney);
      } else {
        const currentMoney = await usersData.get(event.senderID).then((u) => u?.money ?? 0);
        await usersData.set(event.senderID, currentMoney + rewardMoney, "money");
      }

      return api.sendMessage(
        `🌾 *${stylizeText("Récolte du jour effectuée !")}*\n` +
        `${stylizeText(`Grâce à tes Terres (Nv.${kingdom.landLv}) et ton Château (Nv.${kingdom.castleLv}), tu reçois :`)}\n` +
        `• ⭐ *+${rewardPoints} ${stylizeText("points")}*\n` +
        `• 💰 *+${rewardMoney}$ ${stylizeText("du bot")}*\n\n` +
        `${stylizeText(`Total de points : ${kingdom.points}`)}`,
        event.threadID,
        event.messageID
      );
    }

    if (sub === "top" || sub === "rank" || sub === "classement") {
      const allUsers = await usersData.getAll();
      const ranked = allUsers
        .filter((u) => u.data && u.data.toursKingdom)
        .map((u) => {
          const k = u.data.toursKingdom;
          return {
            name: k.name || u.name || "Seigneur",
            points: k.points || 0,
            castleLv: k.castleLv || 1,
            wins: k.wins || 0
          };
        })
        .sort((a, b) => b.points - a.points || b.wins - a.wins)
        .slice(0, 10);

      if (ranked.length === 0) {
        return api.sendMessage(
          stylizeText("Aucun royaume classé pour le moment."),
          event.threadID,
          event.messageID
        );
      }

      const medals = ["🥇", "🥈", "🥉"];
      const lines = ranked.map((r, idx) => {
        const prefix = medals[idx] || `${idx + 1}.`;
        return `${prefix} *${stylizeText(r.name)}* — ${stylizeText(`${r.points} pts | Château Nv.${r.castleLv} | ${r.wins} victoires`)}`;
      });

      return api.sendMessage(
        `🏆 *${stylizeText("Classement des Royaumes")}*\n\n` +
        lines.join("\n"),
        event.threadID,
        event.messageID
      );
    }

    if (sub === "buy" || sub === "acheter") {
      if (kingdom.dailyBuysCount >= kingdom.dailyBuysLimit) {
        return api.sendMessage(
          `⛔ *${stylizeText("Limite journalière atteinte")}*\n` +
          `${stylizeText(`Tu as déjà effectué ton achat de points aujourd'hui (${kingdom.dailyBuysCount}/${kingdom.dailyBuysLimit}). Reviens demain !`)}`,
          event.threadID,
          event.messageID
        );
      }

      const amountPoints = Math.max(10, Math.min(200, parseInt(args[1], 10) || 25));
      const pricePerPoint = 10;
      const totalCost = amountPoints * pricePerPoint;

      const userMoney = await usersData.get(event.senderID).then((u) => u?.money ?? 0);
      if (userMoney < totalCost) {
        return api.sendMessage(
          `💸 ${stylizeText(`Solde insuffisant. Il te faut ${totalCost}$ pour acheter ${amountPoints} points (tu as ${userMoney}$).`)}`,
          event.threadID,
          event.messageID
        );
      }

      if (currency && typeof currency.decreaseMoney === "function") {
        await currency.decreaseMoney(event.senderID, totalCost);
      } else {
        await usersData.set(event.senderID, userMoney - totalCost, "money");
      }

      kingdom.points += amountPoints;
      kingdom.dailyBuysCount += 1;
      kingdom.lastBuyDate = getTodayKey();
      await saveKingdom(usersData, event.senderID, kingdom);

      return api.sendMessage(
        `✅ *${stylizeText("Achat effectué")}*\n` +
        `${stylizeText(`Tu as acheté +${amountPoints} points pour ${totalCost}$ (achat journalier : ${kingdom.dailyBuysCount}/${kingdom.dailyBuysLimit}).`)}\n` +
        `⭐ ${stylizeText(`Nouveau solde de points : ${kingdom.points}`)}\n` +
        `🌾 ${stylizeText("Astuce : tape tours up terres pour améliorer tes terres !")}`,
        event.threadID,
        event.messageID
      );
    }

    if (sub === "up" || sub === "ameliorer" || sub === "upgrade") {
      const target = (args[1] || "").toLowerCase();
      const mapTarget = {
        terres: { field: "landLv", label: "Terres", baseCost: 25 },
        terre: { field: "landLv", label: "Terres", baseCost: 25 },
        land: { field: "landLv", label: "Terres", baseCost: 25 },
        chateau: { field: "castleLv", label: "Château", baseCost: 35 },
        castle: { field: "castleLv", label: "Château", baseCost: 35 },
        armee: { field: "armyLv", label: "Armée", baseCost: 30 },
        army: { field: "armyLv", label: "Armée", baseCost: 30 },
        securite: { field: "securityLv", label: "Sécurité", baseCost: 30 },
        security: { field: "securityLv", label: "Sécurité", baseCost: 30 }
      };

      const chosen = mapTarget[target];
      if (!chosen) {
        return api.sendMessage(
          stylizeText("Précise quoi améliorer : tours up terres, chateau, armee ou securite."),
          event.threadID,
          event.messageID
        );
      }

      const currentLv = kingdom[chosen.field];
      const cost = currentLv * chosen.baseCost;

      if (kingdom.points < cost) {
        return api.sendMessage(
          stylizeText(`Pas assez de points (${kingdom.points}/${cost} pts requis pour améliorer ${chosen.label}). Utilise tours recolte, tours buy ou attaque !`),
          event.threadID,
          event.messageID
        );
      }

      kingdom.points -= cost;
      kingdom[chosen.field] = currentLv + 1;

      if (chosen.field === "landLv") {
        kingdom.points += 5;
      }

      await saveKingdom(usersData, event.senderID, kingdom);

      return api.sendMessage(
        `⬆️ *${stylizeText(`${chosen.label} amélioré !`)}*\n` +
        `${stylizeText(`Nouveau niveau : Nv.${kingdom[chosen.field]} (coût : ${cost} pts | points restants : ${kingdom.points})`)}\n` +
        `${chosen.field === "landLv" ? `🌾 ${stylizeText("Terres fertiles : +5 points bonus récoltés !")}\n` : ""}` +
        `${stylizeText("Ta puissance globale est maintenant mise à jour.")}`,
        event.threadID,
        event.messageID
      );
    }

    if (sub === "stats" || sub === "stat" || sub === "info") {
      const historyLines =
        kingdom.attackHistory.length > 0
          ? kingdom.attackHistory.map((h) => {
              const dir = h.type === "in" ? "📥 Attaqué par" : "📤 Attaque contre";
              const res = h.won ? "Victoire" : "Défaite";
              const sign = h.pointsDelta >= 0 ? `+${h.pointsDelta}` : `${h.pointsDelta}`;
              return `• ${stylizeText(`${dir} ${h.opponentName} (${res}, ${sign} pts) — ${h.time}`)}`;
            })
          : [`• ${stylizeText("Aucune attaque enregistrée pour le moment.")}`];

      const statsText =
        `📊 *${stylizeText(`Statistiques de ${kingdom.name}`)}*\n\n` +
        `${formatKingdomCard(kingdom)}\n\n` +
        `🏅 ${stylizeText(`Victoires : ${kingdom.wins} | Défaites : ${kingdom.losses}`)}\n` +
        `🛡️ ${stylizeText(`Défenses réussies : ${kingdom.defensesWon} | Percées : ${kingdom.defensesLost}`)}\n\n` +
        `📜 *${stylizeText("Journal récent des attaques")} :*\n` +
        historyLines.join("\n");

      return sendWithCanvas(api, statsText, event.threadID, event.messageID, kingdom, event.senderID);
    }

    if (sub === "attaque" || sub === "attaquer" || sub === "attack") {
      const allUsers = await usersData.getAll();
      const opponents = allUsers.filter(
        (u) =>
          String(u.userID) !== String(event.senderID) &&
          u.data &&
          u.data.toursKingdom
      );

      if (opponents.length === 0) {
        return api.sendMessage(
          stylizeText("Aucun autre joueur inscrit avec un royaume pour le moment. D'autres joueurs doivent taper tours !"),
          event.threadID,
          event.messageID
        );
      }

      const modeArg = (args[1] || "").toLowerCase();
      const isRandomThree = ["aleatoire", "random", "3", "auto"].includes(modeArg);

      if (isRandomThree) {
        const shuffled = [...opponents].sort(() => Math.random() - 0.5).slice(0, 3);
        const results = [];
        for (const opp of shuffled) {
          const r = await executeSingleAttack(api, usersData, event.senderID, opp.userID, event.threadID);
          if (r.skippedShield) {
            results.push(`• *${stylizeText(r.defenderName)}* : ${stylizeText("Protégé par un bouclier")}`);
          } else {
            results.push(
              `• *${stylizeText(r.defenderName)}* : ${stylizeText(r.attackerWon ? `Victoire (+${r.lootPoints + 5} pts)` : `Défaite (-${r.lootPoints} pts)`)}`
            );
          }
        }

        return api.sendMessage(
          `⚔️ *${stylizeText(`Raid éclair sur ${shuffled.length} joueur(s) aléatoire(s)`)}*\n\n` +
          results.join("\n"),
          event.threadID,
          event.messageID
        );
      }

      const listForMenu = opponents.slice(0, 10);
      const lines = listForMenu.map((u, idx) => {
        const k = u.data.toursKingdom;
        const shieldTag = hasActiveShield(k) ? " [🔰 Bouclier]" : "";
        return `${idx + 1}. *${stylizeText(k.name || u.name || "Joueur")}* — ${stylizeText(`Château Nv.${k.castleLv} | Sécurité Nv.${k.securityLv} | ${k.points} pts`)}${shieldTag}`;
      });

      const msgText =
        `⚔️ *${stylizeText("Choisis un joueur à attaquer")}*\n` +
        `${stylizeText("Réponds (Reply) à ce message avec le numéro (ex: 1) pour lancer l'attaque.")}\n` +
        `${stylizeText("Ou tape : tours attaque aleatoire (pour attaquer 3 joueurs)")}\n\n` +
        lines.join("\n");

      return api.sendMessage(msgText, event.threadID, (err, info) => {
        if (err || !info) return;
        activeAttackMenus.set(info.messageID, {
          attackerID: event.senderID,
          targets: listForMenu.map((u) => u.userID)
        });
        global.GoatBot.onReply.set(info.messageID, {
          commandName: module.exports.config.name,
          messageID: info.messageID,
          author: event.senderID
        });
      }, event.messageID);
    }

    const homeText =
      `${formatKingdomCard(kingdom)}\n\n` +
      `📌 *${stylizeText("Commandes")} :*\n` +
      `• ${stylizeText("tours recolte — Récolter tes récompenses du jour")}\n` +
      `• ${stylizeText("tours buy [montant] — Acheter des points (1 fois/jour)")}\n` +
      `• ${stylizeText("tours up <terres|chateau|armee|securite> — Améliorer")}\n` +
      `• ${stylizeText("tours stats — Stats & attaques reçues")}\n` +
      `• ${stylizeText("tours top — Classement des royaumes")}\n` +
      `• ${stylizeText("tours attaque — Choisir un joueur ou 3 aléatoires")}`;

    return sendWithCanvas(api, homeText, event.threadID, event.messageID, kingdom, event.senderID);
  },

  onReply: async function ({ api, event, Reply, usersData }) {
    const menu = activeAttackMenus.get(Reply.messageID);
    if (!menu) return;
    if (String(event.senderID) !== String(menu.attackerID)) return;

    const choice = parseInt((event.body || "").trim(), 10);
    if (!choice || choice < 1 || choice > menu.targets.length) {
      return api.sendMessage(
        stylizeText(`Choisis un numéro valide entre 1 et ${menu.targets.length}.`),
        event.threadID,
        event.messageID
      );
    }

    const defenderID = menu.targets[choice - 1];
    activeAttackMenus.delete(Reply.messageID);

    const res = await executeSingleAttack(api, usersData, event.senderID, defenderID, event.threadID);

    if (res.skippedShield) {
      return api.sendMessage(
        `🔰 ${stylizeText(`${res.defenderName} est actuellement protégé par un bouclier. Choisis une autre cible !`)}`,
        event.threadID,
        event.messageID
      );
    }

    return api.sendMessage(
      `⚔️ *${stylizeText("Rapport de bataille")}*\n` +
      `${stylizeText(`Tu as attaqué ${res.defenderName} (${res.time}).`)}\n` +
      `${res.attackerWon
        ? `🏆 ${stylizeText(`Victoire ! Tu as pillé +${res.lootPoints} points (+5 pts de gloire).`)}`
        : `💀 ${stylizeText(`Défaite ! Les défenses de ${res.defenderName} t'ont repoussé (-${res.lootPoints} points).`)}`}`,
      event.threadID,
      event.messageID
    );
  }
};
                            
