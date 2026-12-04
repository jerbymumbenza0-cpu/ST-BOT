module.exports = {
	config: {
		name: "groupname",
		aliases: ["setgroupname", "namegc"],
		version: "1.0.0",
		author: "Pedro",
		countDown: 3,
		role: 0,
		category: "box chat",
		guide: {
			fr: "{pn} <nouveau nom> : Change le nom du groupe"
		}
	},

	onStart: async function ({ api, event, args }) {
		const name = args.join(" ").trim();
		if (!name) {
			return api.sendMessage("⚠️ Écris un nom. Exemple : !groupname Les Ninjas", event.threadID, event.messageID);
		}

		try {
			if (typeof api.setTitle === "function") {
				await api.setTitle(name, event.threadID);
			} else if (typeof api.changeThreadTitle === "function") {
				await api.changeThreadTitle(name, event.threadID);
			}
			return api.sendMessage(`✅ Nom du groupe changé en : ${name}`, event.threadID, event.messageID);
		} catch (e) {
			console.error(e);
			return api.sendMessage("❌ Impossible de changer le nom du groupe.", event.threadID, event.messageID);
		}
	}
};
                             
