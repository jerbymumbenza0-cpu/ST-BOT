const { writeFileSync, existsSync } = require("fs-extra");
const path = require("path");

function normalizeId(val) {
	if (val === null || val === undefined) return "";
	if (typeof val === "object") {
		const rawObjId = val.id || val.uid || val.userID || "";
		return String(rawObjId).replace(/[^\d]/g, "").trim() || String(rawObjId).trim();
	}
	const str = String(val).trim();
	const digits = str.replace(/[^\d]/g, "");
	return digits || str;
}

function extractAdminIdsFromInfo(info) {
	if (!info || typeof info !== "object") return [];
	const candidates = [
		info.adminIDs,
		info.admins,
		info.threadInfo?.adminIDs,
		info.threadInfo?.admins,
		info.data?.adminIDs,
		info.data?.admins
	];

	const ids = [];
	for (const list of candidates) {
		if (!Array.isArray(list)) continue;
		for (const item of list) {
			const id = normalizeId(item);
			if (/^\d+$/.test(id)) ids.push(id);
		}
	}
	return [...new Set(ids)];
}

async function resolveUserName(uid, { usersData, threadsData, threadID, api, event }) {
	// 1. Mention directe dans le message actuel
	if (event?.mentions && typeof event.mentions === "object" && event.mentions[uid]) {
		const mentionName = String(event.mentions[uid]).replace(/^@/, "").trim();
		if (mentionName) return mentionName;
	}

	// 2. Base utilisateurs GoatBot
	if (usersData && typeof usersData.getName === "function") {
		try {
			const name = await usersData.getName(uid);
			if (typeof name === "string" && name.trim() && name.trim() !== uid) {
				return name.trim();
			}
		} catch (_) {}
	}

	// 3. Infos membres dans threadsData
	if (threadsData && threadID) {
		try {
			const tData = typeof threadsData.get === "function" ? await threadsData.get(threadID) : null;
			const members = tData?.members || tData?.threadInfo?.userInfo || [];
			if (Array.isArray(members)) {
				const found = members.find((m) => normalizeId(m?.id || m?.userID) === uid);
				if (found?.name && String(found.name).trim()) {
					return String(found.name).trim();
				}
			} else if (members && typeof members === "object" && members[uid]?.name) {
				return String(members[uid].name).trim();
			}
		} catch (_) {}
	}

	// 4. Appel direct API Facebook / Messenger
	if (api && typeof api.getUserInfo === "function") {
		try {
			const info = await Promise.race([
				api.getUserInfo(uid),
				new Promise((resolve) => setTimeout(() => resolve(null), 3000))
			]);
			const apiName = info?.[uid]?.name;
			if (typeof apiName === "string" && apiName.trim()) {
				return apiName.trim();
			}
		} catch (_) {}
	}

	return uid;
}

function getTargetUids(event, args, subCommandIndex = 1) {
	const found = [];

	if (Array.isArray(event?.mentions)) {
		for (const item of event.mentions) {
			const id = normalizeId(item?.id || item?.uid || item);
			if (/^\d+$/.test(id)) found.push(id);
		}
	} else if (event?.mentions && typeof event.mentions === "object") {
		for (const key of Object.keys(event.mentions)) {
			const id = normalizeId(key);
			if (/^\d+$/.test(id)) found.push(id);
		}
	}

	if (found.length === 0 && event?.messageReply?.senderID) {
		const replyUid = normalizeId(event.messageReply.senderID);
		if (/^\d+$/.test(replyUid)) found.push(replyUid);
	}

	const rawArgs = Array.isArray(args) ? args.slice(subCommandIndex) : [];
	for (const arg of rawArgs) {
		const clean = String(arg).trim();
		if (/^\d{5,}$/.test(clean)) {
			found.push(clean);
		}
	}

	return [...new Set(found)];
}

function saveBotConfig(config) {
	const candidates = [
		global?.client?.dirConfig,
		global?.GoatBot?.dirConfig,
		path.join(process.cwd(), "config.json")
	].filter(Boolean);

	for (const filePath of candidates) {
		try {
			if (existsSync(filePath)) {
				writeFileSync(filePath, JSON.stringify(config, null, 2));
				return true;
			}
		} catch (err) {
			console.error("ADMIN CONFIG SAVE ERROR:", filePath, err?.message || err);
		}
	}
	return false;
}

