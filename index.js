const { spawn } = require("child_process");
const log = require("./logger/log.js");

let lastStartTime = 0;
let rapidCrashCount = 0;

function startProject() {
	lastStartTime = Date.now();

	const child = spawn("node", ["Goat.js"], {
		cwd: __dirname,
		stdio: "inherit"
	});

	child.on("close", (code) => {
		// Ignore uniquement un arrêt manuel volontaire (Ctrl+C ou code 0)
		// Pour TOUT autre code (bug, crash, code 1, code 2, mémoire saturée...), on relance immédiatement !
		if (code !== 0 && code !== null) {
			const uptime = Date.now() - lastStartTime;
			rapidCrashCount = uptime < 5000 ? rapidCrashCount + 1 : 0;
			const delay = rapidCrashCount >= 5 ? 10000 : 2000;

			log.warn("ANTI-CRASH", `Le bot s'est arrêté (code : ${code}). Relance automatique dans ${delay / 1000} secondes...`);
			setTimeout(() => {
				startProject();
			}, delay);
		}
	});

	child.on("error", (err) => {
		log.error("PROCESS", `Erreur de lancement : ${err.message}. Nouvelle tentative dans 3 secondes...`);
		setTimeout(() => {
			startProject();
		}, 3000);
	});
}

startProject();
