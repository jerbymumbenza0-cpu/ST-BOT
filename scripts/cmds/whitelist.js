const fs = require("fs-extra");
const path = require("path");

function normalizeId(val) {
	if (val === null || val === undefined) return "";
	return String(val).replace(/[^\d]/g, "").trim();
}

function getConfigPath() {
	return global?.client?.dirConfig
		|| global?.GoatBot?.dirConfig
		|| path.join(process.cwd(), "config.json");
}

function ensureWhitelistConfig(config) {
	if (!config.whiteListMode || typeof config.whiteListMode !== "object") {
		config.whiteListMode = { enable: false, whiteListIds: [] };
	}
	if (!Array.isArray(config.whiteListMode.whiteListIds)) {
		config.whiteListMode.whiteListIds = [];
	}
	config.whiteListMode.whiteListIds = [...new Set(config.whiteListMode.whiteListIds.map(normalizeId).filter(Boolean))];

	if (!config.whiteListModeThread || typeof config.whiteListModeThread !== "object") {
		config.whiteListModeThread = { enable: false, whiteListThreadIds: [] };
	}
	if (!Array.isArray(config.whiteListModeThread.whiteListThreadIds)) {
		config.whiteListModeThread.whiteListThreadIds = [];
	}
	config.whiteListModeThread.whiteListThreadIds = [...new Set(config.whiteListModeThread.whiteListThreadIds.map(normalizeId).filter(Boolean))];
}

function saveConfig(config) {
	if (global?.GoatBot?.config) {
		global.GoatBot.config.whiteListMode = config.whiteListMode;
		global.GoatBot.config.whiteListModeThread = config.whiteListModeThread;
	}
	if (global?.config) {
		global.config.whiteListMode = config.whiteListMode;
		global.config.whiteListModeThread = config.whiteListModeThread;
	}
	const cfgPath = getConfigPath();
	if (cfgPath && fs.existsSync(cfgPath)) {
		fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2));
	}
}

