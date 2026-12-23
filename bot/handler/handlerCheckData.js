const { db, utils, GoatBot } = global;
const config = GoatBot?.config || {};
const log = utils?.log || console;
const getText = utils?.getText || ((_, key, v) => v || key);
const { creatingThreadData = [], creatingUserData = [] } = global.client?.database || {};

module.exports = async function (usersData, threadsData, event) {
	if (!event) return;

	const { threadID } = event;
	const senderID = event.senderID || event.author || event.userID;
	const temp = global.temp || (global.temp = {});
	const createThreadDataError = Array.isArray(temp.createThreadDataError)
		? temp.createThreadDataError
		: (temp.createThreadDataError = []);

	// ———————————— CHECK THREAD DATA ———————————— //
	if (threadID) {
		const isE2EEThreadID = typeof threadID === "string" && threadID.includes("@");
		if (!isE2EEThreadID) {
			try {
				if (!createThreadDataError.includes(threadID)) {
					const findInCreatingThreadData = creatingThreadData.find(t => t.threadID == threadID);
					if (!findInCreatingThreadData) {
						const allThreadData = global.db?.allThreadData || db?.allThreadData || [];
						if (!allThreadData.some(t => t.threadID == threadID)) {
							const threadData = await threadsData.create(threadID);
							log.info("DATABASE", `New Thread: ${threadID} | ${threadData?.threadName || "Unknown"} | ${config.database?.type || "unknown"}`);
						}
					}
					else if (findInCreatingThreadData.promise) {
						await findInCreatingThreadData.promise;
					}
				}
			}
			catch (err) {
				if (err?.name != "DATA_ALREADY_EXISTS") {
					if (!createThreadDataError.includes(threadID))
						createThreadDataError.push(threadID);
					log.err("DATABASE", getText("handlerCheckData", "cantCreateThread", threadID), err);
				}
			}
		}
	}

	// ————————————— CHECK USER DATA ————————————— //
	if (senderID) {
		// Skip userID 0 (unreact events from Facebook API)
		if (senderID === 0 || senderID === '0') {
			return;
		}
		if (typeof senderID === "string" && senderID.includes("@")) {
			return;
		}

		try {
			const findInCreatingUserData = creatingUserData.find(u => u.userID == senderID);
			if (!findInCreatingUserData) {
				const allUserData = db?.allUserData || global.db?.allUserData || [];
				if (!allUserData.some(u => u.userID == senderID)) {
					const userData = await usersData.create(senderID);
					log.info("DATABASE", `New User: ${senderID} | ${userData?.name || "Unknown"} | ${config.database?.type || "unknown"}`);
				}
			}
			else if (findInCreatingUserData.promise) {
				await findInCreatingUserData.promise;
			}
		}
		catch (err) {
			if (err?.name != "DATA_ALREADY_EXISTS")
				log.err("DATABASE", getText("handlerCheckData", "cantCreateUser", senderID), err);
		}
	}
};