module.exports = {
	config: {
		name: "admin",
		version: "2.0",
		author: "国︱PEDRI ぐ條",
		countDown: 5,
		role: 2,
		description: {
			vi: "Thêm, xóa quyền admin bot hoặc admin nhóm",
			en: "Add, remove bot admin or group admin role",
			fr: "Gérer les administrateurs du bot et les administrateurs du groupe"
		},
		category: "box chat",
		guide: {
			vi: "   {pn} [add | -a] <uid | @tag | reply>: Thêm admin bot\n   {pn} [remove | -r] <uid | @tag | reply>: Xóa admin bot\n   {pn} [list | -l]: Danh sách admin bot\n   {pn} [boxlist | -bl]: Danh sách quản trị viên nhóm\n   {pn} [boxadd | -ba] <uid | @tag | reply>: Thêm quản trị viên nhóm\n   {pn} [boxremove | -br] <uid | @tag | reply>: Gỡ quản trị viên nhóm",
			en: "   {pn} [add | -a] <uid | @tag | reply>: Add bot admin\n   {pn} [remove | -r] <uid | @tag | reply>: Remove bot admin\n   {pn} [list | -l]: List bot admins\n   {pn} [boxlist | -bl]: List group admins\n   {pn} [boxadd | -ba] <uid | @tag | reply>: Promote user to group admin\n   {pn} [boxremove | -br] <uid | @tag | reply>: Demote group admin",
			fr: "   {pn} [add | -a] <uid | @tag | répondre> : Ajouter un admin du bot\n   {pn} [remove | -r] <uid | @tag | répondre> : Retirer un admin du bot\n   {pn} [list | -l] : Lister les admins du bot\n   {pn} [boxlist | -bl] : Lister les admins du groupe\n   {pn} [boxadd | -ba] <uid | @tag | répondre> : Nommer admin du groupe\n   {pn} [boxremove | -br] <uid | @tag | répondre> : Retirer admin du groupe"
		}
	},

	langs: {
		vi: {
			added: "✅ | Đã thêm quyền admin bot cho %1 người dùng:\n%2",
			alreadyAdmin: "\n⚠️ | %1 người dùng đã có quyền admin bot:\n%2",
			missingIdAdd: "⚠️ | Vui lòng nhập ID, tag hoặc trả lời tin nhắn",
			removed: "✅ | Đã xóa quyền admin bot của %1 người dùng:\n%2",
			notAdmin: "⚠️ | %1 người dùng không có quyền admin bot:\n%2",
			missingIdRemove: "⚠️ | Vui lòng nhập ID, tag hoặc trả lời tin nhắn",
			listAdmin: "👑 | Danh sách admin bot (%1):\n%2",
			emptyList: "👑 | Hiện chưa có admin bot nào.",
			boxList: "🛡️ | Danh sách quản trị viên nhóm (%1):\n%2",
			emptyBoxList: "🛡️ | Nhóm này hiện không có quản trị viên nào hoặc không thể đọc dữ liệu.",
			boxAdded: "🛡️ | Đã thêm %1 quản trị viên nhóm:\n%2",
			boxRemoved: "🛡️ | Đã gỡ quyền quản trị viên nhóm của %1 người:\n%2",
			boxFailed: "⚠️ | Không thể thay đổi quyền quản trị nhóm (hãy chắc chắn bot là quản trị viên của nhóm)."
		},
		en: {
			added: "✅ | Added bot admin role for %1 users:\n%2",
			alreadyAdmin: "\n⚠️ | %1 users already have bot admin role:\n%2",
			missingIdAdd: "⚠️ | Please enter ID, tag, or reply to a user",
			removed: "✅ | Removed bot admin role of %1 users:\n%2",
			notAdmin: "⚠️ | %1 users don't have bot admin role:\n%2",
			missingIdRemove: "⚠️ | Please enter ID, tag, or reply to a user",
			listAdmin: "👑 | List of bot admins (%1):\n%2",
			emptyList: "👑 | There are currently no bot admins.",
			boxList: "🛡️ | Group admins list (%1):\n%2",
			emptyBoxList: "🛡️ | No group admins found or unable to read group info.",
			boxAdded: "🛡️ | Promoted %1 user(s) to group admin:\n%2",
			boxRemoved: "🛡️ | Removed group admin role from %1 user(s):\n%2",
			boxFailed: "⚠️ | Failed to update group admin status (make sure the bot is a group admin)."
		},
		fr: {
			added: "✅ | Rôle admin du bot ajouté à %1 utilisateur(s) :\n%2",
			alreadyAdmin: "\n⚠️ | %1 utilisateur(s) déjà admin du bot :\n%2",
			missingIdAdd: "⚠️ | Indique un UID, @tag ou réponds au message de la personne.",
			removed: "✅ | Rôle admin du bot retiré à %1 utilisateur(s) :\n%2",
			notAdmin: "⚠️ | %1 utilisateur(s) n'étaient pas admin du bot :\n%2",
			missingIdRemove: "⚠️ | Indique un UID, @tag ou réponds au message de la personne.",
			listAdmin: "👑 | Liste des admins du bot (%1) :\n%2",
			emptyList: "👑 | Aucun admin du bot enregistré.",
			boxList: "🛡️ | Liste des admins du groupe (%1) :\n%2",
			emptyBoxList: "🛡️ | Aucun administrateur trouvé pour ce groupe ou accès impossible.",
			boxAdded: "🛡️ | %1 membre(s) nommé(s) administrateur(s) du groupe :\n%2",
			boxRemoved: "🛡️ | Droits d'administrateur du groupe retirés à %1 membre(s) :\n%2",
			boxFailed: "⚠️ | Impossible de modifier les admins du groupe (vérifie que le bot est bien admin du groupe)."
		}
	},

	onStart: async function ({ message, args, usersData, threadsData, event, api, getLang }) {
		const config = global?.GoatBot?.config || global?.config;
		if (!config) {
			return message.reply("⚠️ | Configuration du bot introuvable.");
		}
		if (!Array.isArray(config.adminBot)) {
			config.adminBot = [];
		}

		config.adminBot = [...new Set(config.adminBot.map(normalizeId).filter(Boolean))];
		const rawFirstArg = String(args?.[0] || "").trim().toLowerCase();

		const knownSubs = [
			"add", "-a",
			"remove", "-r",
			"list", "-l",
			"boxlist", "-bl",
			"boxadd", "-ba",
			"boxremove", "-br"
		];

		const isDirectAdd = !knownSubs.includes(rawFirstArg) && (
			(event?.mentions && Object.keys(event.mentions).length > 0) ||
			Boolean(event?.messageReply?.senderID) ||
			/^\d{5,}$/.test(rawFirstArg)
		);

		const subCommand = isDirectAdd ? "add" : rawFirstArg;
		const argOffset = isDirectAdd ? 0 : 1;
		const threadID = normalizeId(event?.threadID);

		const formatUserLines = async (uidList) => {
			const items = await Promise.all(
				uidList.map(async (uid, idx) => {
					const name = await resolveUserName(uid, {
						usersData,
						threadsData,
						threadID,
						api,
						event
					});
					return `${idx + 1}. ${name} (${uid})`;
				})
			);
			return items.join("\n");
		};

		const syncAndSaveAdmins = () => {
			config.adminBot = [...new Set(config.adminBot.map(normalizeId).filter(Boolean))];
			if (global?.GoatBot?.config) global.GoatBot.config.adminBot = config.adminBot;
			if (global?.config) global.config.adminBot = config.adminBot;
			saveBotConfig(config);
		};

		switch (subCommand) {
			case "add":
			case "-a": {
				const uids = getTargetUids(event, args, argOffset);
				if (uids.length === 0) {
					return message.reply(getLang("missingIdAdd"));
				}

				const alreadyAdminIds = [];
				const newAdminIds = [];

				for (const uid of uids) {
					if (config.adminBot.includes(uid)) {
						alreadyAdminIds.push(uid);
					} else {
						newAdminIds.push(uid);
					}
				}

				if (newAdminIds.length > 0) {
					config.adminBot.push(...newAdminIds);
					syncAndSaveAdmins();
				}

				let output = "";
				if (newAdminIds.length > 0) {
					output += getLang("added", newAdminIds.length, await formatUserLines(newAdminIds));
				}
				if (alreadyAdminIds.length > 0) {
					output += getLang("alreadyAdmin", alreadyAdminIds.length, await formatUserLines(alreadyAdminIds));
				}

				return message.reply(output.trim());
			}

			case "remove":
			case "-r": {
				const uids = getTargetUids(event, args, 1);
				if (uids.length === 0) {
					return message.reply(getLang("missingIdRemove"));
				}

				const removedIds = [];
				const notAdminIds = [];

				for (const uid of uids) {
					if (config.adminBot.includes(uid)) {
						removedIds.push(uid);
					} else {
						notAdminIds.push(uid);
					}
				}

				if (removedIds.length > 0) {
					config.adminBot = config.adminBot.filter((id) => !removedIds.includes(id));
					syncAndSaveAdmins();
				}

				let output = "";
				if (removedIds.length > 0) {
					output += getLang("removed", removedIds.length, await formatUserLines(removedIds));
				}
				if (notAdminIds.length > 0) {
					output += getLang("notAdmin", notAdminIds.length, await formatUserLines(notAdminIds));
				}

				return message.reply(output.trim());
			}

			case "list":
			case "-l": {
				if (config.adminBot.length === 0) {
					return message.reply(getLang("emptyList"));
				}
				return message.reply(getLang("listAdmin", config.adminBot.length, await formatUserLines(config.adminBot)));
			}

			case "boxlist":
			case "-bl": {
				if (!threadID) {
					return message.reply(getLang("emptyBoxList"));
				}

				let adminIds = [];

				// 1. Essai via api.getThreadInfo (données fraîchement récupérées du groupe)
				if (typeof api?.getThreadInfo === "function") {
					try {
						const liveInfo = await Promise.race([
							api.getThreadInfo(threadID),
							new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000))
						]);
						adminIds = extractAdminIdsFromInfo(liveInfo);

						if (threadsData && typeof threadsData.set === "function" && adminIds.length > 0) {
							try {
								await threadsData.set(threadID, { adminIDs: adminIds });
							} catch (_) {}
						}
					} catch (err) {
						console.error("ADMIN BOXLIST API ERROR:", err?.message || err);
					}
				}

				// 2. Secours via threadsData si l'API n'a rien renvoyé
				if (adminIds.length === 0 && threadsData && typeof threadsData.get === "function") {
					try {
						const cachedThread = await threadsData.get(threadID);
						adminIds = extractAdminIdsFromInfo(cachedThread);
					} catch (_) {}
				}

				// 3. Secours via global.data.threadInfo si présent
				if (adminIds.length === 0 && global?.data?.threadInfo?.get) {
					try {
						const mapInfo = await global.data.threadInfo.get(threadID);
						adminIds = extractAdminIdsFromInfo(mapInfo);
					} catch (_) {}
				}

				if (adminIds.length === 0) {
					return message.reply(getLang("emptyBoxList"));
				}

				const formattedLines = await formatUserLines(adminIds);
				return message.reply(getLang("boxList", adminIds.length, formattedLines));
			}

			case "boxadd":
			case "-ba": {
				const uids = getTargetUids(event, args, 1);
				if (uids.length === 0) {
					return message.reply(getLang("missingIdAdd"));
				}
				if (typeof api?.changeAdminStatus !== "function") {
					return message.reply(getLang("boxFailed"));
				}

				const succeeded = [];
				for (const uid of uids) {
					try {
						await api.changeAdminStatus(event.threadID, uid, true);
						succeeded.push(uid);
					} catch (err) {
						console.error("ADMIN BOXADD ERROR:", uid, err?.message || err);
					}
				}

				if (succeeded.length === 0) {
					return message.reply(getLang("boxFailed"));
				}
				return message.reply(getLang("boxAdded", succeeded.length, await formatUserLines(succeeded)));
			}

			case "boxremove":
			case "-br": {
				const uids = getTargetUids(event, args, 1);
				if (uids.length === 0) {
					return message.reply(getLang("missingIdRemove"));
				}
				if (typeof api?.changeAdminStatus !== "function") {
					return message.reply(getLang("boxFailed"));
				}

				const succeeded = [];
				for (const uid of uids) {
					try {
						await api.changeAdminStatus(event.threadID, uid, false);
						succeeded.push(uid);
					} catch (err) {
						console.error("ADMIN BOXREMOVE ERROR:", uid, err?.message || err);
					}
				}

				if (succeeded.length === 0) {
					return message.reply(getLang("boxFailed"));
				}
				return message.reply(getLang("boxRemoved", succeeded.length, await formatUserLines(succeeded)));
			}

			default:
				return typeof message.SyntaxError === "function"
					? message.SyntaxError()
					: message.reply(getLang("missingIdAdd"));
		}
	}
};
				
