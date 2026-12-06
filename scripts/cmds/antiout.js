const { createCanvas, loadImage } = require("canvas");
const axios = require("axios");
const fs = require("fs");
const path = require("path");

function drawRoundedRect(ctx, x, y, width, height, radius) {
	const r = Math.min(radius, width / 2, height / 2);
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.lineTo(x + width - r, y);
	ctx.quadraticCurveTo(x + width, y, x + width, y + r);
	ctx.lineTo(x + width, y + height - r);
	ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
	ctx.lineTo(x + r, y + height);
	ctx.quadraticCurveTo(x, y + height, x, y + height - r);
	ctx.lineTo(x, y + r);
	ctx.quadraticCurveTo(x, y, x + r, y);
	ctx.closePath();
}

function clampByte(n) {
	return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r, g, b) {
	return (
		"#" +
		[clampByte(r), clampByte(g), clampByte(b)]
			.map((v) => v.toString(16).padStart(2, "0"))
			.join("")
	);
}

function detectThemeFromImage(img) {
	try {
		const sampleCanvas = createCanvas(64, 64);
		const sctx = sampleCanvas.getContext("2d");
		sctx.drawImage(img, 0, 0, 64, 64);
		const { data } = sctx.getImageData(0, 0, 64, 64);

		let blueScore = 0;
		let blueSum = [0, 0, 0];
		let blueCount = 0;

		let generalSum = [0, 0, 0];
		let generalCount = 0;

		for (let i = 0; i < data.length; i += 4) {
			const r = data[i];
			const g = data[i + 1];
			const b = data[i + 2];
			const a = data[i + 3];
			if (a < 128) continue;

			const maxC = Math.max(r, g, b);
			const minC = Math.min(r, g, b);
			const sat = maxC - minC;

			if (sat > 35) {
				generalSum[0] += r;
				generalSum[1] += g;
				generalSum[2] += b;
				generalCount++;

				if (b > r + 22 && b >= g - 15 && b > 75) {
					blueScore += (b - r) + sat * 0.5;
					blueSum[0] += r;
					blueSum[1] += g;
					blueSum[2] += b;
					blueCount++;
				}
			}
		}

		if (blueCount >= 45 && blueScore > 2500) {
			const avgR = clampByte((blueSum[0] / blueCount) * 1.15);
			const avgG = clampByte((blueSum[1] / blueCount) * 1.15);
			const avgB = clampByte((blueSum[2] / blueCount) * 1.15);
			return {
				accent: rgbToHex(avgR, avgG, avgB),
				glow: `rgba(${avgR}, ${avgG}, ${avgB}, 0.36)`,
				softBg: `rgba(${avgR}, ${avgG}, ${avgB}, 0.14)`,
				pillText: "#e0f2fe"
			};
		}

		if (generalCount > 0) {
			const avgR = clampByte((generalSum[0] / generalCount) * 1.12);
			const avgG = clampByte((generalSum[1] / generalCount) * 1.12);
			const avgB = clampByte((generalSum[2] / generalCount) * 1.12);
			return {
				accent: rgbToHex(avgR, avgG, avgB),
				glow: `rgba(${avgR}, ${avgG}, ${avgB}, 0.32)`,
				softBg: `rgba(${avgR}, ${avgG}, ${avgB}, 0.14)`,
				pillText: "#f8fafc"
			};
		}
	} catch (_) {}

	return {
		accent: "#38bdf8",
		glow: "rgba(56, 189, 248, 0.32)",
		softBg: "rgba(56, 189, 248, 0.14)",
		pillText: "#e0f2fe"
	};
}

function fitText(ctx, text, maxWidth, initialSize, minSize, fontWeight = "bold") {
	let size = initialSize;
	ctx.font = `${fontWeight} ${size}px Sans`;
	while (size > minSize && ctx.measureText(text).width > maxWidth) {
		size -= 1;
		ctx.font = `${fontWeight} ${size}px Sans`;
	}
	if (ctx.measureText(text).width > maxWidth) {
		let trimmed = text;
		while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
			trimmed = trimmed.slice(0, -1);
		}
		return `${trimmed}…`;
	}
	return text;
}

