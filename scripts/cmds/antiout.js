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

function detectAuraTheme(img, success) {
	const fallback = success
		? {
				r: 56,
				g: 189,
				b: 248,
				secondary: { r: 168, g: 85, b: 247 }
			}
		: {
				r: 244,
				g: 63,
				b: 94,
				secondary: { r: 251, g: 146, b: 60 }
			};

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

				if (b > r + 20 && b >= g - 15 && b > 70) {
					blueScore += (b - r) + sat * 0.55;
					blueSum[0] += r;
					blueSum[1] += g;
					blueSum[2] += b;
					blueCount++;
				}
			}
		}

		let primary = fallback;
		if (blueCount >= 40 && blueScore > 2200) {
			primary = {
				r: clampByte((blueSum[0] / blueCount) * 1.18),
				g: clampByte((blueSum[1] / blueCount) * 1.18),
				b: clampByte((blueSum[2] / blueCount) * 1.22)
			};
		} else if (generalCount > 0) {
			primary = {
				r: clampByte((generalSum[0] / generalCount) * 1.15),
				g: clampByte((generalSum[1] / generalCount) * 1.15),
				b: clampByte((generalSum[2] / generalCount) * 1.15)
			};
		}

		const secondary = {
			r: clampByte(255 - primary.r * 0.35),
			g: clampByte((primary.g + 90) * 0.75),
			b: clampByte((primary.b + 110) * 0.85)
		};

		return {
			primary,
			secondary,
			accent: rgbToHex(primary.r, primary.g, primary.b),
			secondaryHex: rgbToHex(secondary.r, secondary.g, secondary.b),
			auraCore: `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.65)`,
			auraMid: `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.28)`,
			secondaryGlow: `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.28)`,
			softBg: `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.15)`
		};
	} catch (_) {
		const { r, g, b } = fallback;
		const s = fallback.secondary;
		return {
			primary: { r, g, b },
			secondary: s,
			accent: rgbToHex(r, g, b),
			secondaryHex: rgbToHex(s.r, s.g, s.b),
			auraCore: `rgba(${r}, ${g}, ${b}, 0.65)`,
			auraMid: `rgba(${r}, ${g}, ${b}, 0.28)`,
			secondaryGlow: `rgba(${s.r}, ${s.g}, ${s.b}, 0.28)`,
			softBg: `rgba(${r}, ${g}, ${b}, 0.15)`
		};
	}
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

