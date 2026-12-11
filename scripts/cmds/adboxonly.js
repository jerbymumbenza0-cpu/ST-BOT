function normalizeId(val) {
	if (val === null || val === undefined) return "";
	return String(val).replace(/[^\d]/g, "").trim();
}

module.exports = {
	config: {
		name: "onlyadminbox",
		aliases: ["onlyadbox", "adboxonly", "adminboxonly"],
		version: "1.5",
		author: "NTKhang",
		countDown: 5,
		role: 2,
		description: {
			vi: "bật/tắt chế độ chỉ quản trị của viên nhóm mới có thể sử dụng bot",
			en: "turn on/off only admin box can use bot",
			fr: "activer/désactiver le mode réservé aux admins du groupe"
		},
		category: "box chat",
		guide: {
			vi: "   {pn} [on | off]: bật/tắt chế độ chỉ quản trị viên nhóm mới có thể sử dụng bot"
				+ "\n   {pn} noti [on | off]: bật/tắt thông báo khi người dùng không phải là quản trị viên nhóm sử dụng bot",
			en: "   {pn} [on | off]: turn on/off the mode only admin of group can use bot"
				+ "\n   {pn} noti [on | off]: turn on/off the notification when user is not admin of group use bot",
			fr: "   {pn} [on | off] : activer/désactiver le mode admins du groupe uniquement"
				+ "\n   {pn} noti [on | off] : activer/désactiver la notification pour les non-admins"
		}
	},

	langs: {
		vi: {
			turnedOn: "Đã bật chế độ chỉ quản trị viên nhóm mới có thể sử dụng bot",
			turnedOff: "Đã tắt chế độ chỉ quản trị viên nhóm mới có thể sử dụng bot",
			turnedOnNoti: "Đã bật thông báo khi người dùng không phải là quản trị viên nhóm sử dụng bot",
			turnedOffNoti: "Đã tắt thông báo khi người dùng không phải là quản trị viên nhóm sử dụng bot",
			syntaxError: "Sai cú pháp, chỉ có thể dùng {pn} on hoặc {pn} off"
		},
		en: {
			turnedOn: "Turned on the mode only admin of group can use bot",
			turnedOff: "Turned off the mode only admin of group can use bot",
			turnedOnNoti: "Turned on the notification when user is not admin of group use bot",
			turnedOffNoti: "Turned off the notification when user is not admin of group use bot",
			syntaxError: "Syntax error, only use {pn} on or {pn} off"
		},
		fr: {
			turnedOn: "Mode réservé aux admins du groupe ACTIVÉ.",
			turnedOff: "Mode réservé aux admins du groupe DÉSACTIVÉ.",
			turnedOnNoti: "Notification pour les non-admins ACTIVÉE.",
			turnedOffNoti: "Notification pour les non-admins DÉSACTIVÉE.",
			syntaxError: "Syntaxe invalide : utilisez {pn} on ou {pn} off (ou {pn} noti on/off)."
		}
	},

	onStart: async function ({ args, message, event, threadsData, getLang }) {
		const threadID = normalizeId(event?.threadID);
		if (!threadID) {
			return message.reply("❌ Thread ID introuvable.");
		}

		const safeArgs = Array.isArray(args) ? args.map((a) => String(a).trim().toLowerCase()) : [];
		let isSetNoti = false;
		let keySetData = "data.onlyAdminBox";
		let indexGetVal = 0;

		if (safeArgs[0] === "noti") {
			isSetNoti = true;
			indexGetVal = 1;
			keySetData = "data.hideNotiMessageOnlyAdminBox";
		}

		let value;
		if (safeArgs[indexGetVal] === "on" || safeArgs[indexGetVal] === "true" || safeArgs[indexGetVal] === "1") {
			value = true;
		} else if (safeArgs[indexGetVal] === "off" || safeArgs[indexGetVal] === "false" || safeArgs[indexGetVal] === "0") {
			value = false;
		} else {
			const errMsg = typeof getLang === "function"
				? getLang("syntaxError")
				: "Syntax error, only use onlyadminbox on or off";
			return message.reply(errMsg);
		}

		const dataToSave = isSetNoti ? !value : value;
		await threadsData.set(threadID, dataToSave, keySetData);

		const langKey = isSetNoti
			? (value ? "turnedOnNoti" : "turnedOffNoti")
			: (value ? "turnedOn" : "turnedOff");

		if (typeof getLang === "function") {
			return message.reply(getLang(langKey));
		}

		const fallbackMessages = {
			turnedOn: "Turned on the mode only admin of group can use bot",
			turnedOff: "Turned off the mode only admin of group can use bot",
			turnedOnNoti: "Turned on the notification when user is not admin of group use bot",
			turnedOffNoti: "Turned off the notification when user is not admin of group use bot"
		};
		return message.reply(fallbackMessages[langKey]);
	}
};
			
