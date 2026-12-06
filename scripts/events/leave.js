const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const { getTime } = global.utils;

const avatarCache = new Map();

const LEAVE_PALETTES = [
	{
		name: "Bleu Spatial",
		bgStart: "#050714",
		bgMid: "#091c33",
		bgEnd: "#040610",
		accent: "#38bdf8",
		ring: "#22d3ee",
		nebulaA: "rgba(56, 189, 248, 0.24)",
		nebulaB: "rgba(34, 211, 238, 0.16)",
		starCol: "rgba(186, 230, 253, 0.85)",
		metaCol: "#bae6fd"
	},
	{
		name: "Violet Galactique",
		bgStart: "#060514",
		bgMid: "#150c2e",
		bgEnd: "#04040f",
		accent: "#c084fc",
		ring: "#e879f9",
		nebulaA: "rgba(192, 132, 252, 0.24)",
		nebulaB: "rgba(168, 85, 247, 0.16)",
		starCol: "rgba(243, 232, 255, 0.85)",
		metaCol: "#e9d5ff"
	},
	{
		name: "Emeraude Celeste",
		bgStart: "#040d12",
		bgMid: "#082429",
		bgEnd: "#03080b",
		accent: "#2dd4bf",
		ring: "#34d399",
		nebulaA: "rgba(45, 212, 191, 0.22)",
		nebulaB: "rgba(59, 130, 246, 0.18)",
		starCol: "rgba(204, 251, 241, 0.85)",
		metaCol: "#99f6e4"
	},
	{
		name: "Or & Ambre",
		bgStart: "#120904",
		bgMid: "#2b1608",
		bgEnd: "#090402",
		accent: "#fbbf24",
		ring: "#f59e0b",
		nebulaA: "rgba(251, 191, 36, 0.22)",
		nebulaB: "rgba(249, 115, 22, 0.16)",
		starCol: "rgba(254, 243, 199, 0.85)",
		metaCol: "#fde68a"
	}
];

async function fetchBufferFromUrl(url) {
	if (!url || typeof url !== "string") return null;
	const res = await fetch(url);
	if (!res.ok) return null;
	return Buffer.from(await res.arrayBuffer());
}

