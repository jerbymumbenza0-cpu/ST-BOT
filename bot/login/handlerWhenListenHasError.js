const axios = require('axios');

function filterAddress(address) {
	if (!address || typeof address !== 'string') return [];
	return address.split(/[,;\s]/).map(id => id.trim()).filter(Boolean);
}

function formatError(error) {
	if (!error) return 'Unknown error';
	if (error instanceof Error) return error.stack || error.message;
	if (typeof error === 'object') {
		try {
			return JSON.stringify(error, null, 2);
		} catch (_) {
			return String(error);
		}
	}
	return String(error);
}

function isE2EEError(error) {
	const raw = formatError(error).toLowerCase();
	return raw.includes('e2ee') || raw.includes('labyrinth') || raw.includes('armadillo') || raw.includes('tincan');
}

// Handler exécuté lorsque api.listenMqtt rencontre une erreur
module.exports = async function ({ error }) {
	const goatBot = global.GoatBot || {};
	const config = goatBot.config || {};
	const botID = goatBot.botID || 'unknown';
	const log = global.utils?.log || console;
	const configNoti = config.notiWhenListenMqttError || {};
	const formattedError = formatError(error);
	const e2eeFlag = isE2EEError(error);

	if (log.warn) {
		log.warn('handlerWhenListenHasError', `E2EE error: ${e2eeFlag} \vert{}${formattedError.slice(0, 300)}`);
	}

	/* ___ Mail admin ___ */
	if (configNoti.gmail?.enable === true && global.utils?.sendMail) {
		const { sendMail, Prism } = global.utils;
		let highlightCode = formattedError;
		if (Prism?.highlight && Prism?.languages) {
			if (typeof error === 'object' && error !== null && !error.stack) {
				highlightCode = Prism.highlight(formattedError, Prism.languages.json, 'json');
			} else if (error?.stack && Prism.languages.jsstacktrace) {
				highlightCode = Prism.highlight(error.stack, Prism.languages.jsstacktrace, 'jsstacktrace');
			}
		}

		const mailAddress = filterAddress(configNoti.gmail.emailGetNoti);
		for (const mail of mailAddress) {
			sendMail({
				to: mail,
				subject: `Report error when listen message in Goat Bot${e2eeFlag ? ' [E2EE]' : ''}`,
				text: formattedError,
				html: `<h2>Has error when listen message in Goat Bot id: ${botID}</h2><pre style="background:#272822;color:#f8f8f2;padding:1em;"><code>${highlightCode}</code></pre>`
			}).catch(err => log.err?.('handlerWhenListenHasError', 'Can not send mail to admin', err) || console.error(err));
		}
	}

	/* ___ Telegram ___ */
	if (configNoti.telegram?.enable === true && configNoti.telegram.botToken) {
		const token = configNoti.telegram.botToken;
		const adminIds = filterAddress(configNoti.telegram.chatId);
		const prefix = `Has error when listen message in Goat Bot id: ${botID}${e2eeFlag ? ' [E2EE]' : ''}:\n`;
		const maxLen = 4096;

		for (const chatId of adminIds) {
			let body = `\`\`\`\n${formattedError}\n\`\`\``;
			if (prefix.length + body.length > maxLen) {
				const suffix = '\n... (Too long to show)\n```';
				body = body.slice(0, Math.max(0, maxLen - prefix.length - suffix.length)) + suffix;
			}

			axios.post(`[https://api.telegram.org/bot$](https://api.telegram.org/bot$){token}/sendMessage`, {
				chat_id: chatId,
				text: prefix + body,
				parse_mode: 'Markdown'
			}).catch(err => log.err?.('handlerWhenListenHasError', 'Can not send message to telegram', err?.response?.data || err?.message) || console.error(err));
		}
	}

	/* ___ Discord Webhook ___ */
	if (configNoti.discordHook?.enable === true) {
		const header = `**Has error when listen message in Goat Bot id: ${botID}${e2eeFlag ? ' [E2EE]' : ''}:**\n\`\`\`\n`;
		const footer = '\n```';
		const maxLen = 2000;
		let body = formattedError;

		if (header.length + body.length + footer.length > maxLen) {
			const cutNotice = '\n... (Too long to show)';
			body = body.slice(0, Math.max(0, maxLen - header.length - footer.length - cutNotice.length)) + cutNotice;
		}

		const payload = {
			content: header + body + footer,
			embeds: null,
			attachments: []
		};

		const webhookUrls = filterAddress(configNoti.discordHook.webhookUrl);
		for (const webhook of webhookUrls) {
			axios.post(webhook, payload)
				.catch(err => log.err?.('handlerWhenListenHasError', 'Can not send message to discord webhook', err?.response?.data || err?.message) || console.error(err));
		}
	}
};
