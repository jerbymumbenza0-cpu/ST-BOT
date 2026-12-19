const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const ytSearch = require("yt-search");

const TMP_DIR = path.join(__dirname, "tmp");

function cleanFileName(name = "audio") {
	return String(name)
		.replace(/[\\/:*?"<>|]/g, "")
		.replace(/\s+/g, "_")
		.slice(0, 60) || "audio";
}

async function fetchAudioStreamUrl(videoUrl) {
	const endpoints = [
		`https://api.ryzendesu.vip/api/downloader/ytmp3?url=${encodeURIComponent(videoUrl)}`,
		`https://api.agatz.xyz/api/ytmp3?url=${encodeURIComponent(videoUrl)}`
	];

	for (const endpoint of endpoints) {
		try {
			const { data } = await axios.get(endpoint, { timeout: 20000 });
			const downloadUrl =
				data?.url ||
				data?.data?.url ||
				data?.data?.downloadUrl ||
				data?.result?.url ||
				data?.download_url;

			if (downloadUrl && typeof downloadUrl === "string") {
				return downloadUrl;
			}
		} catch (_) {
			// Essaie l'endpoint suivant
		}
	}

	return null;
}

module.exports = {
	config: {
		name: "sing",
		version: "1.0.0",
		author: "GoatBot",
		countDown: 5,
		role: 0,
		description: {
			vi: "Tải và phát nhạc từ YouTube",
			en: "Download and play music from YouTube",
			fr: "Télécharge et envoie une chanson depuis YouTube"
		},
		category: "Media",
		guide: {
			vi: "   {pn} <tên bài hát hoặc link>",
			en: "   {pn} <song name or link>",
			fr: "   {pn} <titre de la chanson ou lien>"
		}
	},

	onStart: async function ({ args, message }) {
		const query = (args || []).join(" ").trim();
		if (!query) {
			return message.reply("❌ Donne le titre d'une chanson ou un lien YouTube. Exemple : `sing calm down`");
		}

		const waitMsg = await message.reply(`🔎 Recherche de **${query}**...`);
		const filePath = path.join(TMP_DIR, `sing_${Date.now()}.mp3`);

		try {
			let video = null;

			if (/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(query)) {
				const idMatch = query.match(/(?:v=|youtu\.be\/|shorts\/)([a-zA-Z0-9_-]{11})/);
				const videoId = idMatch?.[1];
				if (videoId) {
					const info = await ytSearch({ videoId });
					video = info || { title: "Audio YouTube", url: query, timestamp: "?" };
				}
			} else {
				const search = await ytSearch(query);
				video = search?.videos?.[0] || null;
			}

			if (!video || !video.url) {
				return message.reply("❌ Aucun résultat trouvé sur YouTube.");
			}

			const audioUrl = await fetchAudioStreamUrl(video.url);
			if (!audioUrl) {
				return message.reply("⚠️ Impossible de récupérer le lien audio pour le moment (API externe indisponible).");
			}

			await fs.ensureDir(TMP_DIR);
			const response = await axios.get(audioUrl, {
				responseType: "stream",
				timeout: 60000
			});

			const writer = fs.createWriteStream(filePath);
			response.data.pipe(writer);

			await new Promise((resolve, reject) => {
				writer.on("finish", resolve);
				writer.on("error", reject);
				response.data.on("error", reject);
			});

			const stat = await fs.stat(filePath);
			if (!stat.size || stat.size < 1024) {
				throw new Error("Fichier audio vide ou corrompu");
			}

			const safeTitle = cleanFileName(video.title);
			const attachment = fs.createReadStream(filePath);
			attachment.path = `${safeTitle}.mp3`;

			await message.reply({
				body:
					`🎵 **${video.title}**\n` +
					`⏱️ Durée : ${video.timestamp || "N/A"}\n` +
					`🔗 ${video.url}`,
				attachment
			});
		} catch (err) {
			console.error("[SING ERROR]:", err?.message || err);
			await message.reply(`❌ Erreur lors de l'envoi audio : ${err?.message || "inconnue"}`);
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
