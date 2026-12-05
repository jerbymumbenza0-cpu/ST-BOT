const axios = require("axios");
const { getStreamFromURL, uploadImgbb } = global.utils;

function safeStr(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

async function resolveImageStream(imageSource) {
	const src = safeStr(imageSource);
	if (!src) return null;

	if (typeof getStreamFromURL === "function") {
		try {
			const stream = await getStreamFromURL(src);
			if (stream) return stream;
		} catch (_) {
			// Repli sur axios si getStreamFromURL échoue
		}
	}

	const res = await axios.get(src, {
		responseType: "stream",
		timeout: 15000,
		headers: { "User-Agent": "Mozilla/5.0" }
	});
	return res?.data || null;
}

async function saveAvatarUrl(sourceUrl) {
	const cleanUrl = safeStr(sourceUrl);
	if (!cleanUrl) return null;

	if (typeof uploadImgbb === "function") {
		try {
			const uploaded = await uploadImgbb(cleanUrl);
			const hostedUrl = safeStr(uploaded?.image?.url || uploaded?.data?.url);
			if (hostedUrl) return hostedUrl;
		} catch (_) {
			// Si ImgBB n'est pas configuré ou échoue, on garde l'URL directe si c'est une URL HTTP(S)
		}
	}

	if (/^https?:\/\//i.test(cleanUrl)) {
		return cleanUrl;
	}
	return null;
}

module.exports = {
	config: {
		name: "antichangeinfobox",
		version: "2.2",
		author: "Aminul Sardar",
		countDown: 5,
		role: 0,
		description: {
			en: "Turn on/off anti change info box",
			fr: "Activer ou désactiver l'anti-changement des infos du groupe"
		},
		category: "box chat",
		guide: {
			en: "   {pn} avt [on | off]: anti change avatar box chat\n   {pn} name [on | off]: anti change name box chat\n   {pn} nickname [on | off]: anti change nickname in box chat\n   {pn} theme [on | off]: anti change theme box chat\n   {pn} emoji [on | off]: anti change emoji box chat",
			fr: "   {pn} avt [on | off] : anti-changement de l'avatar du groupe\n   {pn} name [on | off] : anti-changement du nom du groupe\n   {pn} nickname [on | off] : anti-changement des surnoms dans le groupe\n   {pn} theme [on | off] : anti-changement du thème du groupe\n   {pn} emoji [on | off] : anti-changement de l'emoji du groupe"
		}
	},

	langs: {
		en: {
			antiChangeAvatarOn: "✅ Turned on anti change avatar",
			antiChangeAvatarOff: "✅ Turned off anti change avatar",
			missingAvt: "❌ You have not set an avatar for this chat",
			antiChangeNameOn: "✅ Turned on anti change name",
			antiChangeNameOff: "✅ Turned off anti change name",
			antiChangeNicknameOn: "✅ Turned on anti change nickname",
			antiChangeNicknameOff: "✅ Turned off anti change nickname",
			antiChangeThemeOn: "✅ Turned on anti change theme",
			antiChangeThemeOff: "✅ Turned off anti change theme",
			antiChangeEmojiOn: "✅ Turned on anti change emoji",
			antiChangeEmojiOff: "✅ Turned off anti change emoji",
			antiChangeAvatarAlreadyOn: "⚠️ Anti change avatar is enabled: restoring group avatar",
			antiChangeAvatarAlreadyOnButMissingAvt: "⚠️ Anti change avatar is enabled but no avatar is saved",
			antiChangeNameAlreadyOn: "⚠️ Anti change name is enabled: restoring group name",
			antiChangeNicknameAlreadyOn: "⚠️ Anti change nickname is enabled: restoring nickname",
			antiChangeThemeAlreadyOn: "⚠️ Anti change theme is enabled: restoring theme",
			antiChangeEmojiAlreadyOn: "⚠️ Anti change emoji is enabled: restoring emoji",
			errorAction: "❌ An error occurred while performing this action"
		},
		fr: {
			antiChangeAvatarOn: "✅ Anti-changement de l'avatar activé",
			antiChangeAvatarOff: "✅ Anti-changement de l'avatar désactivé",
			missingAvt: "❌ Aucun avatar n'est défini pour ce groupe",
			antiChangeNameOn: "✅ Anti-changement du nom activé",
			antiChangeNameOff: "✅ Anti-changement du nom désactivé",
			antiChangeNicknameOn: "✅ Anti-changement des surnoms activé",
			antiChangeNicknameOff: "✅ Anti-changement des surnoms désactivé",
			antiChangeThemeOn: "✅ Anti-changement du thème activé",
			antiChangeThemeOff: "✅ Anti-changement du thème désactivé",
			antiChangeEmojiOn: "✅ Anti-changement de l'emoji activé",
			antiChangeEmojiOff: "✅ Anti-changement de l'emoji désactivé",
			antiChangeAvatarAlreadyOn: "⚠️ Anti-changement de l'avatar actif : restauration de l'avatar",
			antiChangeAvatarAlreadyOnButMissingAvt: "⚠️ Anti-changement de l'avatar actif, mais aucun avatar n'est enregistré",
			antiChangeNameAlreadyOn: "⚠️ Anti-changement du nom actif : restauration du nom",
			antiChangeNicknameAlreadyOn: "⚠️ Anti-changement des surnoms actif : restauration du surnom",
			antiChangeThemeAlreadyOn: "⚠️ Anti-changement du thème actif : restauration du thème",
			antiChangeEmojiAlreadyOn: "⚠️ Anti-changement de l'emoji actif : restauration de l'emoji",
			errorAction: "❌ Une erreur est survenue lors de l'exécution de cette action"
		}
	},

	onStart: async function ({ message, event, args, threadsData, api, getLang }) {
		const action = safeStr(args[1]).toLowerCase();
		const target = safeStr(args[0]).toLowerCase();

		if (!["on", "off"].includes(action))
			return typeof message.SyntaxError === "function"
				? message.SyntaxError()
				: message.reply(getLang("errorAction"));

		const { threadID } = event;
		const currentConfig = (await threadsData.get(threadID, "data.antiChangeInfoBox")) || {};
		const dataAntiChangeInfoBox = typeof currentConfig === "object" ? { ...currentConfig } : {};

		async function getSafeThreadInfo() {
			const dbData = (await threadsData.get(threadID)) || {};
			let apiData = {};
			if (typeof api.getThreadInfo === "function") {
				try {
					apiData = (await api.getThreadInfo(threadID)) || {};
				} catch (_) {
					apiData = {};
				}
			}
			return { ...dbData, ...apiData };
		}

		async function checkAndSaveData(key, data) {
			if (action === "off") {
				delete dataAntiChangeInfoBox[key];
			} else {
				dataAntiChangeInfoBox[key] = data;
			}
			await threadsData.set(threadID, dataAntiChangeInfoBox, "data.antiChangeInfoBox");
			const keyCap = key.slice(0, 1).toUpperCase() + key.slice(1);
			const actionCap = action.slice(0, 1).toUpperCase() + action.slice(1);
			return message.reply(getLang(`antiChange${keyCap}${actionCap}`));
		}

		try {
			switch (target) {
				case "avt":
				case "avatar":
				case "image": {
					if (action === "off")
						return await checkAndSaveData("avatar", null);

					const info = await getSafeThreadInfo();
					const imageSrc = safeStr(info.imageSrc || info.thumbSrc || info.picUri);
					if (!imageSrc)
						return message.reply(getLang("missingAvt"));

					const savedUrl = await saveAvatarUrl(imageSrc);
					if (!savedUrl)
						return message.reply(getLang("errorAction"));

					return await checkAndSaveData("avatar", savedUrl);
				}

				case "name": {
					if (action === "off")
						return await checkAndSaveData("name", null);

					const info = await getSafeThreadInfo();
					const threadName = safeStr(info.threadName || info.name);
					return await checkAndSaveData("name", threadName);
				}

				case "nickname": {
					if (action === "off")
						return await checkAndSaveData("nickname", null);

					const info = await getSafeThreadInfo();
					const nicknames = {};

					if (Array.isArray(info.members)) {
						for (const user of info.members) {
							const uid = safeStr(user?.userID || user?.id);
							if (uid) {
								nicknames[uid] = safeStr(user.nickname);
							}
						}
					}

					if (Array.isArray(info.userInfo)) {
						for (const user of info.userInfo) {
							const uid = safeStr(user?.id || user?.userID);
							if (uid) {
								nicknames[uid] = safeStr(user.nickname);
							}
						}
					}

					if (info.nicknames && typeof info.nicknames === "object") {
						for (const [userID, nick] of Object.entries(info.nicknames)) {
							const uid = safeStr(userID);
							if (uid) {
								nicknames[uid] = safeStr(nick);
							}
						}
					}

					return await checkAndSaveData("nickname", nicknames);
				}

				case "theme": {
					if (action === "off")
						return await checkAndSaveData("theme", null);

					const info = await getSafeThreadInfo();
					const threadThemeID = safeStr(info.threadThemeID || info.color) || "196241301102133";
					return await checkAndSaveData("theme", threadThemeID);
				}

				case "emoji": {
					if (action === "off")
						return await checkAndSaveData("emoji", null);

					const info = await getSafeThreadInfo();
					const emoji = safeStr(info.emoji || info.reactionMute?.emoji) || "👍";
					return await checkAndSaveData("emoji", emoji);
				}

				default: {
					return typeof message.SyntaxError === "function"
						? message.SyntaxError()
						: message.reply(getLang("errorAction"));
				}
			}
		} catch (err) {
			console.error("antichangeinfobox onStart error:", err);
			return message.reply(getLang("errorAction"));
		}
	},

	onEvent: async function ({ message, event, threadsData, role, api, getLang }) {
		const { threadID, logMessageType, logMessageData = {}, author } = event || {};
		if (!threadID || !logMessageType) return;

		const botUserID = typeof api?.getCurrentUserID === "function"
			? safeStr(api.getCurrentUserID())
			: "";
		const isAuthorized = role >= 1 || (botUserID && safeStr(author) === botUserID);

		switch (logMessageType) {
			case "log:thread-image": {
				const rawData = await threadsData.get(threadID, "data.antiChangeInfoBox");
				const dataAntiChange = rawData && typeof rawData === "object" ? rawData : {};
				const savedAvatar = safeStr(dataAntiChange.avatar);

				if (!savedAvatar && !isAuthorized)
					return;

				return async function () {
					try {
						if (!isAuthorized) {
							if (savedAvatar && savedAvatar !== "REMOVE") {
								await message.reply(getLang("antiChangeAvatarAlreadyOn"));
								const stream = await resolveImageStream(savedAvatar);
								if (stream && typeof api.changeGroupImage === "function") {
									await api.changeGroupImage(stream, threadID);
								}
							} else {
								await message.reply(getLang("antiChangeAvatarAlreadyOnButMissingAvt"));
							}
						} else {
							const newImageSrc = safeStr(
								logMessageData.url || logMessageData.image || logMessageData.src
							);
							if (!newImageSrc) {
								await threadsData.set(threadID, "REMOVE", "data.antiChangeInfoBox.avatar");
								return;
							}
							const hostedUrl = await saveAvatarUrl(newImageSrc);
							if (hostedUrl) {
								await threadsData.set(threadID, hostedUrl, "data.antiChangeInfoBox.avatar");
							}
						}
					} catch (err) {
						console.error("antichangeinfobox image event error:", err);
					}
				};
			}

			case "log:thread-name": {
				const rawData = await threadsData.get(threadID, "data.antiChangeInfoBox");
				const dataAntiChange = rawData && typeof rawData === "object" ? rawData : {};
				if (!Object.prototype.hasOwnProperty.call(dataAntiChange, "name") || dataAntiChange.name === null)
					return;

				return async function () {
					try {
						if (!isAuthorized) {
							await message.reply(getLang("antiChangeNameAlreadyOn"));
							if (typeof api.setTitle === "function") {
								await api.setTitle(safeStr(dataAntiChange.name), threadID);
							}
						} else {
							const threadName = safeStr(logMessageData.name);
							await threadsData.set(threadID, threadName, "data.antiChangeInfoBox.name");
						}
					} catch (err) {
						console.error("antichangeinfobox name event error:", err);
					}
				};
			}

			case "log:user-nickname": {
				const rawData = await threadsData.get(threadID, "data.antiChangeInfoBox");
				const dataAntiChange = rawData && typeof rawData === "object" ? rawData : {};
				if (!Object.prototype.hasOwnProperty.call(dataAntiChange, "nickname") || dataAntiChange.nickname === null)
					return;

				return async function () {
					try {
						const participantId = safeStr(
							logMessageData.participant_id || logMessageData.userID || logMessageData.id
						);
						if (!participantId)
							return;

						const newNickname = safeStr(logMessageData.nickname);
						const nickMap =
							dataAntiChange.nickname && typeof dataAntiChange.nickname === "object"
								? { ...dataAntiChange.nickname }
								: {};

						if (!isAuthorized) {
							const hasSavedNick = Object.prototype.hasOwnProperty.call(nickMap, participantId);
							const oldNickname = hasSavedNick ? safeStr(nickMap[participantId]) : "";

							// Évite une boucle infinie si le surnom restauré correspond déjà au surnom actuel
							if (oldNickname === newNickname)
								return;

							await message.reply(getLang("antiChangeNicknameAlreadyOn"));
							if (typeof api.changeNickname === "function") {
								await api.changeNickname(oldNickname, threadID, participantId);
							}
						} else {
							nickMap[participantId] = newNickname;
							await threadsData.set(threadID, nickMap, "data.antiChangeInfoBox.nickname");
						}
					} catch (err) {
						console.error("antichangeinfobox nickname event error:", err);
					}
				};
			}

			case "log:thread-color": {
				const rawData = await threadsData.get(threadID, "data.antiChangeInfoBox");
				const dataAntiChange = rawData && typeof rawData === "object" ? rawData : {};
				if (!Object.prototype.hasOwnProperty.call(dataAntiChange, "theme") || dataAntiChange.theme === null)
					return;

				return async function () {
					try {
						if (!isAuthorized) {
							await message.reply(getLang("antiChangeThemeAlreadyOn"));
							if (typeof api.changeThreadColor === "function") {
								await api.changeThreadColor(safeStr(dataAntiChange.theme) || "196241301102133", threadID);
							}
						} else {
							const threadThemeID = safeStr(logMessageData.theme_id);
							if (threadThemeID) {
								await threadsData.set(threadID, threadThemeID, "data.antiChangeInfoBox.theme");
							}
						}
					} catch (err) {
						console.error("antichangeinfobox theme event error:", err);
					}
				};
			}

			case "log:thread-icon": {
				const rawData = await threadsData.get(threadID, "data.antiChangeInfoBox");
				const dataAntiChange = rawData && typeof rawData === "object" ? rawData : {};
				if (!Object.prototype.hasOwnProperty.call(dataAntiChange, "emoji") || dataAntiChange.emoji === null)
					return;

				return async function () {
					try {
						if (!isAuthorized) {
							await message.reply(getLang("antiChangeEmojiAlreadyOn"));
							if (dataAntiChange.emoji && typeof api.changeThreadEmoji === "function") {
								await api.changeThreadEmoji(safeStr(dataAntiChange.emoji), threadID);
							}
						} else {
							const threadEmoji = safeStr(logMessageData.thread_icon);
							if (threadEmoji) {
								await threadsData.set(threadID, threadEmoji, "data.antiChangeInfoBox.emoji");
							}
						}
					} catch (err) {
						console.error("antichangeinfobox emoji event error:", err);
					}
				};
			}
		}
	}
};
												  
