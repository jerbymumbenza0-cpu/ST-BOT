const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const { getTime } = global.utils;

let GifEncoder = null;
try { GifEncoder = require("gifencoder"); } catch (_) {}

if (!global.temp.welcomeEvent) global.temp.welcomeEvent = {};

const CREATOR_ID = "61593634815551";
const CREATOR_FALLBACK = "Pedri";
const BOT_NAME = "MR ULTIMATUM";

// Stock de 3 couleurs pour la carte de bienvenue d'un membre
const WELCOME_PALETTES = [
	{ name: "Cyan Électrique", r: 34, g: 211, b: 238 },
	{ name: "Rose Néon", r: 255, g: 77, b: 166 },
	{ name: "Violet Plasma", r: 168, g: 85, b: 247 }
];

// 2 marques galactiques (variantes) pour l'arrivée du bot
const BOT_GALAXY_MARQUES = [
	{
		name: "Galaxie 01 • Or & Cyan",
		bgStart: "#050514",
		bgMid: "#0c0f2e",
		bgEnd: "#040410",
		primary: { r: 251, g: 191, b: 36 },
		secondary: { r: 56, g: 189, b: 248 },
		third: { r: 168, g: 85, b: 247 },
		botRing: "#38bdf8",
		badge: "GALAXIE 01"
	},
	{
		name: "Galaxie 02 • Cyan & Rose",
		bgStart: "#050514",
		bgMid: "#150b30",
		bgEnd: "#040410",
		primary: { r: 34, g: 211, b: 238 },
		secondary: { r: 244, g: 114, b: 182 },
		third: { r: 139, g: 92, b: 246 },
		botRing: "#f472b6",
		badge: "GALAXIE 02"
	}
];

const avatarCache = new Map();

