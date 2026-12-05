const axios = require("axios");

const MAX_MESSAGE_LENGTH = 1800;
const CHUNK_DELAY_MS = 600;

function safeStr(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function splitLongText(text, limit = MAX_MESSAGE_LENGTH) {
	const clean = String(text || "").replace(/\r\n/g, "\n").trim();
	if (!clean) return [];
	if (clean.length <= limit) return [clean];

	const chunks = [];
	let current = "";
	const lines = clean.split("\n");

	for (const line of lines) {
		if (line.length > limit) {
			if (current.trim()) {
				chunks.push(current.trim());
				current = "";
			}
			for (let i = 0; i < line.length; i += limit) {
				chunks.push(line.slice(i, i + limit).trim());
			}
			continue;
		}

		const candidate = current ? `${current}\n${line}` : line;
		if (candidate.length > limit) {
			if (current.trim()) {
				chunks.push(current.trim());
			}
			current = line;
		} else {
			current = candidate;
		}
	}

	if (current.trim()) {
		chunks.push(current.trim());
	}

	return chunks.filter(Boolean);
}

function parseQuery(rawInput) {
	const input = safeStr(rawInput);
	if (!input) return { artist: "", title: "", raw: "" };

	const separators = [" - ", " – ", " — ", " | ", " : "];
	for (const sep of separators) {
		const idx = input.indexOf(sep);
		if (idx !== -1) {
			const left = safeStr(input.slice(0, idx));
			const right = safeStr(input.slice(idx + sep.length));
			if (left && right) {
				return { artist: left, title: right, raw: input };
			}
		}
	}

	return { artist: "", title: input, raw: input };
}

async function fetchFromLrclib({ artist, title, raw }) {
	try {
		if (artist && title) {
			const res = await axios.get("https://lrclib.net/api/get", {
				params: { artist_name: artist, track_name: title },
				timeout: 12000,
				headers: { "User-Agent": "GoatBot-Lyrics/1.2" }
			});
			const plain = safeStr(res?.data?.plainLyrics);
			if (plain) {
				return {
					title: safeStr(res.data.trackName) || title,
					artist: safeStr(res.data.artistName) || artist,
					lyrics: plain,
					source: "LRCLIB"
				};
			}
		}

		const searchRes = await axios.get("https://lrclib.net/api/search", {
			params: { q: raw },
			timeout: 12000,
			headers: { "User-Agent": "GoatBot-Lyrics/1.2" }
		});
		const list = Array.isArray(searchRes?.data) ? searchRes.data : [];
		const match = list.find((item) => safeStr(item?.plainLyrics));
		if (match) {
			return {
				title: safeStr(match.trackName) || title || raw,
				artist: safeStr(match.artistName) || artist || "Artiste inconnu",
				lyrics: safeStr(match.plainLyrics),
				source: "LRCLIB"
			};
		}
	} catch (_) {}

	return null;
}

async function fetchFromLyricsOvh({ artist, title }) {
	if (!artist || !title) return null;
	try {
		const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`;
		const res = await axios.get(url, {
			timeout: 12000,
			headers: { "User-Agent": "GoatBot-Lyrics/1.2" }
		});
		const lyrics = safeStr(res?.data?.lyrics);
		if (lyrics) {
			return {
				title,
				artist,
				lyrics: lyrics.replace(/\r\n/g, "\n"),
				source: "Lyrics.ovh"
			};
		}
	} catch (_) {}

	return null;
}

async function findLyrics(queryText) {
	const parsed = parseQuery(queryText);
	if (!parsed.raw) return null;

	const lrclibResult = await fetchFromLrclib(parsed);
	if (lrclibResult) return lrclibResult;

	const ovhResult = await fetchFromLyricsOvh(parsed);
	if (ovhResult) return ovhResult;

	return null;
}

function unsendSafe(api, messageID) {
	if (!messageID || typeof api?.unsendMessage !== "function") return;
	try {
		api.unsendMessage(messageID);
	} catch (_) {}
}

module.exports = {
	config: {
		name: "lyrics",
		aliases: ["ly", "paroles"],
		version: "1.2",
		author: "国︱PEDRI ぐ條",
		countDown: 5,
		role: 0,
		description: {
			en: "Get the full lyrics of a song across multiple messages if needed",
			fr: "Récupérer les paroles complètes d'une chanson en plusieurs messages si besoin"
		},
		category: "media",
		guide: {
			en: "   {pn} <artist - song>: Search lyrics by artist and title\n   {pn} <song>: Search lyrics by title\n   {pn} help: Show usage menu",
			fr: "   {pn} <artiste - titre> : chercher les paroles d'une chanson\n   {pn} <titre> : chercher par titre\n   {pn} help : afficher le menu d'aide"
		}
	},

	langs: {
		en: {
			noQuery: "❌ Please provide a song name or reply to a message.\nType `%1 help` for usage examples.",
			searching: "🎶 *Searching lyrics for* **%1**...",
			notFound: "❌ No lyrics found for **%1**.",
			errorFetch: "❌ Unable to fetch lyrics right now. Please try again later.",
			header: "🎵 **%1** — *%2*\n📌 Source: %3\n━━━━━━━━━━━━━━\n\n",
			partLabel: "📄 *Part %1/%2*\n\n"
		},
		fr: {
			noQuery: "❌ Indique un nom de chanson ou réponds à un message.\nTape `%1 help` pour voir les exemples.",
			searching: "🎶 *Recherche des paroles pour* **%1**...",
			notFound: "❌ Aucune parole trouvée pour **%1**.",
			errorFetch: "❌ Impossible de récupérer les paroles pour le moment, réessaie plus tard.",
			header: "🎵 **%1** — *%2*\n📌 Source : %3\n━━━━━━━━━━━━━━\n\n",
			partLabel: "📄 *Suite (%1/%2)*\n\n"
		}
	},

	onStart: async function ({ api, message, event, args, getLang, commandName, prefix }) {
		const safeArgs = Array.isArray(args) ? args : [];
		const cmdLabel = `${safeStr(prefix)}${commandName || "lyrics"}`;
		const firstArg = safeStr(safeArgs[0]).toLowerCase();

		if (["help", "aide", "menu", "?"].includes(firstArg)) {
			const helpMsg =
				"🎶 **Guide de la commande Lyrics**\n" +
				"━━━━━━━━━━━━━━\n" +
				`• **Artiste + titre :** \`${cmdLabel} Adele - Hello\`\n` +
				`• **Titre seul :** \`${cmdLabel} Shape of You\`\n` +
				`• **Par réponse :** Réponds à un message contenant un titre avec \`${cmdLabel}\`\n` +
				`• **Alias :** \`ly\`, \`paroles\``;
			return message.reply(helpMsg);
		}

		const queryText = safeStr(safeArgs.join(" ")) || safeStr(event?.messageReply?.body);
		if (!queryText) {
			return message.reply(getLang("noQuery", cmdLabel));
		}

		const loadingMsg = await message.reply(getLang("searching", queryText));
		const loadingMessageID = loadingMsg?.messageID;

		try {
			const result = await findLyrics(queryText);

			if (!result || !result.lyrics) {
				unsendSafe(api, loadingMessageID);
				return message.reply(getLang("notFound", queryText));
			}

			const header = getLang("header", result.title, result.artist, result.source);
			const lyricChunks = splitLongText(result.lyrics, MAX_MESSAGE_LENGTH - header.length);
			const totalParts = lyricChunks.length;

			for (let i = 0; i < totalParts; i++) {
				const chunk = lyricChunks[i];
				const msgContent =
					i === 0
						? `${header}${totalParts > 1 ? getLang("partLabel", 1, totalParts) : ""}${chunk}`
						: `${getLang("partLabel", i + 1, totalParts)}${chunk}`;

				await message.reply(msgContent);
				if (i < totalParts - 1) {
					await sleep(CHUNK_DELAY_MS);
				}
			}

			unsendSafe(api, loadingMessageID);
		} catch (err) {
			unsendSafe(api, loadingMessageID);
			console.error("LYRICS COMMAND ERROR:", err?.message || err);
			return message.reply(getLang("errorFetch"));
		}
	}
};
		
