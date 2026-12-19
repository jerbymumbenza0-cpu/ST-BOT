const { createCanvas } = require("canvas");
const fs = require("fs");
const path = require("path");

const MIN_BET = 10;
const MAX_BET = 1e93; // 1Tg (10^93)
const DEFAULT_BET = 50;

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

function formatMoney(amount, withSymbol = true) {
	const num = Number(amount);
	const unitLabel = withSymbol ? " $" : "";
	if (!Number.isFinite(num)) return num > 0 ? `∞${unitLabel}` : `0${unitLabel}`;

	if (typeof global.formatMoney === "function") {
		const formatted = String(global.formatMoney(num));
		if (withSymbol) return formatted.endsWith("$") ? formatted : `${formatted} $`;
		return formatted.replace(/\s*\$$/, "");
	}

	const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
		? global.ECONOMY_UNITS.map((u) => ({ value: u.value, suffix: u.suffix || u.symbol }))
		: ECONOMY_UNITS;

	const sign = num < 0 ? "-" : "";
	const abs = Math.abs(num);
	const scale = units.find((s) => abs >= s.value);
	if (scale) {
		const scaled = (abs / scale.value).toFixed(2).replace(/\.?0+$/, "");
		return `${sign}${scaled}${scale.suffix}${unitLabel}`;
	}

	return `${sign}${Math.floor(abs).toLocaleString("en-US")}${unitLabel}`;
}

function parseBet(input, balance = 0) {
	if (!input || !String(input).trim()) return DEFAULT_BET;
	const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");

	if (["all", "tout", "max"].includes(cleaned)) {
		return Math.min(Math.floor(balance), MAX_BET);
	}
	if (["half", "moitie", "moitié", "demi"].includes(cleaned)) {
		return Math.floor(balance / 2);
	}

	if (typeof global.parseAmount === "function") {
		const parsedGlobal = global.parseAmount(cleaned);
		if (Number.isFinite(parsedGlobal)) return Math.floor(parsedGlobal);
	}

	const match = cleaned.match(/^(\d+(?:\.\d+)?)(tg|nov|ocv|spv|sxv|qiv|qav|qad|qid|sxd|spd|ocd|nod|qa|qi|sx|sp|oc|no|dc|ud|dd|td|vg|uv|dv|tv|k|m|b|t|q)?$/i);
	if (!match) return NaN;

	let value = parseFloat(match[1]);
	const suffix = (match[2] || "").toLowerCase();

	const suffixMap = global.ECONOMY_SUFFIX_MAP && typeof global.ECONOMY_SUFFIX_MAP === "object"
		? { ...ECONOMY_SUFFIX_MAP, ...global.ECONOMY_SUFFIX_MAP }
		: ECONOMY_SUFFIX_MAP;

	if (suffix && suffixMap[suffix]) {
		value *= suffixMap[suffix];
	}

	return Number.isFinite(value) ? Math.floor(value) : NaN;
}

