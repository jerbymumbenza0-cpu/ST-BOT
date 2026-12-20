const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const path = require("path");
const GIFEncoder = require("gif-encoder-2");

const FALLBACK_AVATAR_URL = "https://i.imgur.com/gK9u5iL.png";
let fallbackAvatarCache = null;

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

const ECONOMY_UNITS = ECONOMY_SUFFIX_LIST
	.map((symbol, idx) => ({
		value: Math.pow(10, (idx + 1) * 3),
		symbol
	}))
	.reverse();

function parseMoney(raw) {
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

function cleanCanvasText(value) {
	return String(value ?? "")
		.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]/gu, "")
		.replace(/\s{2,}/g, " ")
		.trim();
}

function formatMoney(num) {
	const n = Number(num) || 0;
	if (!Number.isFinite(n)) return "0.00$";
	if (n === 0) return "0.00$";

	if (typeof global.formatMoney === "function") {
		const formatted = global.formatMoney(n);
		return formatted.endsWith("$") ? formatted : `${formatted}$`;
	}

	const sign = n < 0 ? "-" : "";
	const absNum = Math.abs(n);
	if (absNum < 1000) return `${sign}${absNum.toFixed(2)}$`;

	const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
		? global.ECONOMY_UNITS.map((u) => ({
			value: u.value,
			symbol: u.symbol || u.suffix
		}))
		: ECONOMY_UNITS;

	for (const unit of units) {
		if (absNum >= unit.value) {
			const short = (absNum / unit.value).toFixed(2).replace(/\.?0+$/, "");
			return `${sign}${short}${unit.symbol}$`;
		}
	}

	return `${sign}${absNum.toFixed(2)}$`;
}
async function getFallbackAvatar() {
	if (fallbackAvatarCache) return fallbackAvatarCache;
	try {
		fallbackAvatarCache = await loadImage(FALLBACK_AVATAR_URL);
	} catch {
		fallbackAvatarCache = null;
	}
	return fallbackAvatarCache;
}

async function fetchAvatarWithTimeout(api, userID, timeoutMs = 2500) {
	const fallback = await getFallbackAvatar();
	if (!api || typeof api.getUserInfo !== "function") return fallback;

	try {
		const info = await Promise.race([
			api.getUserInfo(userID),
			new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs))
		]);
		const url = info?.[userID]?.thumbSrc;
		if (!url) return fallback;
		return await Promise.race([
			loadImage(url),
			new Promise((_, reject) => setTimeout(() => reject(new Error("img timeout")), timeoutMs))
		]);
	} catch {
		return fallback;
	}
}

async function loadAvatarsInBatches(api, users, batchSize = 5) {
	const map = new Map();
	for (let i = 0; i < users.length; i += batchSize) {
		const chunk = users.slice(i, i + batchSize);
		await Promise.all(
			chunk.map(async (u) => {
				const uid = String(u.userID || u.id || "");
				if (!uid) return;
				const av = await fetchAvatarWithTimeout(api, uid);
				map.set(uid, av);
			})
		);
	}
	return map;
}

