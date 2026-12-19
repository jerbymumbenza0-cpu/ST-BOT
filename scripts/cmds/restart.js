const fs = require("fs-extra");
const os = require("os");
const path = require("path");

const TMP_DIR = path.join(__dirname, "tmp");
const PATH_FILE = path.join(TMP_DIR, "restart.txt");

function safeStr(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function formatBytes(bytes) {
	const val = Number(bytes) || 0;
	if (val <= 0) return "0 Mo";
	const mb = val / (1024 * 1024);
	return mb >= 1024 ? `${(mb / 1024).toFixed(2)} Go` : `${mb.toFixed(1)} Mo`;
}

function formatUptime(sec) {
	const s = Math.max(0, Math.floor(sec));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const r = s % 60;
	if (h > 0) return `${h}h ${m}m ${r}s`;
	if (m > 0) return `${m}m ${r}s`;
	return `${r}s`;
}

function isE2EEThreadID(threadID) {
	return safeStr(threadID).includes("@");
}

function getFallbackThreadID() {
	if (safeStr(process.env.RESTART_NOTIFY_THREAD_ID)) {
		return safeStr(process.env.RESTART_NOTIFY_THREAD_ID);
	}
	const admins = global.GoatBot?.config?.adminBot;
	if (Array.isArray(admins) && admins.length > 0) {
		return safeStr(admins[0]);
	}
	return "";
}

function readRestartState() {
	if (!fs.existsSync(PATH_FILE)) return null;

	const raw = safeStr(fs.readFileSync(PATH_FILE, "utf-8"));
	if (!raw) return null;

	try {
		const data = JSON.parse(raw);
		if (data && safeStr(data.threadID) && data.time) {
			return {
				threadID: safeStr(data.threadID),
				messageID: safeStr(data.messageID),
				isE2EE: Boolean(data.isE2EE ?? isE2EEThreadID(data.threadID)),
				time: Number(data.time) || Date.now(),
				attempts: Number(data.attempts) || 0,
				source: "restart"
			};
		}
	} catch (_) {
		// Compatibilité ancien format texte "threadID time"
	}

	const [rawThreadID, rawTime] = raw.split(/\s+/);
	const threadID = safeStr(rawThreadID);
	const parsedTime = Number(rawTime);
	if (!threadID || !Number.isFinite(parsedTime)) return null;

	return {
		threadID,
		messageID: "",
		isE2EE: isE2EEThreadID(threadID),
		time: parsedTime,
		attempts: 0,
		source: "restart"
	};
}

function saveRestartState(data) {
	fs.ensureDirSync(TMP_DIR);
	fs.writeFileSync(PATH_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function removeRestartStateFile() {
	try {
		if (fs.existsSync(PATH_FILE)) fs.removeSync(PATH_FILE);
	} catch (_) {}
}

function buildRestartSummary(data, attempt = 1) {
	const isCommandRestart = data?.source !== "startup";
	const startTime = Number(data?.time) || Date.now();
	const elapsedSec = Math.max(0, (Date.now() - startTime) / 1000).toFixed(2);
	const mem = process.memoryUsage();
	const load = os.loadavg?.()?.[0];

	const header = isCommandRestart
		? "✅ Bot redémarré avec succès"
		: "🟢 Bot démarré / redémarré";

	const timingLine = isCommandRestart
		? `• Temps total : ${elapsedSec}s\n`
		: "• Origine : Démarrage / redémarrage externe\n";

	return (
		`${header}\n` +
		"━━━━━━━━━━━━━━\n" +
		timingLine +
		`• Uptime process : ${formatUptime(process.uptime())}\n` +
		`• Discussion : ${safeStr(data?.threadID) || "N/A"}\n` +
		`• Mode E2EE : ${data?.isE2EE ? "Oui" : "Non"}\n` +
		`• RAM (RSS / Heap) : ${formatBytes(mem.rss)} / ${formatBytes(mem.heapUsed)}\n` +
		(typeof load === "number" ? `• Charge CPU (1m) : ${load.toFixed(2)}\n` : "") +
		`• Hôte : ${os.hostname()} (${os.platform()})\n` +
		`• Node.js : ${process.version}\n` +
		`• Tentative notif : #${attempt}`
	);
}

function sendMessageSafe(api, body, threadID, messageID) {
	return new Promise((resolve, reject) => {
		if (!api || typeof api.sendMessage !== "function") {
			return reject(new Error("api.sendMessage indisponible"));
		}

		let settled = false;
		const resolveOnce = (val) => {
			if (!settled) {
				settled = true;
				resolve(val);
			}
		};
		const rejectOnce = (err) => {
			if (!settled) {
				settled = true;
				reject(err);
			}
		};

		const cb = (err, info) => {
			if (err) return rejectOnce(err);
			resolveOnce(info);
		};

		try {
			const maybePromise = messageID
				? api.sendMessage(body, threadID, cb, messageID)
				: api.sendMessage(body, threadID, cb);

			if (maybePromise && typeof maybePromise.then === "function") {
				maybePromise.then(resolveOnce).catch(rejectOnce);
			}
		} catch (err) {
			rejectOnce(err);
		}
	});
}

function isParseLogin404Error(err) {
	const msg = String(err?.message || err || "").toLowerCase();
	return msg.includes("parseandchecklogin") && msg.includes("404");
}

async function waitForApiReady(api, maxWaitMs = 20000) {
	const start = Date.now();
	while (Date.now() - start < maxWaitMs) {
		const hasApi = Boolean(api && typeof api.sendMessage === "function");
		const statusOk = !global.statusAccountBot || global.statusAccountBot === "good";
		const listening = Boolean(global.GoatBot?.Listening);
		if (hasApi && statusOk && listening) {
			return true;
		}
		await new Promise((r) => setTimeout(r, 1000));
	}
	return Boolean(api && typeof api.sendMessage === "function");
}

async function sendRestartNotificationWithRetry(api, data) {
	const shouldPersistFile = data?.source === "restart";
	const maxAttempts = 6;
	let current = { ...data, attempts: Number(data?.attempts) || 0 };
	let consecutive404 = 0;

	await waitForApiReady(api, 20000);

	for (let i = 1; i <= maxAttempts; i++) {
		current.attempts = i;
		const summary = buildRestartSummary(current, i);
		const replyMessageID = i <= 2 ? current.messageID : "";

		try {
			await sendMessageSafe(api, summary, current.threadID, replyMessageID);
			if (shouldPersistFile) {
				removeRestartStateFile();
			}
			return true;
		} catch (err) {
			const detail = err?.stack || err?.message || err;
			console.warn(`[RESTART] Tentative ${i}/${maxAttempts} échouée :`, detail);

			if (isParseLogin404Error(err)) {
				consecutive404++;
				if (consecutive404 >= 2) {
					console.error("[RESTART] Arrêt des retries : 404 persistant dans parseAndCheckLogin (vérifier stfca / cookies / Render).");
					break;
				}
			} else {
				consecutive404 = 0;
			}

			if (shouldPersistFile) {
				try {
					saveRestartState(current);
				} catch (_) {}
			}

			if (i < maxAttempts) {
				await new Promise((r) => setTimeout(r, 2500 * i));
			}
		}
	}

	console.error("[RESTART] Impossible d'envoyer la notification après plusieurs essais.");
	if (shouldPersistFile) {
		removeRestartStateFile();
	}
	return false;
}

function queueE2EERestartNotification(api, data) {
	if (!global.GoatBot) global.GoatBot = {};
	if (!Array.isArray(global.GoatBot.pendingE2eeRestartNotifications)) {
		global.GoatBot.pendingE2eeRestartNotifications = [];
	}

	const key = data.source === "restart" ? PATH_FILE : `startup:${data.threadID}`;
	const exists = global.GoatBot.pendingE2eeRestartNotifications.some(
		(item) => item && (item.pathFile === key || item.queueKey === key)
	);

	if (!exists) {
		global.GoatBot.pendingE2eeRestartNotifications.push({
			...data,
			pathFile: data.source === "restart" ? PATH_FILE : undefined,
			queueKey: key,
			source: data.source || "restart",
			buildSummary: () => buildRestartSummary(data, 1)
		});
	}

	if (
		global.GoatBot.e2eeFullyReady &&
		typeof global.GoatBot.sendPendingE2eeRestartNotifications === "function"
	) {
		global.GoatBot.sendPendingE2eeRestartNotifications(api).catch(() => {});
	}
}

async function runRestart({ message, event, getLang }) {
	const threadID = safeStr(event?.threadID);
	const messageID = safeStr(event?.messageID);

	saveRestartState({
		threadID,
		messageID,
		isE2EE: isE2EEThreadID(threadID),
		time: Date.now(),
		attempts: 0,
		source: "restart"
	});

	if (message && typeof message.reply === "function") {
		await message.reply(getLang("restartting"));
	}

	setTimeout(() => {
		process.exit(2);
	}, 600);
}

module.exports = {
	config: {
		name: "restart",
		version: "1.6.1",
		author: "NTKhang",
		countDown: 5,
		role: 2,
		description: {
			vi: "Khởi động lại bot",
			en: "Restart bot",
			fr: "Redémarrer le bot"
		},
		category: "Owner",
		guide: {
			vi: "   {pn}: Khởi động lại bot",
			en: "   {pn}: Restart bot",
			fr: "   {pn} : redémarrer le bot"
		}
	},

	langs: {
		vi: {
			restartting: "🔄 | Đang khởi động lại bot..."
		},
		en: {
			restartting: "🔄 | Restarting bot..."
		},
		fr: {
			restartting: "🔄 | Redémarrage du bot en cours..."
		}
	},

	onLoad: function ({ api }) {
		if (!global.GoatBot) global.GoatBot = {};
		if (global.GoatBot.__restartNotifDispatched) return;
		global.GoatBot.__restartNotifDispatched = true;

		let data = readRestartState();
		if (!data) {
			const fallbackThreadID = getFallbackThreadID();
			if (!fallbackThreadID) {
				console.warn("[RESTART] Aucun threadID de secours (RESTART_NOTIFY_THREAD_ID ou adminBot[0]).");
				return;
			}
			data = {
				threadID: fallbackThreadID,
				messageID: "",
				isE2EE: isE2EEThreadID(fallbackThreadID),
				time: Date.now(),
				attempts: 0,
				source: "startup"
			};
		}

		if (isE2EEThreadID(data.threadID)) {
			return queueE2EERestartNotification(api, data);
		}

		setTimeout(() => {
			sendRestartNotificationWithRetry(api, data).catch((err) => {
				console.error("RESTART NOTIFY ERROR:", err?.stack || err?.message || err);
			});
		}, 2000);
	},

	onStart: async function ({ message, event, getLang }) {
		return runRestart({ message, event, getLang });
	},

	ST: async function ({ message, event, getLang }) {
		return runRestart({ message, event, getLang });
	}
};