async function generateAntioutCard({ userName, userId, groupName, avatarUrl, success = true }) {
	const width = 1280;
	const height = 720;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext("2d");

	let loadedAvatar = null;
	if (avatarUrl) {
		try {
			const res = await axios.get(avatarUrl, {
				responseType: "arraybuffer",
				timeout: 8000,
				headers: { "User-Agent": "Mozilla/5.0" }
			});
			loadedAvatar = await loadImage(Buffer.from(res.data));
		} catch (_) {
			loadedAvatar = null;
		}
	}

	const theme = loadedAvatar
		? detectThemeFromImage(loadedAvatar)
		: {
				accent: success ? "#22d3ee" : "#f43f5e",
				glow: success ? "rgba(34, 211, 238, 0.32)" : "rgba(244, 63, 94, 0.32)",
				softBg: success ? "rgba(34, 211, 238, 0.14)" : "rgba(244, 63, 94, 0.14)",
				pillText: success ? "#cffafe" : "#ffe4e6"
			};

	const accent = theme.accent;
	const statusAccent = success ? "#10b981" : "#f43f5e";

	// Fond sombre + halo ambiant double
	const bgGrad = ctx.createLinearGradient(0, 0, width, height);
	bgGrad.addColorStop(0, "#050811");
	bgGrad.addColorStop(0.5, "#0b1120");
	bgGrad.addColorStop(1, "#131c31");
	ctx.fillStyle = bgGrad;
	ctx.fillRect(0, 0, width, height);

	const leftOrb = ctx.createRadialGradient(340, 360, 20, 340, 360, 380);
	leftOrb.addColorStop(0, theme.glow);
	leftOrb.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = leftOrb;
	ctx.fillRect(0, 0, width, height);

	const rightOrb = ctx.createRadialGradient(960, 220, 15, 960, 220, 320);
	rightOrb.addColorStop(0, success ? "rgba(16, 185, 129, 0.14)" : "rgba(244, 63, 94, 0.16)");
	rightOrb.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = rightOrb;
	ctx.fillRect(0, 0, width, height);

	// Lignes diagonales techniques en arrière-plan
	ctx.save();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
	ctx.lineWidth = 1.5;
	for (let offset = -height; offset < width + height; offset += 90) {
		ctx.beginPath();
		ctx.moveTo(offset, 0);
		ctx.lineTo(offset + height * 0.65, height);
		ctx.stroke();
	}
	ctx.restore();

	// Cadre principal HUD
	const cardX = 76;
	const cardY = 68;
	const cardW = width - 152;
	const cardH = height - 136;

	ctx.save();
	ctx.shadowColor = theme.glow;
	ctx.shadowBlur = 28;
	drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
	ctx.fillStyle = "rgba(11, 17, 32, 0.88)";
	ctx.fill();
	ctx.lineWidth = 2;
	ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
	ctx.stroke();
	ctx.restore();

	// Barre supérieure avec marqueur d'accent et badge système
	ctx.save();
	drawRoundedRect(ctx, cardX + 36, cardY + 32, 260, 42, 12);
	ctx.fillStyle = theme.softBg;
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = accent;
	ctx.stroke();

	ctx.fillStyle = accent;
	ctx.font = "bold 16px Sans";
	ctx.textAlign = "left";
	ctx.textBaseline = "middle";
	ctx.fillText("◈ NEXUS ANTI-OUT SHIELD", cardX + 54, cardY + 53);

	const tagText = success ? "● LOCK ENGAGED" : "● BYPASS DETECTED";
	const tagW = 215;
	const tagX = cardX + cardW - tagW - 36;
	drawRoundedRect(ctx, tagX, cardY + 32, tagW, 42, 12);
	ctx.fillStyle = success ? "rgba(16, 185, 129, 0.14)" : "rgba(244, 63, 94, 0.15)";
	ctx.fill();
	ctx.strokeStyle = statusAccent;
	ctx.stroke();

	ctx.fillStyle = success ? "#6ee7b7" : "#fda4af";
	ctx.font = "bold 15px Sans";
	ctx.textAlign = "center";
	ctx.fillText(tagText, tagX + tagW / 2, cardY + 53);
	ctx.restore();

	// Zone gauche : Anneaux radar + Avatar
	const radarX = cardX + 215;
	const radarY = cardY + 275;
	const avtRadius = 92;

	ctx.save();
	ctx.strokeStyle = theme.softBg;
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.arc(radarX, radarY, avtRadius + 38, 0, Math.PI * 2);
	ctx.stroke();

	ctx.setLineDash([10, 8]);
	ctx.strokeStyle = accent;
	ctx.lineWidth = 2.5;
	ctx.beginPath();
	ctx.arc(radarX, radarY, avtRadius + 20, 0, Math.PI * 2);
	ctx.stroke();
	ctx.setLineDash([]);

	ctx.beginPath();
	ctx.arc(radarX, radarY, avtRadius + 6, 0, Math.PI * 2);
	ctx.strokeStyle = statusAccent;
	ctx.lineWidth = 3.5;
	ctx.stroke();
	ctx.restore();

	ctx.save();
	ctx.beginPath();
	ctx.arc(radarX, radarY, avtRadius, 0, Math.PI * 2);
	ctx.closePath();
	ctx.clip();

	if (loadedAvatar) {
		ctx.drawImage(
			loadedAvatar,
			radarX - avtRadius,
			radarY - avtRadius,
			avtRadius * 2,
			avtRadius * 2
		);
	} else {
		ctx.fillStyle = "#1e293b";
		ctx.fillRect(radarX - avtRadius, radarY - avtRadius, avtRadius * 2, avtRadius * 2);
		ctx.fillStyle = "#f8fafc";
		ctx.font = "bold 52px Sans";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText((userName || "?").slice(0, 2).toUpperCase(), radarX, radarY);
	}
	ctx.restore();

	// Nom et UID sous le radar
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = "#ffffff";
	const displayUser = fitText(ctx, userName || "Membre", 340, 26, 17, "bold");
	ctx.fillText(displayUser, radarX, radarY + avtRadius + 56);

	ctx.fillStyle = "#94a3b8";
	ctx.font = "16px Sans";
	ctx.fillText(`ID : ${userId || "Inconnu"}`, radarX, radarY + avtRadius + 86);

	// Séparateur vertical dégradé
	const sepX = cardX + 430;
	const sepGrad = ctx.createLinearGradient(0, cardY + 100, 0, cardY + cardH - 45);
	sepGrad.addColorStop(0, "rgba(148, 163, 184, 0)");
	sepGrad.addColorStop(0.5, "rgba(148, 163, 184, 0.35)");
	sepGrad.addColorStop(1, "rgba(148, 163, 184, 0)");
	ctx.strokeStyle = sepGrad;
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(sepX, cardY + 100);
	ctx.lineTo(sepX, cardY + cardH - 45);
	ctx.stroke();

	// Zone droite : Titre principal + cartes d'information
	const infoX = sepX + 42;
	const infoW = cardX + cardW - infoX - 36;

	ctx.textAlign = "left";
	ctx.textBaseline = "middle";

	ctx.fillStyle = accent;
	ctx.font = "bold 15px Sans";
	ctx.fillText("EXIT INTERCEPTION REPORT", infoX, cardY + 114);

	ctx.fillStyle = "#f8fafc";
	const headline = fitText(
		ctx,
		success ? "Sortie bloquée • Retour forcé" : "Sortie détectée • Ré-ajout raté",
		infoW,
		34,
		24,
		"bold"
	);
	ctx.fillText(headline, infoX, cardY + 154);

	// Carte info 1 : Groupe
	drawRoundedRect(ctx, infoX, cardY + 194, infoW, 68, 14);
	ctx.fillStyle = "rgba(30, 41, 59, 0.55)";
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
	ctx.stroke();

	ctx.fillStyle = "#94a3b8";
	ctx.font = "bold 13px Sans";
	ctx.fillText("SALON PROTÉGÉ", infoX + 20, cardY + 214);

	ctx.fillStyle = "#f1f5f9";
	const safeGroup = fitText(ctx, groupName || "Groupe", infoW - 40, 21, 15, "bold");
	ctx.fillText(safeGroup, infoX + 20, cardY + 241);

	// Carte info 2 : Action effectuée
	drawRoundedRect(ctx, infoX, cardY + 278, infoW, 68, 14);
	ctx.fillStyle = theme.softBg;
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = accent;
	ctx.stroke();

	ctx.fillStyle = theme.pillText;
	ctx.font = "bold 13px Sans";
	ctx.fillText("ACTION SYSTÈME", infoX + 20, cardY + 298);

	ctx.fillStyle = "#ffffff";
	const actionLine = fitText(
		ctx,
		success
			? "Membre ré-intégré automatiquement dans le groupe"
			: "Ré-ajout impossible (profil bloqué ou restriction)",
		infoW - 40,
		19,
		14,
		"bold"
	);
	ctx.fillText(actionLine, infoX + 20, cardY + 325);

	// Carte info 3 : Règle de sécurité
	drawRoundedRect(ctx, infoX, cardY + 362, infoW, 64, 14);
	ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
	ctx.stroke();

	ctx.fillStyle = "#cbd5e1";
	const policyLine = fitText(
		ctx,
		"⚡ L'anti-out maintient l'effectif du salon tant qu'il est actif",
		infoW - 36,
		17,
		13,
		"normal"
	);
	ctx.fillText(policyLine, infoX + 18, cardY + 394);

	// Pied de carte
	ctx.fillStyle = "#64748b";
	ctx.font = "14px Sans";
	ctx.fillText(
		`MODE : ${success ? "PROTECTION ACTIVE" : "ALERTE PÉRIMÈTRE"}   •   ANTI-OUT v2.0`,
		infoX,
		cardY + cardH - 28
	);

	const tempDir = path.join(__dirname, "cache");
	if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
	const filePath = path.join(tempDir, `antiout_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.png`);
	const buffer = canvas.toBuffer("image/png");
	fs.writeFileSync(filePath, buffer);
	return filePath;
}