function drawAuraParticles(ctx, cx, cy, theme, success) {
	const count = 28;
	for (let i = 0; i < count; i++) {
		const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.14;
		const dist = 128 + ((i * 29) % 145);
		const px = cx + Math.cos(angle) * dist;
		const py = cy + Math.sin(angle) * dist * 0.92;
		const radius = 2 + (i % 4) * 1.4;

		ctx.save();
		ctx.beginPath();
		ctx.arc(px, py, radius, 0, Math.PI * 2);
		ctx.fillStyle =
			i % 3 === 0
				? theme.secondaryGlow.replace(/0\.28\)$/, "0.85)")
				: i % 2 === 0
					? theme.auraCore
					: success
						? "rgba(110, 231, 183, 0.75)"
						: "rgba(253, 164, 175, 0.75)";
		ctx.shadowColor = theme.accent;
		ctx.shadowBlur = 12;
		ctx.fill();
		ctx.restore();
	}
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

	const theme = detectAuraTheme(loadedAvatar, success);
	const statusHex = success ? "#34d399" : "#fb7185";
	const statusGlow = success ? "rgba(52, 211, 153, 0.42)" : "rgba(251, 113, 133, 0.42)";

	// Fond sombre cosmique + double halo d'aura
	const bgGrad = ctx.createLinearGradient(0, 0, width, height);
	bgGrad.addColorStop(0, "#04060e");
	bgGrad.addColorStop(0.5, "#0b1124");
	bgGrad.addColorStop(1, "#160f29");
	ctx.fillStyle = bgGrad;
	ctx.fillRect(0, 0, width, height);

	const auraCenterX = 335;
	const auraCenterY = 355;

	const outerAura = ctx.createRadialGradient(
		auraCenterX,
		auraCenterY,
		35,
		auraCenterX,
		auraCenterY,
		360
	);
	outerAura.addColorStop(0, theme.auraCore);
	outerAura.addColorStop(0.45, theme.auraMid);
	outerAura.addColorStop(0.78, theme.secondaryGlow);
	outerAura.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = outerAura;
	ctx.fillRect(0, 0, width, height);

	const rightAura = ctx.createRadialGradient(930, 230, 15, 930, 230, 320);
	rightAura.addColorStop(0, theme.secondaryGlow);
	rightAura.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = rightAura;
	ctx.fillRect(0, 0, width, height);

	// Carte vitrée principale
	const cardX = 68;
	const cardY = 62;
	const cardW = width - 136;
	const cardH = height - 124;

	ctx.save();
	ctx.shadowColor = theme.auraMid;
	ctx.shadowBlur = 35;
	drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
	ctx.fillStyle = "rgba(8, 12, 24, 0.78)";
	ctx.fill();
	ctx.lineWidth = 2;
	ctx.strokeStyle = theme.auraMid;
	ctx.stroke();
	ctx.restore();

	// Particules d'aura autour de l'avatar
	drawAuraParticles(ctx, auraCenterX, auraCenterY, theme, success);

	// Anneaux d'aura lumineux autour de l'avatar
	const avtRadius = 104;
	ctx.save();
	ctx.shadowColor = theme.accent;
	ctx.shadowBlur = 36;
	ctx.beginPath();
	ctx.arc(auraCenterX, auraCenterY, avtRadius + 16, 0, Math.PI * 2);
	ctx.strokeStyle = theme.auraMid;
	ctx.lineWidth = 3;
	ctx.stroke();

	const ringGrad = ctx.createLinearGradient(
		auraCenterX - avtRadius,
		auraCenterY - avtRadius,
		auraCenterX + avtRadius,
		auraCenterY + avtRadius
	);
	ringGrad.addColorStop(0, theme.accent);
	ringGrad.addColorStop(0.5, statusHex);
	ringGrad.addColorStop(1, theme.secondaryHex);

	ctx.beginPath();
	ctx.arc(auraCenterX, auraCenterY, avtRadius + 6, 0, Math.PI * 2);
	ctx.strokeStyle = ringGrad;
	ctx.lineWidth = 5;
	ctx.stroke();
	ctx.restore();

	// Avatar circulaire
	ctx.save();
	ctx.beginPath();
	ctx.arc(auraCenterX, auraCenterY, avtRadius, 0, Math.PI * 2);
	ctx.closePath();
	ctx.clip();

	if (loadedAvatar) {
		ctx.drawImage(
			loadedAvatar,
			auraCenterX - avtRadius,
			auraCenterY - avtRadius,
			avtRadius * 2,
			avtRadius * 2
		);
	} else {
		ctx.fillStyle = "#162038";
		ctx.fillRect(
			auraCenterX - avtRadius,
			auraCenterY - avtRadius,
			avtRadius * 2,
			avtRadius * 2
		);
		ctx.fillStyle = "#ffffff";
		ctx.font = "bold 56px Sans";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText((userName || "?").slice(0, 2).toUpperCase(), auraCenterX, auraCenterY);
	}
	ctx.restore();

	// Identité sous l'aura
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = "#ffffff";
	const displayUser = fitText(ctx, userName || "Membre", 360, 28, 18, "bold");
	ctx.fillText(displayUser, auraCenterX, auraCenterY + avtRadius + 56);

	ctx.fillStyle = "#cbd5e1";
	ctx.font = "16px Sans";
	ctx.fillText(`UID • ${userId || "Inconnu"}`, auraCenterX, auraCenterY + avtRadius + 88);

	// Colonne droite : Titre avec aura + cartes d'état
	const colX = 590;
	const colW = cardX + cardW - colX - 42;

	ctx.textAlign = "left";
	ctx.textBaseline = "middle";

	// Badge d'aura en haut à droite
	const pillText = success ? "✦ AURA LOCK • RÉ-AJOUTÉ" : "✦ AURA ALERT • ÉCHEC";
	drawRoundedRect(ctx, colX, cardY + 38, 280, 40, 20);
	ctx.fillStyle = theme.softBg;
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = success ? statusHex : theme.accent;
	ctx.stroke();

	ctx.save();
	ctx.shadowColor = statusGlow;
	ctx.shadowBlur = 12;
	ctx.fillStyle = success ? "#a7f3d0" : "#fecdd3";
	ctx.font = "bold 14px Sans";
	ctx.fillText(pillText, colX + 20, cardY + 58);
	ctx.restore();

	// Titre principal avec lueur d'aura
	ctx.save();
	ctx.shadowColor = theme.auraCore;
	ctx.shadowBlur = 24;
	ctx.fillStyle = "#ffffff";
	const titleText = fitText(
		ctx,
		success ? "AURA SHIELD ACTIVÉ" : "TENTATIVE INTERCEPTÉE",
		colW,
		40,
		28,
		"bold"
	);
	ctx.fillText(titleText, colX, cardY + 122);
	ctx.restore();

	ctx.fillStyle = "#cbd5e1";
	const subtitleText = fitText(
		ctx,
		success
			? "Le membre a voulu quitter mais l'aura du groupe l'a ramené."
			: "Tentative de départ détectée, ré-ajout bloqué par le compte.",
		colW,
		19,
		14,
		"normal"
	);
	ctx.fillText(subtitleText, colX, cardY + 166);

	// Bloc 1 : Groupe
	drawRoundedRect(ctx, colX, cardY + 206, colW, 74, 16);
	ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
	ctx.stroke();

	ctx.fillStyle = theme.accent;
	ctx.font = "bold 13px Sans";
	ctx.fillText("GROUPE PROTÉGÉ", colX + 22, cardY + 228);

	ctx.fillStyle = "#f8fafc";
	const safeGroup = fitText(ctx, groupName || "Groupe", colW - 44, 22, 16, "bold");
	ctx.fillText(safeGroup, colX + 22, cardY + 255);

	// Bloc 2 : Réaction de l'aura
	drawRoundedRect(ctx, colX, cardY + 296, colW, 74, 16);
	ctx.fillStyle = theme.softBg;
	ctx.fill();
	ctx.lineWidth = 1.5;
	ctx.strokeStyle = theme.accent;
	ctx.stroke();

	ctx.fillStyle = success ? "#6ee7b7" : "#fda4af";
	ctx.font = "bold 13px Sans";
	ctx.fillText("VERDICT DE L'AURA", colX + 22, cardY + 318);

	ctx.fillStyle = "#ffffff";
	const verdictText = fitText(
		ctx,
		success
			? "Retour instantané confirmé • Présence maintenue"
			: "Ré-ajout impossible • Restriction ou blocage actif",
		colW - 44,
		20,
		15,
		"bold"
	);
	ctx.fillText(verdictText, colX + 22, cardY + 345);

	// Barre inférieure
	ctx.fillStyle = "#94a3b8";
	ctx.font = "15px Sans";
	ctx.fillText(
		`✦ ANTI-OUT AURA EDITION   •   STATUT : ${success ? "LOCKED" : "RESTRICTED"}`,
		colX,
		cardY + cardH - 32
	);

	const tempDir = path.join(__dirname, "cache");
	if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
	const filePath = path.join(
		tempDir,
		`antiout_aura_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.png`
	);
	const buffer = canvas.toBuffer("image/png");
	fs.writeFileSync(filePath, buffer);
	return filePath;
}

module.exports = {
	config: {
		name: "antiout",
		version: "3.0",
		author: "PEDRI",
		countDown: 5,
		role: 1,
		shortDescription: {
			en: "Prevent members from leaving the group",
			fr: "Empêcher les membres de quitter le groupe"
		},
		longDescription: {
			en: "Enable/disable anti-out feature that automatically adds back members who leave the group with an aura card",
			fr: "Active ou désactive l'anti-out qui ré-ajoute automatiquement les membres qui quittent avec une carte à aura"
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
					
