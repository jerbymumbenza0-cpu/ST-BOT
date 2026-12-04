const fs = require("fs");
const path = require("path");

module.exports = {
	config: {
		name: "groupavatar",
		aliases: ["setgroupavatar", "gcavatar", "setgcavatar", "photogc"],
		version: "1.0.0",
		author: "Pedro",
		countDown: 5,
		role: 0,
		category: "box chat",
		guide: {
			fr: "{pn} (en répondant à une photo ou avec une photo) : Change la photo du groupe"
		}
	},

	onStart: async function ({ api, event }) {
		const attachments =
			(event.messageReply && Array.isArray(event.messageReply.attachments) && event.messageReply.attachments.length > 0
				? event.messageReply.attachments
				: event.attachments) || [];

		const photo = attachments.find((a) => a.type === "photo" && a.url);
		if (!photo) {
			return api.sendMessage(
				"⚠️ Réponds à une image (ou envoie une image avec la commande) : `!groupavatar`",
				event.threadID,
				event.messageID
			);
		}

		const cacheDir = path.join(__dirname, "cache");
		if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
		const imgPath = path.join(cacheDir, `gc_avatar_${Date.now()}.jpg`);

		try {
			const res = await fetch(photo.url, { signal: AbortSignal.timeout(8000) });
			if (!res.ok) throw new Error("Échec du téléchargement de l'image.");
			const buf = Buffer.from(await res.arrayBuffer());
			await fs.promises.writeFile(imgPath, buf);

			const stream = fs.createReadStream(imgPath);
			if (typeof api.changeGroupImage === "function") {
				await api.changeGroupImage(stream, event.threadID);
			} else if (typeof api.changeThreadImage === "function") {
				await api.changeThreadImage(stream, event.threadID);
			} else {
				throw new Error("Aucune méthode changeGroupImage ou changeThreadImage disponible.");
			}

			return api.sendMessage(
				"✅ La photo du groupe a bien été changée !",
				event.threadID,
				event.messageID
			);
		} catch (err) {
			console.error("GROUPAVATAR ERROR:", err);
			return api.sendMessage(
				"❌ Impossible de changer la photo du groupe.",
				event.threadID,
				event.messageID
			);
		} finally {
			setTimeout(() => {
				if (fs.existsSync(imgPath)) fs.unlink(imgPath, () => {});
			}, 3000);
		}
	}
};
