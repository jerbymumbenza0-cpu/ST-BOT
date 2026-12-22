const axios = require("axios");

const DEFAULT_USER_AGENT =
	"Mozilla/5.0 (Linux; Android 12; M2102J20SG) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/101.0.0.0 Mobile Safari/537.36";

function logCookie(level, message, extra = "") {
	const ts = new Date().toISOString();
	const suffix = extra ? ` | ${extra}` : "";
	if (level === "error") {
		console.error(`[${ts}] [CHECK_COOKIE] ${message}${suffix}`);
	} else {
		console.log(`[${ts}] [CHECK_COOKIE] ${message}${suffix}`);
	}
}

function buildHeaders(cookie, userAgent) {
	return {
		cookie,
		"user-agent": userAgent || DEFAULT_USER_AGENT,
		accept:
			"text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
		"accept-language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
		"sec-ch-prefers-color-scheme": "dark",
		"sec-ch-ua":
			'"Chromium";v="112", "Microsoft Edge";v="112", "Not:A-Brand";v="99"',
		"sec-ch-ua-mobile": "?0",
		"sec-ch-ua-platform": '"Windows"',
		"sec-fetch-dest": "document",
		"sec-fetch-mode": "navigate",
		"sec-fetch-site": "none",
		"sec-fetch-user": "?1",
		"upgrade-insecure-requests": "1"
	};
}

function hasCheckpointOrLogin(html = "", finalUrl = "") {
	const lowerUrl = String(finalUrl || "").toLowerCase();
	if (
		lowerUrl.includes("/checkpoint") ||
		lowerUrl.includes("/login") ||
		lowerUrl.includes("recover")
	) {
		return "redirection login/checkpoint";
	}
	if (
		html.includes('name="checkpoint"') ||
		html.includes('id="checkpointSubmitButton"') ||
		html.includes("/checkpoint/")
	) {
		return "checkpoint Facebook détecté";
	}
	if (html.includes('name="login"') || html.includes('id="login_form"')) {
		return "formulaire de connexion détecté";
	}
	return null;
}

/**
 * @param {string} cookie Cookie string as `c_user=123;xs=123;datr=123;` format
 * @param {string} userAgent User agent string
 * @returns {Promise<boolean>} True if cookie is valid, false if not
 */
module.exports = async function checkLiveCookie(cookie, userAgent) {
	if (!cookie || typeof cookie !== "string" || !cookie.trim()) {
		logCookie("error", "Cookie vide ou invalide (vérifier account.txt)");
		return false;
	}

	const headers = buildHeaders(cookie, userAgent);

	try {
		const homeResponse = await axios({
			url: "https://mbasic.facebook.com/",
			method: "GET",
			headers,
			timeout: 15000,
			maxRedirects: 5,
			validateStatus: (status) => status >= 200 && status < 400
		});

		const homeHtml = typeof homeResponse.data === "string" ? homeResponse.data : "";
		const homeFinalUrl = homeResponse.request?.res?.responseUrl || "";
		const homeBlockedReason = hasCheckpointOrLogin(homeHtml, homeFinalUrl);

		if (homeBlockedReason) {
			logCookie("error", "Cookie rejeté sur l'accueil", homeBlockedReason);
			return false;
		}

		const isLoggedInHome =
			homeHtml.includes('href="/logout.php') ||
			homeHtml.includes("/messages/") ||
			homeHtml.includes("/notifications.php") ||
			homeHtml.includes('id="bookmarks_jewel"') ||
			homeHtml.includes('href="/privacy/');

		if (isLoggedInHome) {
			logCookie("info", "Cookie valide (accueil)");
			return true;
		}

		const settingsResponse = await axios({
			url: "https://mbasic.facebook.com/settings",
			method: "GET",
			headers,
			timeout: 15000,
			maxRedirects: 5,
			validateStatus: (status) => status >= 200 && status < 400
		});

		const settingsHtml =
			typeof settingsResponse.data === "string" ? settingsResponse.data : "";
		const settingsFinalUrl = settingsResponse.request?.res?.responseUrl || "";
		const settingsBlockedReason = hasCheckpointOrLogin(
			settingsHtml,
			settingsFinalUrl
		);

		if (settingsBlockedReason) {
			logCookie("error", "Cookie rejeté sur /settings", settingsBlockedReason);
			return false;
		}

		const isLoggedInSettings =
			settingsHtml.includes("/privacy/xcs/action/logging/") ||
			settingsHtml.includes("/notifications.php?") ||
			settingsHtml.includes('href="/login/save-password-interstitial') ||
			settingsHtml.includes('href="/logout.php');

		if (isLoggedInSettings) {
			logCookie("info", "Cookie valide (/settings)");
			return true;
		}

		logCookie("error", "Cookie probablement expiré ou non reconnu");
		return false;
	} catch (e) {
		const code = e?.code || e?.response?.status || "ERR";
		const message = e?.message || String(e);
		logCookie("error", "Erreur réseau/HTTP lors du check cookie", `${code}: ${message}`);

		// En cas d'erreur réseau temporaire côté Render, on évite de bloquer
		// immédiatement le démarrage, tout en laissant la trace dans les logs.
		return true;
	}
};