async function runRichest({ api, message, usersData }) {
	let processingMsg;
	let gifPath = null;

	try {
		if (!usersData || typeof usersData.getAll !== "function") {
			return message.reply("❌ usersData indisponible.");
		}

		processingMsg = await message.reply("⏳ Génération du classement...");

		let allUsers = await usersData.getAll();
		if (allUsers && !Array.isArray(allUsers) && typeof allUsers === "object") {
			allUsers = Object.entries(allUsers).map(([userID, u]) => ({ userID, ...u }));
		}
		if (!Array.isArray(allUsers) || !allUsers.length) {
			return message.reply("ℹ️ Aucun utilisateur trouvé.");
		}

		const topUsers = [...allUsers]
			.sort((a, b) => (Number(b?.money) || 0) - (Number(a?.money) || 0))
			.slice(0, 15);

		const avatarMap = await loadAvatarsInBatches(api, topUsers, 5);

		const width = 700;
		const height = 805;
		const cacheDir = path.join(__dirname, "cache");
		gifPath = path.join(cacheDir, `top_rich_${Date.now()}.gif`);
		await fs.ensureDir(cacheDir);

		const encoder = new GIFEncoder(width, height);
		const gifStream = fs.createWriteStream(gifPath);
		const streamDone = new Promise((resolve, reject) => {
			gifStream.on("finish", resolve);
			gifStream.on("error", reject);
		});

		encoder.createReadStream().pipe(gifStream);
		encoder.start();
		encoder.setRepeat(0);
		encoder.setDelay(110);
		encoder.setQuality(20);

		const canvas = createCanvas(width, height);
		const ctx = canvas.getContext("2d");
		ctx.imageSmoothingEnabled = true;
		ctx.imageSmoothingQuality = "high";

		const particles = Array.from({ length: 30 }, () => ({
			x: Math.random() * width,
			y: Math.random() * height,
			size: Math.random() * 2 + 1,
			phase: Math.random() * Math.PI * 2
		}));
		const frames = 8;
		for (let i = 0; i < frames; i++) {
			const hue = (i * 45) % 360;
			const rgbColor = `hsl(${hue}, 100%, 65%)`;

			ctx.fillStyle = "#05050a";
			ctx.fillRect(0, 0, width, height);

			for (const p of particles) {
				const alpha = 0.2 + 0.6 * Math.abs(Math.sin(i * 0.7 + p.phase));
				ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
				ctx.beginPath();
				ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
				ctx.fill();
			}

			ctx.fillStyle = "#FFD700";
			ctx.font = "bold 36px Arial";
			ctx.textAlign = "center";
			ctx.fillText(cleanCanvasText("RICHEST USERS LEADERBOARD"), width / 2, 56);

			const cardW = 196;
			const cardH = 216;
			const startY = 110;
			const positions = [
				{ idx: 0, x: width / 2 - cardW / 2, y: startY - 12, color: "#FFD700", label: "1ST" },
				{ idx: 1, x: 35, y: startY + 14, color: "#C0C0C0", label: "2ND" },
				{ idx: 2, x: width - cardW - 35, y: startY + 14, color: "#CD7F32", label: "3RD" }
			];

			for (const pos of positions) {
				const user = topUsers[pos.idx];
				if (!user) continue;
				const uid = String(user.userID || user.id || "");
				const name = cleanCanvasText(user.name || "Utilisateur").slice(0, 15) || "Utilisateur";

				ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
				ctx.fillRect(pos.x, pos.y, cardW, cardH);
				ctx.strokeStyle = pos.idx === 0 ? rgbColor : pos.color;
				ctx.lineWidth = 3;
				ctx.strokeRect(pos.x, pos.y, cardW, cardH);

				const av = avatarMap.get(uid);
				const avR = 42;
				const avCX = pos.x + cardW / 2;
				const avCY = pos.y + 58;

				ctx.save();
				ctx.beginPath();
				ctx.arc(avCX, avCY, avR, 0, Math.PI * 2);
				ctx.clip();
				if (av) ctx.drawImage(av, avCX - avR, avCY - avR, avR * 2, avR * 2);
				ctx.restore();

				ctx.beginPath();
				ctx.arc(avCX + 30, avCY + 28, 8, 0, Math.PI * 2);
				ctx.fillStyle = "#00FF00";
				ctx.fill();
				ctx.strokeStyle = "#05050a";
				ctx.lineWidth = 2;
				ctx.stroke();

				ctx.fillStyle = "#FFF";
				ctx.font = "bold 18px Arial";
				ctx.textAlign = "center";
				ctx.fillText(name, avCX, pos.y + 134);

				ctx.fillStyle = "#FFD700";
				ctx.font = "bold 20px Arial";
				ctx.fillText(formatMoney(user.money), avCX, pos.y + 168);

				ctx.fillStyle = pos.color;
				ctx.font = "bold 16px Arial";
				ctx.fillText(pos.label, avCX, pos.y + 198);
			}

			let listY = 362;
			for (let j = 3; j < topUsers.length; j++) {
				const user = topUsers[j];
				const uid = String(user.userID || user.id || "");
				const name = cleanCanvasText(user.name || "Utilisateur").slice(0, 24) || "Utilisateur";

				ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
				ctx.fillRect(35, listY, width - 70, 34);

				ctx.textAlign = "left";
				ctx.fillStyle = rgbColor;
				ctx.font = "bold 16px Arial";
				ctx.fillText(`#${j + 1}`, 48, listY + 23);

				const av = avatarMap.get(uid);
				ctx.save();
				ctx.beginPath();
				ctx.arc(102, listY + 17, 12, 0, Math.PI * 2);
				ctx.clip();
				if (av) ctx.drawImage(av, 90, listY + 5, 24, 24);
				ctx.restore();

				ctx.fillStyle = "#E5E7EB";
				ctx.font = "15px Arial";
				ctx.fillText(name, 126, listY + 23);

				ctx.textAlign = "right";
				ctx.fillStyle = "#FFD700";
				ctx.font = "bold 17px Arial";
				ctx.fillText(formatMoney(user.money), width - 48, listY + 23);

				listY += 36;
			}

			encoder.addFrame(ctx);
		}
		encoder.finish();
		await streamDone;

		if (processingMsg?.messageID && api?.unsendMessage) {
			api.unsendMessage(processingMsg.messageID, () => {});
		}

		await message.reply({ attachment: fs.createReadStream(gifPath) });
	} catch (err) {
		console.error("[RICHEST ERROR]:", err?.message || err);
		await message.reply("❌ Erreur lors de la génération du classement.");
	} finally {
		if (gifPath) {
			setTimeout(() => {
				fs.remove(gifPath).catch(() => {});
			}, 2000);
		}
	}
}

module.exports = {
	config: {
		name: "richest",
		version: "2.5.0",
		author: "Zihad Ahmed",
		role: 0,
		category: "group",
		description: "Top 3 Special Cards with Active Dot on Photo and Jil Jil Effect"
	},
	onStart: runRichest,
	ST: runRichest
};
