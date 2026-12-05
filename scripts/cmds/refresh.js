function safeStr(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function resolveUserTarget(args, event) {
	const mentions = event?.mentions && typeof event.mentions === "object"
		? Object.keys(event.mentions)
		: [];
	if (mentions.length > 0) {
		return safeStr(mentions[0]);
	}

	const secondArg = safeStr(args?.[1]);
	if (secondArg) {
		return secondArg;
	}

	return safeStr(event?.senderID);
}

function formatThreadSummary(info, targetID) {
	const data = info && typeof info === "object" ? info : {};
	const name = safeStr(data.threadName || data.name) || "Sans nom";
	const membersCount = Array.isArray(data.userInfo)
		? data.userInfo.length
		: Array.isArray(data.participantIDs)
			? data.participantIDs.length
			: Array.isArray(data.members)
				? data.members.length
				: null;
	const adminsCount = Array.isArray(data.adminIDs) ? data.adminIDs.length : null;
	const emoji = safeStr(data.emoji);

	const lines = [
		`• **ID :** ${targetID}`,
		`• **Nom :** ${name}`
	];
	if (membersCount !== null) lines.push(`• **Membres :** ${membersCount}`);
	if (adminsCount !== null) lines.push(`• **Admins :** ${adminsCount}`);
	if (emoji) lines.push(`• **Emoji :** ${emoji}`);
	return lines.join("\n");
}

function formatUserSummary(info, targetID) {
	const data = info && typeof info === "object" ? info : {};
	const name = safeStr(data.name || data.userName || data.fullName) || "Utilisateur";
	const vanity = safeStr(data.vanity);
	const gender = data.gender === 1
		? "Femme"
		: data.gender === 2
			? "Homme"
			: "";

	const lines = [
		`• **ID :** ${targetID}`,
		`• **Nom :** ${name}`
	];
	if (vanity) lines.push(`• **Pseudo / Slug :** ${vanity}`);
	if (gender) lines.push(`• **Genre :** ${gender}`);
	return lines.join("\n");
}

async function runRefresh({ args, threadsData, message, event, usersData, getLang }) {
	const safeArgs = Array.isArray(args) ? args : [];
	const mode = safeStr(safeArgs[0]).toLowerCase();
	const currentThreadID = safeStr(event?.threadID);
	const currentSenderID = safeStr(event?.senderID);

	if (mode === "group" || mode === "thread") {
		const targetID = safeStr(safeArgs[1]) || currentThreadID;
		if (!targetID) {
			return message.reply(getLang("errorRefreshMyThread"));
		}

		try {
			if (!threadsData || typeof threadsData.refreshInfo !== "function") {
				throw new Error("threadsData.refreshInfo indisponible");
			}
			const updatedInfo = await threadsData.refreshInfo(targetID);
			const baseMsg = targetID === currentThreadID
				? getLang("refreshMyThreadSuccess")
				: getLang("refreshThreadTargetSuccess", targetID);
			const summary = formatThreadSummary(updatedInfo, targetID);

			return message.reply(`${baseMsg}\n\n📋 **Résumé :**\n${summary}`);
		} catch (error) {
			console.error("REFRESH THREAD ERROR:", error?.message || error);
			return message.reply(
				targetID === currentThreadID
					? getLang("errorRefreshMyThread")
					: getLang("errorRefreshThreadTarget", targetID)
			);
		}
	}

	if (mode === "user") {
		const targetID = resolveUserTarget(safeArgs, event);
		if (!targetID) {
			return message.reply(getLang("errorRefreshMyUser"));
		}

		try {
			if (!usersData || typeof usersData.refreshInfo !== "function") {
				throw new Error("usersData.refreshInfo indisponible");
			}
			const updatedInfo = await usersData.refreshInfo(targetID);
			const baseMsg = targetID === currentSenderID
				? getLang("refreshMyUserSuccess")
				: getLang("refreshUserTargetSuccess", targetID);
			const summary = formatUserSummary(updatedInfo, targetID);

			return message.reply(`${baseMsg}\n\n📋 **Résumé :**\n${summary}`);
		} catch (error) {
			console.error("REFRESH USER ERROR:", error?.message || error);
			return message.reply(
				targetID === currentSenderID
					? getLang("errorRefreshMyUser")
					: getLang("errorRefreshUserTarget", targetID)
			);
		}
	}

	if (typeof message?.SyntaxError === "function") {
		return message.SyntaxError();
	}
	return message.reply(
		"❌ Syntaxe invalide. Utilise : `refresh group [threadID]` ou `refresh user [userID | @tag]`."
	);
}

module.exports = {
	config: {
		name: "refresh",
		version: "1.4.0",
		author: "NTKhang",
		countDown: 60,
		role: 0,
		description: {
			vi: "làm mới thông tin nhóm chat hoặc người dùng",
			en: "refresh information of group chat or user",
			fr: "actualiser les informations d'un groupe ou d'un utilisateur"
		},
		category: "box chat",
		guide: {
			vi: "   {pn} [thread | group]: làm mới thông tin nhóm chat của bạn"
				+ "\n   {pn} group <threadID>: làm mới thông tin nhóm chat theo ID"
				+ "\n\n   {pn} user: làm mới thông tin người dùng của bạn"
				+ "\n   {pn} user [<userID> | @tag]: làm mới thông tin người dùng theo ID",
			en: "   {pn} [thread | group]: refresh information of your group chat"
				+ "\n   {pn} group <threadID>: refresh information of group chat by ID"
				+ "\n\n   {pn} user: refresh information of your user"
				+ "\n   {pn} user [<userID> | @tag]: refresh information of user by ID",
			fr: "   {pn} [thread | group] : actualiser les infos du groupe actuel"
				+ "\n   {pn} group <threadID> : actualiser les infos d'un groupe par ID"
				+ "\n\n   {pn} user : actualiser tes propres informations"
				+ "\n   {pn} user [<userID> | @tag] : actualiser les infos d'un utilisateur"
		}
	},

	langs: {
		vi: {
			refreshMyThreadSuccess: "✅ | Đã làm mới thông tin nhóm chat của bạn thành công!",
			refreshThreadTargetSuccess: "✅ | Đã làm mới thông tin nhóm chat %1 thành công!",
			errorRefreshMyThread: "❌ | Đã xảy ra lỗi không thể làm mới thông tin nhóm chat của bạn",
			errorRefreshThreadTarget: "❌ | Đã xảy ra lỗi không thể làm mới thông tin nhóm chat %1",
			refreshMyUserSuccess: "✅ | Đã làm mới thông tin người dùng của bạn thành công!",
			refreshUserTargetSuccess: "✅ | Đã làm mới thông tin người dùng %1 thành công!",
			errorRefreshMyUser: "❌ | Đã xảy ra lỗi không thể làm mới thông tin người dùng của bạn",
			errorRefreshUserTarget: "❌ | Đã xảy ra lỗi không thể làm mới thông tin người dùng %1"
		},
		en: {
			refreshMyThreadSuccess: "✅ | Refresh information of your group chat successfully!",
			refreshThreadTargetSuccess: "✅ | Refresh information of group chat %1 successfully!",
			errorRefreshMyThread: "❌ | Error when refresh information of your group chat",
			errorRefreshThreadTarget: "❌ | Error when refresh information of group chat %1",
			refreshMyUserSuccess: "✅ | Refresh information of your user successfully!",
			refreshUserTargetSuccess: "✅ | Refresh information of user %1 successfully!",
			errorRefreshMyUser: "❌ | Error when refresh information of your user",
			errorRefreshUserTarget: "❌ | Error when refresh information of user %1"
		},
		fr: {
			refreshMyThreadSuccess: "✅ | Informations du groupe actualisées avec succès !",
			refreshThreadTargetSuccess: "✅ | Informations du groupe %1 actualisées avec succès !",
			errorRefreshMyThread: "❌ | Impossible d'actualiser les informations de ce groupe",
			errorRefreshThreadTarget: "❌ | Impossible d'actualiser les informations du groupe %1",
			refreshMyUserSuccess: "✅ | Tes informations utilisateur ont été actualisées avec succès !",
			refreshUserTargetSuccess: "✅ | Informations de l'utilisateur %1 actualisées avec succès !",
			errorRefreshMyUser: "❌ | Impossible d'actualiser tes informations utilisateur",
			errorRefreshUserTarget: "❌ | Impossible d'actualiser les informations de l'utilisateur %1"
		}
	},

	onStart: async function ({ args, threadsData, message, event, usersData, getLang }) {
		return runRefresh({ args, threadsData, message, event, usersData, getLang });
	},

	ST: async function ({ args, threadsData, message, event, usersData, getLang }) {
		return runRefresh({ args, threadsData, message, event, usersData, getLang });
	}
};
