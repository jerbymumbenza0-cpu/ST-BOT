const fs = require("fs-extra");
const path = require("path");

/**
 * Trouve les indices de début et de fin du bloc `config: { ... }`
 * en gérant correctement les accolades imbriquées (ex: guide: { en: "..." })
 * et les chaînes de caractères.
 */
function findConfigRange(content) {
	const match = content.match(/config\s*:\s*\{/);
	if (!match) return null;

	const openBraceIndex = match.index + match[0].length - 1;
	let depth = 0;
	let inString = null;
	let escaped = false;

	for (let i = openBraceIndex; i < content.length; i++) {
		const ch = content[i];

		if (escaped) {
			escaped = false;
			continue;
		}
		if (ch === "\\") {
			escaped = true;
			continue;
		}

		if (inString) {
			if (ch === inString) inString = null;
			continue;
		}

		if (ch === '"' || ch === "'" || ch === "`") {
			inString = ch;
			continue;
		}

		if (ch === "{") depth++;
		else if (ch === "}") {
			depth--;
			if (depth === 0) {
				return { start: openBraceIndex + 1, end: i };
			}
		}
	}

	return null;
}

/**
 * Trouve les indices de la valeur d'une propriété au niveau racine du bloc config.
 */
function findPropertySpan(configBody, propName) {
	const regex = new RegExp(`(^|\\n)(\\s*${propName}\\s*:\\s*)`, "g");
	let match;

	while ((match = regex.exec(configBody)) !== null) {
		const lineStart = match.index + match[1].length;
		const valueStart = match.index + match[0].length;

		let depthBrace = 0;
		let depthBracket = 0;
		let depthParen = 0;
		let inString = null;
		let escaped = false;
		let i = valueStart;

		for (; i < configBody.length; i++) {
			const ch = configBody[i];

			if (escaped) {
				escaped = false;
				continue;
			}
			if (ch === "\\") {
				escaped = true;
				continue;
			}

			if (inString) {
				if (ch === inString) inString = null;
				continue;
			}

			if (ch === '"' || ch === "'" || ch === "`") {
				inString = ch;
				continue;
			}

			if (ch === "{") depthBrace++;
			else if (ch === "}") depthBrace--;
			else if (ch === "[") depthBracket++;
			else if (ch === "]") depthBracket--;
			else if (ch === "(") depthParen++;
			else if (ch === ")") depthParen--;
			else if (ch === "," && depthBrace === 0 && depthBracket === 0 && depthParen === 0) {
				break;
			}
		}

		return {
			lineStart,
			valueStart,
			valueEnd: i,
			hasComma: configBody[i] === ","
		};
	}

	return null;
}
module.exports = {
	config: {
		name: "cmdconfig",
		aliases: ["cc"],
		version: "2.4.75",
		author: "ST | Sheikh Tamim",
		countDown: 5,
		role: 2, // Admin only
		description: "Dynamically modify command configurations",
		category: "owner",
		guide: {
			en: "   {pn} <command> <property>: <value> - Set a property"
				+ "\n   {pn} -r <command> <property> - Remove a property (premium, usePrefix, unsend)"
				+ "\n   {pn} <command> info - Show current command config"
				+ "\n\nAvailable properties:"
				+ "\n   • name: Command name"
				+ "\n   • aliases: Command aliases (array)"
				+ "\n   • role: Required role (0-2)"
				+ "\n   • guide: Command guide"
				+ "\n   • description: Command description"
				+ "\n   • category: Command category"
				+ "\n   • premium: Premium requirement (true/false)"
				+ "\n   • usePrefix: Prefix requirement (true/false)"
				+ "\n   • unsend: Auto-unsend time (number in seconds or string with units: 10, 5s, 1m, 2h)"
				+ "\n\nExamples:"
				+ "\n   {pn} flux premium: true"
				+ "\n   {pn} flux role: 1"
				+ "\n   {pn} flux aliases: [\"fl\", \"generate\"]"
				+ "\n   {pn} gpt unsend: 10"
				+ "\n   {pn} gpt unsend: 5m"
				+ "\n   {pn} -r flux premium"
		}
	},

	ST: async function ({
		message,
		args,
		getLang,
		api,
		threadModel,
		userModel,
		dashBoardModel,
		globalModel,
		threadsData,
		usersData,
		dashBoardData,
		globalData
	}) {
		if (!args[0]) {
			return message.reply("Please specify a command name. Use: cmdconfig <command> <property>: <value>");
		}

		const { loadScripts } = global.utils;
		const { configCommands } = global.GoatBot;

		const isRemove = args[0] === "-r";
		const commandName = isRemove ? args[1] : args[0];
		const commandArgs = isRemove ? args.slice(2) : args.slice(1);

		if (!commandName) {
			return message.reply("Please specify a command name.");
		}

		const cmdPath = path.join(__dirname, `${commandName}.js`);
		if (!fs.existsSync(cmdPath)) {
			return message.reply(`❌ Command "${commandName}" not found.`);
		}

		// Affichage des infos
		if (!isRemove && commandArgs[0] === "info") {
			try {
				delete require.cache[require.resolve(cmdPath)];
				const cmd = require(cmdPath);
				const config = cmd.config || {};

				const info = [
					`📋 **Command Configuration: ${commandName}**`,
					"",
					`📝 Name: ${config.name || "Not set"}`,
					`🏷️ Aliases: ${config.aliases ? JSON.stringify(config.aliases) : "None"}`,
					`👤 Role: ${config.role !== undefined ? config.role : "Not set"}`,
					`📂 Category: ${config.category || "Not set"}`,
					`💎 Premium: ${config.premium !== undefined ? config.premium : "Not set"}`,
					`🔗 UsePrefix: ${config.usePrefix !== undefined ? config.usePrefix : "Not set"}`,
					`⏰ Unsend: ${config.unsend !== undefined ? config.unsend : "Not set"}`,
					`📖 Description: ${config.description || "Not set"}`,
					`📚 Guide: ${config.guide ? "Set" : "Not set"}`
				].join("\n");

				return message.reply(info);
			} catch (error) {
				return message.reply(`❌ Error reading command: ${error.message}`);
			}
		}
		try {
			const fileContent = fs.readFileSync(cmdPath, "utf8");
			const range = findConfigRange(fileContent);

			if (!range) {
				return message.reply("❌ Could not find config object in command file.");
			}

			let configBody = fileContent.slice(range.start, range.end);

			if (isRemove) {
				const propertyToRemove = commandArgs[0];
				const removable = ["premium", "usePrefix", "unsend"];

				if (!removable.includes(propertyToRemove)) {
					return message.reply("❌ Only 'premium', 'usePrefix', and 'unsend' properties can be removed.");
				}

				const span = findPropertySpan(configBody, propertyToRemove);
				if (!span) {
					return message.reply(`ℹ️ Property '${propertyToRemove}' is not set in command "${commandName}".`);
				}

				const cutEnd = span.hasComma ? span.valueEnd + 1 : span.valueEnd;
				configBody = (configBody.slice(0, span.lineStart) + configBody.slice(cutEnd))
					.replace(/,\s*$/, "\n\t");

				const updatedContent = fileContent.slice(0, range.start) + configBody + fileContent.slice(range.end);
				fs.writeFileSync(cmdPath, updatedContent, "utf8");

				const infoLoad = loadScripts(
					"cmds",
					commandName,
					console.log,
					configCommands,
					api,
					threadModel,
					userModel,
					dashBoardModel,
					globalModel,
					threadsData,
					usersData,
					dashBoardData,
					globalData,
					getLang
				);

				if (infoLoad.status === "success") {
					return message.reply(`✅ Successfully removed '${propertyToRemove}' from command "${commandName}" and reloaded.`);
				}
				return message.reply(`❌ Property removed but failed to reload command: ${infoLoad.error?.message || "Unknown error"}`);
			}

			// Modification / Ajout d'une propriété
			const propertyString = commandArgs.join(" ");
			const colonIndex = propertyString.indexOf(":");

			if (colonIndex === -1) {
				return message.reply("❌ Invalid format. Use: <property>: <value>");
			}

			const property = propertyString.slice(0, colonIndex).trim();
			let value = propertyString.slice(colonIndex + 1).trim();

			const allowedProperties = [
				"name",
				"aliases",
				"role",
				"guide",
				"description",
				"category",
				"premium",
				"usePrefix",
				"unsend"
			];

			if (!allowedProperties.includes(property)) {
				return message.reply(`❌ Invalid property. Allowed: ${allowedProperties.join(", ")}`);
			}

			try {
				if (property === "premium" || property === "usePrefix") {
					if (value.toLowerCase() === "true") value = true;
					else if (value.toLowerCase() === "false") value = false;
					else throw new Error("Boolean values must be 'true' or 'false'");
				} else if (property === "role") {
					const parsedRole = parseInt(value, 10);
					if (Number.isNaN(parsedRole) || parsedRole < 0 || parsedRole > 2) {
						throw new Error("Role must be 0, 1, or 2");
					}
					value = parsedRole;
				} else if (property === "unsend") {
					if (/^\d+$/.test(value)) {
						value = parseInt(value, 10);
					} else if (/^\d+(s|m|h)$/i.test(value)) {
						value = value.toLowerCase();
					} else {
						throw new Error("Unsend must be a number (seconds) or string with units (e.g., 10s, 5m, 1h)");
					}
				} else if (property === "aliases") {
					if (value.startsWith("[") && value.endsWith("]")) {
						const parsed = JSON.parse(value);
						if (!Array.isArray(parsed)) throw new Error("Aliases must be a JSON array");
						value = parsed;
					} else {
						value = [value.replace(/^["']|["']$/g, "")];
					}
				} else {
					value = value.replace(/^["']|["']$/g, "");
				}
			} catch (parseError) {
				return message.reply(`❌ Invalid value format: ${parseError.message}`);
			}

			const formattedValue =
				typeof value === "string" || Array.isArray(value)
					? JSON.stringify(value)
					: String(value);

			const span = findPropertySpan(configBody, property);
			if (span) {
				configBody =
					configBody.slice(0, span.valueStart) +
					formattedValue +
					configBody.slice(span.valueEnd);
			} else {
				let trimmed = configBody.trimEnd();
				if (trimmed.length > 0 && !trimmed.endsWith(",")) {
					trimmed += ",";
				}
				configBody = `${trimmed}\n\t\t${property}: ${formattedValue}\n\t`;
			}

			const updatedContent = fileContent.slice(0, range.start) + configBody + fileContent.slice(range.end);
			fs.writeFileSync(cmdPath, updatedContent, "utf8");

			const infoLoad = loadScripts(
				"cmds",
				commandName,
				console.log,
				configCommands,
				api,
				threadModel,
				userModel,
				dashBoardModel,
				globalModel,
				threadsData,
				usersData,
				dashBoardData,
				globalData,
				getLang
			);

			if (infoLoad.status === "success") {
				return message.reply(`✅ Successfully updated '${property}' for command "${commandName}" and reloaded.`);
			}
			return message.reply(`❌ Property updated but failed to reload command: ${infoLoad.error?.message || "Unknown error"}`);
		} catch (error) {
			return message.reply(`❌ Error modifying command: ${error.message}`);
		}
	}
};
