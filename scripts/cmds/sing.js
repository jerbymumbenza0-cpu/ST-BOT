const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

const TMP_DIR = path.join(__dirname, "tmp");

function cleanFileName(name = "audio") {
	return (
		String(name)
			.replace(/[\\/:*?"<>|]/g, "")
			.replace(/\s+/g, "_")
			.slice(0, 60) || "audio"
	);
}

function getCustomEndpoints() {
	const list = [];
	if (process.env.SING_API_URL) list.push(String(process.env.SING_API_URL).trim());
	if (process.env.SING_ENDPOINTS) {
		try {
			const parsed = JSON.parse(process.env.SING_ENDPOINTS);
			if (Array.isArray(parsed)) list.push(...parsed.map((u) => String(u).trim()));
		} catch (_) {}
	}
	return list.filter(Boolean);
}

async function downloadToFile(url, outPath) {
	const res = await axios.get(url, {
		responseType: "stream",
		timeout: 60000,
		maxRedirects: 5
	});

	const writer = fs.createWriteStream(outPath);
	res.data.pipe(writer);

	await new Promise((resolve, reject) => {
		writer.on("finish", resolve);
		writer.on("error", reject);
		res.data.on("error", reject);
	});

	const stat = await fs.stat(outPath);
	if (!stat.size || stat.size < 1024) {
		throw new Error("Fichier audio vide ou inaccessible.");
	}
	return outPath;
}

async function tryCustomEndpoints(query) {
	for (const base of getCustomEndpoints()) {
		const target = base.includes("{q}")
			? base.replace("{q}", encodeURIComponent(query))
			: `${base}${base.includes("?") ? "&" : "?"}q=${encodeURIComponent(query)}`;

		try {
			const { data } = await axios.get(target, { timeout: 25000 });
			const audioUrl =
				data?.url ||
				data?.downloadUrl ||
				data?.audioUrl ||
				data?.data?.url ||
				data?.result?.url;

			if (typeof audioUrl === "string" && /^https?:\/\//i.test(audioUrl)) {
				return {
					audioUrl,
					title: data?.title || data?.data?.title || query,
					source: "API perso (complet)"
				};
			}
		} catch (_) {}
	}
	return null;
}

async function tryInternetArchive(query) {
	const searchUrl =
		`https://archive.org/advancedsearch.php?q=${encodeURIComponent(`(${query}) AND mediatype:audio AND format:MP3`)}` +
		`&fl[]=identifier,title&rows=5&page=1&output=json`;

	const { data } = await axios.get(searchUrl, { timeout: 20000 });
	const docs = data?.response?.docs || [];

	for (const doc of docs) {
		if (!doc?.identifier) continue;
		try {
			const metaRes = await axios.get(
				`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`,
				{ timeout: 20000 }
			);
			const files = metaRes?.data?.result || [];
			const mp3 = files.find((f) => typeof f?.name === "string" && /\.mp3$/i.test(f.name));
			if (mp3) {
				const audioUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(mp3.name)}`;
				return {
					audioUrl,
					title: doc.title || mp3.name.replace(/\.mp3$/i, ""),
					source: "Internet Archive (complet)"
				};
			}
		} catch (_) {}
	}
	return null;
}

async function tryDeezerPreview(query) {
	const { data } = await axios.get(
		`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=1`,
		{ timeout: 15000 }
	);
	const track = data?.data?.[0];
	if (!track?.preview) return null;
	return {
		audioUrl: track.preview,
		title: `${track.artist?.name || "Inconnu"} - ${track.title || query}`,
		source: "Deezer (extrait 30s)"
	};
}

module.exports = {
	config: {
		name: "sing",
		version: "2.1.0",
		author: "GoatBot",
		countDown: 5,
		role: 0,
		description: {
			fr: "Envoie un morceau complet (lien direct, API perso, Internet Archive) ou extrait Deezer en secours"
		},
		category: "Media",
		guide: {
			fr:
				"   {pn} <lien direct .mp3/.m4a> : morceau complet\n"
				"   {pn} <titre> : cherche un complet puis fallback extrait 30s"
		}
	},

	onStart: async function ({ args, message }) {
		const query = (args || []).join(" ").trim();
		if (!query) {
			return message.reply("❌ Exemple : `sing https://exemple.com/titre.mp3` ou `sing lo-fi beats`");
		}

		const waitMsg = await message.reply(`🔎 Recherche de **${query}**...`);
		await fs.ensureDir(TMP_DIR);
		const filePath = path.join(TMP_DIR, `sing_${Date.now()}.mp3`);

		try {
			let picked = null;

			if (/^https?:\/\/.+\.(mp3|m4a|ogg|wav)(\?.*)?$/i.test(query)) {
				picked = { audioUrl: query, title: "audio_direct", source: "Lien direct (complet)" };
			} else {
				picked =
					(await tryCustomEndpoints(query)) ||
					(await tryInternetArchive(query)) ||
					(await tryDeezerPreview(query));
			}

			if (!picked?.audioUrl) {
				return message.reply("❌ Aucun flux audio trouvé.");
			}

			await downloadToFile(picked.audioUrl, filePath);

			const ext = picked.audioUrl.match(/\.(m4a|ogg|wav)(\?.*)?$/i)?.[1] || "mp3";
			const attachment = fs.createReadStream(filePath);
			attachment.path = `${cleanFileName(picked.title)}.${ext}`;

			await message.reply({
				body: `🎵 **${picked.title}**\n📡 Source : ${picked.source}`,
				attachment
			});
		} catch (err) {
			console.error("[SING ERROR]:", err?.message || err);
			await message.reply(`❌ Erreur : ${err?.message || "envoi impossible."}`);
		} finally {
			if (waitMsg?.messageID && typeof message.unsend === "function") {
				message.unsend(waitMsg.messageID).catch(() => {});
			}
			setTimeout(() => {
				fs.remove(filePath).catch(() => {});
			}, 3000);
		}
	}
};
