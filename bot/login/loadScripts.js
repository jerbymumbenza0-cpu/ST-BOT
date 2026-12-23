"use strict";

const { readdirSync, readFileSync, writeFileSync, existsSync } = require("fs-extra");
const path = require("path");

const exec = (cmd, options = {}) => new Promise((resolve, reject) => {
	require("child_process").exec(cmd, { cwd: process.cwd(), ...options }, (err, stdout) => {
		if (err) return reject(err);
		resolve(stdout);
	});
});

const { log, loading, getText, colors, removeHomeDir } = global.utils;
const { GoatBot } = global;
const configCommands = GoatBot.configCommands || (GoatBot.configCommands = { envGlobal: {}, envCommands: {}, envEvents: {} });

const ECONOMY_CATEGORIES = new Set(["economy", "bank", "vaultx", "game", "games"]);
const ECONOMY_SUFFIX_MAP = {
	k: 1e3,   m: 1e6,   b: 1e9,   t: 1e12,
	qa: 1e15, qi: 1e18, sx: 1e21, sp: 1e24,
	oc: 1e27, no: 1e30, dc: 1e33, ud: 1e36,
	dd: 1e39, td: 1e42, qad: 1e45, qid: 1e48,
	sxd: 1e51, spd: 1e54, ocd: 1e57, nod: 1e60,
	vg: 1e63, uv: 1e66, dv: 1e69, tv: 1e72,
	qav: 1e75, qiv: 1e78, sxv: 1e81, spv: 1e84,
	ocv: 1e87, nov: 1e90, tg: 1e93
};

function fallbackParseAmount(raw) {
	if (typeof global.parseAmount === "function") return global.parseAmount(raw);
	if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
	const cleaned = String(raw || "").trim().replace(/\s+/g, "").replace(",", ".");
	const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,3})$/);
	if (!match) return NaN;
	const val = Number(match[1]);
	const suf = match[2].toLowerCase();
	if (!Number.isFinite(val)) return NaN;
	if (!suf) return val;
	return ECONOMY_SUFFIX_MAP[suf] ? val * ECONOMY_SUFFIX_MAP[suf] : NaN;
}

function shouldWrapEconomyCommand(command) {
	const cfg = command?.config || {};
	if (cfg.acceptShortMoney === true) return true;
	const cat = String(cfg.category || "").toLowerCase().trim();
	return ECONOMY_CATEGORIES.has(cat);
}

function wrapEconomyHandler(fn) {
	if (typeof fn !== "function" || fn.__vaultxWrapped) return fn;
	const wrapped = async function (ctx) {
		if (ctx && Array.isArray(ctx.args)) {
			const rawArgs = [...ctx.args];
			const parsedArgs = ctx.args.map((arg) => {
				if (typeof arg !== "string") return arg;
				const trimmed = arg.trim();
				if (/^\d{10,}$/.test(trimmed)) return arg;
				const num = fallbackParseAmount(trimmed);
				return Number.isFinite(num) ? String(num) : arg;
			});
			ctx = {
				...ctx,
				rawArgs,
				args: parsedArgs,
				formatMoney: global.formatMoney || ((v) => String(v)),
				parseAmount: fallbackParseAmount
			};
		}
		return fn.call(this, ctx);
	};
	wrapped.__vaultxWrapped = true;
	return wrapped;
}

