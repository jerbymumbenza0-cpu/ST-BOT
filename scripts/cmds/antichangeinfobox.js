const { getStreamFromURL, uploadImgbb } = global.utils;

function normalizeId(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function getEffectiveRole(params, threadData, senderID) {
	if (typeof params.userRole === "number") return params.userRole;
	if (typeof params.role === "number") return params.role;

	const idStr = normalizeId(senderID);
	if (!idStr) return 0;

	const visibleAdminBot = (global.GoatBot?.originalAdminBot || global.GoatBot?.config?.adminBot || []).map(normalizeId);
	const ownerUIDs = (global.GoatBot?.ownerUIDs || []).map(normalizeId);
	if (visibleAdminBot.includes(idStr) || ownerUIDs.includes(idStr)) return 2;

	const adminBox = (threadData?.adminIDs || []).map(normalizeId);
	return adminBox.includes(idStr) ? 1 : 0;
}

function isProtectedActor(actorRole, botID, authorID) {
	const author = normalizeId(authorID);
	const bot = normalizeId(botID);
	if (!author) return false;
	if (bot && author === bot) return true;
	return actorRole >= 1;
}

module.exports = {
	config: {
		name: "antichangeinfobox",
		aliases: ["antichange", "lockbox"],
		version: "2.0",
		author: "NTKhang",
		countDown: 5,
		role: 1,
		description: {
			vi: "Bật tắt chức năng chống thành viên đổi thông tin box chat của bạn",
			en: "Turn on/off anti change info box",
			fr: "Activer/désactiver la protection contre la modification des infos du groupe"
		},
		category: "box chat",
		guide: {
			vi: "   {pn} avt [on | off]: chống đổi avatar box chat"
				+ "\n   {pn} name [on | off]: chống đổi tên box chat"
				+ "\n   {pn} nickname [on | off]: chống đổi nickname trong box chat"
				+ "\n   {pn} theme [on | off]: chống đổi theme (chủ đề) box chat"
				+ "\n   {pn} emoji [on | off]: chống đổi trạng emoji box chat",
			en: "   {pn} avt [on | off]: anti change avatar box chat"
				+ "\n   {pn} name [on | off]: anti change name box chat"
				+ "\n   {pn} nickname [on | off]: anti change nickname in box chat"
				+ "\n   {pn} theme [on | off]: anti change theme (chủ đề) box chat"
				+ "\n   {pn} emoji [on | off]: anti change emoji box chat",
			fr: "   {pn} avt [on | off] : bloquer le changement de photo du groupe"
				+ "\n   {pn} name [on | off] : bloquer le changement de nom du groupe"
				+ "\n   {pn} nickname [on | off] : bloquer le changement de surnom"
				+ "\n   {pn} theme [on | off] : bloquer le changement de thème"
				+ "\n   {pn} emoji [on | off] : bloquer le changement d'emoji"
		}
	},

	langs: {
		vi: {
			antiChangeAvatarOn: "Đã bật chức năng chống đổi avatar box chat",
			antiChangeAvatarOff: "Đã tắt chức năng chống đổi avatar box chat",
			missingAvt: "Bạn chưa đặt avatar cho box chat",
			antiChangeNameOn: "Đã bật chức năng chống đổi tên box chat",
			antiChangeNameOff: "Đã tắt chức năng chống đổi tên box chat",
			antiChangeNicknameOn: "Đã bật chức năng chống đổi nickname box chat",
			antiChangeNicknameOff: "Đã tắt chức năng chống đổi nickname box chat",
			antiChangeThemeOn: "Đã bật chức năng chống đổi theme (chủ đề) box chat",
			antiChangeThemeOff: "Đã tắt chức năng chống đổi theme (chủ đề) box chat",
			antiChangeEmojiOn: "Đã bật chức năng chống đổi emoji box chat",
			antiChangeEmojiOff: "Đã tắt chức năng chống đổi emoji box chat",
			antiChangeAvatarAlreadyOn: "Chống đổi avatar đang bật — đã khôi phục ảnh cũ",
			antiChangeAvatarAlreadyOnButMissingAvt: "Chống đổi avatar đang bật nhưng chưa có ảnh lưu trữ",
			antiChangeNameAlreadyOn: "Chống đổi tên đang bật — đã khôi phục tên cũ",
			antiChangeNicknameAlreadyOn: "Chống đổi nickname đang bật — đã khôi phục nickname cũ",
			antiChangeThemeAlreadyOn: "Chống đổi theme đang bật — đã khôi phục theme cũ",
			antiChangeEmojiAlreadyOn: "Chống đổi emoji đang bật — đã khôi phục emoji cũ"
		},
		en: {
			antiChangeAvatarOn: "Turn on anti change avatar box chat",
			antiChangeAvatarOff: "Turn off anti change avatar box chat",
			missingAvt: "You have not set avatar for box chat",
			antiChangeNameOn: "Turn on anti change name box chat",
			antiChangeNameOff: "Turn off anti change name box chat",
			antiChangeNicknameOn: "Turn on anti change nickname box chat",
			antiChangeNicknameOff: "Turn off anti change nickname box chat",
			antiChangeThemeOn: "Turn on anti change theme box chat",
			antiChangeThemeOff: "Turn off anti change theme box chat",
			antiChangeEmojiOn: "Turn on anti change emoji box chat",
			antiChangeEmojiOff: "Turn off anti change emoji box chat",
			antiChangeAvatarAlreadyOn: "Anti change avatar is ON — restored previous avatar",
			antiChangeAvatarAlreadyOnButMissingAvt: "Anti change avatar is ON but no previous avatar was saved",
			antiChangeNameAlreadyOn: "Anti change name is ON — restored previous name",
			antiChangeNicknameAlreadyOn: "Anti change nickname is ON — restored previous nickname",
			antiChangeThemeAlreadyOn: "Anti change theme is ON — restored previous theme",
			antiChangeEmojiAlreadyOn: "Anti change emoji is ON — restored previous emoji"
		},
		fr: {
			antiChangeAvatarOn: "✅ Protection contre le changement de photo du groupe ACTIVÉE.",
			antiChangeAvatarOff: "❎ Protection contre le changement de photo du groupe DÉSACTIVÉE.",
			missingAvt: "❌ Aucune photo de groupe définie pour le moment.",
			antiChangeNameOn: "✅ Protection contre le changement de nom du groupe ACTIVÉE.",
			antiChangeNameOff: "❎ Protection contre le changement de nom du groupe DÉSACTIVÉE.",
			antiChangeNicknameOn: "✅ Protection contre les surnoms ACTIVÉE.",
			antiChangeNicknameOff: "❎ Protection contre les surnoms DÉSACTIVÉE.",
			antiChangeThemeOn: "✅ Protection contre le changement de thème ACTIVÉE.",
			antiChangeThemeOff: "❎ Protection contre le changement de thème DÉSACTIVÉE.",
			antiChangeEmojiOn: "✅ Protection contre le changement d'emoji ACTIVÉE.",
			antiChangeEmojiOff: "❎ Protection contre le changement d'emoji DÉSACTIVÉE.",
			antiChangeAvatarAlreadyOn: "🔒 Changement de photo bloqué — ancienne photo restaurée.",
			antiChangeAvatarAlreadyOnButMissingAvt: "⚠️ Protection photo active, mais aucune image de référence n'est enregistrée.",
			antiChangeNameAlreadyOn: "🔒 Changement de nom bloqué — ancien nom restauré.",
			antiChangeNicknameAlreadyOn: "🔒 Changement de surnom bloqué — ancien surnom restauré.",
			antiChangeThemeAlreadyOn: "🔒 Changement de thème bloqué — ancien thème restauré.",
			antiChangeEmojiAlreadyOn: "🔒 Changement d'emoji bloqué — ancien emoji restauré."
		}
	},

	onStart: async function ({ message, event, args, threadsData, getLang }) {
		const subTarget = String(args?.[0] || "").trim().toLowerCase();
		const stateArg = String(args?.[1] || "").trim().toLowerCase();

		if (!["on", "off"].includes(stateArg)) {
			return typeof message.SyntaxError === "function"
				? message.SyntaxError()
				: message.reply("Usage: antichangeinfobox <avt|name|nickname|theme|emoji> <on|off>");
		}

		const threadID = normalizeId(event?.threadID);
		if (!threadID) return;

		const threadInfo = await threadsData.get(threadID) || {};
		const currentAnti = { ...(threadInfo?.data?.antiChangeInfoBox || {}) };
		const isTurningOn = stateArg === "on";
		const stateLabel = isTurningOn ? "On" : "Off";

		const saveFeature = async (featureKey, valueToSave) => {
			if (!isTurningOn) {
				delete currentAnti[featureKey];
			} else {
				currentAnti[featureKey] = valueToSave;
			}
			await threadsData.set(threadID, currentAnti, "data.antiChangeInfoBox");
			const langKey = `antiChange${featureKey.charAt(0).toUpperCase()}${featureKey.slice(1)}${stateLabel}`;
			return message.reply(getLang(langKey));
		};

		switch (subTarget) {
			case "avt":
			case "avatar":
			case "image": {
				if (!isTurningOn) {
					return saveFeature("avatar", null);
				}
				const imageSrc = threadInfo?.imageSrc;
				if (!imageSrc) {
					return message.reply(getLang("missingAvt"));
				}
				let savedUrl = imageSrc;
				if (typeof uploadImgbb === "function") {
					try {
						const uploaded = await uploadImgbb(imageSrc);
						if (uploaded?.image?.url) savedUrl = uploaded.image.url;
					} catch (_) {}
				}
				return saveFeature("avatar", savedUrl);
			}

			case "name": {
				if (!isTurningOn) {
					return saveFeature("name", null);
				}
				const threadName = threadInfo?.threadName || "";
				return saveFeature("name", threadName);
			}

			case "nickname": {
				if (!isTurningOn) {
					return saveFeature("nickname", null);
				}
				const members = Array.isArray(threadInfo?.members) ? threadInfo.members : [];
				const nickMap = {};
				for (const user of members) {
					const uid = normalizeId(user?.userID);
					if (uid) {
						nickMap[uid] = user?.nickname || "";
					}
				}
				return saveFeature("nickname", nickMap);
			}

			case "theme": {
				if (!isTurningOn) {
					return saveFeature("theme", null);
				}
				const themeID = threadInfo?.threadThemeID || "196241301102133";
				return saveFeature("theme", themeID);
			}

			case "emoji": {
				if (!isTurningOn) {
					return saveFeature("emoji", null);
				}
				const emojiVal = threadInfo?.emoji || "👍";
				return saveFeature("emoji", emojiVal);
			}

			default: {
				return typeof message.SyntaxError === "function"
					? message.SyntaxError()
					: message.reply("Usage: antichangeinfobox <avt|name|nickname|theme|emoji> <on|off>");
			}
		}
	},

	onEvent: async function (params) {
		const { message, event, threadsData, api, getLang } = params;
		const threadID = normalizeId(event?.threadID);
		if (!threadID) return;

		const logMessageType = event?.logMessageType;
		const logMessageData = event?.logMessageData || {};
		const authorID = normalizeId(event?.author || event?.senderID);
		const botID = normalizeId(typeof api?.getCurrentUserID === "function" ? api.getCurrentUserID() : "");

		const threadInfo = await threadsData.get(threadID) || {};
		const actorRole = getEffectiveRole(params, threadInfo, authorID);
		const isAllowed = isProtectedActor(actorRole, botID, authorID);
		const antiConfig = { ...(threadInfo?.data?.antiChangeInfoBox || {}) };

		switch (logMessageType) {
			case "log:thread-image": {
				if (!antiConfig.avatar) return;
				return async function () {
					if (!isAllowed) {
						if (antiConfig.avatar && antiConfig.avatar !== "REMOVE") {
							try {
								const stream = typeof getStreamFromURL === "function"
									? await getStreamFromURL(antiConfig.avatar)
									: antiConfig.avatar;
								if (typeof api?.changeGroupImage === "function") {
									await new Promise((resolve) => {
										const res = api.changeGroupImage(stream, threadID, () => resolve());
										if (res && typeof res.then === "function") res.then(resolve).catch(resolve);
									});
								}
								await message.reply(getLang("antiChangeAvatarAlreadyOn"));
							} catch (err) {
								console.error("ANTICHANGE AVT RESTORE ERROR:", err?.message || err);
							}
						} else {
							await message.reply(getLang("antiChangeAvatarAlreadyOnButMissingAvt"));
						}
					} else {
						const newUrl = logMessageData?.url;
						if (!newUrl) {
							await threadsData.set(threadID, "REMOVE", "data.antiChangeInfoBox.avatar");
							return;
						}
						let savedUrl = newUrl;
						if (typeof uploadImgbb === "function") {
							try {
								const uploaded = await uploadImgbb(newUrl);
								if (uploaded?.image?.url) savedUrl = uploaded.image.url;
							} catch (_) {}
						}
						await threadsData.set(threadID, savedUrl, "data.antiChangeInfoBox.avatar");
					}
				};
			}

			case "log:thread-name": {
				if (!Object.prototype.hasOwnProperty.call(antiConfig, "name")) return;
				return async function () {
					if (!isAllowed) {
						const oldName = antiConfig.name;
						if (oldName && typeof api?.setTitle === "function") {
							try {
								await new Promise((resolve) => {
									const res = api.setTitle(oldName, threadID, () => resolve());
									if (res && typeof res.then === "function") res.then(resolve).catch(resolve);
								});
								await message.reply(getLang("antiChangeNameAlreadyOn"));
							} catch (err) {
								console.error("ANTICHANGE NAME RESTORE ERROR:", err?.message || err);
							}
						}
					} else {
						const newName = logMessageData?.name || "";
						await threadsData.set(threadID, newName, "data.antiChangeInfoBox.name");
					}
				};
			}

			case "log:user-nickname": {
				if (!Object.prototype.hasOwnProperty.call(antiConfig, "nickname")) return;
				return async function () {
					const targetUid = normalizeId(logMessageData?.participant_id);
					if (!targetUid) return;

					const nickMap = typeof antiConfig.nickname === "object" && antiConfig.nickname !== null
						? { ...antiConfig.nickname }
						: {};

					if (!isAllowed) {
						const oldNick = Object.prototype.hasOwnProperty.call(nickMap, targetUid)
							? (nickMap[targetUid] || "")
							: "";
						if (typeof api?.changeNickname === "function") {
							try {
								await new Promise((resolve) => {
									const res = api.changeNickname(oldNick, threadID, targetUid, () => resolve());
									if (res && typeof res.then === "function") res.then(resolve).catch(resolve);
								});
								await message.reply(getLang("antiChangeNicknameAlreadyOn"));
							} catch (err) {
								console.error("ANTICHANGE NICKNAME RESTORE ERROR:", err?.message || err);
							}
						}
					} else {
						nickMap[targetUid] = logMessageData?.nickname || "";
						await threadsData.set(threadID, nickMap, "data.antiChangeInfoBox.nickname");
					}
				};
			}

			case "log:thread-color": {
				if (!Object.prototype.hasOwnProperty.call(antiConfig, "theme")) return;
				return async function () {
					if (!isAllowed) {
						const oldTheme = antiConfig.theme || "196241301102133";
						if (typeof api?.changeThreadColor === "function") {
							try {
								await new Promise((resolve) => {
									const res = api.changeThreadColor(oldTheme, threadID, () => resolve());
									if (res && typeof res.then === "function") res.then(resolve).catch(resolve);
								});
								await message.reply(getLang("antiChangeThemeAlreadyOn"));
							} catch (err) {
								console.error("ANTICHANGE THEME RESTORE ERROR:", err?.message || err);
							}
						}
					} else {
						const newTheme = logMessageData?.theme_id || "196241301102133";
						await threadsData.set(threadID, newTheme, "data.antiChangeInfoBox.theme");
					}
				};
			}

			case "log:thread-icon": {
				if (!Object.prototype.hasOwnProperty.call(antiConfig, "emoji")) return;
				return async function () {
					if (!isAllowed) {
						const oldEmoji = antiConfig.emoji || "👍";
						if (typeof api?.changeThreadEmoji === "function") {
							try {
								await new Promise((resolve) => {
									const res = api.changeThreadEmoji(oldEmoji, threadID, () => resolve());
									if (res && typeof res.then === "function") res.then(resolve).catch(resolve);
								});
								await message.reply(getLang("antiChangeEmojiAlreadyOn"));
							} catch (err) {
								console.error("ANTICHANGE EMOJI RESTORE ERROR:", err?.message || err);
							}
						}
					} else {
						const newEmoji = logMessageData?.thread_icon || "👍";
						await threadsData.set(threadID, newEmoji, "data.antiChangeInfoBox.emoji");
					}
				};
			}
		}
	}
};
		
