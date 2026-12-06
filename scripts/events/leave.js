const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const { getTime } = global.utils;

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

// Supprime caractères fantaisies/impossibles, emojis et caractères de contrôle
function sanitizeText(str, fallback = "") {
	const raw = String(str ?? "").normalize("NFKC");
	const cleaned = raw
		.replace(/[\u0000-\u001F\u007F-\u009F\uFFFD]/g, "")
		.replace(/[\u{1D400}-\u{1D7FF}\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}\u200B-\u200D]/gu, "")
		.replace(/[^\x20-\x7E\u00C0-\u024F\u0400-\u04FF]/g, "")
		.replace(/\s+/g, " ")
		.trim();
	return cleaned || fallback;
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

function drawCircleAvatar(ctx, img, cx, cy, radius, borderColor, borderWidth = 3) {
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

function drawRoundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, r);
}

async function generateLeaveCard({
	isRemoved,
	userID,
	displayName,
	removerID,
	removerName,
	threadID,
	threadName,
	timeString
}) {
	const w = 960;
	const h = 440;
	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	let threadImg = null;
	let userImg = null;
	let removerImg = null;

	try { threadImg = await loadImage(await getAvatarBuffer(threadID, false)); } catch (_) {}
	try { userImg = await loadImage(await getAvatarBuffer(userID, true)); } catch (_) {}
	if (isRemoved && removerID) {
		try { removerImg = await loadImage(await getAvatarBuffer(removerID, false)); } catch (_) {}
	}

	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	const accent = isRemoved ? "#38bdf8" : "#a855f7";
	const ringColor = isRemoved ? "#22d3ee" : "#d946ef";

	const bg = ctx.createLinearGradient(0, 0, w, h);
	if (isRemoved) {
		bg.addColorStop(0, "#05121d");
		bg.addColorStop(0.5, "#0b2438");
		bg.addColorStop(1, "#040d14");
	} else {
		bg.addColorStop(0, "#070716");
		bg.addColorStop(0.5, "#170e2e");
		bg.addColorStop(1, "#050510");
	}
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	ctx.strokeStyle = accent;
	ctx.lineWidth = 3;
	drawRoundRect(ctx, 20, 20, w - 40, h - 40, 28);
	ctx.stroke();

	const cleanGroup = sanitizeText(threadName, "Groupe");
	const cleanUser = sanitizeText(displayName, "Membre");
	const cleanRemover = sanitizeText(removerName, "Admin");
	const cleanTime = sanitizeText(timeString, "00:00");

	// En-tête haut gauche : avatar groupe + nom du groupe (géré si long) + statut
	drawCircleAvatar(ctx, threadImg, 78, 78, 32, accent, 3);

	ctx.textAlign = "left";
	ctx.fillStyle = "#ffffff";
	const fittedGroupTop = fitSingleLine(ctx, cleanGroup, 760, "bold 20px Sans");
	ctx.fillText(fittedGroupTop, 122, 68);

	ctx.fillStyle = accent;
	const topStatusText = isRemoved
		? `REMOVED BY ${fitSingleLine(ctx, cleanRemover, 240, "bold 15px Sans")}  •  ${cleanTime}`
		: `LEFT THE GROUP  •  ${cleanTime}`;
	ctx.fillText(fitSingleLine(ctx, topStatusText, 760, "bold 15px Sans"), 122, 92);

	// Avatar central du membre
	const centerY = isRemoved ? 182 : 186;
	const centerR = isRemoved ? 54 : 56;
	drawCircleAvatar(ctx, userImg, w / 2, centerY, centerR, ringColor, 4);

	// Nom du membre
	ctx.textAlign = "center";
	ctx.fillStyle = "#ffffff";
	const fittedUser = fitSingleLine(ctx, cleanUser, 780, "bold 34px Sans");
	ctx.fillText(fittedUser, w / 2, centerY + centerR + 34);

	// Phrase principale
	ctx.fillStyle = "#e2e8f0";
	const descRaw = isRemoved
		? `${fittedUser} was removed from ${fittedGroupTop} by ${fitSingleLine(ctx, cleanRemover, 190, "20px Sans")} at ${cleanTime}.`
		: `${fittedUser} left ${fittedGroupTop} at ${cleanTime}.`;
	ctx.fillText(fitSingleLine(ctx, descRaw, 860, "20px Sans"), w / 2, centerY + centerR + 72);

	// Ligne méta : Statut + Groupe + Heure
	ctx.fillStyle = isRemoved ? "#bae6fd" : "#c4b5fd";
	const metaRaw = isRemoved
		? `Statut : Removed by ${fitSingleLine(ctx, cleanRemover, 165, "16px Sans")}  •  Groupe : ${fitSingleLine(ctx, cleanGroup, 260, "16px Sans")}  •  Heure : ${cleanTime}`
		: `Statut : Left the group  •  Groupe : ${fitSingleLine(ctx, cleanGroup, 420, "16px Sans")}  •  Heure : ${cleanTime}`;
	ctx.fillText(fitSingleLine(ctx, metaRaw, 880, "16px Sans"), w / 2, centerY + centerR + 104);

	// Encart "SUPPRIME PAR" en bas à droite sur la 2e carte (nom raccourci si long)
	if (isRemoved) {
		const boxW = 304;
		const boxH = 52;
		const boxX = w - boxW - 40;
		const boxY = h - boxH - 32;

		ctx.fillStyle = "rgba(8, 20, 34, 0.85)";
		drawRoundRect(ctx, boxX, boxY, boxW, boxH, 14);
		ctx.fill();
		ctx.strokeStyle = accent;
		ctx.lineWidth = 2;
		drawRoundRect(ctx, boxX, boxY, boxW, boxH, 14);
		ctx.stroke();

		drawCircleAvatar(ctx, removerImg, boxX + 28, boxY + boxH / 2, 18, accent, 2);

		ctx.textAlign = "left";
		ctx.fillStyle = accent;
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
		version: "2.2.0",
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

			let threadName = threadData?.threadName || "";
			if (!threadName && typeof api.getThreadInfo === "function") {
				const tInfo = await api.getThreadInfo(threadID).catch(() => null);
				threadName = tInfo?.threadName || "";
			}
			const safeGroup = fitSingleLine(
				createCanvas(10, 10).getContext("2d"),
				threadName || "Groupe",
				60,
				"14px Sans"
			) || sanitizeText(threadName, "Groupe").slice(0, 45);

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
			const safeRemover = sanitizeText(removerName, "Admin").slice(0, 32);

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
					timeString
				});
			} catch (err) {
				console.error("Leave card error:", err.message);
			}

			const bodyText = isRemoved
				? `${safeUser} a été retiré de ${safeGroup} par ${safeRemover} (${timeString}).`
				: `${safeUser} a quitté ${safeGroup} (${timeString}).`;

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
