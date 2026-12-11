const { writeFileSync, existsSync } = require("fs-extra");
const path = require("path");

function normalizeId(val) {
	if (val === null || val === undefined) return "";
	return String(val).replace(/[^\d]/g, "").trim();
}

function getTargetUids(event, args, startIndex = 1) {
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

	const list = Array.isArray(args) ? args.slice(startIndex) : [];
	for (const arg of list) {
		const id = normalizeId(arg);
		if (/^\d{5,}$/.test(id)) found.push(id);
	}

	return [...new Set(found)];
}

function saveConfigToDisk(cfg) {
	const paths = [
		global?.client?.dirConfig,
		global?.GoatBot?.dirConfig,
		path.join(process.cwd(), "config.json")
	].filter(Boolean);

	for (const p of paths) {
		try {
			if (existsSync(p)) {
				writeFileSync(p, JSON.stringify(cfg, null, 2));
				return true;
			}
		} catch (err) {
			console.error("NOPREFIX SAVE ERROR:", p, err?.message || err);
		}
	}
	return false;
}

module.exports = {
	config: {
		name: "noprefix",
		aliases: ["nopx", "npx"],
		version: "1.1",
		author: "pedri",
		countDown: 5,
		role: 2,
		description: {
			vi: "Thêm, xóa quyền dùng lệnh không cần prefix",
			en: "Add, remove permission to use commands without prefix",
			fr: "Ajouter ou retirer l'utilisation des commandes sans préfixe"
		},
		category: "owner",
		guide: {
			vi: '   {pn} [add | -a] <uid | @tag | reply>: Thêm quyền noprefix cho người dùng'
				+ '\n   {pn} [remove | -r] <uid | @tag | reply>: Xóa quyền noprefix của người dùng'
				+ '\n   {pn} [list | -l]: Liệt kê danh sách noprefix'
				+ '\n   {pn} [check | -c] <uid | @tag | reply>: Kiểm tra người dùng có quyền noprefix không'
				+ '\n   {pn} on: Bật tính năng noprefix'
				+ '\n   {pn} off: Tắt tính năng noprefix',
			en: '   {pn} [add | -a] <uid | @tag | reply>: Add noprefix permission for user'
				+ '\n   {pn} [remove | -r] <uid | @tag | reply>: Remove noprefix permission of user'
				+ '\n   {pn} [list | -l]: List all noprefix users'
				+ '\n   {pn} [check | -c] <uid | @tag | reply>: Check if a user has noprefix permission'
				+ '\n   {pn} on: Turn ON the noprefix feature'
				+ '\n   {pn} off: Turn OFF the noprefix feature',
			fr: '   {pn} [add | -a] <uid | @tag | répondre> : Ajouter la permission sans préfixe'
				+ '\n   {pn} [remove | -r] <uid | @tag | répondre> : Retirer la permission sans préfixe'
				+ '\n   {pn} [list | -l] : Lister les utilisateurs sans préfixe'
				+ '\n   {pn} [check | -c] <uid | @tag | répondre> : Vérifier la permission sans préfixe'
				+ '\n   {pn} on : Activer le mode sans préfixe'
				+ '\n   {pn} off : Désactiver le mode sans préfixe'
		}
	},

	langs: {
		vi: {
			added: "✓ | Đã thêm quyền noprefix cho %1 người dùng:\n%2",
			alreadyNoPrefix: "\n⚠ | %1 người dùng đã có quyền noprefix từ trước rồi:\n%2",
			missingIdAdd: "⚠ | Vui lòng nhập ID hoặc tag người dùng muốn thêm quyền noprefix",
			removed: "✓ | Đã xóa quyền noprefix của %1 người dùng:\n%2",
			notNoPrefix: "⚠ | %1 người dùng không có quyền noprefix:\n%2",
			missingIdRemove: "⚠ | Vui lòng nhập ID hoặc tag người dùng muốn xóa quyền noprefix",
			listNoPrefix: "★ | Danh sách noprefix users:\n%1",
			listEmpty: "★ | Hiện chưa có ai có quyền noprefix",
			checkInfo: "✓ | %1 (%2) %3 quyền sử dụng lệnh không cần prefix",
			checkYes: "có",
			checkNo: "không có",
			turnedOn: "✓ | Đã BẬT tính năng noprefix, các admin bot và người dùng trong danh sách có thể dùng lệnh không cần prefix",
			turnedOff: "✓ | Đã TẮT tính năng noprefix, tất cả mọi người đều phải dùng prefix để gọi lệnh",
			alreadyOn: "⚠ | Tính năng noprefix đã được bật từ trước rồi",
			alreadyOff: "⚠ | Tính năng noprefix đã được tắt từ trước rồi"
		},
		en: {
			added: "✓ | Added noprefix permission for %1 users:\n%2",
			alreadyNoPrefix: "\n⚠ | %1 users already have noprefix permission:\n%2",
			missingIdAdd: "⚠ | Please enter ID or tag user to add noprefix permission",
			removed: "✓ | Removed noprefix permission of %1 users:\n%2",
			notNoPrefix: "⚠ | %1 users don't have noprefix permission:\n%2",
			missingIdRemove: "⚠ | Please enter ID or tag user to remove noprefix permission",
			listNoPrefix: "★ | List of noprefix users:\n%1",
			listEmpty: "★ | No one has noprefix permission yet",
			checkInfo: "✓ | %1 (%2) %3 permission to use commands without prefix",
			checkYes: "has",
			checkNo: "does not have",
			turnedOn: "✓ | Noprefix feature is now ON, bot admins and listed users can use commands without prefix",
			turnedOff: "✓ | Noprefix feature is now OFF, everyone must use the prefix to call commands",
			alreadyOn: "⚠ | Noprefix feature is already ON",
			alreadyOff: "⚠ | Noprefix feature is already OFF"
		},
		fr: {
			added: "✓ | Permission sans préfixe ajoutée à %1 utilisateur(s) :\n%2",
			alreadyNoPrefix: "\n⚠ | %1 utilisateur(s) ont déjà la permission sans préfixe :\n%2",
			missingIdAdd: "⚠ | Indique un UID, un @tag ou réponds au message de la personne à ajouter.",
			removed: "✓ | Permission sans préfixe retirée à %1 utilisateur(s) :\n%2",
			notNoPrefix: "⚠ | %1 utilisateur(s) n'avaient pas la permission sans préfixe :\n%2",
			missingIdRemove: "⚠ | Indique un UID, un @tag ou réponds au message de la personne à retirer.",
			listNoPrefix: "★ | Liste des utilisateurs sans préfixe :\n%1",
			listEmpty: "★ | Aucun utilisateur n'a la permission sans préfixe pour le moment.",
			checkInfo: "✓ | %1 (%2) %3 la permission d'utiliser les commandes sans préfixe",
			checkYes: "a",
			checkNo: "n'a pas",
			turnedOn: "✓ | Mode sans préfixe ACTIVÉ : les utilisateurs autorisés peuvent utiliser les commandes sans préfixe.",
			turnedOff: "✓ | Mode sans préfixe DÉSACTIVÉ : tout le monde doit utiliser le préfixe.",
			alreadyOn: "⚠ | Le mode sans préfixe est déjà ACTIVÉ.",
			alreadyOff: "⚠ | Le mode sans préfixe est déjà DÉSACTIVÉ."
		}
	},

	onStart: async function ({ message, args, usersData, event, getLang }) {
		const botConfig = global?.GoatBot?.config || global?.config;
		if (!botConfig) {
			return message.reply("⚠ | Configuration introuvable.");
		}

		if (!Array.isArray(botConfig.noPrefixUser)) {
			botConfig.noPrefixUser = [];
		}
		botConfig.noPrefixUser = [...new Set(botConfig.noPrefixUser.map(normalizeId).filter(Boolean))];

		if (typeof botConfig.noPrefix !== "boolean") {
			botConfig.noPrefix = true;
		}

		const syncConfig = () => {
			botConfig.noPrefixUser = [...new Set(botConfig.noPrefixUser.map(normalizeId).filter(Boolean))];
			if (global?.GoatBot?.config) {
				global.GoatBot.config.noPrefixUser = botConfig.noPrefixUser;
				global.GoatBot.config.noPrefix = botConfig.noPrefix;
			}
			if (global?.config) {
				global.config.noPrefixUser = botConfig.noPrefixUser;
				global.config.noPrefix = botConfig.noPrefix;
			}
			saveConfigToDisk(botConfig);
		};

		const subCommand = String(args?.[0] || "").trim().toLowerCase();

		switch (subCommand) {
			case "add":
			case "-a": {
				const uids = getTargetUids(event, args, 1);
				if (uids.length === 0) {
					return message.reply(getLang("missingIdAdd"));
				}

				const notNoPrefixIds = [];
				const noPrefixIds = [];

				for (const uid of uids) {
					if (botConfig.noPrefixUser.includes(uid)) {
						noPrefixIds.push(uid);
					} else {
						notNoPrefixIds.push(uid);
					}
				}

				if (notNoPrefixIds.length > 0) {
					botConfig.noPrefixUser.push(...notNoPrefixIds);
					botConfig.noPrefix = true;
					syncConfig();
				}

				const getNames = await Promise.all(
					notNoPrefixIds.map(async (uid) => {
						let name = uid;
						if (usersData && typeof usersData.getName === "function") {
							try {
								name = (await usersData.getName(uid)) || uid;
							} catch (_) {}
						}
						return { uid, name };
					})
				);

				return message.reply(
					(notNoPrefixIds.length > 0
						? getLang("added", notNoPrefixIds.length, getNames.map(({ uid, name }) => `• ${name} (${uid})`).join("\n"))
						: "")
					+ (noPrefixIds.length > 0
						? getLang("alreadyNoPrefix", noPrefixIds.length, noPrefixIds.map((uid) => `• ${uid}`).join("\n"))
						: "")
				);
			}

			case "remove":
			case "-r": {
				const uids = getTargetUids(event, args, 1);
				if (uids.length === 0) {
					return message.reply(getLang("missingIdRemove"));
				}

				const notNoPrefixIds = [];
				const noPrefixIds = [];

				for (const uid of uids) {
					if (botConfig.noPrefixUser.includes(uid)) {
						noPrefixIds.push(uid);
					} else {
						notNoPrefixIds.push(uid);
					}
				}

				if (noPrefixIds.length > 0) {
					botConfig.noPrefixUser = botConfig.noPrefixUser.filter((id) => !noPrefixIds.includes(id));
					syncConfig();
				}

				const getNames = await Promise.all(
					noPrefixIds.map(async (uid) => {
						let name = uid;
						if (usersData && typeof usersData.getName === "function") {
							try {
								name = (await usersData.getName(uid)) || uid;
							} catch (_) {}
						}
						return { uid, name };
					})
				);

				return message.reply(
					(noPrefixIds.length > 0
						? getLang("removed", noPrefixIds.length, getNames.map(({ uid, name }) => `• ${name} (${uid})`).join("\n"))
						: "")
					+ (notNoPrefixIds.length > 0
						? getLang("notNoPrefix", notNoPrefixIds.length, notNoPrefixIds.map((uid) => `• ${uid}`).join("\n"))
						: "")
				);
			}

			case "list":
			case "-l": {
				if (botConfig.noPrefixUser.length === 0) {
					return message.reply(getLang("listEmpty"));
				}

				const getNames = await Promise.all(
					botConfig.noPrefixUser.map(async (uid) => {
						let name = uid;
						if (usersData && typeof usersData.getName === "function") {
							try {
								name = (await usersData.getName(uid)) || uid;
							} catch (_) {}
						}
						return { uid, name };
					})
				);

				return message.reply(
					getLang("listNoPrefix", getNames.map(({ uid, name }) => `• ${name} (${uid})`).join("\n"))
				);
			}

			case "check":
			case "-c": {
				const targets = getTargetUids(event, args, 1);
				const uid = targets[0] || normalizeId(event?.senderID);
				let name = uid;
				if (usersData && typeof usersData.getName === "function") {
					try {
						name = (await usersData.getName(uid)) || uid;
					} catch (_) {}
				}
				const hasNoPrefix = botConfig.noPrefixUser.includes(uid);
				return message.reply(
					getLang("checkInfo", name, uid, hasNoPrefix ? getLang("checkYes") : getLang("checkNo"))
				);
			}

			case "on": {
				if (botConfig.noPrefix !== true) {
					botConfig.noPrefix = true;
					syncConfig();
					return message.reply(getLang("turnedOn"));
				}
				return message.reply(getLang("alreadyOn"));
			}

			case "off": {
				if (botConfig.noPrefix !== false) {
					botConfig.noPrefix = false;
					syncConfig();
					return message.reply(getLang("turnedOff"));
				}
				return message.reply(getLang("alreadyOff"));
			}

			default:
				return typeof message.SyntaxError === "function"
					? message.SyntaxError()
					: message.reply(getLang("missingIdAdd"));
		}
	}
};
				