async function getAvatarBuffer(userID, forceFresh = false) {
	const key = String(userID);
	if (!forceFresh && avatarCache.has(key)) return avatarCache.get(key);
	const url = `https://graph.facebook.com/${key}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;
	const res = await fetch(url);
	if (!res.ok) throw new Error("Impossible de charger l'avatar");
	const buf = Buffer.from(await res.arrayBuffer());
	avatarCache.set(key, buf);
	setTimeout(() => avatarCache.delete(key), 60000);
	return buf;
}

function cleanCanvasText(str, fallback = "") {
	const raw = String(str ?? "").trim();
	if (!raw) return fallback;
	const cleaned = raw.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}]/gu, "").replace(/\s+/g, " ").trim();
	return cleaned || fallback;
}

async function getCreatorName(usersData, api) {
	try {
		const n = await usersData?.getName?.(CREATOR_ID);
		if (n && n !== "Unknown" && !String(n).startsWith("User ")) return String(n).trim();
	} catch (_) {}
	try {
		const info = await api?.getUserInfo?.(CREATOR_ID);
		if (info?.[CREATOR_ID]?.name) return String(info[CREATOR_ID].name).trim();
	} catch (_) {}
	return CREATOR_FALLBACK;
}

const pickRandomWelcomePalette = () => WELCOME_PALETTES[Math.floor(Math.random() * WELCOME_PALETTES.length)];
const pickRandomGalaxyMarque = () => BOT_GALAXY_MARQUES[Math.floor(Math.random() * BOT_GALAXY_MARQUES.length)];
const rgbStr = ({ r, g, b }, a = 1) => `rgba(${r}, ${g}, ${b}, ${a})`;

function fitSingleLine(ctx, text, maxWidth, startSize, minSize, weight = "") {
	const clean = String(text || "").trim();
	let size = startSize;
	ctx.font = `${weight ? `${weight} ` : ""}${size}px Sans`;
	while (size > minSize && ctx.measureText(clean).width > maxWidth) {
		size -= 2;
		ctx.font = `${weight ? `${weight} ` : ""}${size}px Sans`;
	}
	let out = clean;
	while (out.length > 1 && ctx.measureText(out).width > maxWidth) out = `${out.slice(0, -2)}…`;
	return out;
}

function drawCircleAvatar(ctx, img, cx, cy, radius, borderColor, glowColor, borderWidth = 3) {
	ctx.save();
	ctx.shadowColor = glowColor;
	ctx.shadowBlur = 12;
	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.strokeStyle = borderColor;
	ctx.lineWidth = borderWidth;
	ctx.stroke();
	ctx.restore();

	ctx.save();
	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.clip();
	if (img) ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
	else { ctx.fillStyle = "#1e293b"; ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2); }
	ctx.restore();

	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.strokeStyle = borderColor;
	ctx.lineWidth = borderWidth;
	ctx.stroke();
			}
					function drawGalacticBackdrop(ctx, w, h, marque, phase) {
	const pulse = 0.65 + 0.35 * Math.sin(phase * Math.PI * 2);

	const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.85);
	bg.addColorStop(0, marque.bgMid);
	bg.addColorStop(0.55, marque.bgStart);
	bg.addColorStop(1, marque.bgEnd);
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	const nebA = ctx.createRadialGradient(w * 0.22, h * 0.38, 10, w * 0.22, h * 0.38, 220);
	nebA.addColorStop(0, rgbStr(marque.third, (0.34 * pulse).toFixed(2)));
	nebA.addColorStop(1, rgbStr(marque.third, 0));
	ctx.fillStyle = nebA;
	ctx.fillRect(0, 0, w, h);

	const nebB = ctx.createRadialGradient(w * 0.78, h * 0.65, 10, w * 0.78, h * 0.65, 225);
	nebB.addColorStop(0, rgbStr(marque.primary, (0.28 * pulse).toFixed(2)));
	nebB.addColorStop(1, rgbStr(marque.primary, 0));
	ctx.fillStyle = nebB;
	ctx.fillRect(0, 0, w, h);

	const nebC = ctx.createRadialGradient(w * 0.52, h * 0.25, 10, w * 0.52, h * 0.25, 195);
	nebC.addColorStop(0, rgbStr(marque.secondary, (0.25 * pulse).toFixed(2)));
	nebC.addColorStop(1, rgbStr(marque.secondary, 0));
	ctx.fillStyle = nebC;
	ctx.fillRect(0, 0, w, h);

	const pts = [
		[36, 52], [82, 74], [128, 54], [172, 82],
		[305, 52], [356, 72], [404, 48], [444, 76],
		[42, 178], [94, 156], [142, 192],
		[325, 174], [378, 154], [434, 188]
	];
	const links = [
		[0, 1], [1, 2], [2, 3],
		[4, 5], [5, 6], [6, 7],
		[8, 9], [9, 10],
		[11, 12], [12, 13]
	];

	ctx.save();
	ctx.strokeStyle = rgbStr(marque.secondary, (0.38 + 0.16 * pulse).toFixed(2));
	ctx.lineWidth = 1.2;
	for (const [a, b] of links) {
		ctx.beginPath();
		ctx.moveTo(pts[a][0], pts[a][1]);
		ctx.lineTo(pts[b][0], pts[b][1]);
		ctx.stroke();
	}

	pts.forEach(([px, py], idx) => {
		ctx.fillStyle = idx % 2 === 0 ? rgbStr(marque.primary, 0.95) : "rgba(255, 255, 255, 0.95)";
		ctx.beginPath();
		ctx.arc(px, py, 2.2, 0, Math.PI * 2);
		ctx.fill();
	});

	for (let i = 0; i < 72; i++) {
		const sx = ((i * 59 + 19) % (w - 20)) + 10;
		const sy = ((i * 41 + 13) % (h - 20)) + 10;
		const rad = i % 3 === 0 ? 1.8 : 1.0;
		const alpha = (0.35 + 0.65 * Math.abs(Math.sin(phase * Math.PI * 2 + i))).toFixed(2);
		ctx.fillStyle = i % 4 === 0 ? rgbStr(marque.primary, alpha) : `rgba(255, 255, 255, ${alpha})`;
		ctx.beginPath();
		ctx.arc(sx, sy, rad, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}

function renderCreatorFrame(ctx, w, h, botImg, devImg, creatorName, botName, threadName, marque, phase) {
	const pulse = 0.65 + 0.35 * Math.sin(phase * Math.PI * 2);
	drawGalacticBackdrop(ctx, w, h, marque, phase);

	ctx.save();
	ctx.shadowColor = rgbStr(marque.primary, 0.85);
	ctx.shadowBlur = 8 + pulse * 4;
	ctx.strokeStyle = rgbStr(marque.primary, 0.92);
	ctx.lineWidth = 2.5;
	ctx.strokeRect(10, 10, w - 20, h - 20);
	ctx.restore();

	ctx.textAlign = "left";
	ctx.fillStyle = rgbStr(marque.primary, 1);
	ctx.font = "bold 9px Sans";
	ctx.fillText(cleanCanvasText(marque.badge, "GALAXIE"), 20, 27);

	ctx.fillStyle = "#ffffff";
	ctx.fillText(
		fitSingleLine(ctx, `GROUPE : ${cleanCanvasText(threadName, "GROUPE")}`, w - 135, 11, 9, "bold"),
		84,
		27
	);

	const devCx = w / 2;
	const devCy = 102;
	const devR = 30;

	ctx.textAlign = "center";
	ctx.save();
	ctx.shadowColor = rgbStr(marque.primary, 0.9);
	ctx.shadowBlur = 8 + pulse * 4;
	ctx.fillStyle = rgbStr(marque.primary, 1);
	ctx.font = "bold 12px Sans";
	ctx.fillText("DEVELOPED BY", devCx, 50);
	ctx.restore();

	drawCircleAvatar(ctx, devImg, devCx, devCy, devR, rgbStr(marque.primary, 1), rgbStr(marque.secondary, pulse.toFixed(2)), 3);

	ctx.textAlign = "center";
	ctx.save();
	ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
	ctx.shadowBlur = 6;
	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitSingleLine(ctx, cleanCanvasText(creatorName, CREATOR_FALLBACK), w - 80, 18, 13, "bold"), devCx, devCy + devR + 18);

	ctx.fillStyle = "#e2e8f0";
	ctx.font = "11px Sans";
	ctx.fillText("createur officiel", devCx, devCy + devR + 33);
	ctx.restore();

	const boxW = 166;
	const boxH = 38;
	const boxX = w - boxW - 18;
	const boxY = h - boxH - 16;

	ctx.fillStyle = "rgba(6, 9, 20, 0.78)";
	ctx.beginPath();
	ctx.roundRect(boxX, boxY, boxW, boxH, 10);
	ctx.fill();
	ctx.strokeStyle = marque.botRing;
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.roundRect(boxX, boxY, boxW, boxH, 10);
	ctx.stroke();

	const botCx = boxX + 20;
	const botCy = boxY + boxH / 2;
	drawCircleAvatar(ctx, botImg, botCx, botCy, 13, marque.botRing, `rgba(255, 255, 255, ${(0.45 * pulse).toFixed(2)})`, 2);

	ctx.textAlign = "left";
	ctx.fillStyle = marque.botRing;
	ctx.font = "bold 9px Sans";
	ctx.fillText("BOT", botCx + 18, boxY + 13);

	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitSingleLine(ctx, cleanCanvasText(botName, "MR ULTIMATUM"), boxW - 44, 12, 9, "bold"), botCx + 18, boxY + 27);
}

async function generateCreatorAnimated({ botID, creatorID, creatorName, botName, threadName }) {
	const w = 480, h = 225;
	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
	const marque = pickRandomGalaxyMarque();

	let botImg = null, devImg = null;
	try { botImg = await loadImage(await getAvatarBuffer(botID, false)); } catch (_) {}
	try { devImg = await loadImage(await getAvatarBuffer(creatorID, false)); } catch (_) {}

	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	if (!GifEncoder) {
		renderCreatorFrame(ctx, w, h, botImg, devImg, creatorName, botName, threadName, marque, 0.25);
		const pngPath = path.join(cacheDir, `creator_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
		fs.writeFileSync(pngPath, canvas.toBuffer("image/png"));
		return pngPath;
	}

	const gifPath = path.join(cacheDir, `creator_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.gif`);
	const encoder = new GifEncoder(w, h);
	const outStream = fs.createWriteStream(gifPath);
	encoder.createReadStream().pipe(outStream);
	encoder.start();
	encoder.setRepeat(0);
	encoder.setDelay(110);
	encoder.setQuality(20);

	const frames = 5;
	for (let f = 0; f < frames; f++) {
		renderCreatorFrame(ctx, w, h, botImg, devImg, creatorName, botName, threadName, marque, f / frames);
		encoder.addFrame(ctx);
	}
	encoder.finish();

	await new Promise((resolve, reject) => {
		outStream.on("finish", resolve);
		outStream.on("error", reject);
	});
	return gifPath;
						  }
		function renderWelcomeFrame(ctx, w, h, img, accent, { displayName, threadName, memberNumber, totalMembers, totalAdmins, addedByName, timeString }, phase) {
	const pulse = 0.6 + 0.3 * Math.sin(phase * Math.PI * 2);
	const grad = ctx.createLinearGradient(0, 0, w, h);
	grad.addColorStop(0, "#080b12");
	grad.addColorStop(0.55, rgbStr(accent, 0.16));
	grad.addColorStop(1, "#06090f");
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, w, h);

	const avSize = 112, avX = 32, avY = (h - avSize) / 2;
	const avCx = avX + avSize / 2, avCy = avY + avSize / 2;

	const glow = ctx.createRadialGradient(avCx, avCy, 8, avCx, avCy, 86 + pulse * 10);
	glow.addColorStop(0, rgbStr(accent, (0.34 * pulse).toFixed(2)));
	glow.addColorStop(1, rgbStr(accent, 0));
	ctx.fillStyle = glow;
	ctx.fillRect(0, 0, 210, h);

	for (let i = 0; i < 12; i++) {
		const px = ((i * 47 + phase * 65) % (w - 24)) + 12;
		const py = h - (((i * 31 + phase * h * 1.15) % (h - 14)) + 7);
		const alpha = 0.22 + 0.58 * Math.abs(Math.sin(phase * Math.PI * 2 + i));
		ctx.fillStyle = i % 3 === 0 ? `rgba(255, 255, 255, ${alpha.toFixed(2)})` : rgbStr(accent, alpha.toFixed(2));
		ctx.beginPath(); ctx.arc(px, py, 1.4 + (i % 2), 0, Math.PI * 2); ctx.fill();
	}

	ctx.save();
	ctx.shadowColor = rgbStr(accent, 0.85);
	ctx.shadowBlur = 7 + pulse * 4;
	ctx.strokeStyle = rgbStr(accent, 0.92);
	ctx.lineWidth = 3;
	ctx.strokeRect(10, 10, w - 20, h - 20);
	ctx.restore();

	drawCircleAvatar(ctx, img, avCx, avCy, avSize / 2, "#ffffff", rgbStr(accent, pulse.toFixed(2)), 3);

	const tx = 164, panelW = w - tx - 18, panelH = h - 28;
	ctx.fillStyle = "rgba(6, 10, 18, 0.75)";
	ctx.fillRect(tx - 6, 14, panelW + 6, panelH);

	const maxW = w - tx - 22;
	ctx.textAlign = "right";
	ctx.fillStyle = "#e2e8f0";
	ctx.font = "bold 12px Sans";
	ctx.fillText(cleanCanvasText(timeString, "00:00"), w - 22, 34);

	ctx.textAlign = "left";
	ctx.save();
	ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
	ctx.shadowBlur = 4;
	ctx.fillStyle = rgbStr(accent, 1);
	ctx.font = "bold 20px Sans";
	ctx.fillText("BIENVENUE", tx, 38);
	ctx.restore();

	ctx.save();
	ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
	ctx.shadowBlur = 4;
	ctx.fillStyle = "#ffffff";
	ctx.fillText(fitSingleLine(ctx, cleanCanvasText(displayName, "Nouveau membre"), maxW, 21, 14, "bold"), tx, 68);

	ctx.fillStyle = "#f8fafc";
	ctx.fillText(fitSingleLine(ctx, `Groupe : ${cleanCanvasText(threadName, "Groupe")}`, maxW, 13, 11), tx, 98);

	ctx.fillStyle = rgbStr(accent, 1);
	ctx.fillText(fitSingleLine(ctx, `Ajouté par : ${cleanCanvasText(addedByName, "Inconnu")}`, maxW, 13, 11), tx, 125);

	ctx.fillStyle = "#e2e8f0";
	ctx.font = "12px Sans";
	ctx.fillText(fitSingleLine(ctx, `Membre #${memberNumber} • Total : ${totalMembers} • Admins : ${totalAdmins}`, maxW, 12, 10), tx, 154);
	ctx.restore();
}

