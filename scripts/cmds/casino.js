const { createCanvas } = require('canvas');
const fs = require('fs-extra');
const path = require('path');
const GIFEncoder = require('gif-encoder-2');

const MIN_BET = 1;
const MAX_BET = 1e93; // 1Tg (10^93)
const DEFAULT_BET = 10_000;

if (!global.blackjackData) global.blackjackData = new Map();

const ECONOMY_SUFFIX_MAP = {
  k: 1e3,   m: 1e6,   b: 1e9,   t: 1e12,
  q: 1e15,  qa: 1e15, qi: 1e18, sx: 1e21, sp: 1e24,
  oc: 1e27, no: 1e30, dc: 1e33, ud: 1e36,
  dd: 1e39, td: 1e42, qad: 1e45, qid: 1e48,
  sxd: 1e51, spd: 1e54, ocd: 1e57, nod: 1e60,
  vg: 1e63, uv: 1e66, dv: 1e69, tv: 1e72,
  qav: 1e75, qiv: 1e78, sxv: 1e81, spv: 1e84,
  ocv: 1e87, nov: 1e90, tg: 1e93
};

const ECONOMY_UNITS = [
  { value: 1e93, suffix: "Tg" },
  { value: 1e90, suffix: "Nov" },
  { value: 1e87, suffix: "Ocv" },
  { value: 1e84, suffix: "Spv" },
  { value: 1e81, suffix: "Sxv" },
  { value: 1e78, suffix: "Qiv" },
  { value: 1e75, suffix: "Qav" },
  { value: 1e72, suffix: "Tv" },
  { value: 1e69, suffix: "Dv" },
  { value: 1e66, suffix: "Uv" },
  { value: 1e63, suffix: "Vg" },
  { value: 1e60, suffix: "Nod" },
  { value: 1e57, suffix: "Ocd" },
  { value: 1e54, suffix: "Spd" },
  { value: 1e51, suffix: "Sxd" },
  { value: 1e48, suffix: "Qid" },
  { value: 1e45, suffix: "Qad" },
  { value: 1e42, suffix: "Td" },
  { value: 1e39, suffix: "Dd" },
  { value: 1e36, suffix: "Ud" },
  { value: 1e33, suffix: "Dc" },
  { value: 1e30, suffix: "No" },
  { value: 1e27, suffix: "Oc" },
  { value: 1e24, suffix: "Sp" },
  { value: 1e21, suffix: "Sx" },
  { value: 1e18, suffix: "Qi" },
  { value: 1e15, suffix: "Qa" },
  { value: 1e12, suffix: "T" },
  { value: 1e9,  suffix: "B" },
  { value: 1e6,  suffix: "M" },
  { value: 1e3,  suffix: "K" }
];

const slotSymbols = [
  { emoji: "🍒", mult3: 10, mult2: 2 }, { emoji: "🍋", mult3: 15, mult2: 2 },
  { emoji: "🍇", mult3: 25, mult2: 3 }, { emoji: "🍉", mult3: 40, mult2: 3 },
  { emoji: "💎", mult3: 100, mult2: 5 }, { emoji: "7️⃣", mult3: 250, mult2: 8 }
];
const colors = {
  red: [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36],
  black: [2,4,6,8,10,11,13,15,17,20,22,24,26,28,29,31,33,35]
};
const suits = ["♠", "♥", "♦", "♣"];
const values = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const rouletteNumbers = [0,28,9,26,30,11,7,20,32,17,5,22,34,15,3,24,36,13,1,0,27,10,25,29,12,8,19,31,18,6,21,33,16,4,23,35,14,2];

