const fs = require("fs");
const path = require("path");

module.exports = {
	config: {
		name: "delghost",
		aliases: ["dg"],
		version: "2.2",
		author: "Pedro",
		countDown: 5,
		role: 2,
		description: {
			vi: "Xóa người dùng bị cấm hoặc không tồn tại khỏi dữ liệu",
			en: "Remove banned or non-existent users from database",
			fr: "Supprime les utilisateurs bannis ou inexistants de la base"
		},
		category: "Owner",
		guide: {
			vi: "   {pn}: xem trước\n   {pn} confirm: xóa khỏi usersData\n   {pn} id <uid1> <uid2> [confirm]",
			en: "   {pn}: preview\n   {pn} confirm: delete from usersData\n   {pn} id <uid1> <uid2> [confirm]",
			fr:
				"   {pn} : aperçu des comptes détectés\n"
				"   {pn} confirm : supprime de usersData\n"
				"   {pn} id <uid1> <uid2> [confirm] : cible des UIDs précis"
		}
	},

	onStart: async function ({ args, message, usersData }) {
		if (!usersData || typeof usersData.getAll !== "function") {
			return message.reply("❌ usersData.getAll est indisponible sur ce bot.");
		}

		const rawArgs = Array.isArray(args) ? [...args] : [];
		const confirm = rawArgs.some((a) => String(a).toLowerCase() === "confirm");
		const cleanArgs = rawArgs.filter((a) => String(a).toLowerCase() !== "confirm");
		const mode = (cleanArgs[0] || "preview").toLowerCase();

		let allUsers;
		try {
			allUsers = await usersData.getAll();
		} catch (err) {
			return message.reply(`❌ Erreur lecture usersData : ${err.message}`);
		}

		// Certaines versions retournent un objet { [uid]: user } au lieu d'un tableau
		if (allUsers && !Array.isArray(allUsers) && typeof allUsers === "object") {
			allUsers = Object.entries(allUsers).map(([id, u]) => ({ userID: id, ...u }));
		}

		if (!Array.isArray(allUsers) || !allUsers.length) {
			return message.reply("ℹ️ Aucun utilisateur trouvé.");
		}

		const getUid = (u) => String(u?.userID || u?.id || u?._id || "").trim();

		let matches = [];
		if (mode === "id") {
			const ids = cleanArgs.slice(1).map((x) => String(x).trim()).filter(Boolean);
			if (!ids.length) {
				return message.reply("❌ Exemple : !dg id 100012345 confirm");
			}
			matches = allUsers.filter((u) => ids.includes(getUid(u)));
		} else {
			matches = allUsers.filter((u) => {
				const name = String(u?.name || "").toLowerCase().trim();
				const banned = Boolean(u?.banned?.status || u?.isBanned || u?.data?.banned);
				const deadName =
					!name ||
					name.includes("utilisateur(ice) facebook") ||
					name.includes("facebook user") ||
					name === "utilisateur facebook" ||
					name === "deleted user";
				return banned || deadName;
			});
		}

		if (!matches.length) {
			return message.reply("✅ Aucun compte banni ou inexistant trouvé.");
		}

		if (!confirm) {
			const preview = matches
				.slice(0, 15)
				.map((u) => `• ${u.name || "Sans nom"} (${getUid(u)})`)
				.join("\n");

			const extra = matches.length > 15 ? `\n... et ${matches.length - 15} autre(s)` : "";

			return message.reply(
				`🔎 ${matches.length} compte(s) trouvé(s)\n\n` +
				`${preview}${extra}\n\n` +
				`Tape : !dg confirm`
			);
		}

		const backupDir = path.join(process.cwd(), "backups");
		fs.mkdirSync(backupDir, { recursive: true });
		const backupFile = path.join(backupDir, `delghost_${Date.now()}.json`);
		fs.writeFileSync(backupFile, JSON.stringify(matches, null, 2), "utf8");

		let deleted = 0;
		let failed = 0;

		for (const u of matches) {
			const uid = getUid(u);
			if (!uid) continue;

			try {
				if (typeof usersData.remove === "function") {
					await usersData.remove(uid);
					deleted++;
				} else if (typeof usersData.delete === "function") {
					await usersData.delete(uid);
					deleted++;
				} else {
					failed++;
				}
			} catch (_) {
				failed++;
			}
		}

		return message.reply(
			`🗑️ Terminé : ${deleted} supprimé(s), ${failed} échec(s).\n` +
			`💾 Backup : ${path.basename(backupFile)}`
		);
	}
};
