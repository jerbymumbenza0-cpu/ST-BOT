if (!global.client) {
	global.client = {};
}
if (!global.client.busyList) {
	global.client.busyList = {};
}

function safeStr(val) {
	if (val === null || val === undefined) return "";
	return String(val).trim();
}

function cleanMentionName(rawName, userID) {
	const cleaned = safeStr(rawName).replace(/^@+/, "").trim();
	return cleaned || String(userID || "Utilisateur");
}

async function getUserDataSafe(usersData, userID) {
	if (!usersData || typeof usersData.get !== "function") {
		return {};
	}
	const res = await usersData.get(userID);
	if (!res || typeof res !== "object") {
		return {};
	}
	if (res.data && typeof res.data === "object") {
		return res.data;
	}
	return res;
}

async function getBusyStatus(userID, usersData) {
	const id = safeStr(userID);
	if (!id) return { isBusy: false, reason: "" };

	const allUsers = Array.isArray(global?.db?.allUserData) ? global.db.allUserData : [];
	const found = allUsers.find((item) => safeStr(item?.userID) === id);

	if (found && found.data && typeof found.data === "object") {
		if (Object.prototype.hasOwnProperty.call(found.data, "busy") && found.data.busy !== undefined && found.data.busy !== null) {
			return {
				isBusy: true,
				reason: safeStr(found.data.busy)
			};
		}
	}

	const userData = await getUserDataSafe(usersData, id);
	if (Object.prototype.hasOwnProperty.call(userData, "busy") && userData.busy !== undefined && userData.busy !== null) {
		return {
			isBusy: true,
			reason: safeStr(userData.busy)
		};
	}

	return { isBusy: false, reason: "" };
}

async function runBusyStart({ args, message, event, getLang, usersData }) {
	const senderID = safeStr(event?.senderID);
	if (!senderID) return;

	const safeArgs = Array.isArray(args) ? args : [];
	const firstArg = safeStr(safeArgs[0]).toLowerCase();

	if (firstArg === "off") {
		const currentData = await getUserDataSafe(usersData, senderID);
		const updatedData = { ...currentData };
		delete updatedData.busy;

		if (usersData && typeof usersData.set === "function") {
			await usersData.set(senderID, updatedData, "data");
		}
		delete global.client.busyList[senderID];
		return message.reply(getLang("turnedOff"));
	}

	const reason = safeStr(safeArgs.join(" "));
	if (usersData && typeof usersData.set === "function") {
		await usersData.set(senderID, reason, "data.busy");
	}
	global.client.busyList[senderID] = reason;

	return message.reply(
		reason
			? getLang("turnedOnWithReason", reason)
			: getLang("turnedOnWithoutReason")
	);
}

async function runBusyChat({ event, message, getLang, usersData }) {
	const mentions = event?.mentions;
	if (!mentions || typeof mentions !== "object") return;

	const mentionedIDs = Object.keys(mentions);
	if (!mentionedIDs.length) return;

	for (const userID of mentionedIDs) {
		const status = await getBusyStatus(userID, usersData);
		if (status.isBusy) {
			const displayName = cleanMentionName(mentions[userID], userID);
			return message.reply(
				status.reason
					? getLang("alreadyOnWithReason", displayName, status.reason)
					: getLang("alreadyOn", displayName)
			);
		}
	}
}

module.exports = {
	config: {
		name: "busy",
		version: "1.7",
		author: "NTKhang",
		countDown: 5,
		role: 0,
		description: {
			vi: "bật chế độ không làm phiền, khi bạn được tag bot sẽ thông báo",
			en: "turn on do not disturb mode, when you are tagged bot will notify",
			fr: "activer le mode ne pas déranger ; le bot préviendra si tu es mentionné"
		},
		category: "box chat",
		guide: {
			vi: "   {pn} [để trống | <lý do>]: bật chế độ không làm phiền"
				+ "\n   {pn} off: tắt chế độ không làm phiền",
			en: "   {pn} [empty | <reason>]: turn on do not disturb mode"
				+ "\n   {pn} off: turn off do not disturb mode",
			fr: "   {pn} [vide | <raison>] : activer le mode ne pas déranger"
				+ "\n   {pn} off : désactiver le mode ne pas déranger"
		}
	},

	langs: {
		vi: {
			turnedOff: "✅ | Đã tắt chế độ không làm phiền",
			turnedOn: "✅ | Đã bật chế độ không làm phiền",
			turnedOnWithReason: "✅ | Đã bật chế độ không làm phiền với lý do: %1",
			turnedOnWithoutReason: "✅ | Đã bật chế độ không làm phiền",
			alreadyOn: "Hiện tại người dùng %1 đang bận",
			alreadyOnWithReason: "Hiện tại người dùng %1 đang bận với lý do: %2"
		},
		en: {
			turnedOff: "✅ | Do not disturb mode has been turned off",
			turnedOn: "✅ | Do not disturb mode has been turned on",
			turnedOnWithReason: "✅ | Do not disturb mode has been turned on with reason: %1",
			turnedOnWithoutReason: "✅ | Do not disturb mode has been turned on",
			alreadyOn: "User %1 is currently busy",
			alreadyOnWithReason: "User %1 is currently busy with reason: %2"
		},
		fr: {
			turnedOff: "✅ | Mode ne pas déranger désactivé",
			turnedOn: "✅ | Mode ne pas déranger activé",
			turnedOnWithReason: "✅ | Mode ne pas déranger activé — raison : %1",
			turnedOnWithoutReason: "✅ | Mode ne pas déranger activé",
			alreadyOn: "L'utilisateur %1 est actuellement occupé",
			alreadyOnWithReason: "L'utilisateur %1 est actuellement occupé — raison : %2"
		}
	},

	onStart: async function ({ args, message, event, getLang, usersData }) {
		return runBusyStart({ args, message, event, getLang, usersData });
	},

	ST: async function ({ args, message, event, getLang, usersData }) {
		return runBusyStart({ args, message, event, getLang, usersData });
	},

	onChat: async function ({ event, message, getLang, usersData }) {
		return runBusyChat({ event, message, getLang, usersData });
	}
};