function formatMoney(amount) {
  if (isNaN(amount) || amount === null || amount === undefined) return "0$";
  amount = Number(amount);
  if (!isFinite(amount)) return amount > 0 ? "∞$" : "-∞$";

  if (typeof global.formatMoney === "function") {
    const formatted = global.formatMoney(amount);
    return String(formatted).endsWith("$") ? String(formatted) : `${formatted}$`;
  }

  const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
    ? global.ECONOMY_UNITS.map((u) => ({ value: u.value, suffix: u.suffix || u.symbol }))
    : ECONOMY_UNITS;

  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const scale = units.find((s) => abs >= s.value);
  if (scale) {
    const scaled = (abs / scale.value).toFixed(2).replace(/\.?0+$/, "");
    return `${sign}${scaled}${scale.suffix}$`;
  }
  return `${sign}${Math.floor(abs).toLocaleString("en-US")}$`;
}

function parseBet(input, balance = 0) {
  if (!input || !String(input).trim()) return DEFAULT_BET;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");
  if (["all", "tout", "max"].includes(cleaned)) return Math.min(Math.floor(balance), MAX_BET);
  if (["half", "moitie", "moitié", "demi"].includes(cleaned)) return Math.floor(balance / 2);

  if (typeof global.parseAmount === "function") {
    const parsedGlobal = global.parseAmount(cleaned);
    if (Number.isFinite(parsedGlobal)) return Math.floor(parsedGlobal);
  }

  const match = cleaned.match(/^(\d+(?:\.\d+)?)(tg|nov|ocv|spv|sxv|qiv|qav|qad|qid|sxd|spd|ocd|nod|qa|qi|sx|sp|oc|no|dc|ud|dd|td|vg|uv|dv|tv|k|m|b|t|q)?$/i);
  if (!match) return NaN;
  let num = parseFloat(match[1]);
  const suffix = (match[2] || "").toLowerCase();

  const suffixMap = global.ECONOMY_SUFFIX_MAP && typeof global.ECONOMY_SUFFIX_MAP === "object"
    ? { ...ECONOMY_SUFFIX_MAP, ...global.ECONOMY_SUFFIX_MAP }
    : ECONOMY_SUFFIX_MAP;

  if (suffix && suffixMap[suffix]) num *= suffixMap[suffix];
  return Number.isFinite(num) ? Math.floor(num) : NaN;
}

function drawCard() {
  return `${values[Math.floor(Math.random() * values.length)]}${suits[Math.floor(Math.random() * suits.length)]}`;
}

function handValue(hand) {
  let total = 0, aces = 0;
  for (const card of hand) {
    if (typeof card !== "string" || card === "facedown") continue;
    const v = card.slice(0, -1);
    if (v === "A") { aces++; total += 11; }
    else if (["K", "Q", "J"].includes(v)) total += 10;
    else total += parseInt(v, 10) || 0;
  }
  while (total > 21 && aces-- > 0) total -= 10;
  return total;
}

function registerReplyHandler(messageID, payload) {
  for (const store of [global.GoatBot?.onReply, global.SizuBot?.onReply, global.client?.onReply]) {
    if (store && typeof store.set === "function") store.set(messageID, payload);
  }
}

async function safeUnlink(filePath) {
  try { if (filePath && await fs.pathExists(filePath)) await fs.unlink(filePath); } catch (_) {}
}

