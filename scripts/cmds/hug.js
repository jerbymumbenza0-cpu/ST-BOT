const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

const BG_URL = "https://files.catbox.moe/qxovn9.jpg";
const FB_TOKEN = "6628568379|c1e620fa708a1d5696fb991c1bde5662";

function cleanUid(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

async function resolveUserName(uid, usersData) {
	const id = cleanUid(uid);
	if (!id) return "Utilisateur";
	if (usersData && typeof usersData.getName === "function") {
		try {
			const name = await usersData.getName(id);
			if (name && String(name).trim()) {
				return String(name).trim();
			}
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

	const placeholder = createCanvas(170, 170);
	const pctx = placeholder.getContext("2d");
	pctx.fillStyle = fallbackColor || "#38bdf8";
	pctx.fillRect(0, 0, 170, 170);
	pctx.fillStyle = "#ffffff";
	pctx.font = "bold 56px Sans";
	pctx.textAlign = "center";
	pctx.textBaseline = "middle";
	pctx.fillText(fallbackLabel || "?", 85, 88);
	return placeholder;
}

function drawCircularAvatar(ctx, img, cx, cy, radius) {
	const size = radius * 2;
	const x = cx - radius;
	const y = cy - radius;

	ctx.save();
	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.closePath();
	ctx.clip();
	ctx.drawImage(img, x, y, size, size);
	ctx.restore();
}

module.exports = {
	config: {
		name: "hug",
		version: "1.5.0",
		author: "Rakib Adil",
		countDown: 5,
		role: 0,
		longDescription: "{p}hug @mention someone you want to hug that person 🫂",
		category: "funny",
		guide: {
			en: "{p}hug @mention : Hug a mentioned user\n{p}hug (reply) : Hug the replied user\n{p}hug help : Show command help",
			fr: "{p}hug @mention : Faire un câlin à un membre mentionné\n{p}hug (en réponse) : Faire un câlin à l'auteur du message\n{p}hug help : Afficher l'aide de la commande"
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
				`• **Mentionner un membre :** \`${cmdLabel} @utilisateur\`\n` +
				`• **Répondre à un message :** Réponds au message de la personne avec \`${cmdLabel}\`\n` +
				`• **Aide :** \`${cmdLabel} help\``;
			return api.sendMessage(helpText, event.threadID, event.messageID);
		}

		const one = cleanUid(event?.senderID);
		let two = "";

		const mentions =
			event?.mentions && typeof event.mentions === "object"
				? Object.keys(event.mentions)
				: [];

		if (mentions.length > 0) {
			two = cleanUid(mentions[0]);
		} else if (event?.messageReply?.senderID) {
			two = cleanUid(event.messageReply.senderID);
		} else {
			return api.sendMessage(
				`⚠️ Mentionne ou réponds au message d'une personne pour lui faire un câlin.\nTape \`${cmdLabel} help\` pour voir l'aide.`,
				event.threadID,
				event.messageID
			);
		}

		if (!one || !two) {
			return api.sendMessage(
				"⚠️ Impossible d'identifier les utilisateurs.",
				event.threadID,
				event.messageID
			);
		}

		const tmpDir = path.join(__dirname, "tmp");
		const outputPath = path.join(
			tmpDir,
			`hug_${Date.now()}_${one}_${two}.png`
		);

		try {
			await fs.ensureDir(tmpDir);

			const [name1, name2] = await Promise.all([
				resolveUserName(one, usersData),
				resolveUserName(two, usersData)
			]);

			const canvas = createCanvas(800, 750);
			const ctx = canvas.getContext("2d");

			const background = await loadImageSafe(BG_URL);
			if (background) {
				ctx.drawImage(background, 0, 0, canvas.width, canvas.height);
			} else {
				const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
				grad.addColorStop(0, "#1e293b");
				grad.addColorStop(1, "#0f172a");
				ctx.fillStyle = grad;
				ctx.fillRect(0, 0, canvas.width, canvas.height);
			}

			const [avatar1, avatar2] = await Promise.all([
				loadAvatarSafe(one, usersData, "#0284c7", "1"),
				loadAvatarSafe(two, usersData, "#e11d48", "2")
			]);

			// Avatar 1 (droite)
			drawCircularAvatar(ctx, avatar1, 610, 340, 85);

			// Avatar 2 (gauche)
			drawCircularAvatar(ctx, avatar2, 230, 350, 85);

			const buffer = canvas.toBuffer("image/png");
			await fs.writeFile(outputPath, buffer);

			const stream = fs.createReadStream(outputPath);
			const payload = {
				body: `🫂 **${name1}** fait un gros câlin à **${name2}** 💞`,
				attachment: stream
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
                
