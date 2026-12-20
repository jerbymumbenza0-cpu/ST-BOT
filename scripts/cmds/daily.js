const fs = require("fs");
const path = require("path");
const moment = require("moment-timezone");
const { createCanvas, loadImage } = require("canvas");

const ECONOMY_SUFFIX_LIST = [
	"K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No",               // 1 - 10
	"Dc", "UDc", "DDc", "TDc", "QaDc", "QiDc", "SxDc", "SpDc", "OcDc", "NoDc", // 11 - 20
	"Vg", "UVg", "DVg", "TVg", "QaVg", "QiVg", "SxVg", "SpVg", "OcVg", "NoVg", // 21 - 30
	"Tg", "UTg", "DTg", "TTg", "QaTg", "QiTg", "SxTg", "SpTg", "OcTg", "NoTg"  // 31 - 40
];

const ECONOMY_SUFFIX_ALIASES = {
	sa: "sx"
};

const ECONOMY_SUFFIX_MAP = (() => {
	const map = {};
	ECONOMY_SUFFIX_LIST.forEach((symbol, idx) => {
		map[symbol.toLowerCase()] = Math.pow(10, (idx + 1) * 3);
	});
	for (const [alias, target] of Object.entries(ECONOMY_SUFFIX_ALIASES)) {
		if (map[target]) map[alias] = map[target];
	}
	return map;
})();

const CANONICAL_ECONOMY_UNITS = ECONOMY_SUFFIX_LIST
	.map((symbol, idx) => ({
		value: Math.pow(10, (idx + 1) * 3),
		symbol
	}))
	.reverse();

function parseDailyAmount(raw) {
	if (typeof global.parseAmount === "function") {
		const parsedGlobal = global.parseAmount(raw);
		if (Number.isFinite(parsedGlobal)) return parsedGlobal;
	}
	if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
	const cleaned = String(raw || "").trim().replace(/\s+/g, "").replace(",", ".");
	const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,6})$/);
	if (!match) return NaN;
	const value = Number(match[1]);
	const suffix = match[2].toLowerCase();
	if (!Number.isFinite(value)) return NaN;
	if (!suffix) return value;
	const mult = ECONOMY_SUFFIX_MAP[suffix];
	return mult ? value * mult : NaN;
}

function formatMoney(amount) {
	if (typeof global.formatMoney === "function") {
		return global.formatMoney(amount);
	}
	const n = Number(amount);
	if (!Number.isFinite(n)) return "0";
	const sign = n < 0 ? "-" : "";
	const abs = Math.abs(n);

	const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
		? global.ECONOMY_UNITS.map((u) => ({ value: u.value, symbol: u.symbol || u.suffix }))
		: CANONICAL_ECONOMY_UNITS;

	for (const unit of units) {
		if (abs >= unit.value) {
			return `${sign}${(abs / unit.value).toFixed(2).replace(/\.?0+$/, "")}${unit.symbol}`;
		}
	}
	return `${sign}${Math.round(abs).toLocaleString("fr-FR")}`;
}

const avatarCache = new Map();