function drawCardCanvas(ctx, card, x, y, width, height) {
  const suit = card.slice(-1);
  const value = card.slice(0, -1);
  const color = (suit === "♥" || suit === "♦") ? "#B91C1C" : "#111827";
  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.floor(width * 0.28)}px Arial`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(value, x + 10, y + 8);
  ctx.font = `bold ${Math.floor(width * 0.42)}px Arial`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(suit, x + width / 2, y + height * 0.56);
  ctx.restore();
}

async function createBlackjackCanvas(playerHand, dealerHand, status, betLabel = "") {
  const canvas = createCanvas(820, 520);
  const ctx = canvas.getContext("2d");
  const grd = ctx.createRadialGradient(410, 260, 20, 410, 260, 520);
  grd.addColorStop(0, "#065f46");
  grd.addColorStop(1, "#022c22");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 820, 520);
  ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 792, 492);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fde68a";
  ctx.font = "bold 20px Arial";
  ctx.fillText(`CASINO BLACKJACK${betLabel ? `  •  MISE : ${betLabel}` : ""}`, 410, 38);
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.font = "bold 22px Arial";
  ctx.fillText(`Croupier (${handValue(dealerHand)})`, 410, 72);
  const cardWidth = 84, cardHeight = 124, cardGap = 18;
  const dealerStartX = 410 - (dealerHand.length * (cardWidth + cardGap) - cardGap) / 2;
  dealerHand.forEach((card, i) => {
    const cx = dealerStartX + i * (cardWidth + cardGap);
    if (card === "facedown") {
      ctx.fillStyle = "#991b1b";
      ctx.strokeStyle = "#fca5a5";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx, 92, cardWidth, cardHeight, 10);
      ctx.fill();
      ctx.stroke();
    } else drawCardCanvas(ctx, card, cx, 92, cardWidth, cardHeight);
  });
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px Arial";
  ctx.fillText(`Votre main (${handValue(playerHand)})`, 410, 262);
  const playerStartX = 410 - (playerHand.length * (cardWidth + cardGap) - cardGap) / 2;
  playerHand.forEach((card, i) => drawCardCanvas(ctx, card, playerStartX + i * (cardWidth + cardGap), 282, cardWidth, cardHeight));
  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 28px Arial";
  ctx.fillText(status, 410, 465);
  const outputPath = path.join(__dirname, "cache", `blackjack_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
  await fs.ensureDir(path.dirname(outputPath));
  fs.writeFileSync(outputPath, canvas.toBuffer("image/png"));
  return outputPath;
}