module.exports = {
	config: {
		name: "roulette",
		version: "1.1.0",
		author: "Gemini",
		countDown: 10,
		role: 0,
		shortDescription: {
			en: "Neon Canvas target game (up to 1Tg)",
			fr: "Jeu de cibles néon en Canvas (jusqu'à 1Tg)"
		},
		longDescription: {
			en: "Pick a target slot (1 to 6) on a generated Canvas board to win points or hit a trap!",
			fr: "Choisis une case (1 à 6) sur un plateau généré en Canvas pour gagner des points ou éviter un piège !"
		},
		category: "game",
		guide: {
			en: "{pn} [points|all|half]",
			fr: "{pn} [mise_points|all|half]"
		}
	},

	onStart: async function ({ event, args, message, usersData }) {
		const senderID = event.senderID;

		let userMoney = null;
		if (usersData && typeof usersData.get === "function") {
			const userData = await usersData.get(senderID);
			if (userData && typeof userData.money === "number") {
				userMoney = userData.money;
			}
		}

		const bet = parseBet(args[0], userMoney || 0);
		if (Number.isNaN(bet)) {
			return message.reply("❌ Montant invalide ! Exemples : `roulette 500`, `roulette 50k`, `roulette 10qa`, `roulette 1tg`, `roulette all`");
		}
		if (bet < MIN_BET) {
			return message.reply(`❌ Mise minimum : **${formatMoney(MIN_BET, false)} pts**.`);
		}
		if (bet > MAX_BET) {
			return message.reply(`❌ Mise maximum : **${formatMoney(MAX_BET, false)} pts**.`);
		}

		if (typeof userMoney === "number" && userMoney < bet) {
			return message.reply(`❌ Tu n'as pas assez de points ! Solde actuel : ${formatMoney(userMoney, false)} pts (Mise : ${formatMoney(bet, false)} pts).`);
		}

		const pool = [
			{ label: "x1.5", mult: 1.5, color: "#00f5d4", isTrap: false },
			{ label: "x2.0", mult: 2.0, color: "#00bbf9", isTrap: false },
			{ label: "x3.0", mult: 3.0, color: "#fee440", isTrap: false },
			{ label: "JACKPOT x5", mult: 5.0, color: "#ff70a6", isTrap: false },
			{ label: "PIÈGE", mult: 0, color: "#ff2a55", isTrap: true },
			{ label: "PIÈGE", mult: 0, color: "#ff2a55", isTrap: true }
		];

		for (let i = pool.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[pool[i], pool[j]] = [pool[j], pool[i]];
		}

		const slots = pool.map((item, idx) => ({
			num: idx + 1,
			...item
		}));

		const tempDir = path.join(__dirname, "cache");
		if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
		const imgPath = path.join(tempDir, `roulette_${senderID}_${Date.now()}.png`);

		try {
			const buffer = renderBoardCanvas({
				title: "CYBER ROULETTE",
				subtitle: `Joueur ID: ${senderID}  •  Mise: ${formatMoney(bet, false)} pts`,
				slots,
				revealedIndex: null
			});
			fs.writeFileSync(imgPath, buffer);

			const sentMsg = await message.reply({
				body:
					`🎮 **CYBER ROULETTE**\n` +
					`💰 Mise : **${formatMoney(bet, false)} pts**\n` +
					`🎯 Réponds à ce message avec un chiffre de **1 à 6** pour tirer sur une case !`,
				attachment: fs.createReadStream(imgPath)
			});

			global.GoatBot.onReply.set(sentMsg.messageID, {
				commandName: module.exports.config.name,
				messageID: sentMsg.messageID,
				author: senderID,
				bet,
				slots,
				imgPath
			});
		} catch (err) {
			if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
			return message.reply(`⚠️ Erreur lors de la génération du jeu : ${err.message}`);
		}
	},

	onReply: async function ({ event, message, Reply, usersData }) {
		const { author, bet, slots, imgPath } = Reply;

		if (event.senderID !== author) {
			return message.reply("🚫 Seul le joueur qui a lancé la partie peut choisir une case !");
		}

		const choice = parseInt(event.body.trim(), 10);
		if (isNaN(choice) || choice < 1 || choice > 6) {
			return message.reply("🔢 Choisis un numéro valide entre **1** et **6**.");
		}

		const pickedIndex = choice - 1;
		const pickedSlot = slots[pickedIndex];
		const winPoints = pickedSlot.isTrap ? 0 : Math.round(bet * pickedSlot.mult);
		const resultImgPath = path.join(
			path.dirname(imgPath),
			`roulette_res_${author}_${Date.now()}.png`
		);

		try {
			const buffer = renderBoardCanvas({
				title: pickedSlot.isTrap ? "💥 PIÈGE DÉCLENCHÉ !" : "🏆 RÉSULTAT DÉVOILÉ !",
				subtitle: pickedSlot.isTrap
					? `Case #${choice} : Tu perds ${formatMoney(bet, false)} pts !`
					: `Case #${choice} : ${pickedSlot.label} (+${formatMoney(winPoints, false)} pts)`,
				slots,
				revealedIndex: pickedIndex
			});
			fs.writeFileSync(resultImgPath, buffer);

			let balanceNote = "";
			if (usersData && typeof usersData.get === "function" && typeof usersData.set === "function") {
				const userData = await usersData.get(author);
				if (userData && typeof userData.money === "number") {
					const netChange = pickedSlot.isTrap ? -bet : (winPoints - bet);
					const newMoney = Math.max(0, userData.money + netChange);
					await usersData.set(author, { ...userData, money: newMoney });
					balanceNote = `\n💳 Nouveau solde : **${formatMoney(newMoney, false)} pts**`;
				}
			}

			const statusText = pickedSlot.isTrap
				? `💀 **Aïe !** La case **#${choice}** était un piège. Tu perds **${formatMoney(bet, false)} pts**.`
				: `🎉 **Bravo !** La case **#${choice}** t'offre **${pickedSlot.label}**, soit **+${formatMoney(winPoints, false)} pts** !`;

			await message.reply({
				body: `${statusText}${balanceNote}`,
				attachment: fs.createReadStream(resultImgPath)
			});

			global.GoatBot.onReply.delete(Reply.messageID);
		} catch (err) {
			await message.reply(`⚠️ Erreur lors de l'affichage du résultat : ${err.message}`);
		} finally {
			for (const file of [imgPath, resultImgPath]) {
				if (file && fs.existsSync(file)) {
					try { fs.unlinkSync(file); } catch (_) {}
				}
			}
		}
	}
};

