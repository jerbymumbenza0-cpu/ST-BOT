const { exec } = require("child_process");
const os = require("os");
const path = require("path");

const processedEvents = new Set();

function safeStr(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function isDuplicateEvent(event) {
	const safeEvent = event && typeof event === "object" ? event : {};
	const msgId = safeStr(safeEvent.messageID || safeEvent.messageId);
	const fallbackKey = `${safeStr(safeEvent.threadID)}:${safeStr(safeEvent.senderID)}:${safeStr(safeEvent.body)}:${safeStr(safeEvent.timestamp || "")}`;
	const key = msgId || fallbackKey;

	if (!key) return false;
	if (processedEvents.has(key)) return true;

	processedEvents.add(key);
	if (processedEvents.size > 500) {
		const oldest = processedEvents.values().next().value;
		processedEvents.delete(oldest);
	}
	return false;
}

function formatUptime(seconds) {
	const totalSec = Math.max(0, Math.floor(Number(seconds) || 0));
	const days = Math.floor(totalSec / 86400);
	const hours = Math.floor((totalSec % 86400) / 3600);
	const minutes = Math.floor((totalSec % 3600) / 60);
	const secs = totalSec % 60;

	const parts = [];
	if (days > 0) parts.push(`${days}j`);
	if (hours > 0) parts.push(`${hours}h`);
	if (minutes > 0) parts.push(`${minutes}m`);
	parts.push(`${secs}s`);
	return parts.join(" ");
}

function formatBytes(bytes) {
	const val = Number(bytes) || 0;
	if (val <= 0) return "0 Mo";
	const mb = val / (1024 * 1024);
	return mb >= 1024 ? `${(mb / 1024).toFixed(2)} Go` : `${mb.toFixed(1)} Mo`;
}

function getSafePrefix(threadID) {
	try {
		if (typeof global?.utils?.getPrefix === "function") {
			return global.utils.getPrefix(threadID) || "";
		}
	} catch (_) {}
	return safeStr(global?.GoatBot?.config?.prefix) || "";
}

function isBotAdmin(senderID, role) {
	if (typeof role === "number" && role >= 2) return true;
	const uid = safeStr(senderID);
	if (!uid) return false;

	const adminList = Array.isArray(global?.GoatBot?.config?.adminBot)
		? global.GoatBot.config.adminBot.map((id) => safeStr(id))
		: [];
	return adminList.includes(uid);
}

function runShellCommand(command, cwd, timeoutMs = 45000) {
	return new Promise((resolve) => {
		exec(command, { cwd, timeout: timeoutMs, windowsHide: true }, (error, stdout, stderr) => {
			resolve({
				ok: !error,
				error: error ? safeStr(error.message) : "",
				stdout: safeStr(stdout),
				stderr: safeStr(stderr)
			});
		});
	});
}

async function handleUptime({ message }) {
	const procSec = process.uptime();
	const mem = process.memoryUsage();
	const startedAt = new Date(Date.now() - procSec * 1000).toLocaleString();

	const text =
		"⏱ **Statut & Uptime du Bot**\n" +
		"━━━━━━━━━━━━━━\n" +
		`• **Uptime :** ${formatUptime(procSec)}\n` +
		`• **Démarré le :** ${startedAt}\n` +
		`• **RAM processus (RSS) :** ${formatBytes(mem.rss)} / ${formatBytes(os.totalmem())}\n` +
		`• **Heap utilisé :** ${formatBytes(mem.heapUsed)}\n` +
		`• **Système :** ${os.platform()} (${os.arch()}) — Node ${process.version}`;

	return message.reply(text);
}

async function handleInfoBot({ message, event, api }) {
	const threadID = safeStr(event?.threadID);
	const prefix = getSafePrefix(threadID) || "(aucun / noPrefix)";
	const botName = safeStr(global?.GoatBot?.config?.nickName || global?.GoatBot?.config?.name) || "Bot";

	let botUid = "";
	try {
		if (typeof api?.getCurrentUserID === "function") {
			botUid = safeStr(api.getCurrentUserID());
		}
	} catch (_) {}

	const commandsCount = global?.GoatBot?.commands instanceof Map
		? global.GoatBot.commands.size
		: typeof global?.GoatBot?.commands === "object" && global?.GoatBot?.commands
			? Object.keys(global.GoatBot.commands).length
			: 0;

	const totalUsers = Array.isArray(global?.db?.allUserData)
		? global.db.allUserData.length
		: 0;

	const totalThreads = Array.isArray(global?.db?.allThreadData)
		? global.db.allThreadData.length
		: 0;

	const admins = Array.isArray(global?.GoatBot?.config?.adminBot) && global.GoatBot.config.adminBot.length
		? global.GoatBot.config.adminBot.join(", ")
		: "Non défini";

	const text =
		"🤖 **Informations du Bot**\n" +
		"━━━━━━━━━━━━━━\n" +
		`• **Nom :** ${botName}\n` +
		`• **UID :** ${botUid || "N/A"}\n` +
		`• **Préfixe ici :** \`${prefix}\`\n` +
		`• **Commandes chargées :** ${commandsCount}\n` +
		`• **Utilisateurs en base :** ${totalUsers}\n` +
		`• **Groupes en base :** ${totalThreads}\n` +
		`• **Admins bot :** ${admins}`;

	return message.reply(text);
}

async function handleUpdate({ message, event, role }) {
	if (!isBotAdmin(event?.senderID, role)) {
		return message.reply("❌ Seul un administrateur du bot peut lancer une mise à jour.");
	}

	const waiting = await message.reply("🔄 Vérification et mise à jour du bot en cours...");
	const projectRoot = path.resolve(__dirname, "..", "..");

	try {
		const isGit = await runShellCommand("git rev-parse --is-inside-work-tree", projectRoot, 10000);
		if (!isGit.ok) {
			if (waiting?.messageID && typeof message?.unsend === "function") {
				try { message.unsend(waiting.messageID); } catch (_) {}
			}
			return message.reply(
				"⚠️ **Mise à jour manuelle requise**\n" +
				"Aucun dépôt Git détecté à la racine du bot. Mets à jour les fichiers du dossier `scripts/cmds` puis redémarre le bot."
			);
		}

		const pullRes = await runShellCommand("git pull", projectRoot, 45000);
		if (waiting?.messageID && typeof message?.unsend === "function") {
			try { message.unsend(waiting.messageID); } catch (_) {}
		}

		if (!pullRes.ok) {
			return message.reply(
				"❌ **Échec de la mise à jour (`git pull`)**\n" +
				`Détail : ${pullRes.stderr || pullRes.error || "erreur inconnue"}`
			);
		}

		const output = pullRes.stdout || "Déjà à jour.";
		return message.reply(
			"✅ **Résultat de la mise à jour**\n" +
			"━━━━━━━━━━━━━━\n" +
			"```text\n" +
			output.slice(0, 1200) +
			"\n```\n" +
			"💡 Si des fichiers ont changé, redémarre le processus du bot pour appliquer les changements."
		);
	} catch (err) {
		if (waiting?.messageID && typeof message?.unsend === "function") {
			try { message.unsend(waiting.messageID); } catch (_) {}
		}
		return message.reply(`❌ Erreur lors de la mise à jour : ${safeStr(err?.message) || "erreur"}`);
	}
}

function showMenu({ message, event }) {
	const prefix = getSafePrefix(event?.threadID);
	return message.reply(
		"⚙️ **Panneau de contrôle (`botctrl`)**\n" +
		"━━━━━━━━━━━━━━\n" +
		`• \`${prefix}botctrl uptime\` — Temps de fonctionnement et RAM\n` +
		`• \`${prefix}botctrl info\` — Informations générales du bot\n` +
		`• \`${prefix}botctrl update\` — Vérifier / mettre à jour le bot (admin)\n\n` +
		"💡 Tu peux aussi taper directement `uptime`, `infobot` ou `update`."
	);
}

async function runBotCtrl({ message, event, args, api, role, forcedSubcommand = "" }) {
	const safeEvent = event && typeof event === "object" ? event : {};
	if (isDuplicateEvent(safeEvent)) return;

	const safeArgs = Array.isArray(args) ? args : [];
	const sub = safeStr(forcedSubcommand || safeArgs[0]).toLowerCase();

	if (!sub) {
		return showMenu({ message, event: safeEvent });
	}

	if (["uptime", "up", "ut"].includes(sub)) {
		return handleUptime({ message });
	}

	if (["infobot", "info", "stats", "botinfo"].includes(sub)) {
		return handleInfoBot({ message, event: safeEvent, api });
	}

	if (["update", "upd", "pull"].includes(sub)) {
		return handleUpdate({ message, event: safeEvent, role });
	}

	return showMenu({ message, event: safeEvent });
}

module.exports = {
	config: {
		name: "botctrl",
		aliases: ["ctrl", "sys", "panel"],
		version: "1.0.0",
		author: "Assistant",
		countDown: 3,
		role: 0,
		noPrefix: true,
		description: {
			en: "Combined uptime, infobot, and update command",
			fr: "Commande combinée pour uptime, infobot et update"
		},
		category: "utility",
		guide: {
			fr:
				"{pn} uptime : affiche la durée d'activité et la mémoire\n" +
				"{pn} info : affiche les informations du bot\n" +
				"{pn} update : met à jour le bot (admin)"
		}
	},

	onStart: async function ({ message, event, args, api, role }) {
		return runBotCtrl({ message, event, args, api, role });
	},

	ST: async function ({ message, event, args, api, role }) {
		return runBotCtrl({ message, event, args, api, role });
	},

	onChat: async function ({ message, event, api, role }) {
		const rawBody = safeStr(event?.body);
		if (!rawBody) return;

		const directMatch = rawBody.match(/^[!/.#?]*(uptime|infobot|botinfo|update)(?:\s+([\s\S]+))?$/i);
		if (directMatch) {
			const cmdWord = safeStr(directMatch[1]).toLowerCase();
			const rest = safeStr(directMatch[2] || "");
			const args = rest ? rest.split(/\s+/) : [];
			return runBotCtrl({ message, event, args, api, role, forcedSubcommand: cmdWord });
		}

		const ctrlMatch = rawBody.match(/^[!/.#?]*(?:botctrl|ctrl|sys|panel)(?:\s+([\s\S]+))?$/i);
		if (ctrlMatch) {
			const rest = safeStr(ctrlMatch[1] || "");
			const args = rest ? rest.split(/\s+/) : [];
			return runBotCtrl({ message, event, args, api, role });
		}
	}
};
      
