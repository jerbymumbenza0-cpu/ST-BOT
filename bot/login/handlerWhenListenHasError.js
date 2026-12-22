const axios = require("axios");

function filterAddress(address) {
	if (!address || typeof address !== "string") return [];
	return address
		.split(/[,;\s]/)
		.map(id => id.trim())
		.filter(id => id);
}

function formatError(error) {
	if (!error) return "Unknown error";
	if (typeof error === "string") return error;
	if (error.stack) return error.stack;
	if (error.message) return error.message;
	try {
		return JSON.stringify(error, null, 2);
	} catch {
		return String(error);
	}
}

// this is handler will run when listen has error (api.listenMqtt)
// such as when account is banned by facebook, password is changed, etc...
module.exports = async function ({
	api,
	threadModel,
	userModel,
	dashBoardModel,
	globalModel,
	threadsData,
	usersData,
	dashBoardData,
	globalData,
	error
}) {
	const { config, botID } = global.GoatBot || {};
	const { log } = global.utils || {};
	const configNotiWhenListenMqttError = config?.notiWhenListenMqttError || {};

	const ts = new Date().toISOString();
	const formattedError = formatError(error);
	const logErr = (tag, msg, extra = "") => {
		if (log?.err) {
			log.err(tag, msg, extra);
		} else {
			console.error(`[${ts}] [${tag}] ${msg}`, extra || "");
		}
	};

	logErr("LISTEN_MQTT_ERROR", `Bot ${botID || "unknown"}: ${formattedError}`);
	if (/cookie|login|checkpoint|auth|e2ee|mqtt|unauthorized|session/i.test(formattedError)) {
		logErr(
			"AUTH_E2EE_ALERT",
			"Erreur probable de session/cookie (account.txt) ou d'état E2EE. Vérifier la reconnexion."
		);
	}

	/* ___ Example send a MAIL to admin when bot has error ___ */
	if (configNotiWhenListenMqttError.gmail?.enable == true) {
		const { utils } = global;
		const { sendMail, Prism } = utils || {};
		let highlightCode = formattedError;
		if (sendMail && Prism) {
			if (typeof error === "object" && error && !error.stack) {
				highlightCode = Prism.highlight(
					JSON.stringify(error, null, 2),
					Prism.languages.json,
					"json"
				);
			} else if (error?.stack) {
				highlightCode = Prism.highlight(
					error.stack,
					Prism.languages.jsstacktrace,
					"jsstacktrace"
				);
			}

			const mailAddress = filterAddress(configNotiWhenListenMqttError.gmail.emailGetNoti);
			for (const mail of mailAddress) {
				if (!mail) continue;
				sendMail({
					to: mail,
					subject: "Report error when listen message in Goat Bot",
					text: formattedError,
					html: `<h2>Has error when listen message in Goat Bot id: ${botID}</h2><div><pre style="background:#272822;position: relative;padding: 1em 0 1em 1em;"><code style="color:#f8f8f2;background:#272822;text-shadow:0 1px rgba(0,0,0,.3);font-family:Consolas,Monaco,'Andale Mono','Ubuntu Mono',monospace;font-size:1em;text-align:left;">${highlightCode}</code></pre></div>`
				})
					.catch(err => logErr("handlerWhenListenHasError", "Can not send mail to admin", err));
			}
		}
	}

	/* ___ Example send a message to TELEGRAM when bot has error ___ */
	if (configNotiWhenListenMqttError.telegram?.enable == true) {
		const TELEBOT_TOKEN = configNotiWhenListenMqttError.telegram.botToken;
		const ADMIN_IDS_TELEGRAM = filterAddress(configNotiWhenListenMqttError.telegram.chatId);
		for (const ADMIN_ID_TELEGRAM of ADMIN_IDS_TELEGRAM) {
			if (!ADMIN_ID_TELEGRAM || !TELEBOT_TOKEN) continue;
			const MAX_LENGTH_TELEGRAM_MESSAGE = 4096;
			const message = `Has error when listen message in Goat Bot id: ${botID}:\n`;
			let messageError = `\`\`\`json\n${formattedError}\n\`\`\``;

			if (message.length + messageError.length > MAX_LENGTH_TELEGRAM_MESSAGE) {
				const lastString = "\n\n... (Too long to show)```";
				messageError =
					messageError.slice(
						0,
						MAX_LENGTH_TELEGRAM_MESSAGE - message.length - lastString.length
					) + lastString;
			}

			axios
				.post(
					`[https://api.telegram.org/bot$](https://api.telegram.org/bot$){TELEBOT_TOKEN}/sendMessage`,
					{
						chat_id: ADMIN_ID_TELEGRAM,
						text: message + messageError,
						parse_mode: "Markdown"
					},
					{ timeout: 10000 }
				)
				.catch(err =>
					logErr(
						"handlerWhenListenHasError",
						"Can not send message to telegram",
						err.response?.data || err.message
					)
				);
		}
	}

	/* ___ Example send a message to WEBHOOK DISCORD when bot has error ___ */
	if (configNotiWhenListenMqttError.discordHook?.enable == true) {
		const prefix = `**Has error when listen message in Goat Bot id: ${botID}:**\n\`\`\`json\n`;
		const suffix = "\n\`\`\``";
		const MAX_LENGTH_DISCORD_MESSAGE = 2000;
		let body = formattedError;

		if (prefix.length + body.length + suffix.length > MAX_LENGTH_DISCORD_MESSAGE) {
			const tail = "\n... (Too long to show)";
			const allowed = MAX_LENGTH_DISCORD_MESSAGE - prefix.length - suffix.length - tail.length;
			body = body.slice(0, Math.max(0, allowed)) + tail;
		}

		const jsonHook = {
			content: `${prefix}${body}${suffix}`,
			embeds: null,
			attachments: []
		};

		const webhookUrls = filterAddress(configNotiWhenListenMqttError.discordHook.webhookUrl);
		for (const WEBHOOK of webhookUrls) {
			if (!WEBHOOK) continue;
			axios
				.post(WEBHOOK, jsonHook, { timeout: 10000 })
				.catch(err =>
					logErr(
						"handlerWhenListenHasError",
						"Can not send message to discord webhook",
						err.response?.data || err.message
					)
				);
		}
	}
};