const regExpCheckPackage = /require(\s+|)\((\s+|)[`'"]([^`'"]+)[`'"](\s+|)\)/g;
const packageAlready = new Set();
const spinner = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
let count = 0;

const packageAliasMap = {
	"gifencoder": "gifencoderv2",
	"discord-image-generation": "discord-image-generation-v2"
};

function escapeRegExp(s) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function runWithSpinner(label, fn) {
	const wait = setInterval(() => {
		loading.info("PACKAGE", `${spinner[count % spinner.length]} ${label}`);
		count++;
	}, 80);
	try {
		return await fn();
	}
	finally {
		clearInterval(wait);
		process.stderr.write("\r\x1b[K");
	}
}

async function migratePackage(filePath, fileName, oldName, newName, folder) {
	try {
		const original = readFileSync(filePath, "utf8");
		const stringRe = new RegExp(`(['"\`])${escapeRegExp(oldName)}(/[^'"\`]*)?\\1`, "g");
		const rewritten = original.replace(stringRe, (_m, q, sub = "") => `${q}${newName}${sub}${q}`);
		if (rewritten !== original) {
			writeFileSync(filePath, rewritten);
			if (global.temp?.contentScripts?.[folder]) {
				global.temp.contentScripts[folder][fileName] = rewritten;
			}
			log.warn("PACKAGE UPDATE", `${colors.yellow(fileName)} → rewrote require("${colors.red(oldName)}") to require("${colors.green(newName)}")`);
		}
	} catch (err) {
		log.err("PACKAGE UPDATE", `Failed to rewrite ${fileName}: ${err.message}`);
	}

	const newPkgDir = path.join(process.cwd(), "node_modules", newName);
	if (!existsSync(newPkgDir)) {
		try {
			await runWithSpinner(`Installing ${colors.green(newName)} (replacement for ${colors.red(oldName)})`, () =>
				exec(`npm install ${newName} --save`)
			);
			log.success("PACKAGE", `Installed ${colors.green(newName)}`);
		} catch (err) {
			log.err("PACKAGE", `Failed to install ${newName}: ${err.message}`);
			throw new Error(`Cannot install replacement package ${newName}`);
		}
	}

	const oldPkgDir = path.join(process.cwd(), "node_modules", oldName);
	if (existsSync(oldPkgDir)) {
		try {
			await exec(`npm uninstall ${oldName}`);
			log.success("PACKAGE", `Removed deprecated ${colors.red(oldName)}`);
		} catch (err) {
			log.warn("PACKAGE", `Could not uninstall ${oldName}: ${err.message}`);
		}
	}
}
module.exports = async function (api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, createLine) {
	const aliasesData = await globalData.get("setalias", "data", []);
	if (Array.isArray(aliasesData)) {
		for (const data of aliasesData) {
			const { aliases = [], commandName } = data || {};
			for (const alias of aliases) {
				const key = String(alias).toLowerCase();
				if (GoatBot.aliases.has(key))
					throw new Error(`Alias "${alias}" already exists in command "${commandName}"`);
				GoatBot.aliases.set(key, commandName);
			}
		}
	}

	const folders = ["cmds", "events"];

	for (const folderModules of folders) {
		const isCmds = folderModules === "cmds";
		const headline = isCmds ? "LOAD COMMANDS" : "LOAD EVENTS";
		console.log("");
		global.utils.banner.section(headline, {
			accent: "#7dd3fc",
			subtitle: isCmds ? "Discovering and registering bot commands" : "Discovering and registering event handlers"
		});

		const text = isCmds ? "command" : "event command";
		const typeEnvCommand = isCmds ? "envCommands" : "envEvents";
		const setMap = isCmds ? "commands" : "eventCommands";
		const unloadList = configCommands[isCmds ? "commandUnload" : "commandEventUnload"] || [];

		const fullPathModules = path.join(process.cwd(), "scripts", folderModules);
		const Files = existsSync(fullPathModules)
			? readdirSync(fullPathModules).filter(file =>
				file.endsWith(".js") &&
				!file.endsWith("eg.js") &&
				!file.match(/(dev)\.js$/g) &&
				!unloadList.includes(file)
			)
			: [];

		const commandError = [];
		let commandLoadSuccess = 0;

		for (const file of Files) {
			const pathCommand = path.join(fullPathModules, file);
			try {
				let contentFile = readFileSync(pathCommand, "utf8");
				const matches = contentFile.match(regExpCheckPackage);

				if (matches) {
					const packages = matches
						.map(p => p.match(/[`'"]([^`'"]+)[`'"]/)?.[1])
						.filter(p => p && !p.startsWith("/") && !p.startsWith("./") && !p.startsWith("../") && !p.startsWith(__dirname));

					for (let rawPkg of packages) {
						let packageName = rawPkg.startsWith("@")
							? rawPkg.split("/").slice(0, 2).join("/")
							: rawPkg.split("/")[0];

						if (packageAliasMap[packageName]) {
							const newName = packageAliasMap[packageName];
							await migratePackage(pathCommand, file, packageName, newName, folderModules);
							contentFile = readFileSync(pathCommand, "utf8");
							packageName = newName;
						}

						if (!packageAlready.has(packageName)) {
							const pkgDir = path.join(process.cwd(), "node_modules", packageName);
							if (!existsSync(pkgDir)) {
								try {
									await runWithSpinner(`Installing ${colors.yellow(packageName)} for ${text} ${colors.yellow(file)}`, () =>
										exec(`npm install ${packageName} --${pathCommand.endsWith(".dev.js") ? "no-save" : "save"}`)
									);
									packageAlready.add(packageName);
									log.success("PACKAGE", `Installed ${colors.green(packageName)}`);
								} catch (err) {
									log.err("PACKAGE", `Failed to install ${colors.red(packageName)}`);
									throw new Error(`Can't install package ${packageName}`);
								}
							}
							else {
								packageAlready.add(packageName);
							}
						}
					}
				}
				if (global.temp?.contentScripts?.[folderModules]) {
					global.temp.contentScripts[folderModules][file] = contentFile;
				}

				const command = require(pathCommand);
				command.location = pathCommand;
				const configCommand = command.config;
				const commandName = configCommand?.name;

				if (!configCommand) throw new Error(`config of ${text} undefined`);
				if (!configCommand.category) throw new Error(`category of ${text} undefined`);
				if (!commandName) throw new Error(`name of ${text} undefined`);
				if (!command.onStart && !command.ST) throw new Error(`onStart or ST function of ${text} is required`);
				if (command.onStart && typeof command.onStart !== "function") throw new Error(`onStart of ${text} must be a function`);
				if (command.ST && typeof command.ST !== "function") throw new Error(`ST of ${text} must be a function`);

				const cmdKey = String(commandName).toLowerCase();
				if (GoatBot[setMap].has(cmdKey)) {
					throw new Error(`${text} "${commandName}" already exists with file "${removeHomeDir(GoatBot[setMap].get(cmdKey).location || "")}"`);
				}

				const { onFirstChat, onChat, onLoad, onEvent, onAnyEvent } = command;
				const { envGlobal, envConfig, aliases } = configCommand;

				const validAliases = [];
				if (aliases) {
					if (!Array.isArray(aliases)) throw new Error('The value of "config.aliases" must be array!');
					const seenInCmd = new Set();
					for (const alias of aliases) {
						const aliasKey = String(alias).toLowerCase();
						if (seenInCmd.has(aliasKey))
							throw new Error(`alias "${alias}" duplicate in ${text} "${commandName}" with file "${removeHomeDir(pathCommand)}"`);
						seenInCmd.add(aliasKey);
						if (GoatBot.aliases.has(aliasKey))
							throw new Error(`alias "${alias}" already exists in ${text} "${GoatBot.aliases.get(aliasKey)}" with file "${removeHomeDir(GoatBot[setMap].get(GoatBot.aliases.get(aliasKey))?.location || "")}"`);
						validAliases.push(alias);
					}
					for (const alias of validAliases) GoatBot.aliases.set(String(alias).toLowerCase(), commandName);
				}

				if (envGlobal) {
					if (typeof envGlobal !== "object" || Array.isArray(envGlobal))
						throw new Error('the value of "envGlobal" must be object');
					configCommands.envGlobal = configCommands.envGlobal || {};
					for (const i in envGlobal) {
						if (configCommands.envGlobal[i] === undefined) {
							configCommands.envGlobal[i] = envGlobal[i];
						}
					}
				}

				if (envConfig) {
					if (typeof envConfig !== "object" || Array.isArray(envConfig))
						throw new Error('The value of "envConfig" must be object');
					configCommands[typeEnvCommand] = configCommands[typeEnvCommand] || {};
					configCommands[typeEnvCommand][commandName] = configCommands[typeEnvCommand][commandName] || {};
					for (const [key, value] of Object.entries(envConfig)) {
						if (configCommands[typeEnvCommand][commandName][key] === undefined) {
							configCommands[typeEnvCommand][commandName][key] = value;
						}
					}
				}

				if (onLoad) {
					if (typeof onLoad !== "function") throw new Error('The value of "onLoad" must be function');
					await onLoad({ api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData });
				}
				if (onChat) GoatBot.onChat.push(commandName);
				if (onFirstChat) GoatBot.onFirstChat.push({ commandName, threadIDsChattedFirstTime: [] });
				if (onEvent) GoatBot.onEvent.push(commandName);
				if (onAnyEvent) GoatBot.onAnyEvent.push(commandName);

				if (isCmds && shouldWrapEconomyCommand(command)) {
					if (typeof command.onStart === "function")
						command.onStart = wrapEconomyHandler(command.onStart);
					if (typeof command.ST === "function")
						command.ST = wrapEconomyHandler(command.ST);
				}

				GoatBot[setMap].set(cmdKey, command);
				commandLoadSuccess++;

				const filesPathKey = isCmds ? "commandFilesPath" : "eventCommandsFilesPath";
				global.GoatBot[filesPathKey] = global.GoatBot[filesPathKey] || [];
				global.GoatBot[filesPathKey].push({
					filePath: path.normalize(pathCommand),
					commandName: [commandName, ...validAliases]
				});
			} catch (error) {
				commandError.push({ name: file, error });
			}
			loading.info("LOADED", `${colors.green(commandLoadSuccess)}${commandError.length ? `, ${colors.red(commandError.length)}` : ""}`);
		}

		console.log("\r");
		if (commandError.length > 0) {
			log.err("LOADED", getText("loadScripts", "loadScriptsError", colors.yellow(text)));
			for (const item of commandError)
				console.log(` ${colors.red("✖ " + item.name)}: ${item.error.message}\n`, item.error);
		}
	}
};
