const fs = require("fs-extra");
const path = require("path");

function getSafeTime(format = "DD/MM/YYYY HH:mm:ss") {
	try {
		if (typeof global?.utils?.getTime === "function") {
			return global.utils.getTime(format);
		}
	} catch (_) {}
	return new Date().toLocaleString("fr-FR");
}

function normalizeId(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

module.exports = {
	config: {
		name: "wlg",
		aliases: [],
		version: "2.4.79",
		author: "ST | Sheikh Tamim",
		countDown: 5,
		role: 1,
		description: {
			vi: "Quản lý hệ thống chào mừng, tạm biệt & thông báo nhóm",
			en: "Manage welcome, leave & group notification system",
			fr: "Gérer le système de bienvenue, d'au revoir et de notifications de groupe"
		},
		category: "Events configure",
		guide: {
			en: "   {pn} status: View status of current group"
				+ "\n   {pn} on: Turn on all (welcome + leave + gcnoti) for this group"
				+ "\n   {pn} off: Turn off all (welcome + leave + gcnoti) for this group"
				+ "\n   {pn} all <on|off>: Turn on/off all features for ALL groups"
				+ "\n   {pn} welcome <on|off>: Toggle welcome only"
				+ "\n   {pn} leave <on|off>: Toggle leave only"
				+ "\n   {pn} gcnoti <on|off>: Toggle group notification only"
				+ "\n   {pn} list: View all configured groups"
				+ "\n   {pn} add [tid]: Add group to list (use TID or current group)"
				+ "\n   {pn} remove [tid]: Remove group from list"
				+ "\n   {pn} r <number>: Remove group by serial number from list",
			fr: "   {pn} status : Voir le statut du groupe actuel"
				+ "\n   {pn} on : Activer tout (bienvenue + départ + notifications) pour ce groupe"
				+ "\n   {pn} off : Désactiver tout (bienvenue + départ + notifications) pour ce groupe"
				+ "\n   {pn} all <on|off> : Activer/désactiver toutes les fonctions pour TOUS les groupes"
				+ "\n   {pn} welcome <on|off> : Activer/désactiver uniquement le message de bienvenue"
				+ "\n   {pn} leave <on|off> : Activer/désactiver uniquement le message d'au revoir"
				+ "\n   {pn} gcnoti <on|off> : Activer/désactiver uniquement les notifications du groupe"
				+ "\n   {pn} list : Voir la liste de tous les groupes configurés"
				+ "\n   {pn} add [tid] : Ajouter un groupe à la liste (via TID ou le groupe actuel)"
				+ "\n   {pn} remove [tid] : Retirer un groupe de la liste"
				+ "\n   {pn} r <numéro> : Retirer un groupe de la liste par son numéro de série"
		}
	},

	langs: {
		vi: {
			status: "📊 TRẠNG THÁI NHÓM\n\n🔔 Welcome: %1\n👋 Leave: %2\n📢 GcNoti: %3\n🆔 ThreadID: %4\n📝 Nhóm: %5",
			enabledText: "✅ BẬT",
			disabledText: "❌ TẮT",
			turnedOn: "✅ Đã bật tất cả (welcome + leave + gcnoti) cho %1 (TID: %2)",
			turnedOff: "❌ Đã tắt tất cả (welcome + leave + gcnoti) cho %1 (TID: %2)",
			welcomeOn: "✅ Đã bật welcome cho %1 (TID: %2)",
			welcomeOff: "❌ Đã tắt welcome cho %1 (TID: %2)",
			leaveOn: "✅ Đã bật leave cho %1 (TID: %2)",
			leaveOff: "❌ Đã tắt leave cho %1 (TID: %2)",
			gcnotiOn: "✅ Đã bật group notification cho %1 (TID: %2)",
			gcnotiOff: "❌ Đã tắt group notification cho %1 (TID: %2)",
			addedCurrent: "✅ Đã thêm nhóm hiện tại vào danh sách.\nThread ID: %1\nTên nhóm: %2",
			addedSpecific: "✅ Đã thêm nhóm vào danh sách.\nThread ID: %1\nTên nhóm: %2",
			removed: "✅ Đã xóa nhóm khỏi danh sách.\nThread ID: %1",
			removedBySerial: "✅ Đã xóa nhóm khỏi danh sách.\nThread ID: %1\nTên nhóm: %2",
			alreadyExists: "⚠️ Nhóm này đã có trong danh sách rồi.",
			notInList: "⚠️ Nhóm này không có trong danh sách.",
			invalidSerial: "❌ Số thứ tự không hợp lệ. Vui lòng dùng số từ danh sách.",
			emptyList: "📋 Danh sách nhóm trống.\n\nDùng '{pn} add' để thêm nhóm.",
			listHeader: "📋 DANH SÁCH NHÓM CÓ CẤU HÌNH\n━━━━━━━━━━━━━━━━━━━━━\n\n",
			listItem: "%1. %2\n   TID: %3\n   W: %4 | L: %5 | G: %6\n",
			listFooter: "\n━━━━━━━━━━━━━━━━━━━━━\n💡 Dùng '{pn} r <số>' để xóa theo số thứ tự",
			noThreadName: "Nhóm không xác định",
			invalidThreadId: "❌ Thread ID không hợp lệ.",
			cannotGetThreadInfo: "⚠️ Không thể lấy thông tin nhóm: %1",
			syntaxError: "❌ Lệnh không hợp lệ",
			restartRequired: "\n⚠️ Vui lòng khởi động lại bot để áp dụng thay đổi gcnoti.",
			allGroupsOn: "✅ Đã bật tất cả tính năng cho %1 nhóm",
			allGroupsOff: "❌ Đã tắt tất cả tính năng cho %1 nhóm"
		},
		en: {
			status: "📊 GROUP STATUS\n\n🔔 Welcome: %1\n👋 Leave: %2\n📢 GcNoti: %3\n🆔 ThreadID: %4\n📝 Group: %5",
			enabledText: "✅ ON",
			disabledText: "❌ OFF",
			turnedOn: "✅ Turned on all (welcome + leave + gcnoti) for %1 (TID: %2)",
			turnedOff: "❌ Turned off all (welcome + leave + gcnoti) for %1 (TID: %2)",
			welcomeOn: "✅ Turned on welcome for %1 (TID: %2)",
			welcomeOff: "❌ Turned off welcome for %1 (TID: %2)",
			leaveOn: "✅ Turned on leave for %1 (TID: %2)",
			leaveOff: "❌ Turned off leave for %1 (TID: %2)",
			gcnotiOn: "✅ Turned on group notification for %1 (TID: %2)",
			gcnotiOff: "❌ Turned off group notification for %1 (TID: %2)",
			addedCurrent: "✅ Added current group to list.\nThread ID: %1\nThread Name: %2",
			addedSpecific: "✅ Added group to list.\nThread ID: %1\nThread Name: %2",
			removed: "✅ Removed group from list.\nThread ID: %1",
			removedBySerial: "✅ Removed group from list.\nThread ID: %1\nThread Name: %2",
			alreadyExists: "⚠️ This group is already in the list.",
			notInList: "⚠️ This group is not in the list.",
			invalidSerial: "❌ Invalid serial number. Please use a number from the list.",
			emptyList: "📋 Group list is empty.\n\nUse '{pn} add' to add groups.",
			listHeader: "📋 CONFIGURED GROUPS LIST\n━━━━━━━━━━━━━━━━━━━━━\n\n",
			listItem: "%1. %2\n   TID: %3\n   W: %4 | L: %5 | G: %6\n",
			listFooter: "\n━━━━━━━━━━━━━━━━━━━━━\n💡 Use '{pn} r <number>' to remove by serial",
			noThreadName: "Unknown Group",
			invalidThreadId: "❌ Invalid thread ID.",
			cannotGetThreadInfo: "⚠️ Cannot get thread info: %1",
			syntaxError: "❌ Invalid command",
			restartRequired: "\n⚠️ Please restart bot to apply gcnoti changes.",
			allGroupsOn: "✅ Turned on all features for %1 groups",
			allGroupsOff: "❌ Turned off all features for %1 groups"
		},
		fr: {
			status: "📊 STATUT DU GROUPE\n\n🔔 Bienvenue : %1\n👋 Départ : %2\n📢 Notifications (GcNoti) : %3\n🆔 ThreadID : %4\n📝 Groupe : %5",
			enabledText: "✅ ACTIVÉ",
			disabledText: "❌ DÉSACTIVÉ",
			turnedOn: "✅ Tout a été activé (bienvenue + départ + notifications) pour %1 (TID : %2)",
			turnedOff: "❌ Tout a été désactivé (bienvenue + départ + notifications) pour %1 (TID : %2)",
			welcomeOn: "✅ Message de bienvenue activé pour %1 (TID : %2)",
			welcomeOff: "❌ Message de bienvenue désactivé pour %1 (TID : %2)",
			leaveOn: "✅ Message d'au revoir activé pour %1 (TID : %2)",
			leaveOff: "❌ Message d'au revoir désactivé pour %1 (TID : %2)",
			gcnotiOn: "✅ Notifications du groupe activées pour %1 (TID : %2)",
			gcnotiOff: "❌ Notifications du groupe désactivées pour %1 (TID : %2)",
			addedCurrent: "✅ Le groupe actuel a été ajouté à la liste.\nID du groupe : %1\nNom du groupe : %2",
			addedSpecific: "✅ Le groupe a été ajouté à la liste.\nID du groupe : %1\nNom du groupe : %2",
			removed: "✅ Le groupe a été retiré de la liste.\nID du groupe : %1",
			removedBySerial: "✅ Le groupe a été retiré de la liste.\nID du groupe : %1\nNom du groupe : %2",
			alreadyExists: "⚠️ Ce groupe est déjà dans la liste.",
			notInList: "⚠️ Ce groupe n'est pas dans la liste.",
			invalidSerial: "❌ Numéro de série invalide. Veuillez utiliser un numéro de la liste.",
			emptyList: "📋 La liste des groupes est vide.\n\nUtilisez '{pn} add' pour ajouter des groupes.",
			listHeader: "📋 LISTE DES GROUPES CONFIGURÉS\n━━━━━━━━━━━━━━━━━━━━━\n\n",
			listItem: "%1. %2\n   TID : %3\n   B : %4 | D : %5 | N : %6\n",
			listFooter: "\n━━━━━━━━━━━━━━━━━━━━━\n💡 Utilisez '{pn} r <numéro>' pour supprimer par numéro",
			noThreadName: "Groupe inconnu",
			invalidThreadId: "❌ ID de groupe invalide.",
			cannotGetThreadInfo: "⚠️ Impossible de récupérer les infos du groupe : %1",
			syntaxError: "❌ Commande invalide",
			restartRequired: "\n⚠️ Veuillez redémarrer le bot pour appliquer les changements de notifications.",
			allGroupsOn: "✅ Toutes les fonctionnalités ont été activées pour %1 groupes",
			allGroupsOff: "❌ Toutes les fonctionnalités ont été désactivées pour %1 groupes"
		}
	},

	onStart: async function ({ args, threadsData, message, event, getLang }) {
		const threadID = normalizeId(event?.threadID);
		if (!threadID) {
			return await message.reply("❌ Thread ID introuvable.");
		}

		const action = String(args?.[0] || "list").toLowerCase();
		const replySafe = async (txt) => {
			try {
				return await message.reply(String(txt));
			} catch (sendErr) {
				console.error(`[wlg ${getSafeTime()}] reply error:`, sendErr?.message || sendErr);
			}
		};

		try {
			switch (action) {
				case "status": {
					const threadData = (await threadsData.get(threadID)) || {};
					const settings = threadData.settings || {};
					const welcome = settings.sendWelcomeMessage !== false ? getLang("enabledText") : getLang("disabledText");
					const leave = settings.sendLeaveMessage !== false ? getLang("enabledText") : getLang("disabledText");
					const gcnoti = settings.sendGcNoti !== false ? getLang("enabledText") : getLang("disabledText");

					return await replySafe(
						getLang("status", welcome, leave, gcnoti, threadID, threadData.threadName || getLang("noThreadName"))
					);
				}

				case "all": {
					const sub = String(args?.[1] || "").toLowerCase();
					if (!["on", "off"].includes(sub)) {
						return typeof message.SyntaxError === "function"
							? await message.SyntaxError()
							: await replySafe(getLang("syntaxError"));
					}

					const isOn = sub === "on";
					const allThreadsData = Array.isArray(global.db?.allThreadData) ? global.db.allThreadData : [];
					let count = 0;

					for (const thread of allThreadsData) {
						const tid = normalizeId(thread?.threadID);
						if (!tid) continue;
						try {
							const nextSettings = {
								...(thread.settings || {}),
								sendWelcomeMessage: isOn,
								sendLeaveMessage: isOn,
								sendGcNoti: isOn
							};
							thread.settings = nextSettings;
							await threadsData.set(tid, { settings: nextSettings });
							count++;
						} catch (_) {}
					}

					return await replySafe(isOn ? getLang("allGroupsOn", count) : getLang("allGroupsOff", count));
				}

				case "on": {
					const threadData = (await threadsData.get(threadID)) || {};
					const nextSettings = {
						...(threadData.settings || {}),
						sendWelcomeMessage: true,
						sendLeaveMessage: true,
						sendGcNoti: true
					};
					await threadsData.set(threadID, { settings: nextSettings });

					return await replySafe(getLang("turnedOn", threadData.threadName || getLang("noThreadName"), threadID));
				}

				case "off": {
					const threadData = (await threadsData.get(threadID)) || {};
					const nextSettings = {
						...(threadData.settings || {}),
						sendWelcomeMessage: false,
						sendLeaveMessage: false,
						sendGcNoti: false
					};
					await threadsData.set(threadID, { settings: nextSettings });

					return await replySafe(getLang("turnedOff", threadData.threadName || getLang("noThreadName"), threadID));
				}

				case "welcome": {
					const sub = String(args?.[1] || "").toLowerCase();
					if (!["on", "off"].includes(sub)) {
						return typeof message.SyntaxError === "function"
							? await message.SyntaxError()
							: await replySafe(getLang("syntaxError"));
					}

					const isOn = sub === "on";
					const threadData = (await threadsData.get(threadID)) || {};
					const nextSettings = {
						...(threadData.settings || {}),
						sendWelcomeMessage: isOn
					};
					await threadsData.set(threadID, { settings: nextSettings });

					return await replySafe(
						isOn
							? getLang("welcomeOn", threadData.threadName || getLang("noThreadName"), threadID)
							: getLang("welcomeOff", threadData.threadName || getLang("noThreadName"), threadID)
					);
				}

				case "leave": {
					const sub = String(args?.[1] || "").toLowerCase();
					if (!["on", "off"].includes(sub)) {
						return typeof message.SyntaxError === "function"
							? await message.SyntaxError()
							: await replySafe(getLang("syntaxError"));
					}

					const isOn = sub === "on";
					const threadData = (await threadsData.get(threadID)) || {};
					const nextSettings = {
						...(threadData.settings || {}),
						sendLeaveMessage: isOn
					};
					await threadsData.set(threadID, { settings: nextSettings });

					return await replySafe(
						isOn
							? getLang("leaveOn", threadData.threadName || getLang("noThreadName"), threadID)
							: getLang("leaveOff", threadData.threadName || getLang("noThreadName"), threadID)
					);
				}

				case "gcnoti":
				case "noti": {
					const sub = String(args?.[1] || "").toLowerCase();
					if (!["on", "off"].includes(sub)) {
						return typeof message.SyntaxError === "function"
							? await message.SyntaxError()
							: await replySafe(getLang("syntaxError"));
					}

					const isOn = sub === "on";
					const threadData = (await threadsData.get(threadID)) || {};
					const nextSettings = {
						...(threadData.settings || {}),
						sendGcNoti: isOn
					};
					await threadsData.set(threadID, { settings: nextSettings });

					return await replySafe(
						isOn
							? getLang("gcnotiOn", threadData.threadName || getLang("noThreadName"), threadID)
							: getLang("gcnotiOff", threadData.threadName || getLang("noThreadName"), threadID)
					);
				}

				case "add": {
					const threadIdToAdd = normalizeId(args?.[1]) || threadID;
					if (!/^\d+$/.test(threadIdToAdd)) {
						return await replySafe(getLang("invalidThreadId"));
					}

					const threadData = (await threadsData.get(threadIdToAdd)) || {};
					const settings = threadData.settings || {};
					const hasWelcomeLeave = settings.sendWelcomeMessage !== undefined || settings.sendLeaveMessage !== undefined;
					const hasGcnoti = settings.sendGcNoti !== undefined;

					if (hasWelcomeLeave && hasGcnoti) {
						return await replySafe(getLang("alreadyExists"));
					}

					const nextSettings = {
						...settings,
						sendWelcomeMessage: true,
						sendLeaveMessage: true,
						sendGcNoti: true
					};
					await threadsData.set(threadIdToAdd, { settings: nextSettings });

					const threadName = threadData.threadName || getLang("noThreadName");
					return await replySafe(
						args?.[1]
							? getLang("addedSpecific", threadIdToAdd, threadName)
							: getLang("addedCurrent", threadIdToAdd, threadName)
					);
				}

				case "remove": {
					const threadIdToRemove = normalizeId(args?.[1]) || threadID;
					if (!/^\d+$/.test(threadIdToRemove)) {
						return await replySafe(getLang("invalidThreadId"));
					}

					const threadData = (await threadsData.get(threadIdToRemove)) || {};
					const settings = { ...(threadData.settings || {}) };
					const hasWelcomeLeave = settings.sendWelcomeMessage !== undefined || settings.sendLeaveMessage !== undefined;
					const hasGcnoti = settings.sendGcNoti !== undefined;

					if (!hasWelcomeLeave && !hasGcnoti) {
						return await replySafe(getLang("notInList"));
					}

					delete settings.sendWelcomeMessage;
					delete settings.sendLeaveMessage;
					delete settings.sendGcNoti;
					await threadsData.set(threadIdToRemove, { settings });

					return await replySafe(getLang("removed", threadIdToRemove));
				}

				case "r": {
					const serial = parseInt(args?.[1], 10);
					const allThreadsData = Array.isArray(global.db?.allThreadData) ? global.db.allThreadData : [];
					const configuredThreads = allThreadsData.filter((t) => {
						const s = t?.settings || {};
						return s.sendWelcomeMessage !== undefined || s.sendLeaveMessage !== undefined || s.sendGcNoti !== undefined;
					});

					if (isNaN(serial) || serial < 1 || serial > configuredThreads.length) {
						return await replySafe(getLang("invalidSerial"));
					}

					const threadToRemove = configuredThreads[serial - 1];
					const threadIdToRemove = normalizeId(threadToRemove.threadID);
					const threadName = threadToRemove.threadName || getLang("noThreadName");
					const settings = { ...(threadToRemove.settings || {}) };

					delete settings.sendWelcomeMessage;
					delete settings.sendLeaveMessage;
					delete settings.sendGcNoti;
					await threadsData.set(threadIdToRemove, { settings });

					return await replySafe(getLang("removedBySerial", threadIdToRemove, threadName));
				}

				case "list":
				default: {
					const allThreadsData = Array.isArray(global.db?.allThreadData) ? global.db.allThreadData : [];
					const configuredThreads = allThreadsData.filter((t) => {
						const s = t?.settings || {};
						return s.sendWelcomeMessage !== undefined || s.sendLeaveMessage !== undefined || s.sendGcNoti !== undefined;
					});

					if (configuredThreads.length === 0) {
						return await replySafe(getLang("emptyList"));
					}

					let msg = getLang("listHeader");
					for (let i = 0; i < configuredThreads.length; i++) {
						const thread = configuredThreads[i];
						const threadName = thread.threadName || getLang("noThreadName");
						const s = thread.settings || {};
						const welcome = s.sendWelcomeMessage !== false ? "✅" : "❌";
						const leave = s.sendLeaveMessage !== false ? "✅" : "❌";
						const gcnoti = s.sendGcNoti !== false ? "✅" : "❌";

						msg += getLang("listItem", i + 1, threadName, thread.threadID, welcome, leave, gcnoti);
					}
					msg += getLang("listFooter");

					return await replySafe(msg);
				}
			}
		} catch (err) {
			console.error("wlg error:", err);
			return await replySafe(getLang("syntaxError"));
		}
	},

	ST: async function (ctx) {
		return this.onStart(ctx);
	}
};
			