async function getAvatarBuffer(userID, forceFresh = false) {
	if (!userID) return null;
	const key = String(userID);
	if (!forceFresh && avatarCache.has(key)) return avatarCache.get(key);
	const url = `https://graph.facebook.com/${key}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;
	const buf = await fetchBufferFromUrl(url);
	if (!buf) throw new Error("Impossible de charger l'avatar");
	avatarCache.set(key, buf);
	setTimeout(() => avatarCache.delete(key), 60000);
	return buf;
}

async function getThreadPhotoBuffer(threadID, threadData = null, api = null) {
	const key = `thread_${String(threadID)}`;
	if (avatarCache.has(key)) return avatarCache.get(key);

	const candidates = [
		threadData?.imageSrc,
		threadData?.threadImage,
		threadData?.icon,
		threadData?.data?.imageSrc
	];

	if (!candidates.some(Boolean) && typeof api?.getThreadInfo === "function") {
		try {
			const info = await api.getThreadInfo(threadID);
			if (info?.imageSrc) candidates.push(info.imageSrc);
			if (info?.threadImage) candidates.push(info.threadImage);
		} catch (_) {}
	}

	for (const url of candidates) {
		try {
			const buf = await fetchBufferFromUrl(url);
			if (buf && buf.length > 0) {
				avatarCache.set(key, buf);
				setTimeout(() => avatarCache.delete(key), 60000);
				return buf;
			}
		} catch (_) {}
	}

	try {
		return await getAvatarBuffer(threadID, false);
	} catch (_) {
		return null;
	}
}

function sanitizeText(str, fallback = "") {
	const raw = String(str ?? "");
	const rawNormalized = raw.replace(/\s+/g, " ").trim();
	if (!rawNormalized) return fallback;

	try {
		const normalized = raw.normalize("NFKC");
		const cleaned = normalized
			.replace(/[\u0000-\u001F\u007F-\u009F\uFFFD]/g, "")
			.replace(/[\u{1D400}-\u{1D7FF}\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}\u200B-\u200D]/gu, "")
			.replace(/\s+/g, " ")
			.trim();
		return cleaned || rawNormalized || fallback;
	} catch (_) {
		return rawNormalized || fallback;
	}
}

function fitSingleLine(ctx, text, maxWidth, fontSpec) {
	ctx.font = fontSpec;
	let out = sanitizeText(text, "");
	if (!out) return "";
	if (ctx.measureText(out).width <= maxWidth) return out;
	while (out.length > 1) {
		out = out.slice(0, -1).trimEnd();
		const candidate = `${out}...`;
		if (ctx.measureText(candidate).width <= maxWidth) return candidate;
	}
	return "...";
}

function drawRoundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, r);
}

function drawDecoratedBackdrop(ctx, w, h, theme) {
	const bg = ctx.createLinearGradient(0, 0, w, h);
	bg.addColorStop(0, theme.bgStart);
	bg.addColorStop(0.5, theme.bgMid);
	bg.addColorStop(1, theme.bgEnd);
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	const g1 = ctx.createRadialGradient(w * 0.22, h * 0.28, 12, w * 0.22, h * 0.28, 280);
	g1.addColorStop(0, theme.nebulaA);
	g1.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = g1;
	ctx.fillRect(0, 0, w, h);

	const g2 = ctx.createRadialGradient(w * 0.78, h * 0.72, 12, w * 0.78, h * 0.72, 300);
	g2.addColorStop(0, theme.nebulaB);
	g2.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = g2;
	ctx.fillRect(0, 0, w, h);

	const nodes = [
		[48, 150], [92, 174], [134, 146],
		[w - 134, 148], [w - 90, 176], [w - 48, 152],
		[56, h - 125], [104, h - 150],
		[w - 108, h - 150], [w - 56, h - 125]
	];
	const edges = [[0, 1], [1, 2], [3, 4], [4, 5], [6, 7], [8, 9]];

	ctx.save();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
	ctx.lineWidth = 1.2;
	for (const [a, b] of edges) {
		ctx.beginPath();
		ctx.moveTo(nodes[a][0], nodes[a][1]);
		ctx.lineTo(nodes[b][0], nodes[b][1]);
		ctx.stroke();
	}
	for (const [nx, ny] of nodes) {
		ctx.fillStyle = theme.accent;
		ctx.beginPath();
		ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
		ctx.fill();
	}

	for (let i = 0; i < 64; i++) {
		const sx = ((i * 73 + 29) % (w - 64)) + 32;
		const sy = ((i * 47 + 23) % (h - 64)) + 32;
		const sr = i % 4 === 0 ? 1.8 : 1.1;
		ctx.fillStyle = i % 5 === 0 ? theme.starCol : "rgba(255, 255, 255, 0.55)";
		ctx.beginPath();
		ctx.arc(sx, sy, sr, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();

	ctx.strokeStyle = theme.accent;
	ctx.lineWidth = 3;
	drawRoundRect(ctx, 20, 20, w - 40, h - 40, 28);
	ctx.stroke();

	ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
	ctx.lineWidth = 1.2;
	drawRoundRect(ctx, 28, 28, w - 56, h - 56, 22);
	ctx.stroke();
}

function drawCircleAvatar(ctx, img, cx, cy, radius, borderColor, borderWidth = 3) {
	ctx.save();
	ctx.beginPath();
	ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
	ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
	ctx.fill();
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
	ctx.strokeStyle = borderColor;
	ctx.lineWidth = borderWidth;
	ctx.stroke();
}

async function generateLeaveCard({
	isRemoved,
	userID,
	displayName,
	removerID,
	removerName,
	threadID,
	threadName,
	threadPhotoBuf,
	timeString
}) {
	const w = 960;
	const h = 440;
	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	const theme = LEAVE_PALETTES[Math.floor(Math.random() * LEAVE_PALETTES.length)];

	let threadImg = null;
	let userImg = null;
	let removerImg = null;

	try {
		const gBuf = threadPhotoBuf || await getAvatarBuffer(threadID, false);
		if (gBuf) threadImg = await loadImage(gBuf);
	} catch (_) {}
	try { userImg = await loadImage(await getAvatarBuffer(userID, true)); } catch (_) {}
	if (isRemoved && removerID) {
		try { removerImg = await loadImage(await getAvatarBuffer(removerID, false)); } catch (_) {}
	}

	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	drawDecoratedBackdrop(ctx, w, h, theme);

	const cleanGroup = sanitizeText(threadName, "Groupe");
	const cleanUser = sanitizeText(displayName, "Membre");
	const cleanRemover = sanitizeText(removerName, "Admin");
	const cleanTime = sanitizeText(timeString, "00:00");

	// En-tête haut gauche : photo du groupe + nom du groupe + statut (sans l'heure en haut)
	drawCircleAvatar(ctx, threadImg, 78, 76, 30, theme.accent, 3);

	ctx.textAlign = "left";
	ctx.fillStyle = "#ffffff";
	const fittedGroupTop = fitSingleLine(ctx, cleanGroup, 760, "bold 20px Sans");
	ctx.fillText(fittedGroupTop, 120, 66);

	const maxNameW = Math.floor((w - 280) / 2);
	const fittedUser = fitSingleLine(ctx, cleanUser, 780, "bold 32px Sans");
	const userShort = fitSingleLine(ctx, cleanUser, maxNameW, "20px Sans");
	const removerShort = fitSingleLine(ctx, cleanRemover, maxNameW, "20px Sans");

	ctx.fillStyle = theme.accent;
	const topStatusText = isRemoved
		? `REMOVED BY ${fitSingleLine(ctx, cleanRemover, 240, "bold 15px Sans")}`
		: "LEFT THE GROUP";
	ctx.fillText(fitSingleLine(ctx, topStatusText, 760, "bold 15px Sans"), 120, 90);

	// Avatar central du membre
	const centerY = isRemoved ? 176 : 182;
	const centerR = isRemoved ? 50 : 54;
	drawCircleAvatar(ctx, userImg, w / 2, centerY, centerR, theme.ring, 4);

	// Nom du membre
	ctx.textAlign = "center";
	ctx.fillStyle = "#ffffff";
	ctx.fillText(fittedUser, w / 2, centerY + centerR + 34);

	// Phrase principale sans l'heure à la fin de "le groupe"
	ctx.fillStyle = "#e2e8f0";
	const descRaw = isRemoved
		? `${userShort} a été retiré du groupe par ${removerShort}`
		: `${userShort} a quitté le groupe`;
	ctx.fillText(fitSingleLine(ctx, descRaw, 860, "20px Sans"), w / 2, centerY + centerR + 70);

	// Ligne du bas : statut + "Heure : ..."
	ctx.fillStyle = theme.metaCol;
	const metaRaw = isRemoved
		? `Statut : Retiré par ${fitSingleLine(ctx, cleanRemover, 240, "16px Sans")}  •  Heure : ${cleanTime}`
		: `Statut : A quitté le groupe  •  Heure : ${cleanTime}`;
	ctx.fillText(fitSingleLine(ctx, metaRaw, 880, "16px Sans"), w / 2, centerY + centerR + 102);

	// Encart "SUPPRIME PAR" en bas à droite sur la carte membre retiré
	if (isRemoved) {
		const boxW = 304;
		const boxH = 52;
		const boxX = w - boxW - 40;
		const boxY = h - boxH - 32;

		ctx.fillStyle = "rgba(8, 20, 34, 0.86)";
		drawRoundRect(ctx, boxX, boxY, boxW, boxH, 14);
		ctx.fill();
		ctx.strokeStyle = theme.accent;
		ctx.lineWidth = 2;
		drawRoundRect(ctx, boxX, boxY, boxW, boxH, 14);
		ctx.stroke();

		drawCircleAvatar(ctx, removerImg, boxX + 28, boxY + boxH / 2, 18, theme.accent, 2);

		ctx.textAlign = "left";
		ctx.fillStyle = theme.accent;
		ctx.font = "bold 11px Sans";
		ctx.fillText("SUPPRIME PAR", boxX + 54, boxY + 19);

		ctx.fillStyle = "#ffffff";
		ctx.fillText(
			fitSingleLine(ctx, cleanRemover, boxW - 68, "bold 17px Sans"),
			boxX + 54,
			boxY + 39
		);
	}

	const filePath = path.join(cacheDir, `leave_${isRemoved ? "rem" : "left"}_${userID}_${Date.now()}.png`);
	fs.writeFileSync(filePath, canvas.toBuffer("image/png"));
	return filePath;
}
	module.exports = {
	config: {
		name: "leave",
		version: "3.2.0",
		author: "PEDRI",
		category: "events"
	},

	onStart: async ({ event, api, usersData, threadsData, message }) => {
		if (event.logMessageType !== "log:unsubscribe") return;

		return async function () {
			const { threadID, logMessageData, author } = event;
			const leftUid = String(logMessageData?.leftParticipantFbId || "");
			if (!leftUid || leftUid === String(api.getCurrentUserID())) return;

			const threadData = await threadsData?.get?.(threadID).catch(() => ({})) || {};
			if (threadData?.settings?.sendLeaveMessage === false) return;

			let threadInfo = null;
			if (!threadData?.threadName || !threadData?.imageSrc || !threadData?.threadImage) {
				if (typeof api.getThreadInfo === "function") {
					threadInfo = await api.getThreadInfo(threadID).catch(() => null);
				}
			}

			const mergedThread = { ...threadInfo, ...threadData };
			const rawThreadName = mergedThread.threadName || mergedThread.name || "Groupe";
			const safeGroup = sanitizeText(rawThreadName, "Groupe");
			const threadPhotoBuf = await getThreadPhotoBuffer(threadID, mergedThread, api).catch(() => null);

			let userName = "";
			try {
				userName = await usersData?.getName?.(leftUid);
			} catch (_) {}
			if (!userName || userName === "Unknown") {
				const uInfo = await api.getUserInfo?.(leftUid).catch(() => null);
				userName = uInfo?.[leftUid]?.name || leftUid;
			}
			const safeUser = sanitizeText(userName, "Membre");

			const isRemoved = Boolean(author && String(author) !== leftUid);
			let removerName = "";
			if (isRemoved) {
				try {
					removerName = await usersData?.getName?.(String(author));
				} catch (_) {}
				if (!removerName || removerName === "Unknown") {
					const rInfo = await api.getUserInfo?.(String(author)).catch(() => null);
					removerName = rInfo?.[String(author)]?.name || String(author);
				}
			}
			const safeRemover = sanitizeText(removerName, "Admin");

			const timeString = typeof getTime === "function"
				? getTime("HH:mm")
				: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

			let imgPath = null;
			try {
				imgPath = await generateLeaveCard({
					isRemoved,
					userID: leftUid,
					displayName: safeUser,
					removerID: isRemoved ? String(author) : null,
					removerName: safeRemover,
					threadID,
					threadName: safeGroup,
					threadPhotoBuf,
					timeString
				});
			} catch (err) {
				console.error("Leave card error:", err.message);
			}

			const bodyText = isRemoved
				? `${safeUser} a été retiré du groupe par ${safeRemover}  •  Heure : ${timeString}`
				: `${safeUser} a quitté le groupe  •  Heure : ${timeString}`;

			if (imgPath) {
				await message.send({
					body: bodyText,
					attachment: fs.createReadStream(imgPath)
				});
				setTimeout(() => fs.existsSync(imgPath) && fs.unlinkSync(imgPath), 6000);
			} else {
				await message.send(bodyText);
			}
		};
	}
};
					 
