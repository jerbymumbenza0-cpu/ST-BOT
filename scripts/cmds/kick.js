const config = global.GoatBot?.config || {};

module.exports = {
	config: {
		name: "kick",
		version: "2.4",
		author: "PEDRI",
		countDown: 5,
		role: 1,
		description: {
			vi: "Kick thành viên khỏi box chat",
			en: "Kick member out of chat box",
			fr: "Expulser un membre du groupe"
		},
		category: "box chat",
		guide: {
			vi: "   {pn} @tags: dùng để kick những người được tag",
			en: "   {pn} @tags: use to kick members who are tagged",
			fr: "   {pn} @tags ou réponse : expulse les membres ciblés"
		}
	},

	langs: {
		vi: {
			needAdmin: "Bot phải là quản trị viên nhóm mới có thể kick thành viên.",
			failed: "Không thể kick thành viên: %1",
			noTarget: "Vui lòng tag người cần kick hoặc trả lời tin nhắn của họ.",
			protectedBotAdmin: "Không thể kick quản trị viên của bot: %1"
		},
		en: {
			needAdmin: "The bot must be a group admin to kick members.",
			failed: "Failed to kick member: %1",
			noTarget: "Please tag the member or reply to their message.",
			protectedBotAdmin: "Cannot kick bot admin(s): %1"
		},
		fr: {
			needAdmin: "Le bot doit être administrateur du groupe pour expulser des membres.",
			failed: "Échec de l'expulsion pour %1 membre(s).",
			noTarget: "Veuillez mentionner le membre ou répondre à son message.",
			protectedBotAdmin: "Impossible d'expulser l'administrateur du bot : %1"
		}
	},

	onStart: async function ({
		message,
		event,
		args,
		threadsData,
		usersData,
		api,
		getLang
	}) {
		try {
			const botID = String(api.getCurrentUserID());

			// Vérification en temps réel via l'API Facebook
			let rawAdminIDs = [];
			try {
				const threadInfo = await api.getThreadInfo(event.threadID);
				rawAdminIDs = threadInfo?.adminIDs || [];
			} catch (e) {
				rawAdminIDs = await threadsData.get(event.threadID, "adminIDs");
			}

			const adminIDs = (Array.isArray(rawAdminIDs) ? rawAdminIDs : []).map(item =>
				String(typeof item === "object" && item !== null ? item.id : item)
			);

			if (!adminIDs.includes(botID)) {
				return message.reply(getLang("needAdmin"));
			}

			// Liste globale des administrateurs du bot (protégés)
			const botAdminIDs = new Set(
				(global.GoatBot?.config?.adminBot || config.adminBot || []).map(String)
			);

			let uids = [];

			if (event.messageReply && !args[0]) {
				uids.push(event.messageReply.senderID);
			} else {
				uids = Object.keys(event.mentions || {});
			}

			uids = [...new Set(uids.map(String))].filter(uid => uid !== botID);

			if (uids.length === 0) {
				return message.reply(getLang("noTarget"));
			}

			const protectedAdmins = uids.filter(uid => botAdminIDs.has(uid));
			const targetUids = uids.filter(uid => !botAdminIDs.has(uid));

			if (protectedAdmins.length > 0) {
				const protectedNames = await Promise.all(
					protectedAdmins.map(uid => usersData.getName(uid).catch(() => uid))
				);
				await message.reply(getLang("protectedBotAdmin", protectedNames.join(", ")));
			}

			if (targetUids.length === 0) {
				return;
			}

			let failed = 0;

			for (const uid of targetUids) {
				const targetID = String(uid);
				try {
					if (botAdminIDs.has(targetID) || targetID === botID) {
						continue;
					}
					await api.removeUserFromGroup(targetID, event.threadID);
				} catch (err) {
					failed++;
				}
			}

			// Seuls les échecs sont signalés, aucun message en cas de réussite
			if (failed > 0) {
				await message.reply(getLang("failed", failed));
			}
		} catch (err) {
			console.error(err);
			return message.reply(
				"Une erreur est survenue pendant l'exécution de la commande."
			);
		}
	}
};
				
