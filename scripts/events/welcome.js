const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const { getTime } = global.utils;

if (!global.temp.welcomeEvent) global.temp.welcomeEvent = {};

// Toutes les informations personnalisables sont lues depuis config.json
// (chargé par GoatBot dans global.GoatBot.config).
function getBotConfig() {
	return global.GoatBot?.config || {};
}

function getCreatorID() {
	const config = getBotConfig();
	return String(config.creatorID || config.developerID || config.ownerID || "");
}

function getCreatorNameFallback() {
	const config = getBotConfig();
	return config.creatorName || config.ownerName || "Créateur";
}

const WELCOME_PALETTES = [
	{
		name: "Cyan Spatial",
		bgStart: "#050714",
		bgMid: "#091c33",
		bgEnd: "#040610",
		accent: "#38bdf8",
		ring: "#22d3ee",
		nebulaA: "rgba(56, 189, 248, 0.24)",
		nebulaB: "rgba(168, 85, 247, 0.18)",
		starCol: "rgba(186, 230, 253, 0.85)"
	},
	{
		name: "Violet Galactique",
		bgStart: "#060514",
		bgMid: "#150c2e",
		bgEnd: "#04040f",
		accent: "#c084fc",
		ring: "#e879f9",
		nebulaA: "rgba(192, 132, 252, 0.24)",
		nebulaB: "rgba(56, 189, 248, 0.16)",
		starCol: "rgba(243, 232, 255, 0.85)"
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
		starCol: "rgba(204, 251, 241, 0.85)"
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
		starCol: "rgba(254, 243, 199, 0.85)"
	}
];

const BOT_GALAXY_MARQUES = [
	{
		badge: "GALAXIE 01",
		bgStart: "#050514",
		bgMid: "#0c1030",
		bgEnd: "#040410",
		primary: "#fbbf24",
		secondary: "#38bdf8",
		botRing: "#38bdf8",
		nebulaA: "rgba(251, 191, 36, 0.20)",
		nebulaB: "rgba(56, 189, 248, 0.22)",
		starCol: "rgba(254, 243, 199, 0.85)"
	},
	{
		badge: "GALAXIE 02",
		bgStart: "#050514",
		bgMid: "#160b32",
		bgEnd: "#040410",
		primary: "#22d3ee",
		secondary: "#f472b6",
		botRing: "#f472b6",
		nebulaA: "rgba(34, 211, 238, 0.20)",
		nebulaB: "rgba(244, 114, 182, 0.22)",
		starCol: "rgba(224, 242, 254, 0.85)"
	}
];

const avatarCache = new Map();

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

async function resolveThreadMeta(threadID, threadData = null, api = null) {
	let info = null;
	const needsInfo =
		!threadData?.threadName ||
		!threadData?.name ||
		(!threadData?.imageSrc && !threadData?.threadImage && !threadData?.icon && !threadData?.data?.imageSrc);

	if (needsInfo && typeof api?.getThreadInfo === "function") {
		info = await api.getThreadInfo(threadID).catch(() => null);
	}

	const merged = { ...(info || {}), ...(threadData || {}) };
	const rawName = merged.threadName || merged.name || info?.threadName || info?.name || "Groupe";
	const cleanName = sanitizeText(rawName, "Groupe");

	const cacheKey = `thread_${String(threadID)}`;
	let photoBuf = avatarCache.get(cacheKey) || null;
	if (!photoBuf) {
		const candidates = [
			merged.imageSrc,
			merged.threadImage,
			merged.icon,
			merged.data?.imageSrc,
			info?.imageSrc,
			info?.threadImage
		].filter(Boolean);

		for (const url of candidates) {
			try {
				const buf = await fetchBufferFromUrl(url);
				if (buf && buf.length > 0) {
					photoBuf = buf;
					avatarCache.set(cacheKey, buf);
					setTimeout(() => avatarCache.delete(cacheKey), 60000);
					break;
				}
			} catch (_) {}
		}
	}

	if (!photoBuf) {
		try {
			photoBuf = await getAvatarBuffer(threadID, false);
		} catch (_) {
			photoBuf = null;
		}
	}

	return { threadName: cleanName, threadPhotoBuf: photoBuf, threadInfo: info, mergedThread: merged };
}

