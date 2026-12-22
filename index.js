"use strict";

const bootStart = Date.now();
let bootLogged = false;

global.logBootDuration = function logBootDuration(label = "ST-BOT prêt") {
	if (bootLogged) return;
	bootLogged = true;
	const elapsedMs = Date.now() - bootStart;
	const sec = (elapsedMs / 1000).toFixed(2);
	console.log(`[BOOT] ${label} en ${sec}s (${elapsedMs} ms)`);
};

const { spawn } = require("child_process");
const express = require("express");
const log = require("./logger/log.js");
require("./economyBase.js"); // Base globale (K -> NoTg) validée au boot

let lastStartTime = 0;
let rapidCrashCount = 0;
let currentChild = null;
let isShuttingDown = false;
let restartTimer = null;

function startProject() {
	if (isShuttingDown || currentChild) return;
	lastStartTime = Date.now();

	const child = spawn("node", ["Goat.js"], {
		cwd: __dirname,
		stdio: "inherit",
		env: {
			...process.env,
			BOOT_START_MS: String(bootStart)
		}
	});
	currentChild = child;

	child.on("close", (code) => {
		currentChild = null;
		if (isShuttingDown) return;

		if (code !== 0 && code !== null) {
			const uptime = Date.now() - lastStartTime;
			rapidCrashCount = uptime < 5000 ? rapidCrashCount + 1 : 0;
			const delay = rapidCrashCount >= 5 ? 10000 : 2000;

			log.warn(
				"ANTI-CRASH",
				`Le bot s'est arrêté (code : ${code}). Relance automatique dans ${delay / 1000} secondes...`
			);
			restartTimer = setTimeout(startProject, delay);
		}
	});

	child.on("error", (err) => {
		currentChild = null;
		if (isShuttingDown) return;

		log.error(
			"PROCESS",
			`Erreur de lancement : ${err.message}. Nouvelle tentative dans 3 secondes...`
		);
		restartTimer = setTimeout(startProject, 3000);
	});
}

function shutdown(signal) {
	isShuttingDown = true;
	if (restartTimer) clearTimeout(restartTimer);
	log.info("PROCESS", `Arrêt demandé (${signal})...`);

	if (currentChild && !currentChild.killed) {
		currentChild.kill(signal);
		setTimeout(() => process.exit(0), 1500).unref();
	} else {
		process.exit(0);
	}
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// Serveur HTTP unique pour Render (évite EADDRINUSE)
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.get("/", (req, res) => {
	res.status(200).send("ST-BOT running");
});

app.get("/health", (req, res) => {
	res.status(200).json({
		status: currentChild ? "running" : "restarting",
		processUptimeSeconds: Math.floor(process.uptime())
	});
});

app.listen(PORT, "0.0.0.0", () => {
	console.log(`HTTP server listening on port ${PORT}`);
});

startProject();
