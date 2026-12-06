const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const { getTime } = global.utils;

// Stock de 4 palettes harmonieuses pour le tirage aléatoire
const LEAVE_PALETTES = [
	{
		name: "Cyan Électrique & Émeraude",
		accent: { r: 56, g: 189, b: 248 },
		secondary: { r: 52, g: 211, b: 153 },
		bgA: "#081422",
		bgB: "#060911"
	},
	{
		name: "Violet Néon & Rose Magenta",
		accent: { r: 168, g: 85, b: 247 },
		secondary: { r: 244, g: 114, b: 182 },
		bgA: "#150a24",
		bgB: "#070a14"
	},
	{
		name: "Corail Rouge & Or Ambré",
		accent: { r: 244, g: 63, b: 94 },
		secondary: { r: 251, g: 191, b: 36 },
		bgA: "#180910",
		bgB: "#080b14"
	},
	{
		name: "Orange Vif & Jaune Doré",
		accent: { r: 249, g: 115, b: 22 },
		secondary: { r: 250, g: 204, b: 21 },
		bgA: "#1c0e06",
		bgB: "#070a12"
	}
];

const imageBufferCache = new Map();

async function resolveUserName(usersData, api, userID) {
	if (!userID) return "Unknown User";
	let name = await usersData.getName(userID);
	if (!name || name === `User ${userID}` || /^User \d+$/.test(name)) {
		try {
			const info = await api.getUserInfo(userID);
			const userInfo = info && (info[userID] || info[String(userID)]);
			if (userInfo && userInfo.name) {
				name = userInfo.name;
			}
		} catch (e) {
			// Garde le nom par défaut si l'API échoue
		}
	}
	return name || `User ${userID}`;
}

async function fetchImageBuffer(url, cacheKey) {
	if (!url) return null;
	if (cacheKey && imageBufferCache.has(cacheKey)) {
		return imageBufferCache.get(cacheKey);
	}

	const res = await fetch(url);
	if (!res.ok) throw new Error(`Échec chargement image (${res.status})`);
	const arrayBuffer = await res.arrayBuffer();
	const buf = Buffer.from(arrayBuffer);

	if (cacheKey) {
		imageBufferCache.set(cacheKey, buf);
		setTimeout(() => imageBufferCache.delete(cacheKey), 60000);
	}
	return buf;
}