module.exports = {
	config: {
		name: "whitelist",
		aliases: ["wl"],
		version: "2.4.74",
		author: "ST",
		countDown: 5,
		role: 2,
		description: {
			en: "Manage whitelist mode for users and threads",
			fr: "Gérer le mode liste blanche pour les utilisateurs et les groupes"
		},
		category: "owner",
		guide: {
			en: "   {pn} on/off: Enable/disable user whitelist mode\n"
				+ "   {pn} thread on/off: Enable/disable thread whitelist mode\n"
				+ "   {pn} add [uid]: Add user to whitelist (reply/mention/manual uid)\n"
				+ "   {pn} remove [number]: Remove user from whitelist by list number\n"
				+ "   {pn} list: Show whitelist users\n"
				+ "   {pn} thread add [tid]: Add thread to whitelist\n"
				+ "   {pn} thread remove [number]: Remove thread from whitelist\n"
				+ "   {pn} thread list: Show whitelist threads",
			fr: "   {pn} on/off : Activer/désactiver la liste blanche utilisateurs\n"
				+ "   {pn} thread on/off : Activer/désactiver la liste blanche groupes\n"
				+ "   {pn} add [uid] : Ajouter un utilisateur (réponse, @mention ou UID)\n"
				+ "   {pn} remove [numéro] : Retirer un utilisateur par son numéro\n"
				+ "   {pn} list : Lister les utilisateurs autorisés\n"
				+ "   {pn} thread add [tid] : Ajouter un groupe (TID ou groupe actuel)\n"
				+ "   {pn} thread remove [numéro] : Retirer un groupe par son numéro\n"
				+ "   {pn} thread list : Lister les groupes autorisés"
		}
	},

	langs: {
		en: {
			userWlOn: "✅ User whitelist mode enabled",
			userWlOff: "❌ User whitelist mode disabled",
			threadWlOn: "✅ Thread whitelist mode enabled",
			threadWlOff: "❌ Thread whitelist mode disabled",
			userAdded: "✅ Added user %1 to whitelist",
			userRemoved: "✅ Removed user from whitelist",
			threadAdded: "✅ Added thread %1 to whitelist",
			threadRemoved: "✅ Removed thread from whitelist",
			userAlready: "⚠️ User %1 is already in whitelist",
			threadAlready: "⚠️ Thread %1 is already in whitelist",
			invalidNumber: "❌ Invalid number",
			userList: "📋 Whitelist Users (%1):\n%2",
			threadList: "📋 Whitelist Threads (%1):\n%2",
			noUsers: "📋 No users in whitelist",
			noThreads: "📋 No threads in whitelist",
			noReply: "❌ Please reply to a message, mention a user, or provide a valid UID",
			invalidUid: "❌ Invalid UID"
		},
		fr: {
			userWlOn: "✅ Mode liste blanche utilisateurs ACTIVÉ.",
			userWlOff: "❌ Mode liste blanche utilisateurs DÉSACTIVÉ.",
			threadWlOn: "✅ Mode liste blanche groupes ACTIVÉ.",
			threadWlOff: "❌ Mode liste blanche groupes DÉSACTIVÉ.",
			userAdded: "✅ Utilisateur %1 ajouté à la liste blanche.",
			userRemoved: "✅ Utilisateur retiré de la liste blanche.",
			threadAdded: "✅ Groupe %1 ajouté à la liste blanche.",
			threadRemoved: "✅ Groupe retiré de la liste blanche.",
			userAlready: "⚠️ L'utilisateur %1 est déjà dans la liste blanche.",
			threadAlready: "⚠️ Le groupe %1 est déjà dans la liste blanche.",
			invalidNumber: "❌ Numéro invalide.",
			userList: "📋 Utilisateurs en liste blanche (%1) :\n%2",
			threadList: "📋 Groupes en liste blanche (%1) :\n%2",
			noUsers: "📋 Aucun utilisateur dans la liste blanche.",
			noThreads: "📋 Aucun groupe dans la liste blanche.",
			noReply: "❌ Réponds à un message, @mentionne un utilisateur ou indique un UID valide.",
			invalidUid: "❌ ID invalide."
		}
	},

	onStart: async function ({ args, message, event, getLang, usersData, threadsData }) {
		const config = global?.GoatBot?.config || global?.config;
		if (!config) {
			return message.reply("❌ Configuration introuvable.");
		}
		ensureWhitelistConfig(config);

		const safeArgs = Array.isArray(args) ? args : [];
		if (!safeArgs[0]) {
			return typeof message.SyntaxError === "function"
				? message.SyntaxError()
				: message.reply(getLang("invalidUid"));
		}

		// Thread whitelist commands
		if (String(safeArgs[0]).toLowerCase() === "thread") {
			const sub = String(safeArgs[1] || "").toLowerCase();
			if (!sub) {
				return typeof message.SyntaxError === "function"
					? message.SyntaxError()
					: message.reply(getLang("invalidUid"));
			}

			switch (sub) {
				case "on":
					config.whiteListModeThread.enable = true;
					saveConfig(config);
					return message.reply(getLang("threadWlOn"));

				case "off":
					config.whiteListModeThread.enable = false;
					saveConfig(config);
					return message.reply(getLang("threadWlOff"));

				case "add": {
					const tid = normalizeId(safeArgs[2] || event?.threadID);
					if (!/^\d+$/.test(tid)) return message.reply(getLang("invalidUid"));

					if (config.whiteListModeThread.whiteListThreadIds.includes(tid)) {
						return message.reply(getLang("threadAlready", tid));
					}

					config.whiteListModeThread.whiteListThreadIds.push(tid);
					saveConfig(config);
					return message.reply(getLang("threadAdded", tid));
				}

				case "remove":
				case "rm": {
					const num = parseInt(safeArgs[2], 10);
					if (isNaN(num) || num < 1 || num > config.whiteListModeThread.whiteListThreadIds.length) {
						return message.reply(getLang("invalidNumber"));
					}

					config.whiteListModeThread.whiteListThreadIds.splice(num - 1, 1);
					saveConfig(config);
					return message.reply(getLang("threadRemoved"));
				}

				case "list": {
					const threads = config.whiteListModeThread.whiteListThreadIds;
					if (threads.length === 0) return message.reply(getLang("noThreads"));

					const list = await Promise.all(threads.map(async (tid, i) => {
						try {
							const threadInfo = await threadsData?.get(tid);
							return `${i + 1}. ${threadInfo?.threadName || tid} (${tid})`;
						} catch {
							return `${i + 1}. ${tid}`;
						}
					}));

					return message.reply(getLang("threadList", threads.length, list.join("\n")));
				}

				default:
					return typeof message.SyntaxError === "function"
						? message.SyntaxError()
						: message.reply(getLang("invalidUid"));
			}
		}

		// User whitelist commands
		const action = String(safeArgs[0]).toLowerCase();
		switch (action) {
			case "on":
				config.whiteListMode.enable = true;
				saveConfig(config);
				return message.reply(getLang("userWlOn"));

			case "off":
				config.whiteListMode.enable = false;
				saveConfig(config);
				return message.reply(getLang("userWlOff"));

			case "add": {
				let uid = normalizeId(safeArgs[1]);

				if (!uid && event?.messageReply?.senderID) {
					uid = normalizeId(event.messageReply.senderID);
				} else if (!uid && event?.mentions && typeof event.mentions === "object") {
					const mentionKeys = Object.keys(event.mentions);
					if (mentionKeys.length > 0) uid = normalizeId(mentionKeys[0]);
				}

				if (!/^\d+$/.test(uid)) return message.reply(getLang("noReply"));

				if (config.whiteListMode.whiteListIds.includes(uid)) {
					return message.reply(getLang("userAlready", uid));
				}

				config.whiteListMode.whiteListIds.push(uid);
				saveConfig(config);
				return message.reply(getLang("userAdded", uid));
			}

			case "remove":
			case "rm": {
				const num = parseInt(safeArgs[1], 10);
				if (isNaN(num) || num < 1 || num > config.whiteListMode.whiteListIds.length) {
					return message.reply(getLang("invalidNumber"));
				}

				config.whiteListMode.whiteListIds.splice(num - 1, 1);
				saveConfig(config);
				return message.reply(getLang("userRemoved"));
			}

			case "list": {
				const users = config.whiteListMode.whiteListIds;
				if (users.length === 0) return message.reply(getLang("noUsers"));

				const list = await Promise.all(users.map(async (uid, i) => {
					try {
						const userName = await usersData?.getName(uid);
						return `${i + 1}. ${userName || uid} (${uid})`;
					} catch {
						return `${i + 1}. ${uid}`;
					}
				}));

				return message.reply(getLang("userList", users.length, list.join("\n")));
			}

			default:
				return typeof message.SyntaxError === "function"
					? message.SyntaxError()
					: message.reply(getLang("invalidUid"));
		}
	}
};
													 
