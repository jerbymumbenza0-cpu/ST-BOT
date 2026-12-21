"use strict";

const { spawn } = require("child_process");
const log = require("./logger/log.js");
require("./economyBase.js"); // Base globale (K -> NoTg) validée au boot

let lastStartTime = 0;
let rapidCrashCount = 0;
let currentChild = null;
let isShuttingDown = false;

function startProject() {
	if (isShuttingDown) return;
	lastStartTime = Date.now();

	const child = spawn("node", ["Goat.js"], {
		cwd: __dirname,
		stdio: "inherit"
	});
	currentChild = child;

	child.on("close", (code) => {
		currentChild = null;
		if (isShuttingDown) return;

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
		currentChild = null;
		if (isShuttingDown) return;

		log.error("PROCESS", `Erreur de lancement : ${err.message}. Nouvelle tentative dans 3 secondes...`);
		setTimeout(() => {
			startProject();
		}, 3000);
	});
}

function shutdown(signal) {
	isShuttingDown = true;
	log.info("PROCESS", `Arrêt demandé (${signal})...`);
	if (currentChild && !currentChild.killed) {
		currentChild.kill(signal);
	}
	process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startProject();
const express = require("express");
const app = express();
const PORT = process.env.PORT || 3000;
app.get("/", (req, res) => res.status(200).send("ST-BOT running"));
app.listen(PORT, "0.0.0.0", () => console.log(`Listening on ${PORT}`));

const bootStart = Date.now();
const elapsedSec = Math.round((Date.now() - bootStart) / 1000);
const min = Math.floor(elapsedSec / 60);
const sec = elapsedSec % 60;
console.log(`[BOOT] ST-BOT prêt en ${min}m ${sec}s`);
// En haut de index.js (avant startProject)
const bootStart = Date.now();

function logBootDuration(label = "ST-BOT prêt") {
  const elapsedSec = Math.round((Date.now() - bootStart) / 1000);
    const min = Math.floor(elapsedSec / 60);
	  const sec = elapsedSec % 60;
	    console.log(`[BOOT] ${label} en ${min}m ${sec}s`);
		}

		// À la fin de index.js (après startProject)
		const express = require("express");
		const app = express();
		const PORT = process.env.PORT || 3000;
		app.get("/", (req, res) => res.status(200).send("ST-BOT running"));
		app.listen(PORT, "0.0.0.0", () => {
		  console.log(`HTTP server listening on port ${PORT}`);
		  });
	