async function getUserAvatarImage(userID) {
	if (!userID) return null;
	try {
		const url = `https://graph.facebook.com/${String(userID)}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;
		const buf = await fetchImageBuffer(url, `avatar_${String(userID)}`);
		return buf ? await loadImage(buf) : null;
	} catch (_) {
		return null;
	}
}

async function getThreadAvatarImage(api, threadData, threadID) {
	const candidateUrl =
		threadData?.imageSrc ||
		threadData?.threadImage ||
		threadData?.avatar ||
		null;

	if (candidateUrl) {
		try {
			const buf = await fetchImageBuffer(candidateUrl, `thread_${String(threadID)}`);
			if (buf) return await loadImage(buf);
		} catch (_) {}
	}

	if (api && typeof api.getThreadInfo === "function") {
		try {
			const info = await api.getThreadInfo(threadID);
			const infoUrl = info?.imageSrc || info?.threadImage || null;
			if (infoUrl) {
				const buf = await fetchImageBuffer(infoUrl, `thread_${String(threadID)}`);
				if (buf) return await loadImage(buf);
			}
		} catch (_) {}
	}

	return null;
}

function pickRandomPalette() {
	return LEAVE_PALETTES[Math.floor(Math.random() * LEAVE_PALETTES.length)];
}

function rgba({ r, g, b }, alpha = 1) {
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function fitSingleLine(ctx, text, maxWidth, startSize, minSize, weight = "bold") {
	const clean = String(text || "").trim();
	const prefix = weight ? `${weight} ` : "";
	let size = startSize;
	ctx.font = `${prefix}${size}px Sans`;
	while (size > minSize && ctx.measureText(clean).width > maxWidth) {
		size -= 1;
		ctx.font = `${prefix}${size}px Sans`;
	}
	let out = clean;
	while (out.length > 1 && ctx.measureText(out).width > maxWidth) {
		out = out.slice(0, -1);
	}
	if (out !== clean) out = `${out.slice(0, -1)}…`;
	return out;
}

function drawCircleImage(ctx, img, cx, cy, radius, borderColor, fallbackLabel) {
	const size = radius * 2;
	const x = cx - radius;
	const y = cy - radius;

	ctx.save();
	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.closePath();
	ctx.clip();

	if (img) {
		ctx.drawImage(img, x, y, size, size);
	} else {
		ctx.fillStyle = "#1e293b";
		ctx.fillRect(x, y, size, size);
		ctx.fillStyle = "#e2e8f0";
		ctx.font = `bold ${Math.max(12, Math.floor(radius * 0.55))}px Sans`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(fallbackLabel || "?", cx, cy + 1);
	}
	ctx.restore();

	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.strokeStyle = borderColor || "#ffffff";
	ctx.lineWidth = 3;
	ctx.stroke();
}

async function generateLeaveImage({
	userID,
	userName,
	threadID,
	threadData,
	threadName,
	statusText,
	explanationText,
	timeText,
	isRemoved,
	authorID,
	authorName
}) {
	const width = 920;
	const height = 420;
	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	const palette = pickRandomPalette();

	const [memberAvatar, threadAvatar, removerAvatar] = await Promise.all([
		getUserAvatarImage(userID),
		getThreadAvatarImage(null, threadData, threadID),
		isRemoved ? getUserAvatarImage(authorID) : Promise.resolve(null)
	]);

	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext("2d");

	// Fond dégradé
	const bgGradient = ctx.createLinearGradient(0, 0, width, height);
	bgGradient.addColorStop(0, palette.bgA);
	bgGradient.addColorStop(0.55, rgba(palette.accent, 0.14));
	bgGradient.addColorStop(1, palette.bgB);
	ctx.fillStyle = bgGradient;
	ctx.fillRect(0, 0, width, height);

	// Carte principale
	ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
	ctx.beginPath();
	ctx.roundRect(18, 18, width - 36, height - 36, 24);
	ctx.fill();

	ctx.strokeStyle = rgba(palette.accent, 0.92);
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.roundRect(18, 18, width - 36, height - 36, 24);
	ctx.stroke();

	// 1. En haut : photo du groupe + nom du groupe
	const grpRadius = 30;
	const grpCx = 74;
	const grpCy = 68;
	drawCircleImage(ctx, threadAvatar, grpCx, grpCy, grpRadius, rgba(palette.secondary, 0.95), "GRP");

	ctx.textAlign = "left";
	ctx.textBaseline = "top";
	const grpLabel = fitSingleLine(ctx, threadName || "Groupe", width - 210, 22, 15, "bold");
	ctx.fillStyle = "#ffffff";
	ctx.font = "bold 22px Sans";
	ctx.fillText(grpLabel, 116, 44);

	ctx.fillStyle = rgba(palette.secondary, 1);
	ctx.font = "bold 13px Sans";
	ctx.fillText(`${statusText.toUpperCase()} • ${timeText}`, 116, 73);

	// 2. Au milieu : photo de profil du membre + informations & explication
	const centerX = width / 2;
	const memberRadius = 56;
	const memberCy = 166;

	ctx.save();
	ctx.shadowColor = rgba(palette.accent, 0.75);
	ctx.shadowBlur = 14;
	drawCircleImage(ctx, memberAvatar, centerX, memberCy, memberRadius, rgba(palette.accent, 1), "MB");
	ctx.restore();

	ctx.textAlign = "center";
	ctx.textBaseline = "top";

	const memberTitle = fitSingleLine(ctx, userName || "Membre", width - 120, 25, 16, "bold");
	ctx.fillStyle = "#ffffff";
	ctx.font = "bold 25px Sans";
	ctx.fillText(memberTitle, centerX, 234);

	const expLine = fitSingleLine(ctx, explanationText || statusText, width - 140, 16, 12, "");
	ctx.fillStyle = "#e2e8f0";
	ctx.font = "16px Sans";
	ctx.fillText(expLine, centerX, 268);

	const metaLine = fitSingleLine(
		ctx,
		`Statut : ${statusText}  •  Groupe : ${threadName || "Groupe"}  •  Heure : ${timeText}`,
		width - 120,
		13,
		11,
		"bold"
	);
	ctx.fillStyle = "#94a3b8";
	ctx.font = "bold 13px Sans";
	ctx.fillText(metaLine, centerX, 298);

	// 3. Si supprimé : bloc de l'autre côté (en bas à droite) avec photo + nom de la personne qui a supprimé
	if (isRemoved) {
		const boxW = 290;
		const boxH = 68;
		const boxX = width - boxW - 36;
		const boxY = height - boxH - 34;

		ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
		ctx.beginPath();
		ctx.roundRect(boxX, boxY, boxW, boxH, 14);
		ctx.fill();

		ctx.strokeStyle = rgba(palette.accent, 0.9);
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.roundRect(boxX, boxY, boxW, boxH, 14);
		ctx.stroke();

		drawCircleImage(
			ctx,
			removerAvatar,
			boxX + 34,
			boxY + boxH / 2,
			22,
			rgba(palette.accent, 1),
			"AD"
		);

		ctx.textAlign = "left";
		ctx.textBaseline = "top";
		ctx.fillStyle = rgba(palette.accent, 1);
		ctx.font = "bold 11px Sans";
		ctx.fillText("SUPPRIMÉ PAR", boxX + 66, boxY + 13);

		const actorLabel = fitSingleLine(ctx, authorName || "Administrateur", boxW - 82, 15, 11, "bold");
		ctx.fillStyle = "#ffffff";
		ctx.font = "bold 15px Sans";
		ctx.fillText(actorLabel, boxX + 66, boxY + 31);
	}

	const filePath = path.join(cacheDir, `leave_${Date.now()}_${Math.random().toString(36).slice(2)}.png`);
	fs.writeFileSync(filePath, canvas.toBuffer("image/png"));
	return filePath;
}

module.exports = {
	config: {
		name: "leave",
		version: "3.2.0",
		author: "NTKhang | enhanced by ST",
		category: "events"
	},

	langs: {
		fr: {
			statusSelf: "A quitté le groupe",
			statusRemoved: "Retiré par {authorName}",
			explanationSelf: "{userName} a quitté le groupe {threadName} à {timeText}.",
			explanationRemoved: "{userName} a été retiré du groupe {threadName} par {authorName} à {timeText}."
		},
		en: {
			statusSelf: "Left the group",
			statusRemoved: "Removed by {authorName}",
			explanationSelf: "{userName} left {threadName} at {timeText}.",
			explanationRemoved: "{userName} was removed from {threadName} by {authorName} at {timeText}."
		}
	},

	onStart: async ({ threadsData, message, event, api, usersData, getLang }) => {
		if (event.logMessageType == "log:unsubscribe")
			return async function () {
				const { threadID } = event;
				const threadData = await threadsData.get(threadID);

				if (threadData.settings && threadData.settings.sendLeaveMessage === false)
					return;

				const { leftParticipantFbId } = event.logMessageData;
				if (leftParticipantFbId == api.getCurrentUserID())
					return;

				const threadName = threadData.threadName || "Groupe";
				const userName = await resolveUserName(usersData, api, leftParticipantFbId);
				const isSelfLeave = String(leftParticipantFbId) === String(event.author);
				const isRemoved = !isSelfLeave;
				const authorName = isSelfLeave
					? userName
					: await resolveUserName(usersData, api, event.author);

				const statusText = (isSelfLeave ? getLang("statusSelf") : getLang("statusRemoved"))
					.replace(/\{authorName\}/g, authorName)
					.replace(/\{userName\}/g, userName);

				const timeText = getTime("HH:mm");

				let explanationText;
				if (threadData.data && threadData.data.leaveMessage) {
					explanationText = String(threadData.data.leaveMessage)
						.replace(/\{userName\}/g, userName)
						.replace(/\{threadName\}/g, threadName)
						.replace(/\{authorName\}/g, authorName)
						.replace(/\{timeText\}/g, timeText);
				} else {
					const tpl = isSelfLeave ? getLang("explanationSelf") : getLang("explanationRemoved");
					explanationText = tpl
						.replace(/\{userName\}/g, userName)
						.replace(/\{threadName\}/g, threadName)
						.replace(/\{authorName\}/g, authorName)
						.replace(/\{timeText\}/g, timeText);
				}

				const imgPath = await generateLeaveImage({
					userID: leftParticipantFbId,
					userName,
					threadID,
					threadData,
					threadName,
					statusText,
					explanationText,
					timeText,
					isRemoved,
					authorID: event.author,
					authorName
				});

				const stream = fs.createReadStream(imgPath);
				const sent = await message.send({
					attachment: stream
				});

				setTimeout(() => {
					if (fs.existsSync(imgPath)) {
						fs.unlinkSync(imgPath);
					}
				}, 8000);

				return sent;
			};
	}
};
		
