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

function isE2EEThreadID(threadID) {
	const id = safeStr(threadID);
	return id.includes("@");
}

function readRestartState() {
	if (!fs.existsSync(PATH_FILE)) {
		return null;
	}

	const raw = safeStr(fs.readFileSync(PATH_FILE, "utf-8"));
	if (!raw) {
		return null;
	}

	try {
		const data = JSON.parse(raw);
		if (data && safeStr(data.threadID) && data.time) {
			return {
				threadID: safeStr(data.threadID),
				messageID: safeStr(data.messageID),
				isE2EE: Boolean(data.isE2EE ?? isE2EEThreadID(data.threadID)),
				time: Number(data.time) || Date.now()
			};
		}
	} catch (_) {
		// Compatibilité avec l'ancien format texte "threadID time"
	}

	const [rawThreadID, rawTime] = raw.split(/\s+/);
	const threadID = safeStr(rawThreadID);
	const parsedTime = Number(rawTime);
	if (!threadID || !Number.isFinite(parsedTime)) {
		return null;
	}

	return {
		threadID,
		messageID: "",
		isE2EE: isE2EEThreadID(threadID),
		time: parsedTime
	};
}

function buildRestartSummary(data) {
	const startTime = Number(data?.time) || Date.now();
	const elapsedSec = Math.max(0, (Date.now() - startTime) / 1000).toFixed(2);
	const mem = process.memoryUsage();
	const stateCleaned = !fs.existsSync(PATH_FILE);

	return (
		"✅ **Bot redémarré avec succès**\n" +
		"━━━━━━━━━━━━━━\n" +
		`• **Durée :** ${elapsedSec}s\n` +
		`• **Discussion :** \`${safeStr(data?.threadID) || "N/A"}\`\n` +
		`• **Mode E2EE :** ${data?.isE2EE ? "Oui" : "Non"}\n` +
		`• **RAM utilisée :** ${formatBytes(mem.rss)}\n` +
		`• **Environnement :** Node ${process.version}\n` +
		`• **Fichier temporaire :** ${stateCleaned ? "Nettoyé" : "Conservé"}`
	);
}

async function sendRestartNotification(api, data) {
	if (!api || typeof api.sendMessage !== "function" || !data?.threadID) {
		return;
	}

	try {
		if (fs.existsSync(PATH_FILE)) {
			fs.removeSync(PATH_FILE);
		}
	} catch (_) {}

	const summary = buildRestartSummary(data);
	await api.sendMessage(summary, data.threadID);
}

function queueE2EERestartNotification(api, data) {
	if (!global.GoatBot) {
		global.GoatBot = {};
	}
	if (!Array.isArray(global.GoatBot.pendingE2eeRestartNotifications)) {
		global.GoatBot.pendingE2eeRestartNotifications = [];
	}

	const exists = global.GoatBot.pendingE2eeRestartNotifications.some(
		(item) => item && item.pathFile === PATH_FILE
	);
	if (!exists) {
		global.GoatBot.pendingE2eeRestartNotifications.push({
			...data,
			pathFile: PATH_FILE,
			source: "restart",
			buildSummary: () => buildRestartSummary(data)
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

	fs.ensureDirSync(TMP_DIR);
	fs.writeFileSync(
		PATH_FILE,
		JSON.stringify(
			{
				threadID,
				messageID,
				isE2EE: isE2EEThreadID(threadID),
				time: Date.now()
			},
			null,
			2
		),
		"utf-8"
	);

	if (message && typeof message.reply === "function") {
		await message.reply(getLang("restartting"));
	}

	setTimeout(() => {
		process.exit(2);
	}, 500);
}

module.exports = {
	config: {
		name: "restart",
		version: "1.4.0",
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
		const data = readRestartState();
		if (!data) {
			return;
		}

		if (isE2EEThreadID(data.threadID)) {
			return queueE2EERestartNotification(api, data);
		}

		sendRestartNotification(api, data).catch((err) => {
			console.error("RESTART NOTIFY ERROR:", err?.message || err);
		});
	},

	onStart: async function ({ message, event, getLang }) {
		return runRestart({ message, event, getLang });
	},

	ST: async function ({ message, event, getLang }) {
		return runRestart({ message, event, getLang });
	}
};
		
