const fs = require("fs");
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

function getConfigPaths() {
	const paths = [
		global?.GoatBot?.dirConfig,
		global?.client?.dirConfig,
		path.join(process.cwd(), "config.json"),
		path.join(process.cwd(), "configCommands.json")
	].filter(Boolean);

	return [...new Set(paths)];
}

function getAllConfigs() {
	const configs = [
		global?.GoatBot?.config,
		global?.client?.config,
		global?.config
	].filter((c) => c && typeof c === "object");

	return [...new Set(configs)];
}

function setArrayInPlace(targetArray, values) {
	if (Array.isArray(targetArray)) {
		targetArray.length = 0;
		targetArray.push(...values);
		return targetArray;
	}
	return [...values];
}

function isBotAdmin(uid) {
	const target = normalizeId(uid);
	if (!target) return false;

	const configs = getAllConfigs();
	const roleKeys = ["adminBot", "owner", "owners", "superAdmin", "devUsers", "creator"];

	for (const cfg of configs) {
		for (const key of roleKeys) {
			if (Array.isArray(cfg[key]) && cfg[key].some((id) => normalizeId(id) === target)) {
				return true;
			}
		}
	}
	return false;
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
	if (event?.mentions && typeof event.mentions === "object" && event.mentions[uid]) {
		const mentionName = String(event.mentions[uid]).replace(/^@/, "").trim();
		if (mentionName) return mentionName;
	}

	if (usersData && typeof usersData.getName === "function") {
		try {
			const name = await usersData.getName(uid);
			if (typeof name === "string" && name.trim() && name.trim() !== uid) {
				return name.trim();
			}
		} catch (_) {}
	}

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

module.exports = {
	config: {
		name: "admin",
		version: "2.3",
		author: "国︱PEDRI ぐ條",
		countDown: 5,
		role: 0,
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
			notAllowed: "⛔ | Bạn không có quyền sử dụng lệnh này!",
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
			notAllowed: "⛔ | You do not have permission to use this command!",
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
			notAllowed: "⛔ | Tu n'as pas la permission d'utiliser cette commande !",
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

	onStart: async function ({ message, args, usersData, threadsData, event, api, getLang, role }) {
		const configs = getAllConfigs();
		const mainConfig = configs[0];

		if (!mainConfig) {
			return message.reply("⚠️ | Configuration du bot introuvable.");
		}

		// Fusionner les admins depuis toutes les références en mémoire et sur le disque
		const mergedAdmins = new Set();
		for (const cfg of configs) {
			if (Array.isArray(cfg.adminBot)) {
				cfg.adminBot.forEach((id) => {
					const norm = normalizeId(id);
					if (/^\d+$/.test(norm)) mergedAdmins.add(norm);
				});
			}
		}

		for (const cfgPath of getConfigPaths()) {
			try {
				if (fs.existsSync(cfgPath)) {
					const diskData = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
					if (Array.isArray(diskData.adminBot)) {
						diskData.adminBot.forEach((id) => {
							const norm = normalizeId(id);
							if (/^\d+$/.test(norm)) mergedAdmins.add(norm);
						});
					}
				}
			} catch (_) {}
		}

		let adminList = Array.from(mergedAdmins);

		const applyToConfigsInPlace = (list) => {
			for (const cfg of configs) {
				cfg.adminBot = setArrayInPlace(cfg.adminBot, list);
			}
		};

		const syncAndSaveAdmins = (updatedList) => {
			const cleanList = [...new Set(updatedList.map(normalizeId).filter((id) => /^\d+$/.test(id)))];
			adminList = cleanList;

			// 1. Mettre à jour toutes les références en mémoire sans casser les tableaux existants
			applyToConfigsInPlace(cleanList);

			// 2. Sauvegarder physiquement dans config.json et synchroniser require.cache
			for (const cfgPath of getConfigPaths()) {
				try {
					if (fs.existsSync(cfgPath)) {
						const diskData = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
						if (Array.isArray(diskData.adminBot) || cfgPath.endsWith("config.json")) {
							diskData.adminBot = [...cleanList];
							fs.writeFileSync(cfgPath, JSON.stringify(diskData, null, 2), "utf8");

							try {
								const resolved = require.resolve(cfgPath);
								if (require.cache[resolved]?.exports && typeof require.cache[resolved].exports === "object") {
									const cachedExports = require.cache[resolved].exports;
									cachedExports.adminBot = setArrayInPlace(cachedExports.adminBot, cleanList);
								}
							} catch (_) {}
						}
					}
				} catch (err) {
					console.error("ADMIN SAVE ERROR:", cfgPath, err?.message || err);
				}
			}
		};

		// Synchronisation initiale en place
		applyToConfigsInPlace(adminList);

		const senderID = normalizeId(event?.senderID);
		const callerIsAdmin = role >= 2 || isBotAdmin(senderID);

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

		switch (subCommand) {
			case "add":
			case "-a": {
				if (!callerIsAdmin) {
					return message.reply(getLang("notAllowed"));
				}

				const uids = getTargetUids(event, args, argOffset);
				if (uids.length === 0) {
					return message.reply(getLang("missingIdAdd"));
				}

				const alreadyAdminIds = [];
				const newAdminIds = [];

				for (const uid of uids) {
					if (adminList.includes(uid)) {
						alreadyAdminIds.push(uid);
					} else {
						newAdminIds.push(uid);
					}
				}

				if (newAdminIds.length > 0) {
					syncAndSaveAdmins([...adminList, ...newAdminIds]);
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
				if (!callerIsAdmin) {
					return message.reply(getLang("notAllowed"));
				}

				const uids = getTargetUids(event, args, argOffset);
				if (uids.length === 0) {
					return message.reply(getLang("missingIdRemove"));
				}

				const removedIds = [];
				const notAdminIds = [];

				for (const uid of uids) {
					if (adminList.includes(uid)) {
						removedIds.push(uid);
					} else {
						notAdminIds.push(uid);
					}
				}

				if (removedIds.length > 0) {
					syncAndSaveAdmins(adminList.filter((id) => !removedIds.includes(id)));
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
				if (!callerIsAdmin) {
					return message.reply(getLang("notAllowed"));
				}

				if (adminList.length === 0) {
					return message.reply(getLang("emptyList"));
				}
				return message.reply(getLang("listAdmin", adminList.length, await formatUserLines(adminList)));
			}

			case "boxlist":
			case "-bl": {
				if (!callerIsAdmin) {
					return message.reply(getLang("notAllowed"));
				}

				if (!threadID) {
					return message.reply(getLang("emptyBoxList"));
				}

				let adminIds = [];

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

				if (adminIds.length === 0 && threadsData && typeof threadsData.get === "function") {
					try {
						const cachedThread = await threadsData.get(threadID);
						adminIds = extractAdminIdsFromInfo(cachedThread);
					} catch (_) {}
				}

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
				if (!callerIsAdmin) {
					return message.reply(getLang("notAllowed"));
				}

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
				if (!callerIsAdmin) {
					return message.reply(getLang("notAllowed"));
				}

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
