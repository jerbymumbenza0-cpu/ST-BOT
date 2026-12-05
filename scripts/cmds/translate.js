const axios = require("axios");

const defaultEmojiTranslate = "🌐";

function safeStr(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function normalizeLangCode(code) {
	const clean = safeStr(code).toLowerCase();
	if (!clean) return "fr";
	const short = clean.split(/[-_]/)[0];
	return /^[a-z]{2,3}$/.test(short) ? short : "fr";
}

function isInvalidTranslationText(text) {
	const t = safeStr(text);
	if (!t) return true;
	return (
		/^MYMEMORY WARNING/i.test(t) ||
		/^INVALID LANGUAGE PAIR/i.test(t) ||
		/^NO QUERY SPECIFIED/i.test(t) ||
		/^PLEASE SELECT TWO DISTINCT LANGUAGES/i.test(t)
	);
}

const HELP_TEXT = {
	fr:
		"🌐 **Guide de la commande Translate**\n" +
		"━━━━━━━━━━━━━━\n" +
		"• **Traduire un texte :** `{pn} <texte> -> <code_langue>`\n" +
		"  *Exemple :* `{pn} Bonjour tout le monde -> en`\n\n" +
		"• **Traduire un message :** Réponds à un message avec `{pn}` (ou `{pn} -> es`)\n\n" +
		"• **Traduction par réaction :**\n" +
		"  - `{pn} -r on` : activer la traduction en réagissant avec 🌐\n" +
		"  - `{pn} -r off` : désactiver la traduction par réaction\n" +
		"  - `{pn} -r set` : choisir un autre émoji\n\n" +
		"• **Codes courants :** `fr` (français), `en` (anglais), `es` (espagnol), `ar` (arabe), `pt` (portugais), `de` (allemand), `ln` (lingala), `sw` (swahili)",
	en:
		"🌐 **Translate Command Guide**\n" +
		"━━━━━━━━━━━━━━\n" +
		"• **Translate text:** `{pn} <text> -> <lang_code>`\n" +
		"  *Example:* `{pn} Hello everyone -> fr`\n\n" +
		"• **Translate a message:** Reply to a message with `{pn}` (or `{pn} -> es`)\n\n" +
		"• **Reaction translation:**\n" +
		"  - `{pn} -r on` : enable translation when reacting with 🌐\n" +
		"  - `{pn} -r off` : disable reaction translation\n" +
		"  - `{pn} -r set` : choose a custom emoji\n\n" +
		"• **Common codes:** `fr` (French), `en` (English), `es` (Spanish), `ar` (Arabic), `pt` (Portuguese), `de` (German), `ln` (Lingala), `sw` (Swahili)",
	vi:
		"🌐 **Hướng dẫn lệnh Translate**\n" +
		"━━━━━━━━━━━━━━\n" +
		"• **Dịch văn bản:** `{pn} <văn bản> -> <mã_ngôn_ngữ>`\n" +
		"  *Ví dụ:* `{pn} Hello everyone -> vi`\n\n" +
		"• **Dịch tin nhắn:** Phản hồi 1 tin nhắn bằng `{pn}` (hoặc `{pn} -> en`)\n\n" +
		"• **Dịch bằng cảm xúc:**\n" +
		"  - `{pn} -r on` : bật dịch khi thả cảm xúc 🌐\n" +
		"  - `{pn} -r off` : tắt dịch bằng cảm xúc\n" +
		"  - `{pn} -r set` : đổi emoji dịch"
};

module.exports = {
	config: {
		name: "translate",
		aliases: ["trans"],
		version: "1.9",
		author: "Aminul Sardar",
		countDown: 5,
		role: 0,
		description: {
			vi: "Dịch văn bản sang ngôn ngữ mong muốn",
			en: "Translate text to the desired language",
			fr: "Traduire un texte vers la langue souhaitée"
		},
		category: "utility",
		guide: {
			vi: HELP_TEXT.vi,
			en: HELP_TEXT.en,
			fr: HELP_TEXT.fr
		}
	},

	langs: {
		vi: {
			translateTo: "🌐 Dịch từ %1 sang %2",
			invalidArgument: "❌ Sai cú pháp, vui lòng chọn on hoặc off",
			turnOnTransWhenReaction: `✅ Đã bật tính năng dịch tin nhắn khi thả cảm xúc, thử thả cảm xúc "${defaultEmojiTranslate}" vào tin nhắn bất kỳ để dịch nó`,
			turnOffTransWhenReaction: "✅ Đã tắt tính năng dịch tin nhắn khi thả cảm xúc",
			inputEmoji: "🌀 Hãy thả cảm xúc vào tin nhắn này để đặt emoji đó làm emoji dịch tin nhắn",
			emojiSet: "✅ Đã đặt emoji dịch tin nhắn là %1",
			errorTranslate: "❌ Không thể dịch văn bản lúc này, vui lòng thử lại."
		},
		en: {
			translateTo: "🌐 Translate from %1 to %2",
			invalidArgument: "❌ Invalid argument, please choose on or off",
			turnOnTransWhenReaction: `✅ Turn on translate message when reaction, try to react "${defaultEmojiTranslate}" to any message to translate it`,
			turnOffTransWhenReaction: "✅ Turn off translate message when reaction",
			inputEmoji: "🌀 Please react to this message to set that emoji as emoji to translate message",
			emojiSet: "✅ Emoji to translate message is set to %1",
			errorTranslate: "❌ Unable to translate text right now, please try again."
		},
		fr: {
			translateTo: "🌐 Traduit de %1 vers %2",
			invalidArgument: "❌ Argument invalide, utilise `on` ou `off`.",
			turnOnTransWhenReaction: `✅ Traduction par réaction activée. Réagis avec "${defaultEmojiTranslate}" sur un message pour le traduire.`,
			turnOffTransWhenReaction: "✅ Traduction par réaction désactivée.",
			inputEmoji: "🌀 Réagis à ce message avec l'émoji souhaité pour la traduction.",
			emojiSet: "✅ Émoji de traduction défini sur %1.",
			errorTranslate: "❌ Impossible d'effectuer la traduction pour le moment, réessaie."
		}
	},

	onStart: async function ({ message, event, args, threadsData, getLang, commandName, prefix }) {
		const safeArgs = Array.isArray(args) ? args : [];
		const threadId = event?.threadID;
		const cmdPrefix = safeStr(prefix) || "";
		const cmdLabel = `${cmdPrefix}${commandName || "translate"}`;

		const firstArg = safeStr(safeArgs[0]).toLowerCase();
		if (
			["help", "aide", "menu", "?"].includes(firstArg) ||
			(safeArgs.length === 0 && !event?.messageReply)
		) {
			const botLang = normalizeLangCode(global?.GoatBot?.config?.language || "fr");
			const rawGuide = HELP_TEXT[botLang] || HELP_TEXT.fr;
			return message.reply(rawGuide.replace(/\{pn\}/g, cmdLabel));
		}

		if (["-r", "-react", "-reaction"].includes(firstArg)) {
			const subCmd = safeStr(safeArgs[1]).toLowerCase();
			if (subCmd === "set") {
				return message.reply(getLang("inputEmoji"), (err, info) => {
					if (err || !info?.messageID) return;
					global.GoatBot.onReaction.set(info.messageID, {
						type: "setEmoji",
						commandName: commandName || "translate",
						messageID: info.messageID,
						authorID: event.senderID
					});
				});
			}

			const isEnable = subCmd === "on" ? true : subCmd === "off" ? false : null;
			if (isEnable === null) {
				return message.reply(getLang("invalidArgument"));
			}

			if (threadsData && threadId) {
				await threadsData.set(threadId, isEnable, "data.translate.autoTranslateWhenReaction");
			}
			return message.reply(
				isEnable ? getLang("turnOnTransWhenReaction") : getLang("turnOffTransWhenReaction")
			);
		}

		const fallbackLang = normalizeLangCode(global?.GoatBot?.config?.language || "fr");
		const threadLang =
			threadsData && threadId
				? safeStr(await threadsData.get(threadId, "data.lang"))
				: "";
		const defaultTargetLang = threadLang ? normalizeLangCode(threadLang) : fallbackLang;

		let content = "";
		let langCodeTrans = defaultTargetLang;

		if (event?.messageReply) {
			content = safeStr(event.messageReply.body);
			const rawArgsText = safeStr(safeArgs.join(" "));
			const sepMatch = rawArgsText.match(/(?:->|=>)\s*([a-zA-Z]{2,5})\s*$/);

			if (sepMatch) {
				langCodeTrans = normalizeLangCode(sepMatch[1]);
			} else if (safeArgs[0] && /^[a-zA-Z]{2,5}$/.test(safeStr(safeArgs[0]))) {
				langCodeTrans = normalizeLangCode(safeArgs[0]);
			}
		} else {
			const rawInput = safeStr(safeArgs.join(" "));
			const sepIndex =
				rawInput.lastIndexOf("->") !== -1
					? rawInput.lastIndexOf("->")
					: rawInput.lastIndexOf("=>");

			if (sepIndex !== -1) {
				const possibleLang = safeStr(rawInput.slice(sepIndex + 2));
				if (/^[a-zA-Z]{2,5}$/.test(possibleLang)) {
					langCodeTrans = normalizeLangCode(possibleLang);
					content = safeStr(rawInput.slice(0, sepIndex));
				} else {
					content = rawInput;
				}
			} else {
				content = rawInput;
			}
		}

		if (!content) {
			const botLang = normalizeLangCode(global?.GoatBot?.config?.language || "fr");
			const rawGuide = HELP_TEXT[botLang] || HELP_TEXT.fr;
			return message.reply(rawGuide.replace(/\{pn\}/g, cmdLabel));
		}

		return translateAndSendMessage(content, langCodeTrans, message, getLang);
	},

	onChat: async ({ event, threadsData }) => {
		const threadId = event?.threadID;
		const body = safeStr(event?.body);
		if (!threadId || !event?.messageID || !body || !threadsData) return;

		const autoEnabled = await threadsData.get(
			threadId,
			"data.translate.autoTranslateWhenReaction"
		);
		if (!autoEnabled) return;

		global.GoatBot.onReaction.set(event.messageID, {
			commandName: "translate",
			messageID: event.messageID,
			body,
			type: "translate"
		});
	},

	onReaction: async ({ message, Reaction, event, threadsData, getLang }) => {
		if (!Reaction || !event) return;
		const threadId = event.threadID;

		switch (Reaction.type) {
			case "setEmoji": {
				if (String(event.userID) !== String(Reaction.authorID)) return;
				const emoji = safeStr(event.reaction);
				if (!emoji) return;

				if (threadsData && threadId) {
					await threadsData.set(threadId, emoji, "data.translate.emojiTranslate");
				}
				return message.reply(getLang("emojiSet", emoji), () => {
					if (typeof message.unsend === "function") {
						message.unsend(Reaction.messageID);
					}
					global.GoatBot?.onReaction?.delete(Reaction.messageID);
				});
			}

			case "translate": {
				const configuredEmoji =
					threadsData && threadId
						? safeStr(await threadsData.get(threadId, "data.translate.emojiTranslate"))
						: "";
				const emojiTrans = configuredEmoji || defaultEmojiTranslate;

				if (safeStr(event.reaction) === emojiTrans) {
					const threadLang =
						threadsData && threadId
							? safeStr(await threadsData.get(threadId, "data.lang"))
							: "";
					const langCodeTrans = threadLang
						? normalizeLangCode(threadLang)
						: normalizeLangCode(global?.GoatBot?.config?.language || "fr");
					const content = safeStr(Reaction.body);

					global.GoatBot?.onReaction?.delete(Reaction.messageID);
					if (content) {
						return translateAndSendMessage(content, langCodeTrans, message, getLang);
					}
				}
				break;
			}
		}
	}
};

async function translateViaGoogleGtx(text, targetLang) {
	const res = await axios.get("https://translate.googleapis.com/translate_a/single", {
		params: {
			client: "gtx",
			sl: "auto",
			tl: targetLang,
			dt: "t",
			q: text
		},
		timeout: 12000,
		headers: {
			"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
		}
	});

	const segments = Array.isArray(res?.data?.[0]) ? res.data[0] : [];
	const translatedText = segments
		.map((item) => (Array.isArray(item) && item[0] ? String(item[0]) : ""))
		.join("");

	const detectedLang = normalizeLangCode(res?.data?.[2] || "auto");
	if (isInvalidTranslationText(translatedText)) {
		throw new Error("Réponse Google GTX vide ou invalide");
	}

	return {
		text: safeStr(translatedText),
		lang: detectedLang
	};
}

async function translateViaGoogleClient2(text, targetLang) {
	const res = await axios.get("https://clients5.google.com/translate_a/t", {
		params: {
			client: "dict-chrome-ex",
			sl: "auto",
			tl: targetLang,
			q: text
		},
		timeout: 12000,
		headers: {
			"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
		}
	});

	let translatedText = "";
	let detectedLang = "auto";

	if (Array.isArray(res?.data)) {
		if (Array.isArray(res.data[0])) {
			translatedText = safeStr(res.data[0][0]);
			detectedLang = normalizeLangCode(res.data[0][1] || "auto");
		} else if (typeof res.data[0] === "string") {
			translatedText = safeStr(res.data[0]);
		}
	} else if (res?.data && typeof res.data === "object") {
		translatedText = safeStr(res.data.sentences?.[0]?.trans || res.data.translation);
		detectedLang = normalizeLangCode(res.data.src || "auto");
	}

	if (isInvalidTranslationText(translatedText)) {
		throw new Error("Réponse Google clients5 vide ou invalide");
	}

	return {
		text: translatedText,
		lang: detectedLang
	};
}

async function translateViaMyMemory(text, targetLang) {
	const res = await axios.get("https://api.mymemory.translated.net/get", {
		params: {
			q: text,
			langpair: `autodetect|${targetLang}`
		},
		timeout: 12000,
		headers: { "User-Agent": "Mozilla/5.0" }
	});

	const translatedText = safeStr(res?.data?.responseData?.translatedText);
	if (isInvalidTranslationText(translatedText)) {
		throw new Error("Réponse MyMemory invalide ou limitée");
	}

	const detectedLang = normalizeLangCode(
		res?.data?.responseData?.detectedLanguage || "auto"
	);

	return {
		text: translatedText,
		lang: detectedLang
	};
}

async function translate(text, langCode) {
	const targetLang = normalizeLangCode(langCode);
	const providers = [
		{ name: "GoogleGTX", fn: () => translateViaGoogleGtx(text, targetLang) },
		{ name: "GoogleClients5", fn: () => translateViaGoogleClient2(text, targetLang) },
		{ name: "MyMemory", fn: () => translateViaMyMemory(text, targetLang) }
	];

	let lastError = null;
	for (const provider of providers) {
		try {
			const result = await provider.fn();
			if (result && !isInvalidTranslationText(result.text)) {
				return result;
			}
		} catch (err) {
			lastError = err;
			console.warn(`TRANSLATE [${provider.name}] FAILED:`, err?.message || err);
		}
	}

	throw lastError || new Error("Tous les services de traduction ont échoué");
}

async function translateAndSendMessage(content, langCodeTrans, message, getLang) {
	const targetLang = normalizeLangCode(langCodeTrans);
	try {
		const { text, lang } = await translate(content, targetLang);
		if (isInvalidTranslationText(text)) {
			return message.reply(getLang("errorTranslate"));
		}
		return message.reply(
			`${text}\n\n${getLang("translateTo", lang, targetLang)}`
		);
	} catch (err) {
		console.error("TRANSLATE ERROR:", err?.response?.data || err?.message || err);
		return message.reply(getLang("errorTranslate"));
	}
							}
				