async function createRouletteGif(winningNumber, winningColor) {
  const canvasWidth = 500, canvasHeight = 500;
  const encoder = new GIFEncoder(canvasWidth, canvasHeight);
  const gifPath = path.join(__dirname, "cache", `roulette_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.gif`);
  await fs.ensureDir(path.dirname(gifPath));
  const gifStream = fs.createWriteStream(gifPath);
  encoder.createReadStream().pipe(gifStream);
  encoder.start();
  encoder.setRepeat(0);
  encoder.setDelay(60);
  encoder.setQuality(10);
  const canvas = createCanvas(canvasWidth, canvasHeight);
  const ctx = canvas.getContext("2d");
  const centerX = 250, centerY = 250, radius = 220, frameCount = 65, spinEndFrame = 48;
  const finalAngle = rouletteNumbers.indexOf(winningNumber) * (360 / 38);
  for (let i = 0; i < frameCount; i++) {
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    const progress = Math.min(i, spinEndFrame) / spinEndFrame;
    const wheelRotation = (1 - Math.pow(1 - progress, 4)) * (360 * 3 + finalAngle);
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate((wheelRotation * Math.PI) / 180);
    for (let j = 0; j < 38; j++) {
      const angle = j * ((2 * Math.PI) / 38);
      const num = rouletteNumbers[j];
      ctx.fillStyle = num === 0 ? "#059669" : colors.red.includes(num) ? "#B91C1C" : "#27272a";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, angle - Math.PI / 38, angle + Math.PI / 38);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 15px Arial";
      ctx.textAlign = "center";
      ctx.fillText(String(num), 0, -radius + 20);
      ctx.restore();
    }
    ctx.restore();
    const ballEased = 1 - Math.pow(1 - progress, 5);
    const ballRotation = -(360 * 6 * (1 - ballEased));
    let ballRadius = radius * (0.8 - 0.7 * ballEased);
    if (progress > 0.6) {
      const clatter = (progress - 0.6) / 0.4;
      ballRadius += Math.sin(clatter * Math.PI * 10) * (10 * (1 - clatter));
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.shadowColor = "#FFFFFF";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(centerX + ballRadius * Math.cos((ballRotation * Math.PI) / 180), centerY + ballRadius * Math.sin((ballRotation * Math.PI) / 180), 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (i === frameCount - 1) {
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
      ctx.fillStyle = winningColor === "red" ? "#EF4444" : winningColor === "black" ? "#FFFFFF" : "#10B981";
      ctx.font = "bold 78px Arial";
      ctx.textAlign = "center";
      ctx.fillText(String(winningNumber), 250, 235);
      ctx.font = "bold 28px Arial";
      ctx.fillText(winningColor.toUpperCase(), 250, 290);
    }
    encoder.addFrame(ctx);
  }
  encoder.finish();
  await new Promise((res) => gifStream.on("finish", res));
  return gifPath;
}
module.exports = {
  config: {
    name: "casino",
    aliases: ["cas", "gamble"],
    version: "3.1.0",
    author: "Mahi-- | enhanced by ST",
    countDown: 3,
    role: 0,
    shortDescription: { en: "Casino world with Slots, Blackjack, and Roulette (1$ to 1Tg)", fr: "Casino complet : Slots, Blackjack et Roulette (1$ à 1Tg)" },
    longDescription: { en: "Play Slots, interactive Blackjack, and animated Roulette.", fr: "Jouez aux Slots, au Blackjack interactif et à la Roulette animée." },
    category: "game",
    guide: { fr: "▸ `{pn} slots <montant|all|half>`\n▸ `{pn} blackjack <montant|all|half>`\n▸ `{pn} roulette <red|black|green> <montant|all|half>`\n💸 Mise : 1$ à 1Tg" }
  },

  onStart: async function ({ message, event, args, usersData }) {
    const { senderID } = event;
    const rawUser = (await usersData.get(senderID)) || { money: 0, data: {} };
    const currentMoney = typeof rawUser.money === "number" ? rawUser.money : 0;
    const game = (args[0] || "").toLowerCase();

    if (!["slots", "blackjack", "roulette"].includes(game)) {
      return message.reply(`🎲 Casino (1$ à 1Tg) :\n▸ \`casino slots <montant|all|half>\`\n▸ \`casino blackjack <montant|all|half>\`\n▸ \`casino roulette <red|black|green> <montant|all|half>\`\n▸ Solde : **${formatMoney(currentMoney)}**`);
    }

    if (game === "slots") {
      const bet = parseBet(args[1], currentMoney);
      if (isNaN(bet)) return message.reply("❌ Montant invalide.");
      if (bet < MIN_BET) return message.reply(`❌ Mise minimum : **${formatMoney(MIN_BET)}**.`);
      if (bet > MAX_BET) return message.reply(`❌ Mise maximum : **${formatMoney(MAX_BET)}**.`);
      if (currentMoney < bet) return message.reply(`❌ Solde insuffisant (${formatMoney(currentMoney)} < ${formatMoney(bet)}).`);

      const s1 = slotSymbols[Math.floor(Math.random() * slotSymbols.length)];
      const s2 = slotSymbols[Math.floor(Math.random() * slotSymbols.length)];
      const s3 = slotSymbols[Math.floor(Math.random() * slotSymbols.length)];
      let mult = 0;
      if (s1.emoji === s2.emoji && s2.emoji === s3.emoji) mult = s1.mult3;
      else if (s1.emoji === s2.emoji || s2.emoji === s3.emoji || s1.emoji === s3.emoji) {
        const pairSym = s1.emoji === s2.emoji ? s1 : s2.emoji === s3.emoji ? s2 : s1;
        mult = pairSym.mult2;
      }
      const grossWin = mult > 0 ? Math.floor(bet * mult) : 0;
      const netDelta = grossWin - bet;
      const newBalance = currentMoney + netDelta;
      await usersData.set(senderID, { ...rawUser, money: newBalance });
      return message.reply(`🎰 **[ ${s1.emoji} | ${s2.emoji} | ${s3.emoji} ]**\n▸ Mise : ${formatMoney(bet)}\n▸ ${mult > 0 ? `Gain : **+${formatMoney(grossWin)}** (${mult}x) | Net : **+${formatMoney(netDelta)}**` : `Perdu : **-${formatMoney(bet)}**`}\n▸ Solde : **${formatMoney(newBalance)}**`);
    }

    if (game === "blackjack") {
      const bet = parseBet(args[1], currentMoney);
      if (isNaN(bet)) return message.reply("❌ Montant invalide.");
      if (bet < MIN_BET) return message.reply(`❌ Mise minimum : **${formatMoney(MIN_BET)}**.`);
      if (bet > MAX_BET) return message.reply(`❌ Mise maximum : **${formatMoney(MAX_BET)}**.`);
      if (currentMoney < bet) return message.reply(`❌ Solde insuffisant (${formatMoney(currentMoney)} < ${formatMoney(bet)}).`);

      await usersData.set(senderID, { ...rawUser, money: currentMoney - bet });
      const playerHand = [drawCard(), drawCard()];
      const dealerHand = [drawCard(), drawCard()];
      global.blackjackData.set(String(senderID), { bet, playerHand, dealerHand, state: "playing" });
      const canvasPath = await createBlackjackCanvas(playerHand, [dealerHand[0], "facedown"], `Total : ${handValue(playerHand)} — 'hit' ou 'stand'`, formatMoney(bet));
      const sent = await message.reply({ body: `🃏 **BLACKJACK** (Mise : **${formatMoney(bet)}**) — Répondez **hit** ou **stand**.`, attachment: fs.createReadStream(canvasPath) });
      await safeUnlink(canvasPath);
      if (sent?.messageID) registerReplyHandler(sent.messageID, { commandName: this.config.name, messageID: sent.messageID, author: String(senderID) });
      return;
    }

    const choice = (args[1] || "").toLowerCase();
    if (!["red", "rouge", "black", "noir", "green", "vert", "0"].includes(choice)) {
      return message.reply("🎡 Choisissez : `red`, `black` ou `green` (0).");
    }
    const betRoulette = parseBet(args[2], currentMoney);
    if (isNaN(betRoulette)) return message.reply("❌ Montant invalide.");
    if (betRoulette < MIN_BET) return message.reply(`❌ Mise minimum : **${formatMoney(MIN_BET)}**.`);
    if (betRoulette > MAX_BET) return message.reply(`❌ Mise maximum : **${formatMoney(MAX_BET)}**.`);
    if (currentMoney < betRoulette) return message.reply(`❌ Solde insuffisant (${formatMoney(currentMoney)} < ${formatMoney(betRoulette)}).`);

    const normalizedChoice = ["red", "rouge"].includes(choice) ? "red" : ["black", "noir"].includes(choice) ? "black" : "green";
    const processingMessage = await message.reply("🎡 *La bille tourne...*");
    const ball = Math.floor(Math.random() * 37);
    const ballColor = ball === 0 ? "green" : colors.red.includes(ball) ? "red" : "black";
    const won = ballColor === normalizedChoice;
    const mult = ballColor === "green" ? 14 : 2;
    const payout = won ? betRoulette * mult : 0;
    const netDelta = won ? payout - betRoulette : -betRoulette;
    const newBalance = currentMoney + netDelta;
    await usersData.set(senderID, { ...rawUser, money: newBalance });
    const gifPath = await createRouletteGif(ball, ballColor);
    try { if (processingMessage?.messageID && typeof message.unsend === "function") await message.unsend(processingMessage.messageID); } catch (_) {}
    const colorEmoji = ballColor === "red" ? "🔴" : ballColor === "black" ? "⚫" : "🟢";
    await message.reply({
      body: `🎡 **ROULETTE** — **${ball} ${colorEmoji}** (${ballColor.toUpperCase()})\n▸ Pari : **${normalizedChoice.toUpperCase()}** (${formatMoney(betRoulette)})\n▸ ${won ? `Gain : **+${formatMoney(payout)}** (${mult}x) | Net : **+${formatMoney(netDelta)}**` : `Perte : **-${formatMoney(betRoulette)}**`}\n▸ Solde : **${formatMoney(newBalance)}**`,
      attachment: fs.createReadStream(gifPath)
    });
    await safeUnlink(gifPath);
  },

  onReply: async function ({ message, event, usersData, Reply }) {
    const { senderID, body } = event;
    if (Reply?.author && String(senderID) !== String(Reply.author)) return;
    const sessionKey = String(Reply?.author || senderID);
    const data = global.blackjackData.get(sessionKey);
    if (!data || data.state !== "playing") return;
    const move = (body || "").trim().toLowerCase();
    if (!["hit", "stand"].includes(move)) return;
    try { if (Reply?.messageID && typeof message.unsend === "function") await message.unsend(Reply.messageID); } catch (_) {}

    const user = (await usersData.get(sessionKey)) || { money: 0, data: {} };
    let money = typeof user.money === "number" ? user.money : 0;

    if (move === "hit") {
      data.playerHand.push(drawCard());
      const playerTotal = handValue(data.playerHand);
      if (playerTotal > 21) {
        data.state = "finished";
        global.blackjackData.delete(sessionKey);
        const canvasPath = await createBlackjackCanvas(data.playerHand, data.dealerHand, `BUST (${playerTotal}) — Perdu ${formatMoney(data.bet)}`, formatMoney(data.bet));
        await message.reply({ body: `💥 **BUST (${playerTotal})** — Perte : **-${formatMoney(data.bet)}** | Solde : **${formatMoney(money)}**`, attachment: fs.createReadStream(canvasPath) });
        await safeUnlink(canvasPath);
        return;
      }
      global.blackjackData.set(sessionKey, data);
      const canvasPath = await createBlackjackCanvas(data.playerHand, [data.dealerHand[0], "facedown"], `Total : ${playerTotal} — 'hit' ou 'stand'`, formatMoney(data.bet));
      const sent = await message.reply({ body: `🃏 **Total : ${playerTotal}** — Répondez **hit** ou **stand**.`, attachment: fs.createReadStream(canvasPath) });
      await safeUnlink(canvasPath);
      if (sent?.messageID) registerReplyHandler(sent.messageID, { commandName: this.config.name, messageID: sent.messageID, author: sessionKey });
      return;
    }

    const dealerDraw = [...data.dealerHand];
    while (handValue(dealerDraw) < 17) dealerDraw.push(drawCard());
    const playerTotal = handValue(data.playerHand);
    const dealerTotal = handValue(dealerDraw);
    data.state = "finished";
    global.blackjackData.delete(sessionKey);

    let statusText = "", summaryText = "";
    if (dealerTotal > 21 || playerTotal > dealerTotal) {
      const isNaturalBlackjack = playerTotal === 21 && data.playerHand.length === 2;
      const payout = isNaturalBlackjack ? Math.floor(data.bet * 2.5) : data.bet * 2;
      const netGain = payout - data.bet;
      money += payout;
      statusText = `VICTOIRE ! +${formatMoney(netGain)}`;
      summaryText = `🎉 **GAGNÉ !** (${playerTotal} vs ${dealerTotal}) — Net : **+${formatMoney(netGain)}**`;
    } else if (playerTotal === dealerTotal) {
      money += data.bet;
      statusText = "ÉGALITÉ — MISE REMBOURSÉE";
      summaryText = `🤝 **PUSH** (${playerTotal} partout) — Mise **${formatMoney(data.bet)}** rendue.`;
    } else {
      statusText = `CROUPIER GAGNE (-${formatMoney(data.bet)})`;
      summaryText = `😔 **PERDU** (${dealerTotal} vs ${playerTotal}) — Perte : **-${formatMoney(data.bet)}**`;
    }

    await usersData.set(sessionKey, { ...user, money });
    const canvasPath = await createBlackjackCanvas(dealerDraw, dealerDraw, statusText, formatMoney(data.bet));
    await message.reply({ body: `${summaryText}\n▸ Solde : **${formatMoney(money)}**`, attachment: fs.createReadStream(canvasPath) });
    await safeUnlink(canvasPath);
  }
};