function renderBoardCanvas({ title, subtitle, slots, revealedIndex }) {
	const width = 900;
	const height = 540;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext("2d");

	const bgGrad = ctx.createLinearGradient(0, 0, width, height);
	bgGrad.addColorStop(0, "#0b0f19");
	bgGrad.addColorStop(0.5, "#131b2e");
	bgGrad.addColorStop(1, "#090d16");
	ctx.fillStyle = bgGrad;
	ctx.fillRect(0, 0, width, height);

	ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
	ctx.lineWidth = 1;
	for (let x = 0; x < width; x += 40) {
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x, height);
		ctx.stroke();
	}
	for (let y = 0; y < height; y += 40) {
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(width, y);
		ctx.stroke();
	}

	ctx.strokeStyle = "#00f5d4";
	ctx.lineWidth = 3;
	roundRect(ctx, 18, 18, width - 36, height - 36, 20);
	ctx.stroke();

	ctx.fillStyle = "#ffffff";
	ctx.font = "bold 36px sans-serif";
	ctx.textAlign = "center";
	ctx.fillText(title, width / 2, 72);

	ctx.fillStyle = "#94a3b8";
	ctx.font = "20px sans-serif";
	ctx.fillText(subtitle, width / 2, 108);

	const cols = 3;
	const cardW = 240;
	const cardH = 155;
	const gapX = 30;
	const gapY = 26;
	const startX = (width - (cols * cardW + (cols - 1) * gapX)) / 2;
	const startY = 142;

	slots.forEach((slot, idx) => {
		const col = idx % cols;
		const row = Math.floor(idx / cols);
		const x = startX + col * (cardW + gapX);
		const y = startY + row * (cardH + gapY);

		const isPicked = revealedIndex === idx;
		const showAll = revealedIndex !== null;

		ctx.save();
		if (isPicked) {
			ctx.shadowColor = slot.color;
			ctx.shadowBlur = 24;
			ctx.fillStyle = "#1e293b";
			ctx.strokeStyle = slot.color;
			ctx.lineWidth = 4;
		} else if (showAll) {
			ctx.fillStyle = "rgba(30, 41, 59, 0.55)";
			ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
			ctx.lineWidth = 2;
		} else {
			ctx.fillStyle = "#182235";
			ctx.strokeStyle = "#334155";
			ctx.lineWidth = 2;
		}

		roundRect(ctx, x, y, cardW, cardH, 16);
		ctx.fill();
		ctx.stroke();
		ctx.restore();

		ctx.fillStyle = isPicked ? slot.color : "#64748b";
		ctx.font = "bold 18px sans-serif";
		ctx.textAlign = "left";
		ctx.fillText(`CASE #${slot.num}`, x + 16, y + 30);

		ctx.textAlign = "center";
		if (!showAll) {
			ctx.fillStyle = "#e2e8f0";
			ctx.font = "bold 42px sans-serif";
			ctx.fillText("?", x + cardW / 2, y + 96);

			ctx.fillStyle = "#64748b";
			ctx.font = "14px sans-serif";
			ctx.fillText("Réponds avec ce numéro", x + cardW / 2, y + 128);
		} else {
			ctx.fillStyle = isPicked ? slot.color : "#cbd5e1";
			ctx.font = slot.label.length > 7 ? "bold 26px sans-serif" : "bold 32px sans-serif";
			ctx.fillText(slot.label, x + cardW / 2, y + 92);

			ctx.fillStyle = isPicked ? "#ffffff" : "#94a3b8";
			ctx.font = "15px sans-serif";
			ctx.fillText(
				isPicked ? "TON CHOIX" : slot.isTrap ? "Piège évité" : "Non choisi",
				x + cardW / 2,
				y + 126
			);
		}
	});

	return canvas.toBuffer("image/png");
}

function roundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}