function sanitizeText(str, fallback = "") {
	const raw = String(str ?? "");
	const rawNormalized = raw.replace(/\s+/g, " ").trim();
	if (!rawNormalized) return fallback;

	try {
		const normalized = raw.normalize("NFKC");
		const cleaned = normalized
			.replace(/[\u0000-\u001F\u007F-\u009F\uFFFD]/g, "")
			.replace(/[\u{1D400}-\u{1D7FF}\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}\u{200B}-\u{200D}]/gu, "")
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

function drawDecoratedBackdrop(ctx, w, h, { bgStart, bgMid, bgEnd, nebulaA, nebulaB, starCol, accent }) {
	const bg = ctx.createLinearGradient(0, 0, w, h);
	bg.addColorStop(0, bgStart);
	bg.addColorStop(0.5, bgMid);
	bg.addColorStop(1, bgEnd);
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	const g1 = ctx.createRadialGradient(w * 0.22, h * 0.28, 12, w * 0.22, h * 0.28, 280);
	g1.addColorStop(0, nebulaA);
	g1.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = g1;
	ctx.fillRect(0, 0, w, h);

	const g2 = ctx.createRadialGradient(w * 0.78, h * 0.72, 12, w * 0.78, h * 0.72, 300);
	g2.addColorStop(0, nebulaB);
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
				}	for (const [nx, ny] of nodes) {
		ctx.fillStyle = accent;
		ctx.beginPath();
		ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
		ctx.fill();
	}

	for (let i = 0; i < 64; i++) {
		const sx = ((i * 73 + 29) % (w - 64)) + 32;
		const sy = ((i * 47 + 23) % (h - 64)) + 32;
		const sr = i % 4 === 0 ? 1.8 : 1.1;
		ctx.fillStyle = i % 5 === 0 ? starCol : "rgba(255, 255, 255, 0.55)";
		ctx.beginPath();
		ctx.arc(sx, sy, sr, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();

	ctx.strokeStyle = accent;
	ctx.lineWidth = 3;
	drawRoundRect(ctx, 20, 20, w - 40, h - 40, 28);
	ctx.stroke();

	ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
	ctx.lineWidth = 1.2;
	drawRoundRect(ctx, 28, 28, w - 56, h - 56, 22);
	ctx.stroke();
}

function drawCircleAvatar(ctx, img, cx, cy, radius, borderColor, borderWidth = 3, withHalo = true) {
	if (withHalo) {
		ctx.save();
		ctx.beginPath();
		ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
		ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
		ctx.fill();
		ctx.restore();
	}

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

async function getCreatorName(usersData, api) {
	const creatorID = getCreatorID();
	const fallback = getCreatorNameFallback();
	if (!creatorID) return fallback;
	try {
		const n = await usersData?.getName?.(creatorID);
		if (n && n !== "Unknown" && !String(n).startsWith("User ")) return sanitizeText(n, fallback);
	} catch (_) {}
	try {
		const info = await api?.getUserInfo?.(creatorID);
		if (info?.[creatorID]?.name) return sanitizeText(info[creatorID].name, fallback);
	} catch (_) {}
	return fallback;
}

async function generateCreatorPng({ botID, creatorID, creatorName, botName, threadID, threadName, threadPhotoBuf }) {
	const w = 960;
	const h = 440;
	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
	const marque = BOT_GALAXY_MARQUES[Math.floor(Math.random() * BOT_GALAXY_MARQUES.length)];

	let botImg = null;
	let devImg = null;
	let groupImg = null;
	try { botImg = await loadImage(await getAvatarBuffer(botID, false)); } catch (_) {}
	try { devImg = await loadImage(await getAvatarBuffer(creatorID, false)); } catch (_) {}
	try {
		const gBuf = threadPhotoBuf || await getAvatarBuffer(threadID, false);
		if (gBuf) groupImg = await loadImage(gBuf);
	} catch (_) {}

	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	drawDecoratedBackdrop(ctx, w, h, {
		bgStart: marque.bgStart,
		bgMid: marque.bgMid,
		bgEnd: marque.bgEnd,
		nebulaA: marque.nebulaA,
		nebulaB: marque.nebulaB,
		starCol: marque.starCol,
		accent: marque.primary
	});

	ctx.fillStyle = "rgba(10, 14, 28, 0.78)";
	drawRoundRect(ctx, 44, 44, 116, 28, 8);
	ctx.fill();
	ctx.strokeStyle = marque.primary;
	ctx.lineWidth = 1.5;
	drawRoundRect(ctx, 44, 44, 116, 28, 8);
	ctx.stroke();

	ctx.textAlign = "center";
	ctx.fillStyle = marque.primary;
	ctx.font = "bold 12px Sans";
	ctx.fillText(sanitizeText(marque.badge, "GALAXIE"), 102, 62);

	drawCircleAvatar(ctx, groupImg, 190, 58, 20, marque.secondary, 2, true);

	ctx.textAlign = "left";
	ctx.fillStyle = "#ffffff";
	ctx.fillText(
		fitSingleLine(ctx, `GROUPE : ${sanitizeText(threadName, "Groupe")}`, 650, "bold 18px Sans"),
		220,
		64
	);

	ctx.textAlign = "center";
	ctx.fillStyle = marque.primary;
	ctx.font = "bold 16px Sans";
	ctx.fillText("DEVELOPED BY", w / 2, 108);

	drawCircleAvatar(ctx, devImg, w / 2, 176, 52, marque.primary, 4, true);

	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitSingleLine(ctx, sanitizeText(creatorName, getCreatorNameFallback()), 760, "bold 30px Sans"), w / 2, 262);

	ctx.fillStyle = "#cbd5e1";
	ctx.font = "18px Sans";
	ctx.fillText("createur officiel", w / 2, 292);

	const boxW = 304;
	const boxH = 54;
	const boxX = w - boxW - 40;
	const boxY = h - boxH - 32;

	ctx.fillStyle = "rgba(8, 12, 24, 0.86)";
	drawRoundRect(ctx, boxX, boxY, boxW, boxH, 14);
	ctx.fill();
	ctx.strokeStyle = marque.botRing;
	ctx.lineWidth = 2;
	drawRoundRect(ctx, boxX, boxY, boxW, boxH, 14);
	ctx.stroke();

	drawCircleAvatar(ctx, botImg, boxX + 28, boxY + boxH / 2, 18, marque.botRing, 2, true);

	ctx.textAlign = "left";
	ctx.fillStyle = marque.botRing;
	ctx.font = "bold 11px Sans";
	ctx.fillText("BOT", boxX + 54, boxY + 20);

	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitSingleLine(ctx, sanitizeText(botName, getBotConfig().nickNameBot || "Bot"), boxW - 68, "bold 17px Sans"), boxX + 54, boxY + 40);

	const pngPath = path.join(cacheDir, `creator_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
	fs.writeFileSync(pngPath, canvas.toBuffer("image/png"));
	return pngPath;
					}

async function generateWelcomePng({
	userID,
	displayName,
	threadID,
	threadName,
	threadPhotoBuf,
	memberNumber,
	totalMembers,
	totalAdmins,
	addedByID,
	addedByName,
	timeString
}) {
	const w = 960;
	const h = 440;
	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	const palette = WELCOME_PALETTES[Math.floor(Math.random() * WELCOME_PALETTES.length)];

	let threadImg = null;
	let userImg = null;
	let adderImg = null;

	try {
		const gBuf = threadPhotoBuf || await getAvatarBuffer(threadID, false);
		if (gBuf) threadImg = await loadImage(gBuf);
	} catch (_) {}
	try { userImg = await loadImage(await getAvatarBuffer(userID, true)); } catch (_) {}
	if (addedByID) {
		try { adderImg = await loadImage(await getAvatarBuffer(addedByID, false)); } catch (_) {}
	}

	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	drawDecoratedBackdrop(ctx, w, h, {
		bgStart: palette.bgStart,
		bgMid: palette.bgMid,
		bgEnd: palette.bgEnd,
		nebulaA: palette.nebulaA,
		nebulaB: palette.nebulaB,
		starCol: palette.starCol,
		accent: palette.accent
	});

	const cleanGroup = sanitizeText(threadName, "Groupe");
	const cleanUser = sanitizeText(displayName, "Nouveau membre");
	const cleanAddedBy = sanitizeText(addedByName, "Inconnu");
	const cleanTime = sanitizeText(timeString, "00:00");

	// Haut gauche : photo du groupe + nom du groupe + badge WELCOME
	drawCircleAvatar(ctx, threadImg, 78, 76, 30, palette.accent, 3, true);

	ctx.textAlign = "left";
	ctx.fillStyle = "#ffffff";
	const fittedGroupTop = fitSingleLine(ctx, cleanGroup, 470, "bold 20px Sans");
	ctx.fillText(fittedGroupTop, 120, 66);

	ctx.fillStyle = palette.accent;
	ctx.fillText("WELCOME", 120, 90);

	// Haut droite : profil et nom de la personne qui a ajouté
	const adderBoxW = 248;
	const adderBoxH = 50;
	const adderBoxX = w - adderBoxW - 42;
	const adderBoxY = 48;

	ctx.fillStyle = "rgba(8, 12, 24, 0.72)";
	drawRoundRect(ctx, adderBoxX, adderBoxY, adderBoxW, adderBoxH, 13);
	ctx.fill();
	ctx.strokeStyle = palette.accent;
	ctx.lineWidth = 1.5;
	drawRoundRect(ctx, adderBoxX, adderBoxY, adderBoxW, adderBoxH, 13);
	ctx.stroke();	drawCircleAvatar(ctx, adderImg, adderBoxX + 26, adderBoxY + adderBoxH / 2, 17, palette.ring, 2, true);

	ctx.textAlign = "left";
	ctx.fillStyle = palette.accent;
	ctx.font = "bold 10px Sans";
	ctx.fillText("AJOUTÉ PAR", adderBoxX + 50, adderBoxY + 18);

	ctx.fillStyle = "#ffffff";
	ctx.fillText(
		fitSingleLine(ctx, cleanAddedBy, adderBoxW - 62, "bold 15px Sans"),
		adderBoxX + 50,
		adderBoxY + 37
	);

	// Avatar central + nom du membre
	drawCircleAvatar(ctx, userImg, w / 2, 162, 48, palette.ring, 4, true);

	const fittedUser = fitSingleLine(ctx, cleanUser, 780, "bold 30px Sans");
	ctx.textAlign = "center";
	ctx.fillStyle = "#ffffff";
	ctx.fillText(fittedUser, w / 2, 240);

	const maxPartW = Math.floor((w - 260) / 2);
	const userForSentence = fitSingleLine(ctx, cleanUser, maxPartW, "bold 18px Sans");
	const addedForSentence = fitSingleLine(ctx, cleanAddedBy, maxPartW, "bold 18px Sans");
	const belowNameMsg = `${userForSentence} a rejoint le groupe ajouté par ${addedForSentence}`;
	ctx.fillStyle = "#e2e8f0";
	ctx.fillText(fitSingleLine(ctx, belowNameMsg, w - 96, "bold 18px Sans"), w / 2, 274);

	// Bandeau du bas
	ctx.fillStyle = "rgba(8, 12, 24, 0.72)";
	drawRoundRect(ctx, 48, 314, w - 96, 46, 12);
	ctx.fill();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
	ctx.lineWidth = 1.2;
	drawRoundRect(ctx, 48, 314, w - 96, 46, 12);
	ctx.stroke();

	const bottomGroupStats = `Membre #${memberNumber}  •  Total : ${totalMembers}  •  Admins : ${totalAdmins}  •  Heure : ${cleanTime}`;
	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitSingleLine(ctx, bottomGroupStats, w - 128, "bold 17px Sans"), w / 2, 343);

	const pngPath = path.join(cacheDir, `welcome_${userID}_${Date.now()}.png`);
	fs.writeFileSync(pngPath, canvas.toBuffer("image/png"));
	return pngPath;
}

function buildStylishIntroMessage(prefix) {
	return [
		"★════════════════★",
		"  MERCI DE M'AVOIR AJOUTÉ",
		"  JE SUIS PRÊT À VOUS AIDER",
		"★════════════════★",
		"",
		`  - Préfixe : 【 ${prefix} 】`,
		`  - Aide : tapez ${prefix}help`,
		"★════════════════★"
	].join("\n");
}

async function sendBotAddedSequence(api, usersData, threadsData, threadID, prefix) {
	await api.sendMessage(buildStylishIntroMessage(prefix), threadID);
	const creatorName = await getCreatorName(usersData, api);
	const botID = api.getCurrentUserID();
	const botName = getBotConfig().nickNameBot || "Bot";

	let tData = null;
	try {
		tData = await threadsData?.get?.(threadID);
	} catch (_) {}

	const { threadName, threadPhotoBuf } = await resolveThreadMeta(threadID, tData, api).catch(() => ({
		threadName: "Groupe",
		threadPhotoBuf: null
	}));

	let mediaPath = null;
	try {
		mediaPath = await generateCreatorPng({
			botID,
			creatorID: getCreatorID(),
			creatorName,
			botName,
			threadID,
			threadName,
			threadPhotoBuf
		});
	} catch (err) {
		console.error("Creator card error:", err.message);
	}

	if (mediaPath) {
		await api.sendMessage({ attachment: fs.createReadStream(mediaPath) }, threadID);
		setTimeout(() => fs.existsSync(mediaPath) && fs.unlinkSync(mediaPath), 6000);
	}
}

module.exports = {
	config: {
		name: "welcome",
		version: "5.6.0",
		author: "MR ULTIMATUM",
		category: "events"
	},

	langs: {
		fr: {
			welcomeMessage: "Bienvenue dans le groupe !"
		}
	},

	onStart: async ({ threadsData, message, event, api, usersData }) => {
		if (event.logMessageType != "log:subscribe") return;

		return async function () {
			const { threadID } = event;
			const config = getBotConfig();
			const { nickNameBot, threadApproval } = config;
			const prefix = global.utils.getPrefix(threadID);
			const addedParticipants = event.logMessageData.addedParticipants;

			// Lorsque le bot rejoint un groupe
			if (addedParticipants.some((u) => u.userFbId == api.getCurrentUserID())) {

				// Actualisation automatique du pseudo depuis config.json
				if (nickNameBot && typeof api.changeNickname === "function") {
					try {
						await api.changeNickname(
							String(nickNameBot),
							threadID,
							api.getCurrentUserID()
						);
					} catch (err) {
						console.error("Impossible de mettre à jour le pseudo du bot :", err.message);
					}
				}

				if (threadApproval?.enable) {
					const autoApproved = threadApproval.autoApprovedThreads?.includes(threadID);
					await threadsData.set(threadID, { approved: Boolean(autoApproved) });

					if (!autoApproved) {
						if (threadApproval.adminNotificationThreads?.length && threadApproval.sendNotifications !== false) {
							setTimeout(async () => {
								try {
									const info = await api.getThreadInfo(threadID).catch(() => ({}));
									const addedBy = event.author ? await usersData.getName(event.author) : "Unknown";

									const msg = `🔔 BOT ADDED TO NEW THREAD 🔔

📋 Name: ${info.threadName || "Unknown"}
🆔 ID: ${threadID}
👤 By: ${addedBy}
👥 Members: ${info.participantIDs?.length || 0}
⏰ ${new Date().toLocaleString()}

⚠️ Not approved. Use "${prefix}mthread".`;

									for (const notifyID of threadApproval.adminNotificationThreads) {
										await api.sendMessage(msg, notifyID).catch(() => {});
									}
								} catch (_) {}
							}, 1500);
						}

						if (threadApproval.sendThreadMessage !== false) {
							setTimeout(() => {
								api.sendMessage(
									`⚠️ Ce groupe n'est pas encore approuvé. Tapez "${prefix}help" après approbation.`,
									threadID
								).catch(() => {});
							}, 2500);
						}

						return null;
					}
				}

				setTimeout(
					() => sendBotAddedSequence(api, usersData, threadsData, threadID, prefix).catch(console.error),
					250
				);
				return null;
			}

			// Gestion des nouveaux membres
			if (!global.temp.welcomeEvent[threadID]) {
				global.temp.welcomeEvent[threadID] = {
					joinTimeout: null,
					dataAddedParticipants: []
				};
			}

			global.temp.welcomeEvent[threadID].dataAddedParticipants.push(...addedParticipants);
			clearTimeout(global.temp.welcomeEvent[threadID].joinTimeout);

			global.temp.welcomeEvent[threadID].joinTimeout = setTimeout(async () => {
				const threadData = await threadsData.get(threadID);

				if (threadData.settings?.sendWelcomeMessage === false) return;

				const banned = threadData.data?.banned_ban || [];

				const validUsers = (global.temp.welcomeEvent[threadID]?.dataAddedParticipants || [])
					.filter((u) => !banned.some((b) => b.id == u.userFbId));

				delete global.temp.welcomeEvent[threadID];

				if (!validUsers.length) return;

				const {
					threadName: resolvedThreadName,
					threadPhotoBuf,
					threadInfo,
					mergedThread
				} = await resolveThreadMeta(threadID, threadData, api).catch(() => ({
					threadName: sanitizeText(threadData.threadName, "Groupe"),
					threadPhotoBuf: null,
					threadInfo: null,
					mergedThread: threadData
				}));

				const membersList = mergedThread.members || threadInfo?.participantIDs || [];
				const totalMembers = membersList.length;

				let totalAdmins = Array.isArray(mergedThread.adminIDs) ? mergedThread.adminIDs.length : 0;

				if (!totalAdmins && Array.isArray(threadInfo?.adminIDs)) {
					totalAdmins = threadInfo.adminIDs.length;
				}

				const adderID = event.author ? String(event.author) : null;
				let addedByName = "Inconnu";

				if (adderID) {
					addedByName = await usersData.getName(adderID).catch(() => "Inconnu");

					if (!addedByName || addedByName === "Unknown") {
						const uInfo = await api.getUserInfo(adderID).catch(() => null);
						addedByName = uInfo?.[adderID]?.name || "Inconnu";
					}
				}

				try {
					const today = new Date().toISOString().split("T")[0];

					threadData.data = threadData.data || {};
					threadData.data.dailyJoinStats = threadData.data.dailyJoinStats || {};
					threadData.data.dailyJoinStats[today] =
						(threadData.data.dailyJoinStats[today] || 0) + validUsers.length;

					await threadsData.set(threadID, { data: threadData.data });
				} catch (_) {}

				const timeString = typeof getTime === "function"
					? getTime("HH:mm")
					: new Date().toLocaleTimeString("fr-FR", {
						hour: "2-digit",
						minute: "2-digit"
					});

				for (let i = 0; i < validUsers.length; i++) {
					const user = validUsers[i];
					const pos = membersList.indexOf(user.userFbId) + 1;
					const safeUserName = sanitizeText(user.fullName, "Nouveau membre");

					const imgPath = await generateWelcomePng({
						userID: user.userFbId,
						displayName: safeUserName,
						threadID,
						threadName: resolvedThreadName,
						threadPhotoBuf,
						memberNumber: pos > 0 ? pos : totalMembers,
						totalMembers,
						totalAdmins,
						addedByID: adderID,
						addedByName,
						timeString
					});

					const welcomeText = getBotConfig().welcomeMessage ||
						"Bienvenue {name} dans le groupe ! Nous sommes heureux de t'accueillir parmi nous.";

					await message.send({
						body: String(welcomeText)
							.replace(/\{name\}/g, safeUserName)
							.replace(/\{group\}/g, resolvedThreadName),
						attachment: fs.createReadStream(imgPath)
					});

					setTimeout(() => fs.existsSync(imgPath) && fs.unlinkSync(imgPath), 6000);

					if (i < validUsers.length - 1) {
						await new Promise((r) => setTimeout(r, 200));
					}
				}
			}, 350);
		};
	}
};
