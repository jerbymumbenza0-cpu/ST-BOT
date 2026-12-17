const { spawn } = require("child_process");
const log = require("./logger/log.js");

function startProject() {
	const child = spawn("node", ["Goat.js"], {
		cwd: __dirname,
		stdio: "inherit"
	});

	child.on("close", (code) => {
		// Ignore uniquement un arrêt manuel volontaire (Ctrl+C ou code 0)
		// Pour TOUT autre code (bug, crash, code 1, code 2, mémoire saturée...), on relance immédiatement !
		if (code !== 0 && code !== null) {
			log.warn("ANTI-CRASH", `Le bot s'est arrêté (code : ${code}). Relance automatique dans 2 secondes...`);
			setTimeout(() => {
				startProject();
			}, 2000);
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
