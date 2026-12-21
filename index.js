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
app.listen(process.env.PORT || 3000, "0.0.0.0", () => {
  console.log("HTTP server listening");
});
app.get("/", (req, res) => {
	  res.status(200).send("OK");
	  });

	  const PORT = process.env.PORT || 3000;
	  app.listen(PORT, "0.0.0.0", () => {
	    console.log(`HTTP server listening on port ${PORT}`);
		});

})
console.log("ST-FCA MQTT Connected");
if (typeof global.logBootDuration === "function") {
  global.logBootDuration("ST-BOT MQTT prêt");
  }
  