async function generateWelcomeImage({ userID, displayName, threadName, memberNumber, totalMembers, totalAdmins, addedByName, timeString }) {
	const w = 480, h = 190;
	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	let img = null;
	try { img = await loadImage(await getAvatarBuffer(userID, true)); } catch (_) {}

	const accent = pickRandomWelcomePalette();
	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");
	const payload = { displayName, threadName, memberNumber, totalMembers, totalAdmins, addedByName, timeString };

	if (!GifEncoder) {
		renderWelcomeFrame(ctx, w, h, img, accent, payload, 0.25);
		const pngPath = path.join(cacheDir, `welcome_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
		fs.writeFileSync(pngPath, canvas.toBuffer("image/png"));
		return pngPath;
	}

	const gifPath = path.join(cacheDir, `welcome_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.gif`);
	const encoder = new GifEncoder(w, h);
	const outStream = fs.createWriteStream(gifPath);
	encoder.createReadStream().pipe(outStream);
	encoder.start();
	encoder.setRepeat(0);
	encoder.setDelay(110);
	encoder.setQuality(20);

	const frames = 5;
	for (let f = 0; f < frames; f++) {
		renderWelcomeFrame(ctx, w, h, img, accent, payload, f / frames);
		encoder.addFrame(ctx);
	}
	encoder.finish();

	await new Promise((resolve, reject) => {
		outStream.on("finish", resolve);
		outStream.on("error", reject);
	});
	return gifPath;
}

function buildStylishIntroMessage(prefix) {
	return [
		"★════════════════★",
		"  MERCI DE M'AVOIR AJOUTÉ",
		"  BOT OPÉRATIONNEL",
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
	const botName = BOT_NAME || global.GoatBot?.config?.nickNameBot || "MR ULTIMATUM";
	let threadName = "GROUPE";
	try {
		const tData = await threadsData?.get?.(threadID);
		if (tData?.threadName) {
			threadName = tData.threadName;
		} else if (typeof api.getThreadInfo === "function") {
			const info = await api.getThreadInfo(threadID).catch(() => null);
			if (info?.threadName) threadName = info.threadName;
		}
	} catch (_) {}

	let mediaPath = null;
	try {
		mediaPath = await generateCreatorAnimated({ botID, creatorID: CREATOR_ID, creatorName, botName, threadName });
	} catch (err) {
		console.error("Creator card error:", err.message);
	}

	if (mediaPath) {
		await api.sendMessage({ attachment: fs.createReadStream(mediaPath) }, threadID);
		setTimeout(() => fs.existsSync(mediaPath) && fs.unlinkSync(mediaPath), 6000);
	}
										  }
										module.exports = {
	config: { name: "welcome", version: "4.6.0", author: "MR ULTIMATUM", category: "events" },
	langs: { fr: { welcomeMessage: "Bot opérationnel." } },
	onStart: async ({ threadsData, message, event, api, usersData }) => {
		if (event.logMessageType != "log:subscribe") return;

		return async function () {
			const { threadID } = event;
			const { nickNameBot, threadApproval } = global.GoatBot.config;
			const prefix = global.utils.getPrefix(threadID);
			const addedParticipants = event.logMessageData.addedParticipants;

			if (addedParticipants.some((u) => u.userFbId == api.getCurrentUserID())) {
				if (nickNameBot) api.changeNickname(nickNameBot, threadID, api.getCurrentUserID());

				if (threadApproval?.enable) {
					const autoApproved = threadApproval.autoApprovedThreads?.includes(threadID);
					await threadsData.set(threadID, { approved: Boolean(autoApproved) });

					if (!autoApproved) {
						if (threadApproval.adminNotificationThreads?.length && threadApproval.sendNotifications !== false) {
							setTimeout(async () => {
								try {
									const info = await api.getThreadInfo(threadID).catch(() => ({}));
									const addedBy = event.author ? await usersData.getName(event.author) : "Unknown";
									const msg = `🔔 BOT ADDED TO NEW THREAD 🔔\n\n📋 Name: ${info.threadName || "Unknown"}\n🆔 ID: ${threadID}\n👤 By: ${addedBy}\n👥 Members: ${info.participantIDs?.length || 0}\n⏰ ${new Date().toLocaleString()}\n\n⚠️ Not approved. Use "${prefix}mthread".`;
									for (const notifyID of threadApproval.adminNotificationThreads) {
										await api.sendMessage(msg, notifyID).catch(() => {});
									}
								} catch (_) {}
							}, 1500);
						}

						if (threadApproval.sendThreadMessage !== false) {
							setTimeout(() => {
								api.sendMessage(`⚠️ Ce groupe n'est pas encore approuvé. Tapez "${prefix}help" après approbation.`, threadID).catch(() => {});
							}, 2500);
						}
						return null;
					}
				}

				setTimeout(() => sendBotAddedSequence(api, usersData, threadsData, threadID, prefix).catch(console.error), 250);
				return null;
			}

			if (!global.temp.welcomeEvent[threadID]) {
				global.temp.welcomeEvent[threadID] = { joinTimeout: null, dataAddedParticipants: [] };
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

				const membersList = threadData.members || [];
				const totalMembers = membersList.length;
				let totalAdmins = Array.isArray(threadData.adminIDs) ? threadData.adminIDs.length : 0;
				if (!totalAdmins) {
					const info = await api.getThreadInfo(threadID).catch(() => null);
					if (Array.isArray(info?.adminIDs)) totalAdmins = info.adminIDs.length;
				}

				let addedByName = "Unknown";
				if (event.author) {
					addedByName = await usersData.getName(event.author).catch(() => "Unknown");
					if (!addedByName || addedByName === "Unknown") {
						const uInfo = await api.getUserInfo(event.author).catch(() => null);
						addedByName = uInfo?.[event.author]?.name || "Unknown";
					}
				}

				try {
					const today = new Date().toISOString().split("T")[0];
					threadData.data = threadData.data || {};
					threadData.data.dailyJoinStats = threadData.data.dailyJoinStats || {};
					threadData.data.dailyJoinStats[today] = (threadData.data.dailyJoinStats[today] || 0) + validUsers.length;
					await threadsData.set(threadID, { data: threadData.data });
				} catch (_) {}

				const timeString = typeof getTime === "function"
					? getTime("HH:mm")
					: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

				for (let i = 0; i < validUsers.length; i++) {
					const user = validUsers[i];
					const pos = membersList.indexOf(user.userFbId) + 1;
					const imgPath = await generateWelcomeImage({
						userID: user.userFbId, displayName: user.fullName,
						threadName: threadData.threadName || "",
						memberNumber: pos > 0 ? pos : totalMembers,
						totalMembers, totalAdmins, addedByName, timeString
					});

					await message.send({
						body: `Bienvenue ${user.fullName} dans ${threadData.threadName || "le groupe"} !`,
						mentions: [{ tag: user.fullName, id: user.userFbId }],
						attachment: fs.createReadStream(imgPath)
					});

					setTimeout(() => fs.existsSync(imgPath) && fs.unlinkSync(imgPath), 6000);
					if (i < validUsers.length - 1) await new Promise((r) => setTimeout(r, 200));
				}
			}, 350);
		};
	}
};
								
