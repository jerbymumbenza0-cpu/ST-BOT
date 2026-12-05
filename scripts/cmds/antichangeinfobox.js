const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { getStreamFromURL, uploadImgbb } = global.utils || {};

const CACHE_DIR = path.join(__dirname, "cache");
const recentRestores = new Map();

function safeStr(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function removeFileSafe(filePath) {
	try {
		if (filePath && fs.existsSync(filePath)) {
			fs.unlinkSync(filePath);
		}
	} catch (_) {}
}

function isDuplicateRestore(key, windowMs = 4000) {
	const now = Date.now();
	const last = recentRestores.get(key) || 0;
	if (now - last < windowMs) return true;
	recentRestores.set(key, now);

	if (recentRestores.size > 500) {
		const oldest = recentRestores.keys().next().value;
		recentRestores.delete(oldest);
	}
	return false;
}

async function getSafeThreadInfo(api, threadsData, threadID) {
	const dbData = (await threadsData?.get(threadID)) || {};
	let apiData = {};
	if (typeof api?.getThreadInfo === "function") {
		try {
			apiData = (await api.getThreadInfo(threadID)) || {};
		} catch (_) {
			apiData = {};
		}
	}
	return { ...dbData, ...apiData };
}

function isUserAuthorized({ api, threadInfo, author, role }) {
	const uid = safeStr(author);
	if (!uid) return false;

	if (typeof role === "number" && role >= 1) return true;

	const botID = typeof api?.getCurrentUserID === "function"
		? safeStr(api.getCurrentUserID())
		: "";
	if (botID && uid === botID) return true;

	const adminList = Array.isArray(threadInfo?.adminIDs) ? threadInfo.adminIDs : [];
	const adminIDs = adminList.map((item) =>
		typeof item === "string" ? safeStr(item) : safeStr(item?.id || item?.userID)
	);
	if (adminIDs.includes(uid)) return true;

	const botAdmins = Array.isArray(global?.GoatBot?.config?.adminBot)
		? global.GoatBot.config.adminBot.map((id) => safeStr(id))
		: [];
	if (botAdmins.includes(uid)) return true;

	return false;
}

function extractNicknamesMap(info = {}) {
	const map = {};

	if (Array.isArray(info.userInfo)) {
		for (const u of info.userInfo) {
			const id = safeStr(u?.id || u?.userID);
			if (id) {
				map[id] = safeStr(u?.nickname ?? u?.nick ?? "");
			}
		}
	}

	if (Array.isArray(info.members)) {
		for (const u of info.members) {
			const id = safeStr(u?.userID || u?.id);
			if (id) {
				map[id] = safeStr(u?.nickname ?? u?.nick ?? "");
			}
		}
	}

	if (info.nicknames && typeof info.nicknames === "object") {
		for (const [id, nick] of Object.entries(info.nicknames)) {
			const cleanId = safeStr(id);
			if (cleanId) {
				map[cleanId] = safeStr(nick);
			}
		}
	}

	return map;
}

async function saveAvatarToCacheOrUrl(sourceUrl) {
	const cleanUrl = safeStr(sourceUrl);
	if (!cleanUrl) return null;

	if (typeof uploadImgbb === "function") {
		try {
			const uploaded = await uploadImgbb(cleanUrl);
			const hostedUrl = safeStr(
				uploaded?.image?.url || uploaded?.data?.url || uploaded?.url
			);
			if (hostedUrl) return hostedUrl;
		} catch (_) {}
	}

	if (/^https?:\/\//i.test(cleanUrl)) {
		return cleanUrl;
	}
	return null;
}

async function downloadAvatarToTempFile(avatarSource) {
	const src = safeStr(avatarSource);
	if (!src) return null;

	fs.mkdirSync(CACHE_DIR, { recursive: true });
	const tempPath = path.join(
		CACHE_DIR,
		`avt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`
	);

	if (/^https?:\/\//i.test(src)) {
		const res = await axios.get(src, {
			responseType: "arraybuffer",
			timeout: 20000,
			headers: { "User-Agent": "Mozilla/5.0" }
		});
		const buf = Buffer.from(res.data);
		if (!buf.length) return null;
		fs.writeFileSync(tempPath, buf);
		return tempPath;
	}

	if (typeof getStreamFromURL === "function") {
		const stream = await getStreamFromURL(src);
		if (stream && typeof stream.pipe === "function") {
			await new Promise((resolve, reject) => {
				const out = fs.createWriteStream(tempPath);
				stream.pipe(out);
				out.on("finish", resolve);
				out.on("error", reject);
				stream.on("error", reject);
			});
			return fs.existsSync(tempPath) && fs.statSync(tempPath).size > 0 ? tempPath : null;
		}
	}

	return null;
}

function callChangeGroupImage(api, imageInput, threadID) {
	return new Promise((resolve, reject) => {
		if (typeof api?.changeGroupImage !== "function") {
			return reject(new Error("api.changeGroupImage indisponible"));
		}
		try {
			const ret = api.changeGroupImage(imageInput, threadID, (err, res) => {
				if (err) reject(err);
				else resolve(res);
			});
			if (ret && typeof ret.then === "function") {
				ret.then(resolve).catch(reject);
			}
		} catch (e) {
			reject(e);
		}
	});
}

function callChangeNickname(api, nickname, threadID, participantID) {
	return new Promise((resolve, reject) => {
		if (typeof api?.changeNickname !== "function") {
			return reject(new Error("api.changeNickname indisponible"));
		}
		try {
			const ret = api.changeNickname(nickname, threadID, participantID, (err, res) => {
				if (err) reject(err);
				else resolve(res);
			});
			if (ret && typeof ret.then === "function") {
				ret.then(resolve).catch(reject);
			}
		} catch (e) {
			reject(e);
		}
	});
}

module.exports = {
	config: {
		name: "antichangeinfobox",
		version: "2.3",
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
		const target = safeStr(args?.[0]).toLowerCase();
		const action = safeStr(args?.[1]).toLowerCase();

		if (!["on", "off"].includes(action)) {
			return typeof message.SyntaxError === "function"
				? message.SyntaxError()
				: message.reply(getLang("errorAction"));
		}

		const threadID = safeStr(event?.threadID);
		if (!threadID) return message.reply(getLang("errorAction"));

		const currentConfig = (await threadsData.get(threadID, "data.antiChangeInfoBox")) || {};
		const dataAntiChangeInfoBox = typeof currentConfig === "object" ? { ...currentConfig } : {};

		async function saveFlag(key, value) {
			if (action === "off") {
				delete dataAntiChangeInfoBox[key];
			} else {
				dataAntiChangeInfoBox[key] = value;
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
					if (action === "off") return await saveFlag("avatar", null);

					const info = await getSafeThreadInfo(api, threadsData, threadID);
					const imageSrc = safeStr(info.imageSrc || info.thumbSrc || info.picUri);
					if (!imageSrc) return message.reply(getLang("missingAvt"));

					const savedUrl = await saveAvatarToCacheOrUrl(imageSrc);
					if (!savedUrl) return message.reply(getLang("errorAction"));

					return await saveFlag("avatar", savedUrl);
				}

				case "name": {
					if (action === "off") return await saveFlag("name", null);

					const info = await getSafeThreadInfo(api, threadsData, threadID);
					const threadName = safeStr(info.threadName || info.name);
					return await saveFlag("name", threadName);
				}

				case "nickname": {
					if (action === "off") return await saveFlag("nickname", null);

					const info = await getSafeThreadInfo(api, threadsData, threadID);
					const nicknames = extractNicknamesMap(info);
					return await saveFlag("nickname", nicknames);
				}

				case "theme": {
					if (action === "off") return await saveFlag("theme", null);

					const info = await getSafeThreadInfo(api, threadsData, threadID);
					const threadThemeID = safeStr(info.threadThemeID || info.color) || "196241301102133";
					return await saveFlag("theme", threadThemeID);
				}

				case "emoji": {
					if (action === "off") return await saveFlag("emoji", null);

					const info = await getSafeThreadInfo(api, threadsData, threadID);
					const emoji = safeStr(info.emoji || info.reactionMute?.emoji) || "👍";
					return await saveFlag("emoji", emoji);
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
		const threadID = safeStr(event?.threadID);
		const logMessageType = safeStr(event?.logMessageType);
		const logMessageData = event?.logMessageData && typeof event.logMessageData === "object"
			? event.logMessageData
			: {};
		const author = safeStr(event?.author);

		if (!threadID || !logMessageType) return;

		const rawData = await threadsData.get(threadID, "data.antiChangeInfoBox");
		const dataAntiChange = rawData && typeof rawData === "object" ? rawData : {};

		const threadInfo = await getSafeThreadInfo(api, threadsData, threadID);
		const authorized = isUserAuthorized({ api, threadInfo, author, role });

		switch (logMessageType) {
			case "log:thread-image": {
				const savedAvatar = safeStr(dataAntiChange.avatar);
				if (!savedAvatar && !authorized) return;

				return async function () {
					let tempFile = null;
					try {
						if (!authorized) {
							if (isDuplicateRestore(`avt:${threadID}:${savedAvatar}`)) return;
							if (!savedAvatar || savedAvatar === "REMOVE") {
								await message.reply(getLang("antiChangeAvatarAlreadyOnButMissingAvt"));
								return;
							}

							await message.reply(getLang("antiChangeAvatarAlreadyOn"));
							tempFile = await downloadAvatarToTempFile(savedAvatar);
							if (tempFile) {
								const stream = fs.createReadStream(tempFile);
								await callChangeGroupImage(api, stream, threadID);
							} else if (typeof getStreamFromURL === "function") {
								const stream = await getStreamFromURL(savedAvatar);
								await callChangeGroupImage(api, stream, threadID);
							}
						} else {
							const freshInfo = await getSafeThreadInfo(api, threadsData, threadID);
							const newImageSrc = safeStr(
								logMessageData.url ||
									logMessageData.image ||
									logMessageData.src ||
									freshInfo.imageSrc ||
									freshInfo.thumbSrc
							);
							if (!newImageSrc) {
								await threadsData.set(threadID, "REMOVE", "data.antiChangeInfoBox.avatar");
								return;
							}
							const hostedUrl = await saveAvatarToCacheOrUrl(newImageSrc);
							if (hostedUrl) {
								await threadsData.set(threadID, hostedUrl, "data.antiChangeInfoBox.avatar");
							}
						}
					} catch (err) {
						console.error("antichangeinfobox image event error:", err);
					} finally {
						removeFileSafe(tempFile);
					}
				};
			}

			case "log:thread-name": {
				if (!Object.prototype.hasOwnProperty.call(dataAntiChange, "name") || dataAntiChange.name === null) {
					return;
				}

				return async function () {
					try {
						if (!authorized) {
							const targetName = safeStr(dataAntiChange.name);
							if (isDuplicateRestore(`name:${threadID}:${targetName}`)) return;
							await message.reply(getLang("antiChangeNameAlreadyOn"));
							if (typeof api.setTitle === "function") {
								await api.setTitle(targetName, threadID);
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
				if (!Object.prototype.hasOwnProperty.call(dataAntiChange, "nickname") || dataAntiChange.nickname === null) {
					return;
				}

				return async function () {
					try {
						const participantId = safeStr(
							logMessageData.participant_id ||
								logMessageData.userID ||
								logMessageData.id ||
								event?.participantID
						);
						if (!participantId) return;

						const newNickname = safeStr(logMessageData.nickname);
						const nickMap =
							dataAntiChange.nickname && typeof dataAntiChange.nickname === "object"
								? { ...dataAntiChange.nickname }
								: extractNicknamesMap(threadInfo);

						if (!authorized) {
							const oldNickname = Object.prototype.hasOwnProperty.call(nickMap, participantId)
								? safeStr(nickMap[participantId])
								: "";

							if (oldNickname === newNickname) return;
							if (isDuplicateRestore(`nick:${threadID}:${participantId}:${oldNickname}`)) return;

							await message.reply(getLang("antiChangeNicknameAlreadyOn"));
							await callChangeNickname(api, oldNickname, threadID, participantId);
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
				if (!Object.prototype.hasOwnProperty.call(dataAntiChange, "theme") || dataAntiChange.theme === null) {
					return;
				}

				return async function () {
					try {
						if (!authorized) {
							const targetTheme = safeStr(dataAntiChange.theme) || "196241301102133";
							if (isDuplicateRestore(`theme:${threadID}:${targetTheme}`)) return;
							await message.reply(getLang("antiChangeThemeAlreadyOn"));
							if (typeof api.changeThreadColor === "function") {
								await api.changeThreadColor(targetTheme, threadID);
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
				if (!Object.prototype.hasOwnProperty.call(dataAntiChange, "emoji") || dataAntiChange.emoji === null) {
					return;
				}

				return async function () {
					try {
						if (!authorized) {
							const targetEmoji = safeStr(dataAntiChange.emoji) || "👍";
							if (isDuplicateRestore(`emoji:${threadID}:${targetEmoji}`)) return;
							await message.reply(getLang("antiChangeEmojiAlreadyOn"));
							if (typeof api.changeThreadEmoji === "function") {
								await api.changeThreadEmoji(targetEmoji, threadID);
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
				