module.exports = {
	config: {
		name: "antiout",
		version: "2.0",
		author: "PEDRI",
		countDown: 5,
		role: 1,
		shortDescription: {
			en: "Prevent members from leaving the group",
			fr: "Empêcher les membres de quitter le groupe"
		},
		longDescription: {
			en: "Enable/disable anti-out feature that automatically adds back members who leave the group with a radar HUD card",
			fr: "Active ou désactive l'anti-out qui ré-ajoute automatiquement les membres qui quittent avec une carte radar"
		},
		category: "admin",
		guide: {
			en: "{pn} [on|off] - Turn anti-out feature on or off",
			fr: "{pn} [on|off] - Activer ou désactiver l'anti-out"
		}
	},

	langs: {
		en: {
			turnedOn: "🛡️ Anti-out activé pour ce groupe.",
			turnedOff: "🛡️ Anti-out désactivé pour ce groupe.",
			addedBack: "👤 %1 a tenté de quitter le groupe et a été ré-ajouté.",
			missingPermission: "❌ Impossible de ré-ajouter %1 (blocage ou Messenger désactivé)."
		},
		fr: {
			turnedOn: "🛡️ Anti-out activé pour ce groupe.",
			turnedOff: "🛡️ Anti-out désactivé pour ce groupe.",
			addedBack: "👤 %1 a tenté de quitter le groupe et a été ré-ajouté.",
			missingPermission: "❌ Impossible de ré-ajouter %1 (blocage ou Messenger désactivé)."
		}
	},

	onStart: async function ({ args, message, event, threadsData, getLang }) {
		if (args[0] === "on") {
			await threadsData.set(event.threadID, true, "data.antiout");
			return message.reply(getLang("turnedOn"));
		} else if (args[0] === "off") {
			await threadsData.set(event.threadID, false, "data.antiout");
			return message.reply(getLang("turnedOff"));
		} else {
			return message.reply("Utilise : antiout [on|off]");
		}
	},

	onEvent: async function ({ event, api, threadsData, usersData, getLang }) {
		if (event.logMessageType !== "log:unsubscribe") return;

		const antiout = await threadsData.get(event.threadID, "data.antiout");
		if (!antiout) return;

		const leftId = String(event.logMessageData?.leftParticipantFbId || "");
		const botId = String(api.getCurrentUserID?.() || "");
		if (!leftId || (botId && leftId === botId)) return;

		const [name, threadInfo] = await Promise.all([
			usersData.getName(leftId).catch(() => leftId),
			api.getThreadInfo(event.threadID).catch(() => null)
		]);

		const groupName = threadInfo?.threadName || threadInfo?.name || "Groupe";
		const avatarUrl = `https://graph.facebook.com/${leftId}/picture?height=500&width=500&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;

		let success = false;
		try {
			await api.addUserToGroup(leftId, event.threadID);
			success = true;
		} catch (_) {
			success = false;
		}

		let imgPath = null;
		try {
			imgPath = await generateAntioutCard({
				userName: name,
				userId: leftId,
				groupName,
				avatarUrl,
				success
			});

			await api.sendMessage(
				{
					body: success ? getLang("addedBack", name) : getLang("missingPermission", name),
					attachment: fs.createReadStream(imgPath)
				},
				event.threadID
			);
		} finally {
			if (imgPath && fs.existsSync(imgPath)) {
				fs.unlinkSync(imgPath);
			}
		}
	}
};
               