async function getAvatarBuffer(userID) {
	const key = String(userID);
	if (avatarCache.has(key)) return avatarCache.get(key);

	const url = `https://graph.facebook.com/${key}/picture?width=256&height=256&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;
	const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
	if (!res.ok) throw new Error("Impossible de charger l'avatar");
	const buf = Buffer.from(await res.arrayBuffer());

	avatarCache.set(key, buf);
	setTimeout(() => avatarCache.delete(key), 60000);
	return buf;
}

function fitText(ctx, text, maxWidth, startSize, minSize, weight = "") {
	const clean = String(text || "").trim();
	let size = startSize;
	ctx.font = `${weight ? `${weight} ` : ""}${size}px Sans`;
	while (size > minSize && ctx.measureText(clean).width > maxWidth) {
		size -= 2;
		ctx.font = `${weight ? `${weight} ` : ""}${size}px Sans`;
	}
	let out = clean;
	while (out.length > 1 && ctx.measureText(out).width > maxWidth) {
		out = `${out.slice(0, -2)}…`;
	}
	return out;
}

function splitNameIntoTwoLines(ctx, name, maxWidth, fontSize, weight = "bold") {
	const clean = String(name || "Membre").trim().replace(/\s+/g, " ");
	ctx.font = `${weight ? `${weight} ` : ""}${fontSize}px Sans`;

	if (ctx.measureText(clean).width <= maxWidth) {
		return [clean];
	}

	const words = clean.split(" ");
	if (words.length === 1) {
		return [fitText(ctx, clean, maxWidth, fontSize, 11, weight)];
	}

	let bestSplit = [words.slice(0, -1).join(" "), words[words.length - 1]];
	let bestDiff = Infinity;

	for (let i = 1; i < words.length; i++) {
		const line1 = words.slice(0, i).join(" ");
		const line2 = words.slice(i).join(" ");
		const w1 = ctx.measureText(line1).width;
		const w2 = ctx.measureText(line2).width;
		const diff = Math.abs(w1 - w2);
		if (diff < bestDiff) {
			bestDiff = diff;
			bestSplit = [line1, line2];
		}
	}

	return [
		fitText(ctx, bestSplit[0], maxWidth, fontSize, 11, weight),
		fitText(ctx, bestSplit[1], maxWidth, fontSize, 11, weight)
	];
}

function drawMultilineCenteredName(ctx, name, cx, topY, maxWidth, color, fontSize = 14) {
	const lines = splitNameIntoTwoLines(ctx, name, maxWidth, fontSize, "bold");
	ctx.save();
	ctx.textAlign = "center";
	ctx.fillStyle = color;
	ctx.font = `bold ${fontSize}px Sans`;
	ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
	ctx.shadowBlur = 4;

	lines.forEach((line, idx) => {
		ctx.fillText(line, cx, topY + idx * (fontSize + 4));
	});
	ctx.restore();
}

function drawRoundedRect(ctx, x, y, w, h, r) {
	const radius = Math.min(r, w / 2, h / 2);
	ctx.beginPath();
	ctx.moveTo(x + radius, y);
	ctx.arcTo(x + w, y, x + w, y + h, radius);
	ctx.arcTo(x + w, y + h, x, y + h, radius);
	ctx.arcTo(x, y + h, x, y, radius);
	ctx.arcTo(x, y, x + w, y, radius);
	ctx.closePath();
}

function drawCyberGrid(ctx, w, h, color, step = 28) {
	ctx.save();
	ctx.strokeStyle = color;
	ctx.lineWidth = 1;
	for (let x = 0; x <= w; x += step) {
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x, h);
		ctx.stroke();
	}
	for (let y = 0; y <= h; y += step) {
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(w, y);
		ctx.stroke();
	}
	ctx.restore();
}

function drawAvatarCircle(ctx, img, cx, cy, radius, borderColor, glowColor) {
	ctx.save();
	ctx.shadowColor = glowColor;
	ctx.shadowBlur = 16;
	ctx.beginPath();
	ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
	ctx.strokeStyle = borderColor;
	ctx.lineWidth = 2;
	ctx.stroke();

	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.strokeStyle = borderColor;
	ctx.lineWidth = 3.5;
	ctx.stroke();
	ctx.restore();

	ctx.save();
	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.clip();
	if (img) {
		ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
	} else {
		ctx.fillStyle = "#1e293b";
		ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
	}
	ctx.restore();

	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.strokeStyle = "#ffffff";
	ctx.lineWidth = 2.5;
	ctx.stroke();
}

function drawWeekCalendarBar(ctx, x, y, w, h, activeDayIndex, { borderCol, accentCol, glowRgba }) {
	const daysShort = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"];
	const gap = 8;
	const slotW = (w - gap * (daysShort.length - 1)) / daysShort.length;

	ctx.save();
	drawRoundedRect(ctx, x - 8, y - 6, w + 16, h + 12, 16);
	ctx.fillStyle = "rgba(5, 13, 28, 0.78)";
	ctx.fill();
	ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
	ctx.lineWidth = 1.2;
	ctx.stroke();

	for (let i = 0; i < daysShort.length; i++) {
		const sx = x + i * (slotW + gap);
		const isSelected = i === activeDayIndex;

		ctx.save();
		if (isSelected) {
			ctx.shadowColor = glowRgba;
			ctx.shadowBlur = 16;
		}
		drawRoundedRect(ctx, sx, y, slotW, h, 11);
		if (isSelected) {
			const grad = ctx.createLinearGradient(sx, y, sx, y + h);
			grad.addColorStop(0, accentCol);
			grad.addColorStop(1, borderCol);
			ctx.fillStyle = grad;
			ctx.fill();
			ctx.strokeStyle = "#ffffff";
			ctx.lineWidth = 2;
			ctx.stroke();
		} else {
			ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
			ctx.fill();
			ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
			ctx.lineWidth = 1;
			ctx.stroke();
		}
		ctx.restore();

		if (isSelected) {
			ctx.save();
			ctx.fillStyle = "#ffffff";
			ctx.beginPath();
			ctx.arc(sx + slotW / 2, y - 8, 3.5, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		}

		ctx.textAlign = "center";
		ctx.fillStyle = isSelected ? "#030712" : "#cbd5e1";
		ctx.font = isSelected ? "bold 13px Sans" : "bold 12px Sans";
		ctx.fillText(daysShort[i], sx + slotW / 2, y + h / 2 + 4.5);
	}
	ctx.restore();
}

async function renderCanvasToFile(w, h, prefix, phase, drawFn) {
	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	drawFn(ctx, phase);

	const filePath = path.join(
		cacheDir,
		`${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`
	);
	await fs.promises.writeFile(filePath, canvas.toBuffer("image/png"));
	return filePath;
}
function renderGiftRewardFrame(
	ctx,
	w,
	h,
	img,
	{ userName, coinText, expText, streak, dailyBoostPercent, chancePercent, isBonus, dayLabel, activeDayIndex, timeStr },
	phase = 0.25
) {
	const pulse = 0.65 + 0.35 * Math.sin(phase * Math.PI * 2);
	const borderCol = isBonus ? "#38bdf8" : "#22d3ee";
	const accentCol = isBonus ? "#93c5fd" : "#67e8f9";
	const glowRgba = `rgba(56, 189, 248, ${(0.34 * pulse).toFixed(2)})`;

	const bg = ctx.createLinearGradient(0, 0, w, h);
	bg.addColorStop(0, "#030712");
	bg.addColorStop(0.5, isBonus ? "#092547" : "#061b38");
	bg.addColorStop(1, "#03060f");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	drawCyberGrid(ctx, w, h, "rgba(56, 189, 248, 0.06)", 32);

	for (let i = 0; i < 18; i++) {
		const px = ((i * 53 + phase * 80) % (w - 24)) + 12;
		const py = h - (((i * 37 + phase * h * 1.1) % (h - 20)) + 10);
		const a = 0.25 + 0.65 * Math.abs(Math.sin(phase * Math.PI * 2 + i));
		ctx.fillStyle =
			i % 2 === 0
				? `rgba(56, 189, 248, ${a.toFixed(2)})`
				: `rgba(147, 197, 253, ${a.toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(px, py, 1.6 + (i % 2) * 0.7, 0, Math.PI * 2);
		ctx.fill();
	}

	ctx.save();
	ctx.shadowColor = borderCol;
	ctx.shadowBlur = 14 + pulse * 6;
	drawRoundedRect(ctx, 10, 10, w - 20, h - 20, 22);
	ctx.strokeStyle = borderCol;
	ctx.lineWidth = 3;
	ctx.stroke();
	ctx.restore();

	const miniRadius = 24;
	const miniCx = w - 44;
	const miniCy = 44;
	drawAvatarCircle(ctx, img, miniCx, miniCy, miniRadius, borderCol, glowRgba);

	ctx.save();
	ctx.textAlign = "right";
	ctx.fillStyle = "#e0f2fe";
	ctx.font = "bold 16px Sans";
	ctx.fillText(timeStr, miniCx - miniRadius - 14, miniCy + 6);
	ctx.restore();

	const leftX = 28;
	const topTitleMaxW = w - 190;
	ctx.save();
	ctx.textAlign = "left";
	ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
	ctx.shadowBlur = 5;

	const mainTitle = isBonus
		? `JACKPOT DU ${String(dayLabel).toUpperCase()} PRIS AVEC SUCCÈS`
		: `DAILY DU ${String(dayLabel).toUpperCase()} PRIS AVEC SUCCÈS`;

	ctx.fillStyle = accentCol;
	ctx.fillText(fitText(ctx, mainTitle, topTitleMaxW, 20, 14, "bold"), leftX, 46);
	ctx.restore();

	drawWeekCalendarBar(ctx, 28, 72, w - 56, 36, activeDayIndex, {
		borderCol,
		accentCol,
		glowRgba
	});

	const bx = 28;
	const by = 124;
	const bw = w - 56;
	const bh = h - by - 22;

	ctx.save();
	drawRoundedRect(ctx, bx, by, bw, bh, 16);
	ctx.fillStyle = "rgba(5, 12, 26, 0.84)";
	ctx.fill();
	ctx.strokeStyle = "rgba(125, 211, 252, 0.25)";
	ctx.lineWidth = 1.4;
	ctx.stroke();
	ctx.restore();

	const ix = bx + 18;
	const iw = bw - 36;

	ctx.save();
	ctx.textAlign = "left";
	ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
	ctx.shadowBlur = 4;

	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitText(ctx, `+${coinText} $   •   +${expText} EXP`, iw, 28, 19, "bold"), ix, by + 38);

	ctx.fillStyle = "#e2e8f0";
	ctx.fillText(fitText(ctx, `Joueur : ${userName || "Membre"}`, iw, 15, 12, "bold"), ix, by + 68);

	ctx.fillStyle = borderCol;
	ctx.fillText(
		fitText(
			ctx,
			`Série : x${streak} (+${dailyBoostPercent}%/j)   |   Prime : ${chancePercent}%   |   Heure : ${timeStr}`,
			iw,
			13.5,
			11,
			"bold"
		),
		ix,
		by + 96
	);

	ctx.restore();
}

async function generateGiftRewardImage(payload) {
	const w = 680;
	const h = 260;
	let img = null;
	try {
		img = await loadImage(await getAvatarBuffer(payload.userID));
	} catch (_) {}

	return renderCanvasToFile(w, h, "daily_gift", 0.25, (ctx, phase) => {
		renderGiftRewardFrame(ctx, w, h, img, payload, phase);
	});
}
function renderGiftAlreadyFrame(ctx, w, h, img, { userName, nextTimeStr }, phase = 0.25) {
	const pulse = 0.65 + 0.35 * Math.sin(phase * Math.PI * 2);
	const accent = "#fb7185";
	const softAccent = "#fda4af";
	const glow = `rgba(251, 113, 133, ${(0.34 * pulse).toFixed(2)})`;

	const bg = ctx.createLinearGradient(0, 0, w, h);
	bg.addColorStop(0, "#090712");
	bg.addColorStop(0.55, "#240d1f");
	bg.addColorStop(1, "#070610");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	drawCyberGrid(ctx, w, h, "rgba(251, 113, 133, 0.06)", 32);

	const avRadius = 56;
	const cx = 104;
	const cy = 92;

	const radial = ctx.createRadialGradient(cx, cy, 12, cx, cy, 140);
	radial.addColorStop(0, glow);
	radial.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = radial;
	ctx.fillRect(0, 0, 260, h);

	for (let i = 0; i < 14; i++) {
		const px = ((i * 49 + phase * 70) % (w - 24)) + 12;
		const py = h - (((i * 33 + phase * h * 1.1) % (h - 20)) + 10);
		const a = 0.22 + 0.65 * Math.abs(Math.sin(phase * Math.PI * 2 + i));
		ctx.fillStyle =
			i % 2 === 0
				? `rgba(251, 113, 133, ${a.toFixed(2)})`
				: `rgba(253, 164, 175, ${a.toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(px, py, 1.5, 0, Math.PI * 2);
		ctx.fill();
	}

	ctx.save();
	ctx.shadowColor = accent;
	ctx.shadowBlur = 14 + pulse * 6;
	drawRoundedRect(ctx, 10, 10, w - 20, h - 20, 22);
	ctx.strokeStyle = accent;
	ctx.lineWidth = 3;
	ctx.stroke();
	ctx.restore();

	drawAvatarCircle(ctx, img, cx, cy, avRadius, accent, glow);
	drawMultilineCenteredName(ctx, userName, cx, cy + avRadius + 22, 164, "#ffffff", 13.5);

	const px = 204;
	const py = 24;
	const pw = w - px - 24;
	const ph = h - 48;

	ctx.save();
	drawRoundedRect(ctx, px, py, pw, ph, 18);
	ctx.fillStyle = "rgba(12, 8, 20, 0.84)";
	ctx.fill();
	ctx.strokeStyle = "rgba(251, 113, 133, 0.28)";
	ctx.lineWidth = 1.5;
	ctx.stroke();
	ctx.restore();

	const tx = px + 20;
	const maxW = pw - 40;
	ctx.textAlign = "left";

	ctx.save();
	ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
	ctx.shadowBlur = 5;

	ctx.fillStyle = accent;
	ctx.fillText(fitText(ctx, "GIFT QUOTIDIEN DÉJÀ RÉCUPÉRÉ", maxW, 18, 13, "bold"), tx, py + 34);

	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitText(ctx, `Joueur : ${userName || "Membre"}`, maxW, 24, 17, "bold"), tx, py + 72);

	ctx.fillStyle = softAccent;
	ctx.fillText(fitText(ctx, `Prochain gift disponible : ${nextTimeStr}`, maxW, 17, 13, "bold"), tx, py + 112);

	ctx.fillStyle = "#cbd5e1";
	ctx.fillText(fitText(ctx, "Cycle automatique : toutes les 24 heures (Kinshasa)", maxW, 14, 11), tx, py + 148);

	ctx.strokeStyle = "rgba(251, 113, 133, 0.22)";
	ctx.lineWidth = 1;
	ctx.beginPath();
	ctx.moveTo(tx, py + 166);
	ctx.lineTo(tx + maxW, py + 166);
	ctx.stroke();

	ctx.fillStyle = "#94a3b8";
	ctx.fillText(fitText(ctx, "Reviens à l'heure indiquée pour débloquer ta prochaine récompense.", maxW, 13, 11), tx, py + 190);

	ctx.restore();
}

async function generateGiftAlreadyImage(payload) {
	const w = 680;
	const h = 260;
	let img = null;
	try {
		img = await loadImage(await getAvatarBuffer(payload.userID));
	} catch (_) {}

	return renderCanvasToFile(w, h, "daily_already", 0.25, (ctx, phase) => {
		renderGiftAlreadyFrame(ctx, w, h, img, payload, phase);
	});
}

function renderGiftResetFrame(ctx, w, h, img, { userName }, phase = 0.25) {
	const pulse = 0.65 + 0.35 * Math.sin(phase * Math.PI * 2);
	const accent = "#22d3ee";
	const softAccent = "#67e8f9";
	const glow = `rgba(34, 211, 238, ${(0.34 * pulse).toFixed(2)})`;

	const bg = ctx.createLinearGradient(0, 0, w, h);
	bg.addColorStop(0, "#040b16");
	bg.addColorStop(0.55, "#08293d");
	bg.addColorStop(1, "#040812");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	drawCyberGrid(ctx, w, h, "rgba(34, 211, 238, 0.06)", 32);

	const avRadius = 56;
	const cx = 104;
	const cy = 92;

	const radial = ctx.createRadialGradient(cx, cy, 12, cx, cy, 145);
	radial.addColorStop(0, glow);
	radial.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = radial;
	ctx.fillRect(0, 0, 260, h);

	for (let i = 0; i < 14; i++) {
		const px = ((i * 51 + phase * 75) % (w - 24)) + 12;
		const py = h - (((i * 31 + phase * h * 1.1) % (h - 20)) + 10);
		const a = 0.22 + 0.65 * Math.abs(Math.sin(phase * Math.PI * 2 + i));
		ctx.fillStyle =
			i % 2 === 0
				? `rgba(34, 211, 238, ${a.toFixed(2)})`
				: `rgba(103, 232, 249, ${a.toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(px, py, 1.5, 0, Math.PI * 2);
		ctx.fill();
	}

	ctx.save();
	ctx.shadowColor = accent;
	ctx.shadowBlur = 14 + pulse * 6;
	drawRoundedRect(ctx, 10, 10, w - 20, h - 20, 22);
	ctx.strokeStyle = accent;
	ctx.lineWidth = 3;
	ctx.stroke();
	ctx.restore();

	drawAvatarCircle(ctx, img, cx, cy, avRadius, accent, glow);
	drawMultilineCenteredName(ctx, userName, cx, cy + avRadius + 22, 164, "#ffffff", 13.5);

	const px = 204;
	const py = 24;
	const pw = w - px - 24;
	const ph = h - 48;

	ctx.save();
	drawRoundedRect(ctx, px, py, pw, ph, 18);
	ctx.fillStyle = "rgba(5, 14, 26, 0.84)";
	ctx.fill();
	ctx.strokeStyle = "rgba(34, 211, 238, 0.28)";
	ctx.lineWidth = 1.5;
	ctx.stroke();
	ctx.restore();

	const tx = px + 20;
	const maxW = pw - 40;
	ctx.textAlign = "left";

	ctx.save();
	ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
	ctx.shadowBlur = 5;

	ctx.fillStyle = accent;
	ctx.fillText(fitText(ctx, "DAILY RÉINITIALISÉ AVEC SUCCÈS", maxW, 18, 13, "bold"), tx, py + 34);

	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitText(ctx, `Joueur : ${userName || "Membre"}`, maxW, 24, 17, "bold"), tx, py + 72);

	ctx.fillStyle = softAccent;
	ctx.fillText(fitText(ctx, "Compteur & série remis à zéro — Gift prêt !", maxW, 16, 12, "bold"), tx, py + 112);

	ctx.fillStyle = "#e2e8f0";
	ctx.fillText(fitText(ctx, "Tape la commande daily pour récupérer ton cadeau maintenant.", maxW, 14, 11), tx, py + 148);

	ctx.strokeStyle = "rgba(34, 211, 238, 0.22)";
	ctx.lineWidth = 1;
	ctx.beginPath();
	ctx.moveTo(tx, py + 166);
	ctx.lineTo(tx + maxW, py + 166);
	ctx.stroke();

	ctx.fillStyle = "#93c5fd";
	ctx.fillText(fitText(ctx, "Prochain cycle automatique : toutes les 24h", maxW, 13, 11), tx, py + 190);

	ctx.restore();
}

async function generateGiftResetImage(payload) {
	const w = 680;
	const h = 260;
	let img = null;
	try {
		img = await loadImage(await getAvatarBuffer(payload.userID));
	} catch (_) {}

	return renderCanvasToFile(w, h, "daily_reset", 0.25, (ctx, phase) => {
		renderGiftResetFrame(ctx, w, h, img, payload, phase);
	});
}
module.exports = {
	config: {
		name: "daily",
		aliases: ["quotidien", "bonus"],
		version: "4.2",
		author: "Pedro",
		countDown: 2,
		role: 0,
		description: "Récupérer sa récompense quotidienne (24h)",
		category: "game",
		guide: {
			fr: "{pn} : Récupérer ton cadeau\n{pn} info : Voir les récompenses\n{pn} reset : Réinitialiser ton compteur"
		}
	},

	langs: {
		fr: {
			alreadyReceived:
				"╭━━〔 🎁 DAILY GIFT 〕━━╮\n" +
				"┃\n" +
				"┃ ❌ Gift déjà pris !\n" +
				"┃ ⏳ Reviens : %1\n" +
				"┃\n" +
				"╰━━━━━━━━━━━━━━━━━━━━╯",

			received:
				"╭━━〔 🎁 DAILY GIFT 〕━━╮\n" +
				"┃\n" +
				"┃ 💰 Argent : +%1 $\n" +
				"┃ ⭐ EXP : +%2 EXP\n" +
				"┃ 🔥 Série : %3 fois\n" +
				"┃ 🎯 Prime : %4%\n" +
				"┃\n" +
				"┃ ✅ Gift récupéré !\n" +
				"╰━━━━━━━━━━━━━━━━━━━━╯",

			receivedBonus:
				"╭━━〔 🔥 GIFT PRIME 〕━━╮\n" +
				"┃\n" +
				"┃ 🎉 FÉLICITATIONS !\n" +
				"┃\n" +
				"┃ 💰 Argent : +%1 $\n" +
				"┃ ⭐ EXP : +%2 EXP\n" +
				"┃ 🔥 Série : %3 fois\n" +
				"┃ 🎯 Prime : %4%\n" +
				"┃\n" +
				"┃ 👑 Bonus débloqué !\n" +
				"╰━━━━━━━━━━━━━━━━━━━━╯"
		}
	},

	onStart: async function ({
		args,
		message,
		event,
		api,
		usersData,
		getLang
	}) {
		const fallbackLangs = module.exports.langs.fr;

		const formatTemplate = (tpl, params) => {
			let out = String(tpl || "");
			params.forEach((val, idx) => {
				out = out.replace(new RegExp(`%${idx + 1}`, "g"), String(val));
			});
			return out;
		};

		const safeGetLang = (key, ...params) => {
			try {
				if (typeof getLang === "function") {
					const res = getLang(key, ...params);
					if (typeof res === "string" && res.trim() && !res.includes("not found")) {
						return res;
					}
				}
			} catch (_) {}
			return formatTemplate(fallbackLangs[key] || "", params);
		};

		const resolvePlayerName = async (uid, fallbackName) => {
			if (fallbackName && fallbackName !== "Unknown") return fallbackName;
			try {
				const n = await usersData.getName(uid);
				if (n && n !== "Unknown") return n;
			} catch (_) {}
			try {
				if (typeof api?.getUserInfo === "function") {
					const info = await Promise.race([
						api.getUserInfo(uid),
						new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1200))
					]);
					if (info?.[uid]?.name) return info[uid].name;
				}
			} catch (_) {}
			return "Membre";
		};

		try {
			const coinBase = 1000000;
			const maxBonusCoin = 2500000;
			const bonusChance = 0.25;
			const streakBonusStep = 0.05;
			const maxBonusChance = 0.75;
			const expBase = 500;

			const dailyRewardStep = 0.25;

			const cooldown = 24 * 60 * 60 * 1000;
			const streakWindow = 48 * 60 * 60 * 1000;

			const moneyFormat = (n) => formatMoney(n);

			const getEffectiveBonusChance = (streak) => {
				return Math.min(
					bonusChance + Math.max(0, streak - 1) * streakBonusStep,
					maxBonusChance
				);
			};

			const { senderID } = event;
			const subCmd = (args[0] || "").toLowerCase();

			if (["reset", "clear", "restart"].includes(subCmd)) {
				const userData = await usersData.get(senderID);
				const userDataInfo = { ...(userData?.data || {}) };
				delete userDataInfo.lastTimeGetReward;
				userDataInfo.dailyStreak = 0;

				await usersData.set(senderID, {
					data: userDataInfo
				});

				const resetText =
					"╭━━〔 🔄 DAILY RESET 〕━━╮\n" +
					"┃\n" +
					"┃ ✅ Compteur remis à zéro !\n" +
					"┃ 🎁 Gift prêt maintenant.\n" +
					"┃\n" +
					"╰━━━━━━━━━━━━━━━━━━━━╯";

				const playerName = await resolvePlayerName(senderID, userData?.name);
				let imgPath = null;
				try {
					imgPath = await generateGiftResetImage({ userID: senderID, userName: playerName });
				} catch (e) {
					console.error("DAILY RESET IMAGE ERROR:", e.message);
				}

				if (imgPath) {
					const sent = await message.reply({
						body: resetText,
						attachment: fs.createReadStream(imgPath)
					});
					setTimeout(() => {
						if (fs.existsSync(imgPath)) fs.unlink(imgPath, () => {});
					}, 8000);
					return sent;
				}

				return message.reply(resetText);
			}

			if (subCmd === "info") {
				const msg =
					"╭━━〔 🎁 DAILY INFO 〕━━╮\n" +
					"┃\n" +
					"┃ 💰 Min : " + moneyFormat(coinBase) + " $\n" +
					"┃ 💎 Prime : " + moneyFormat(maxBonusCoin) + " $\n" +
					"┃ 📈 Série : +25% / jour\n" +
					"┃ ⭐ EXP : +" + moneyFormat(expBase) + "\n" +
					"┃ 🎯 Chance : 25% -> 75%\n" +
					"┃ 🔥 Prime Série : +5% / tour\n" +
					"┃ ⏰ Cycle : 24 heures\n" +
					"┃ 🌍 Zone : Kinshasa\n" +
					"┃\n" +
					"╰━━━━━━━━━━━━━━━━━━━━╯";

				return message.reply(msg);
			}
			const userData = await usersData.get(senderID);
			const nowMoment = moment.tz("Africa/Kinshasa");
			const now = nowMoment.valueOf();
			const lastGet = userData?.data?.lastTimeGetReward;

			if (typeof lastGet === "number" && now - lastGet < cooldown) {
				const targetTs = lastGet + cooldown;
				const nextTimeStr = moment
					.tz(targetTs, "Africa/Kinshasa")
					.format("DD/MM à HH:mm");
				const alreadyText = safeGetLang("alreadyReceived", nextTimeStr);
				const playerName = await resolvePlayerName(senderID, userData?.name);

				let imgPath = null;
				try {
					imgPath = await generateGiftAlreadyImage({
						userID: senderID,
						userName: playerName,
						nextTimeStr
					});
				} catch (e) {
					console.error("DAILY ALREADY IMAGE ERROR:", e.message);
				}

				if (imgPath) {
					const sent = await message.reply({
						body: alreadyText,
						attachment: fs.createReadStream(imgPath)
					});
					setTimeout(() => {
						if (fs.existsSync(imgPath)) fs.unlink(imgPath, () => {});
					}, 8000);
					return sent;
				}

				return message.reply(alreadyText);
			}

			let nextStreak = 1;
			if (typeof lastGet === "number" && now - lastGet <= streakWindow) {
				nextStreak = Number(userData?.data?.dailyStreak || 0) + 1;
			}

			const currentChance = getEffectiveBonusChance(nextStreak);
			const dailyMultiplier = 1 + Math.max(0, nextStreak - 1) * dailyRewardStep;
			const dailyBoostPercent = Math.round(Math.max(0, nextStreak - 1) * dailyRewardStep * 100);

			let rawRewardCoin = coinBase;
			let isBonus = false;

			if (Math.random() < currentChance) {
				isBonus = true;
				const rawCoin = coinBase + Math.random() * (maxBonusCoin - coinBase);
				rawRewardCoin = Math.round(rawCoin / 10000) * 10000;
				rawRewardCoin = Math.max(coinBase, Math.min(rawRewardCoin, maxBonusCoin));
			}

			const getCoin = Math.round((rawRewardCoin * dailyMultiplier) / 1000) * 1000;
			const getExp = Math.round(expBase * dailyMultiplier);

			const userDataInfo = { ...(userData?.data || {}) };
			userDataInfo.lastTimeGetReward = now;
			userDataInfo.dailyStreak = nextStreak;

			const currentMoney = Number(userData?.money || 0);
			const currentExp = Number(userData?.exp || 0);

			const dbTasks = [
				usersData.set(senderID, { data: userDataInfo }),
				typeof usersData.addMoney === "function"
					? usersData.addMoney(senderID, getCoin)
					: usersData.set(senderID, { money: currentMoney + getCoin }),
				typeof usersData.addExp === "function"
					? usersData.addExp(senderID, getExp)
					: usersData.set(senderID, { exp: currentExp + getExp })
			];

			const [, , , playerName] = await Promise.all([
				...dbTasks,
				resolvePlayerName(senderID, userData?.name)
			]);

			const chancePercent = Math.round(currentChance * 100);
			const coinText = moneyFormat(getCoin);
			const expText = moneyFormat(getExp);
			const replyText = isBonus
				? safeGetLang("receivedBonus", coinText, expText, nextStreak, chancePercent)
				: safeGetLang("received", coinText, expText, nextStreak, chancePercent);

			const daysFr = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
			const dayLabel = daysFr[nowMoment.day()];
			const activeDayIndex = nowMoment.isoWeekday() - 1;
			const timeStr = nowMoment.format("HH:mm");

			let imgPath = null;
			try {
				imgPath = await generateGiftRewardImage({
					userID: senderID,
					userName: playerName,
					coinText,
					expText,
					streak: nextStreak,
					dailyBoostPercent,
					chancePercent,
					isBonus,
					dayLabel,
					activeDayIndex,
					timeStr
				});
			} catch (e) {
				console.error("DAILY GIFT IMAGE ERROR:", e.message);
			}

			if (imgPath) {
				const sent = await message.reply({
					body: replyText,
					attachment: fs.createReadStream(imgPath)
				});
				setTimeout(() => {
					if (fs.existsSync(imgPath)) fs.unlink(imgPath, () => {});
				}, 8000);
				return sent;
			}

			return message.reply(replyText);
		} catch (error) {
			console.error("DAILY ERROR:", error);
			return message.reply(
				"❌ Une erreur est survenue pendant la récupération du DAILY."
			);
		}
	}
};
