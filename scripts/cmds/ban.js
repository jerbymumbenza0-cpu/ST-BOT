const { findUid } = global.utils;
const moment = require("moment-timezone");

module.exports = {
	config: {
		name: "ban",
		version: "1.8.0",
		author: "PEDRI",
		countDown: 5,
		role: 1,
		description: {
			vi: "Cấm thành viên khỏi box chat",
			en: "Ban user from box chat",
			fr: "Bannir un membre du groupe"
		},
		category: "box chat",
		guide: {
			vi: "{pn} [@tag|uid|link fb|reply] [lý do]\n{pn} check\n{pn} unban [@tag|uid|reply]\n{pn} list [trang]",
			en: "{pn} [@tag|uid|fb link|reply] [reason]\n{pn} check\n{pn} unban [@tag|uid|reply]\n{pn} list [page]",
			fr: "{pn} [@tag|uid|lien fb|réponse] [raison]\n{pn} check\n{pn} unban [@tag|uid|réponse]\n{pn} list [page]"
		}
	},

	langs: {
		vi: {
			notFoundTarget: "⚠️ | Vui lòng tag người cần cấm hoặc nhập UID, link Facebook hoặc reply tin nhắn!",
			notFoundTargetUnban: "⚠️ | Vui lòng tag người cần bỏ cấm hoặc nhập UID hoặc reply tin nhắn!",
			userNotBanned: "⚠️ | Người có ID %1 không bị cấm trong nhóm này!",
			unbannedSuccess: "✅ | Đã bỏ cấm %1 khỏi nhóm!",
			cantSelfBan: "⚠️ | Bạn không thể tự cấm chính mình!",
			cantBanBot: "⚠️ | Không thể cấm chính Bot!",
			cantBanBotAdmin: "🛡️ | Không thể cấm quản trị viên của Bot!",
			existedBan: "❌ | Người này đã bị cấm từ trước!",
			noReason: "Không có lý do",
			bannedSuccess: "✅ | Đã cấm %1 khỏi nhóm!",
			needAdmin: "⚠️ | Bot cần quyền quản trị viên để kick thành viên bị cấm!",
			noName: "Người dùng Facebook",
			noData: "📑 | Không có thành viên nào bị cấm trong nhóm này!",
			listBanned: "📑 | Danh sách thành viên bị cấm (trang %1/%2)",
			content: "%1/ %2 (%3)\nLý do: %4\nThời gian cấm: %5\n\n",
			needAdminToKick: "⚠️ | Thành viên %1 (%2) đã bị cấm nhưng bot không có quyền quản trị viên để kick!",
			bannedKick: "⚠️ | %1 đã bị cấm trước đó!\nUID: %2\nLý do: %3\nThời gian cấm: %4\n\nBot đã tự động kick thành viên này!",
			invalidPage: "⚠️ | Trang không hợp lệ!",
			checkSuccess: "✅ | Đã kiểm tra danh sách thành viên bị cấm!"
		},

		en: {
			notFoundTarget: "⚠️ | Please tag the user, enter their UID or Facebook link, or reply to their message!",
			notFoundTargetUnban: "⚠️ | Please tag the user, enter their UID, or reply to their message!",
			userNotBanned: "⚠️ | User with ID %1 is not banned in this group!",
			unbannedSuccess: "✅ | Unbanned %1 from the group!",
			cantSelfBan: "⚠️ | You cannot ban yourself!",
			cantBanBot: "⚠️ | You cannot ban the Bot itself!",
			cantBanBotAdmin: "🛡️ | You cannot ban a Bot Administrator!",
			existedBan: "❌ | This user is already banned!",
			noReason: "No reason",
			bannedSuccess: "✅ | Banned %1 from the group!",
			needAdmin: "⚠️ | The bot needs administrator permission to kick banned members!",
			noName: "Facebook user",
			noData: "📑 | No banned members in this group!",
			listBanned: "📑 | List of banned members (page %1/%2)",
			content: "%1/ %2 (%3)\nReason: %4\nBan time: %5\n\n",
			needAdminToKick: "⚠️ | Member %1 (%2) is banned, but the bot does not have administrator permission to kick!",
			bannedKick: "⚠️ | %1 was already banned!\nUID: %2\nReason: %3\nBan time: %4\n\nBot automatically kicked this member!",
			invalidPage: "⚠️ | Invalid page!",
			checkSuccess: "✅ | Banned member check completed!"
		},

		fr: {
			notFoundTarget: "⚠️ | Veuillez identifier l'utilisateur, entrer son UID ou son lien Facebook, ou répondre à son message !",
			notFoundTargetUnban: "⚠️ | Veuillez identifier l'utilisateur, entrer son UID ou répondre à son message !",
			userNotBanned: "⚠️ | L'utilisateur avec l'ID %1 n'est pas banni de ce groupe !",
			unbannedSuccess: "✅ | %1 a été débanni du groupe !",
			cantSelfBan: "⚠️ | Vous ne pouvez pas vous bannir vous-même !",
			cantBanBot: "⚠️ | Impossible de bannir le Bot lui-même !",
			cantBanBotAdmin: "🛡️ | Action refusée : vous ne pouvez pas bannir un administrateur du Bot !",
			existedBan: "❌ | Cet utilisateur est déjà banni !",
			noReason: "Aucune raison",
			bannedSuccess: "✅ | %1 a été banni du groupe !",
			needAdmin: "⚠️ | Le bot a besoin des droits d'administrateur pour expulser les membres bannis !",
			noName: "Utilisateur Facebook",
			noData: "📑 | Aucun membre banni dans ce groupe !",
			listBanned: "📑 | Liste des membres bannis (page %1/%2)",
			content: "%1/ %2 (%3)\nRaison : %4\nDate du ban : %5\n\n",
			needAdminToKick: "⚠️ | Le membre %1 (%2) est banni, mais le bot n'est pas administrateur pour l'expulser !",
			bannedKick: "⚠️ | %1 était déjà banni !\nUID : %2\nRaison : %3\nDate du ban : %4\n\nLe bot a automatiquement expulsé ce membre !",
			invalidPage: "⚠️ | Page invalide !",
			checkSuccess: "✅ | Vérification des membres bannis terminée !"
		}
	},

	onStart: async function ({
		message,
		event,
		args,
		threadsData,
		getLang,
		usersData,
		api
	}) {
		try {
			const threadID = event.threadID;
			const senderID = String(event.senderID);
			const botID = String(api.getCurrentUserID());
			const botAdmins = (global.GoatBot?.config?.adminBot || []).map(String);

			let threadInfo = null;
			try {
				threadInfo = await api.getThreadInfo(threadID);
			} catch (e) {
				threadInfo = null;
			}

			const threadData = await threadsData.get(threadID);
			const members = threadData?.members || [];

			const rawAdminIDs = threadInfo?.adminIDs || threadData?.adminIDs || [];
			const adminIDs = (Array.isArray(rawAdminIDs) ? rawAdminIDs : []).map(item =>
				String(typeof item === "object" && item !== null ? item.id : item)
			);
			const isBotAdmin = adminIDs.includes(botID);

			const currentParticipants = new Set(
				(
					threadInfo?.participantIDs ||
					event.participantIDs ||
					(Array.isArray(members) ? members.map(m => m.userID) : Object.keys(members))
				).map(String)
			);

			let dataBanned = await threadsData.get(threadID, "data.banned_ban", []);
			if (!Array.isArray(dataBanned)) dataBanned = [];

			const getUserName = async (uid) => {
				const id = String(uid);
				const member = Array.isArray(members)
					? members.find(item => String(item.userID) === id)
					: members[id];

				return (
					member?.name ||
					threadInfo?.userInfo?.find(u => String(u.id) === id)?.name ||
					await usersData.getName(id).catch(() => null) ||
					getLang("noName")
				);
			};

			const getTarget = async (index = 0) => {
				const arg = args[index];

				if (arg && /^\d+$/.test(arg)) return arg;

				if (arg && arg.startsWith("http")) {
					try {
						return String(await findUid(arg));
					} catch (err) {
						return null;
					}
				}

				const mentions = Object.keys(event.mentions || {});
				if (mentions.length) return String(mentions[0]);

				if (event.messageReply?.senderID) return String(event.messageReply.senderID);

				return null;
			};

			const subCommand = args[0]?.toLowerCase();

			// =========================
			// UNBAN
			// =========================
			if (subCommand === "unban") {
				const target = await getTarget(1);

				if (!target)
					return message.reply(getLang("notFoundTargetUnban"));

				const index = dataBanned.findIndex(
					item => String(item.id) === String(target)
				);

				if (index === -1)
					return message.reply(getLang("userNotBanned", target));

				dataBanned.splice(index, 1);
				await threadsData.set(threadID, dataBanned, "data.banned_ban");

				const userName = await getUserName(target);
				return message.reply(getLang("unbannedSuccess", userName));
			}

			// =========================
			// CHECK
			// =========================
			if (subCommand === "check") {
				if (!dataBanned.length)
					return message.reply(getLang("noData"));

				if (!isBotAdmin)
					return message.reply(getLang("needAdmin"));

				for (const user of dataBanned) {
					const targetID = String(user.id);
					if (botAdmins.includes(targetID) || targetID === botID) continue;

					if (currentParticipants.has(targetID)) {
						try {
							await api.removeUserFromGroup(targetID, threadID);
						} catch (err) {
							console.error("BAN CHECK ERROR:", err);
						}
					}
				}

				return message.reply(getLang("checkSuccess"));
			}

			// =========================
			// LIST
			// =========================
			if (subCommand === "list") {
				if (!dataBanned.length)
					return message.reply(getLang("noData"));

				const limit = 20;
				const totalPages = Math.ceil(dataBanned.length / limit);
				const page = parseInt(args[1], 10) || 1;

				if (page < 1 || page > totalPages)
					return message.reply(getLang("invalidPage"));

				const start = (page - 1) * limit;
				const data = dataBanned.slice(start, start + limit);

				let msg = "";
				for (let i = 0; i < data.length; i++) {
					const user = data[i];
					const name = await getUserName(user.id);

					msg += getLang(
						"content",
						start + i + 1,
						name,
						user.id,
						user.reason || getLang("noReason"),
						user.time || "Unknown"
					);
				}

				return message.reply(
					getLang("listBanned", page, totalPages) +
					"\n\n" + msg
				);
			}

			// =========================
			// BAN
			// =========================
			let target = null;
			let reason = "";

			if (
				event.messageReply?.senderID &&
				!args[0]?.startsWith("http") &&
				!/^\d+$/.test(args[0] || "") &&
				!Object.keys(event.mentions || {}).length
			) {
				target = String(event.messageReply.senderID);
				reason = args.join(" ");
			} else if (Object.keys(event.mentions || {}).length) {
				target = String(Object.keys(event.mentions)[0]);
				reason = args.join(" ");

				const mentionText = event.mentions[target];
				if (mentionText)
					reason = reason.replace(mentionText, "").trim();
			} else if (args[0] && /^\d+$/.test(args[0])) {
				target = args[0];
				reason = args.slice(1).join(" ");
			} else if (args[0]?.startsWith("http")) {
				try {
					target = String(await findUid(args[0]));
					reason = args.slice(1).join(" ");
				} catch (err) {
					return message.reply(getLang("notFoundTarget"));
				}
			}

			if (!target)
				return message.reply(getLang("notFoundTarget"));

			target = String(target);

			if (target === senderID)
				return message.reply(getLang("cantSelfBan"));

			if (target === botID)
				return message.reply(getLang("cantBanBot"));

			if (botAdmins.includes(target))
				return message.reply(getLang("cantBanBotAdmin"));

			const existingIndex = dataBanned.findIndex(
				item => String(item.id) === target
			);

			const name = await getUserName(target);
			const timeZone = global.GoatBot?.config?.timeZone || "UTC";
			const time = moment().tz(timeZone).format("HH:mm:ss DD/MM/YYYY");
			const banEntry = dataBanned[existingIndex] || {
				id: target,
				time,
				reason: reason || getLang("noReason")
			};

			if (existingIndex === -1) {
				dataBanned.push(banEntry);
				await threadsData.set(threadID, dataBanned, "data.banned_ban");
				await message.reply(getLang("bannedSuccess", name));
			} else if (!currentParticipants.has(target) || !isBotAdmin) {
				return message.reply(getLang("existedBan"));
			}

			if (currentParticipants.has(target)) {
				if (isBotAdmin) {
					try {
						await api.removeUserFromGroup(target, threadID);
						if (existingIndex !== -1) {
							await message.send(
								getLang(
									"bannedKick",
									name,
									target,
									banEntry.reason || getLang("noReason"),
									banEntry.time || time
								)
							);
						}
					} catch (err) {
						console.error("BAN KICK ERROR:", err);
						await message.send(getLang("needAdmin"));
					}
				} else {
					await message.send(getLang("needAdmin"));
				}
			}
		} catch (err) {
			console.error("BAN COMMAND ERROR:", err);
			return message.reply("Une erreur est survenue lors de l'exécution de la commande ban.");
		}
	},

	// =========================
	// AUTO KICK (ARRIVÉE + NOMINATION ADMIN DU BOT)
	// =========================
	onEvent: async function ({
		event,
		api,
		threadsData,
		usersData,
		getLang,
		message
	}) {
		const threadID = event.threadID;
		if (!threadID) return;

		const botID = String(api.getCurrentUserID());
		const botAdmins = (global.GoatBot?.config?.adminBot || []).map(String);

		const dataBanned = await threadsData.get(threadID, "data.banned_ban", []);
		if (!Array.isArray(dataBanned) || !dataBanned.length)
			return;

		// Cas 1 : Un membre rejoint ou est ajouté au groupe
		if (event.logMessageType === "log:subscribe") {
			const usersAdded = event.logMessageData?.addedParticipants || [];
			const bannedAdded = usersAdded.filter(user => {
				const uid = String(user.userFbId);
				if (botAdmins.includes(uid) || uid === botID) return false;
				return dataBanned.some(item => String(item.id) === uid);
			});

			if (!bannedAdded.length)
				return;

			let isBotAdmin = false;
			try {
				const threadInfo = await api.getThreadInfo(threadID);
				const adminIDs = (threadInfo?.adminIDs || []).map(item =>
					String(typeof item === "object" && item !== null ? item.id : item)
				);
				isBotAdmin = adminIDs.includes(botID);
			} catch (e) {
				const cachedAdmins = await threadsData.get(threadID, "adminIDs", []);
				isBotAdmin = cachedAdmins.map(item => String(typeof item === "object" ? item.id : item)).includes(botID);
			}

			for (const user of bannedAdded) {
				const userID = String(user.userFbId);
				const banned = dataBanned.find(item => String(item.id) === userID);
				if (!banned) continue;

				if (!isBotAdmin) {
					await message.send(getLang("needAdminToKick", user.fullName, userID));
					continue;
				}

				const reason = banned.reason || getLang("noReason");
				const time = banned.time || "Unknown";

				try {
					await api.removeUserFromGroup(userID, threadID);
					await message.send(
						getLang("bannedKick", user.fullName, userID, reason, time)
					);
				} catch (err) {
					await message.send(getLang("needAdminToKick", user.fullName, userID));
					console.error("AUTO BAN KICK ERROR:", err);
				}
			}
			return;
		}

		// Cas 2 : Changement d'admin / événement de groupe -> si le bot est admin,
		// il expulse immédiatement tout membre banni déjà présent dans le groupe
		if (event.logMessageType && event.logMessageType.startsWith("log:")) {
			const logData = event.logMessageData || {};
			const adminEvent = logData.ADMIN_EVENT || logData.admin_event || "";
			const rawTarget =
				logData.TARGET_ID ||
				logData.targetID ||
				logData.target_id ||
				logData.participantIDs ||
				"";

			// Si c'est un retrait d'admin sur le bot, on ne fait rien
			if (adminEvent === "remove_admin" && String(rawTarget) === botID)
				return;

			let threadInfo = null;
			try {
				threadInfo = await api.getThreadInfo(threadID);
			} catch (e) {
				return;
			}

			const adminIDs = (threadInfo?.adminIDs || []).map(item =>
				String(typeof item === "object" && item !== null ? item.id : item)
			);
			if (!adminIDs.includes(botID))
				return;

			// Met à jour la liste des admins en cache pour éviter d'agir plusieurs fois sur d'autres logs
			const prevAdmins = await threadsData.get(threadID, "adminIDs", []);
			const prevAdminSet = new Set(
				(Array.isArray(prevAdmins) ? prevAdmins : []).map(item =>
					String(typeof item === "object" && item !== null ? item.id : item)
				)
			);

			const wasBotAdminBefore = prevAdminSet.has(botID);
			const isAdminLog = event.logMessageType === "log:thread-admins" || Boolean(adminEvent);

			if (!isAdminLog && wasBotAdminBefore)
				return;

			await threadsData.set(threadID, adminIDs, "adminIDs");

			const participants = (threadInfo?.participantIDs || []).map(String);

			for (const banned of dataBanned) {
				const targetUid = String(banned.id);
				if (botAdmins.includes(targetUid) || targetUid === botID)
					continue;

				if (!participants.includes(targetUid))
					continue;

				const fullName =
					threadInfo?.userInfo?.find(u => String(u.id) === targetUid)?.name ||
					await usersData.getName(targetUid).catch(() => null) ||
					getLang("noName");

				const reason = banned.reason || getLang("noReason");
				const time = banned.time || "Unknown";

				try {
					await api.removeUserFromGroup(targetUid, threadID);
					await message.send(
						getLang("bannedKick", fullName, targetUid, reason, time)
					);
				} catch (err) {
					console.error("ADMIN PROMOTION AUTO KICK ERROR:", err);
				}
			}
		}
	}
};
						
