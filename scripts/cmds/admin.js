const { writeFileSync } = require("fs-extra");

function normalizeId(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function getTargetUids(event, args) {
	const mentions = event?.mentions && typeof event.mentions === "object"
		? Object.keys(event.mentions)
		: [];

	if (mentions.length > 0) {
		return mentions.map(normalizeId).filter(Boolean);
	}

	if (event?.messageReply?.senderID) {
		const replyUid = normalizeId(event.messageReply.senderID);
		if (replyUid) return [replyUid];
	}

	return (Array.isArray(args) ? args.slice(1) : [])
		.map(normalizeId)
		.filter((arg) => /^\d+$/.test(arg));
}

module.exports = {
	config: {
		name: "admin",
		version: "1.8",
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
			vi: "   {pn} [add | -a] <uid | @tag | reply>: Thêm admin bot\n   {pn} [remove | -r] <uid | @tag | reply>: Xóa admin bot\n   {pn} [list | -l]: Danh sách admin bot\n   {pn} [boxadd | -ba] <uid | @tag | reply>: Thêm quản trị viên nhóm\n   {pn} [boxremove | -br] <uid | @tag | reply>: Gỡ quản trị viên nhóm",
			en: "   {pn} [add | -a] <uid | @tag | reply>: Add bot admin\n   {pn} [remove | -r] <uid | @tag | reply>: Remove bot admin\n   {pn} [list | -l]: List bot admins\n   {pn} [boxadd | -ba] <uid | @tag | reply>: Promote user to group admin\n   {pn} [boxremove | -br] <uid | @tag | reply>: Demote group admin",
			fr: "   {pn} [add | -a] <uid | @tag | répondre> : Ajouter un admin du bot\n   {pn} [remove | -r] <uid | @tag | répondre> : Retirer un admin du bot\n   {pn} [list | -l] : Lister les admins du bot\n   {pn} [boxadd | -ba] <uid | @tag | répondre> : Nommer admin du groupe\n   {pn} [boxremove | -br] <uid | @tag | répondre> : Retirer admin du groupe"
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
			boxAdded: "🛡️ | %1 membre(s) nommé(s) administrateur(s) du groupe :\n%2",
			boxRemoved: "🛡️ | Droits d'administrateur du groupe retirés à %1 membre(s) :\n%2",
			boxFailed: "⚠️ | Impossible de modifier les admins du groupe (vérifie que le bot est bien admin du groupe)."
		}
	},

	onStart: async function ({ message, args, usersData, event, api, getLang }) {
		const config = global?.GoatBot?.config;
		if (!config) {
			return message.reply("⚠️ | Configuration du bot introuvable.");
		}
		if (!Array.isArray(config.adminBot)) {
			config.adminBot = [];
		}

		config.adminBot = [...new Set(config.adminBot.map(normalizeId).filter(Boolean))];
		const subCommand = normalizeId(args?.[0]).toLowerCase();

		const formatUserLines = async (uidList) => {
			const items = await Promise.all(
				uidList.map(async (uid) => {
					const name = (usersData && typeof usersData.getName === "function")
						? await usersData.getName(uid)
						: uid;
					return `• ${name || uid} (${uid})`;
				})
			);
			return items.join("\n");
		};

		switch (subCommand) {
			case "add":
			case "-a": {
				const uids = [...new Set(getTargetUids(event, args))];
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
					if (global?.client?.dirConfig) {
						writeFileSync(global.client.dirConfig, JSON.stringify(config, null, 2));
					}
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
				const uids = [...new Set(getTargetUids(event, args))];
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
					if (global?.client?.dirConfig) {
						writeFileSync(global.client.dirConfig, JSON.stringify(config, null, 2));
					}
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

			case "boxadd":
			case "-ba": {
				const uids = [...new Set(getTargetUids(event, args))];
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
				const uids = [...new Set(getTargetUids(event, args))];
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
				
