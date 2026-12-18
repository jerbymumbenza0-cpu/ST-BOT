const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

const FB_TOKEN = "6628568379|c1e620fa708a1d5696fb991c1bde5662";

function cleanUid(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function extractUidsFromArgs(args) {
	if (!Array.isArray(args)) return [];
	const uids = [];
	for (const arg of args) {
		const token = cleanUid(arg);
		if (!token) continue;
		if (/^\d{5,25}$/.test(token)) {
			uids.push(token);
			continue;
		}
		const match = token.match(/(?:profile\.php\?id=|facebook\.com\/|uid[=:])(\d{5,25})/i);
		if (match?.[1]) uids.push(match[1]);
	}
	return [...new Set(uids)];
}

async function resolveUserName(uid, usersData) {
	const id = cleanUid(uid);
	if (!id) return "Utilisateur";
	if (usersData && typeof usersData.getName === "function") {
		try {
			const name = await usersData.getName(id);
			if (name && String(name).trim()) return String(name).trim();
		} catch (_) {}
	}
	return id;
}

async function fetchImageBuffer(src) {
	const res = await axios.get(String(src), {
		responseType: "arraybuffer",
		timeout: 12000,
		maxRedirects: 5,
		headers: {
			"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
		}
	});
	return Buffer.from(res.data);
}

async function loadImageSafe(src) {
	if (!src) return null;
	try {
		return await loadImage(src);
	} catch (_) {
		try {
			const buf = await fetchImageBuffer(src);
			return await loadImage(buf);
		} catch (_) {
			return null;
		}
	}
}

async function loadAvatarSafe(uid, usersData, fallbackColor, fallbackLabel) {
	const id = cleanUid(uid);
	const candidates = [];

	if (id && typeof usersData?.getAvatarUrl === "function") {
		try {
			const url = await usersData.getAvatarUrl(id);
			if (url) candidates.push(url);
		} catch (_) {}
	}

	if (id) {
		candidates.push(
			`https://graph.facebook.com/${id}/picture?width=512&height=512&access_token=${encodeURIComponent(FB_TOKEN)}`
		);
	}

	for (const candidate of candidates) {
		const img = await loadImageSafe(candidate);
		if (img) return img;
	}

	const placeholder = createCanvas(180, 180);
	const pctx = placeholder.getContext("2d");
	pctx.fillStyle = fallbackColor || "#f43f5e";
	pctx.fillRect(0, 0, 180, 180);
	pctx.fillStyle = "#ffffff";
	pctx.font = "bold 62px Sans";
	pctx.textAlign = "center";
	pctx.textBaseline = "middle";
	pctx.fillText(fallbackLabel || "?", 90, 92);
	return placeholder;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

function drawHeart(ctx, cx, cy, size, color, alpha = 1) {
	ctx.save();
	ctx.globalAlpha = alpha;
	ctx.translate(cx, cy);
	ctx.beginPath();
	const s = size / 16;
	ctx.moveTo(0, 4 * s);
	ctx.bezierCurveTo(-10 * s, -6 * s, -22 * s, 4 * s, 0, 18 * s);
	ctx.bezierCurveTo(22 * s, 4 * s, 10 * s, -6 * s, 0, 4 * s);
	ctx.closePath();
	ctx.fillStyle = color;
	ctx.shadowColor = color;
	ctx.shadowBlur = 12;
	ctx.fill();
	ctx.restore();
}

function drawSparkle(ctx, cx, cy, size, color = "#fef08a", alpha = 0.9) {
	ctx.save();
	ctx.globalAlpha = alpha;
	ctx.translate(cx, cy);
	ctx.fillStyle = color;
	ctx.shadowColor = color;
	ctx.shadowBlur = 10;
	ctx.beginPath();
	ctx.moveTo(0, -size);
	ctx.quadraticCurveTo(0, 0, size, 0);
	ctx.quadraticCurveTo(0, 0, 0, size);
	ctx.quadraticCurveTo(0, 0, -size, 0);
	ctx.quadraticCurveTo(0, 0, 0, -size);
	ctx.closePath();
	ctx.fill();
	ctx.restore();
}

function drawDashedConnector(ctx, x1, y1, x2, y2, color) {
	ctx.save();
	ctx.strokeStyle = color;
	ctx.lineWidth = 3;
	ctx.setLineDash([8, 8]);
	ctx.beginPath();
	const midX = (x1 + x2) / 2;
	ctx.moveTo(x1, y1);
	ctx.quadraticCurveTo(midX, y1 - 24, x2, y2);
	ctx.stroke();
	ctx.setLineDash([]);

	ctx.beginPath();
	ctx.arc(x2, y2, 6, 0, Math.PI * 2);
	ctx.fillStyle = color;
	ctx.fill();
	ctx.restore();
}

function drawHugIllustration(ctx, cx, cy) {
	ctx.save();

	const glow = ctx.createRadialGradient(cx, cy, 20, cx, cy, 175);
	glow.addColorStop(0, "rgba(251, 113, 133, 0.34)");
	glow.addColorStop(0.55, "rgba(168, 85, 247, 0.14)");
	glow.addColorStop(1, "rgba(15, 23, 42, 0)");
	ctx.fillStyle = glow;
	ctx.beginPath();
	ctx.arc(cx, cy, 175, 0, Math.PI * 2);
	ctx.fill();

	const leftX = cx - 28;
	drawRoundedRect(ctx, leftX - 42, cy - 10, 88, 128, 36);
	ctx.fillStyle = "#475569";
	ctx.fill();
	ctx.lineWidth = 2.5;
	ctx.strokeStyle = "#94a3b8";
	ctx.stroke();

	drawRoundedRect(ctx, leftX - 24, cy - 22, 52, 34, 16);
	ctx.fillStyle = "#cbd5e1";
	ctx.fill();

	ctx.beginPath();
	ctx.arc(leftX, cy - 58, 37, 0, Math.PI * 2);
	ctx.fillStyle = "#fed7aa";
	ctx.fill();
	ctx.lineWidth = 2.5;
	ctx.strokeStyle = "#fdba74";
	ctx.stroke();

	ctx.beginPath();
	ctx.arc(leftX, cy - 66, 39, Math.PI * 0.95, Math.PI * 2.08);
	ctx.fillStyle = "#3f2e21";
	ctx.fill();

	ctx.strokeStyle = "#1e293b";
	ctx.lineWidth = 2.6;
	ctx.lineCap = "round";
	ctx.beginPath();
	ctx.arc(leftX - 10, cy - 58, 5, 0.15 * Math.PI, 0.85 * Math.PI);
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(leftX + 12, cy - 58, 5, 0.15 * Math.PI, 0.85 * Math.PI);
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(leftX + 1, cy - 46, 8, 0.15 * Math.PI, 0.85 * Math.PI);
	ctx.stroke();

	const rightX = cx + 30;
	drawRoundedRect(ctx, rightX - 42, cy - 6, 84, 124, 34);
	ctx.fillStyle = "#3b82f6";
	ctx.fill();
	ctx.lineWidth = 2.5;
	ctx.strokeStyle = "#93c5fd";
	ctx.stroke();

	ctx.beginPath();
	ctx.arc(rightX, cy - 50, 34, 0, Math.PI * 2);
	ctx.fillStyle = "#fde68a";
	ctx.fill();
	ctx.lineWidth = 2.5;
	ctx.strokeStyle = "#fcd34d";
	ctx.stroke();

	drawRoundedRect(ctx, rightX - 42, cy - 84, 84, 72, 34);
	ctx.fillStyle = "#7c2d12";
	ctx.fill();
	ctx.beginPath();
	ctx.arc(rightX, cy - 50, 31, 0, Math.PI * 2);
	ctx.fillStyle = "#fde68a";
	ctx.fill();
	ctx.beginPath();
	ctx.arc(rightX, cy - 62, 34, Math.PI * 1.02, Math.PI * 2.02);
	ctx.fillStyle = "#7c2d12";
	ctx.fill();

	ctx.strokeStyle = "#1e293b";
	ctx.lineWidth = 2.5;
	ctx.beginPath();
	ctx.arc(rightX - 11, cy - 50, 4.8, 0.15 * Math.PI, 0.85 * Math.PI);
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(rightX + 10, cy - 50, 4.8, 0.15 * Math.PI, 0.85 * Math.PI);
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(rightX - 1, cy - 39, 7.5, 0.15 * Math.PI, 0.85 * Math.PI);
	ctx.stroke();

	drawRoundedRect(ctx, cx - 64, cy + 20, 122, 26, 13);
	ctx.fillStyle = "#334155";
	ctx.fill();

	drawRoundedRect(ctx, cx - 56, cy + 44, 116, 24, 12);
	ctx.fillStyle = "#2563eb";
	ctx.fill();

	drawHeart(ctx, cx - 78, cy - 42, 16, "#fb7185", 0.9);
	drawHeart(ctx, cx + 82, cy - 54, 18, "#f43f5e", 0.95);
	drawHeart(ctx, cx + 10, cy - 112, 22, "#fda4af", 0.95);
	drawHeart(ctx, cx - 68, cy + 12, 13, "#f472b6", 0.85);
	drawHeart(ctx, cx + 74, cy + 8, 14, "#fb7185", 0.85);

	drawSparkle(ctx, cx - 102, cy - 78, 11, "#fef08a", 0.9);
	drawSparkle(ctx, cx + 108, cy - 26, 12, "#fde047", 0.9);
	drawSparkle(ctx, cx - 95, cy + 52, 9, "#fbcfe8", 0.85);
	drawSparkle(ctx, cx + 96, cy + 56, 10, "#fef08a", 0.85);

	ctx.restore();
}

function drawStyledAvatar(ctx, img, cx, cy, radius, ringColor, label) {
	ctx.save();

	ctx.beginPath();
	ctx.arc(cx, cy, radius + 12, 0, Math.PI * 2);
	ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
	ctx.fill();

	ctx.beginPath();
	ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
	ctx.lineWidth = 6;
	ctx.strokeStyle = ringColor;
	ctx.stroke();

	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.clip();
	ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
	ctx.restore();

	const safeLabel = String(label || "").slice(0, 18);
	ctx.save();
	ctx.font = "bold 20px Sans";
	const textW = Math.min(240, Math.max(115, ctx.measureText(safeLabel).width + 36));
	const bx = cx - textW / 2;
	const by = cy + radius + 22;
	drawRoundedRect(ctx, bx, by, textW, 38, 19);
	ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
	ctx.stroke();

	ctx.fillStyle = "#f8fafc";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(safeLabel, cx, by + 20);
	ctx.restore();
}

async function renderHugCanvas(avatar1, avatar2, name1, name2) {
	const width = 960;
	const height = 490;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext("2d");

	const bg = ctx.createLinearGradient(0, 0, width, height);
	bg.addColorStop(0, "#171936");
	bg.addColorStop(0.5, "#3b1d63");
	bg.addColorStop(1, "#781d4e");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, width, height);

	for (const [x, y, s, a] of [
		[90, 90, 7, 0.7],
		[870, 95, 8, 0.75],
		[120, 410, 6, 0.6],
		[840, 405, 7, 0.65],
		[310, 85, 6, 0.6],
		[650, 90, 6, 0.6]
	]) {
		drawSparkle(ctx, x, y, s, "#fef9c3", a);
	}

	drawRoundedRect(ctx, 32, 28, width - 64, height - 56, 28);
	ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
	ctx.fill();
	ctx.lineWidth = 2;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
	ctx.stroke();

	ctx.fillStyle = "#fce7f3";
	ctx.font = "bold 34px Sans";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.shadowColor = "rgba(244, 114, 182, 0.5)";
	ctx.shadowBlur = 14;
	ctx.fillText("✦ WARM HUG ✦", width / 2, 74);
	ctx.shadowBlur = 0;

	drawDashedConnector(ctx, 236, 225, 345, 225, "#38bdf8");
	drawDashedConnector(ctx, 724, 225, 615, 225, "#fb7185");

	drawHugIllustration(ctx, width / 2, 252);

	drawStyledAvatar(ctx, avatar1, 150, 225, 82, "#38bdf8", name1);
	drawStyledAvatar(ctx, avatar2, 810, 225, 82, "#fb7185", name2);

	const footerText = `${name1} fait un gros câlin à ${name2}`;
	ctx.font = "bold 20px Sans";
	const footerW = Math.min(620, Math.max(280, ctx.measureText(footerText).width + 56));
	const fx = (width - footerW) / 2;
	const fy = height - 74;
	drawRoundedRect(ctx, fx, fy, footerW, 42, 21);
	ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
	ctx.stroke();

	ctx.fillStyle = "#fdf2f8";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(footerText, width / 2, fy + 22);

	return canvas.toBuffer("image/png");
}

module.exports = {
	config: {
		name: "hug",
		version: "2.3.0",
		author: "Rakib Adil",
		countDown: 5,
		role: 0,
		longDescription: "{p}hug @mention, @mention @mention, UID, UID UID, or reply",
		category: "funny",
		guide: {
			en: "{p}hug @mention : Hug a mentioned user\n{p}hug @m1 @m2 : Hug two mentioned users\n{p}hug <uid> : Hug a user by UID\n{p}hug <uid1> <uid2> : Hug two users by UID\n{p}hug (reply) : Hug the replied user\n{p}hug help : Show command help",
			fr: "{p}hug @mention : Faire un câlin à un membre mentionné\n{p}hug @m1 @m2 : Faire un câlin entre deux membres mentionnés\n{p}hug <uid> : Faire un câlin à un utilisateur par UID\n{p}hug <uid1> <uid2> : Faire un câlin entre deux UIDs\n{p}hug (en réponse) : Faire un câlin à l'auteur du message\n{p}hug help : Afficher l'aide de la commande"
		},
		usePrefix: true,
		premium: false
	},

	onStart: async function ({ api, message, event, args, usersData, prefix, commandName }) {
		const safeArgs = Array.isArray(args) ? args : [];
		const firstArg = cleanUid(safeArgs[0]).toLowerCase();
		const cmdLabel = `${prefix ? String(prefix).trim() : ""}${commandName || "hug"}`;

		if (["help", "aide", "menu", "?"].includes(firstArg)) {
			const helpText =
				"🫂 **Guide de la commande Hug**\n" +
				"━━━━━━━━━━━━━━\n" +
				`• **Un membre :** \`${cmdLabel} @utilisateur\`\n` +
				`• **Deux membres :** \`${cmdLabel} @user1 @user2\`\n` +
				`• **Un UID :** \`${cmdLabel} 1000123456789\`\n` +
				`• **Deux UIDs :** \`${cmdLabel} 1000123456789 1000987654321\`\n` +
				`• **En réponse :** Réponds au message avec \`${cmdLabel}\`\n` +
				`• **Aide :** \`${cmdLabel} help\``;
			return api.sendMessage(helpText, event.threadID, event.messageID);
		}

		const senderID = cleanUid(event?.senderID);
		const mentions =
			event?.mentions && typeof event.mentions === "object"
				? Object.keys(event.mentions).map(cleanUid).filter(Boolean)
				: [];
		const uidsFromArgs = extractUidsFromArgs(safeArgs);
		const targets = [...new Set([...mentions, ...uidsFromArgs])];

		let one = "";
		let two = "";

		if (targets.length >= 2) {
			one = targets[0];
			two = targets[1];
		} else if (targets.length === 1) {
			one = senderID;
			two = targets[0];
		} else if (event?.messageReply?.senderID) {
			one = senderID;
			two = cleanUid(event.messageReply.senderID);
		} else {
			return api.sendMessage(
				`⚠️ Mentionne, réponds ou indique 1 ou 2 UIDs.\nExemples :\n• \`${cmdLabel} @user1 @user2\`\n• \`${cmdLabel} 1000123456789 1000987654321\`\nTape \`${cmdLabel} help\` pour voir l'aide.`,
				event.threadID,
				event.messageID
			);
		}

		if (!one || !two) {
			return api.sendMessage("⚠️ Impossible d'identifier les utilisateurs.", event.threadID, event.messageID);
		}

		const tmpDir = path.join(__dirname, "tmp");
		const outputPath = path.join(tmpDir, `hug_${Date.now()}_${one}_${two}.png`);

		try {
			await fs.ensureDir(tmpDir);

			const [name1, name2, avatar1, avatar2] = await Promise.all([
				resolveUserName(one, usersData),
				resolveUserName(two, usersData),
				loadAvatarSafe(one, usersData, "#0284c7", "1"),
				loadAvatarSafe(two, usersData, "#e11d48", "2")
			]);

			const buffer = await renderHugCanvas(avatar1, avatar2, name1, name2);
			await fs.writeFile(outputPath, buffer);

			const payload = {
				body: `🫂 **${name1}** fait un gros câlin à **${name2}** 💞`,
				attachment: fs.createReadStream(outputPath)
			};

			if (typeof message?.reply === "function") {
				await message.reply(payload);
			} else {
				await new Promise((resolve, reject) => {
					api.sendMessage(payload, event.threadID, (err, info) => {
						if (err) return reject(err);
						return resolve(info);
					}, event.messageID);
				});
			}

			setTimeout(() => {
				fs.remove(outputPath).catch(() => {});
			}, 3000);
		} catch (error) {
			await fs.remove(outputPath).catch(() => {});
			console.error("HUG COMMAND ERROR:", error?.stack || error);
			return api.sendMessage(
				`⚠️ Une erreur est survenue lors de l'envoi du câlin : ${error?.message || "Erreur inconnue"}`,
				event.threadID,
				event.messageID
			);
		}
	}
};
			
