const { writeFileSync, readFileSync } = require("fs");
const path = require("path");

module.exports = {
    config: {
        name: "creator",
        aliases: ["ctr"],
        version: "0.0.8",
        author: "Azadx69x",
        role: 6,
        shortDescription: { en: "Add, remove or view bot creators" },
        longDescription: { en: "Manage bot creators — add/remove/view" },
        category: "owner",
        guide: {
            en: `Usage:
{pn} list
{pn} add <uid|reply|@mention>
{pn} remove <uid|reply|@mention>`
        }
    },

    langs: {
        en: {
            usageGuide: `⚠️ 𝐔𝐬𝐚𝐠𝐞 𝐆𝐮𝐢𝐝𝐞
➥ {pn} list
➥ {pn} add <uid | reply | @mention>
➥ {pn} remove <uid | reply | @mention>`,
            listCreator: `[ 👑 𝐂𝐫𝐞𝐚𝐭𝐨𝐫𝐬 ]\n%1\n`,
            noCreator: "⚠️ 𝐍𝐨 𝐟𝐨𝐮𝐧𝐝!",
            added: `[ ✅ 𝐀𝐝𝐝𝐞𝐝 ]\n%2\n`,
            alreadyCreator: `[ ⚠️ 𝐀𝐥𝐫𝐞𝐚𝐝𝐲 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ]\n%2\n`,
            removed: `[ ❌ 𝐑𝐞𝐦𝐨𝐯𝐞𝐝 ]\n%2\n`,
            notCreator: `[ ⚠️ 𝐍𝐨𝐭 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ]\n%2\n`,
            missingIdAdd: "⚠️ 𝐓𝐚𝐠/𝐑𝐞𝐩𝐥𝐲/𝐔𝐈𝐃/mention needed to add creator.",
            missingIdRemove: "⚠️ 𝐓𝐚𝐠/𝐑𝐞𝐩𝐥𝐲/𝐔𝐈𝐃/mention needed to remove creator.",
            notAllowed: "⛔ 𝐘𝐨𝐮 𝐚𝐫𝐞 𝐧𝐨𝐭 𝐚𝐥𝐥𝐨𝐰𝐞𝐝 𝐭𝐨 𝐮𝐬𝐞 𝐭𝐡𝐢𝐬!"
        }
    },

    onStart: async function ({ message, args, event, api, getLang, prefix }) {
        const senderID = String(event.senderID);
        const configPath = global.client?.dirConfig || path.join(process.cwd(), "config.json");
        let configData;

        try {
            configData = JSON.parse(readFileSync(configPath, "utf8"));
        } catch (e) {
            configData = {};
        }

        if (!Array.isArray(configData.creator)) {
            configData.creator = [];
        }
        // S'assurer que tous les UIDs existants sont au format String
        configData.creator = configData.creator.map(String);

        const usage = getLang("usageGuide").replace(/{pn}/g, `${prefix}${this.config.name}`);

        if (!args || args.length === 0) {
            return message.reply(usage);
        }

        const action = args[0].toLowerCase();

        const formatUsers = async (uidList) => {
            const results = await Promise.all(
                uidList.map(async (uid) => {
                    try {
                        const userInfo = await api.getUserInfo(uid);
                        const name = userInfo[uid]?.name || "Unknown";
                        return `┋➥ • ${name}\n┋➥ • (${uid})`;
                    } catch (e) {
                        return `┋➥ • User\n┋➥ • (${uid})`;
                    }
                })
            );
            return results.join("\n");
        };

        // Afficher la liste des créateurs
        if (action === "list" || action === "-l") {
            if (!configData.creator.length) return message.reply(getLang("noCreator"));
            const list = await formatUsers(configData.creator);
            return message.reply(getLang("listCreator", list));
        }

        // Vérification des permissions
        if (!configData.creator.includes(senderID)) {
            return message.reply(getLang("notAllowed"));
        }

        if (action !== "add" && action !== "remove") {
            return message.reply(usage);
        }

        // Récupération cumulative des UIDs (Mentions + Réponse à un message + UIDs écrits)
        const uidSet = new Set();

        // 1. Par @mention
        if (event.mentions && Object.keys(event.mentions).length > 0) {
            Object.keys(event.mentions).forEach((id) => uidSet.add(String(id)));
        }

        // 2. Par réponse à un message (Reply)
        if (event.messageReply && event.messageReply.senderID) {
            uidSet.add(String(event.messageReply.senderID));
        }

        // 3. Par UID direct dans les arguments (ex: !creator add 1000123456789)
        for (const arg of args.slice(1)) {
            const cleanId = arg.trim();
            if (/^\d+$/.test(cleanId)) {
                uidSet.add(cleanId);
            }
        }

        const uids = Array.from(uidSet);

        if (!uids.length) {
            const errorMsg = action === "add" ? getLang("missingIdAdd") : getLang("missingIdRemove");
            return message.reply(`${errorMsg}\n\n${usage}`);
        }

        const added = [];
        const removed = [];
        const existed = [];
        const notFound = [];

        for (const uid of uids) {
            const index = configData.creator.indexOf(uid);

            if (action === "add") {
                if (index !== -1) {
                    existed.push(uid);
                } else {
                    configData.creator.push(uid);
                    added.push(uid);
                }
            } else if (action === "remove") {
                if (index === -1) {
                    notFound.push(uid);
                } else {
                    configData.creator.splice(index, 1);
                    removed.push(uid);
                }
            }
        }

        writeFileSync(configPath, JSON.stringify(configData, null, 2));

        let msg = "";
        if (added.length) {
            msg += getLang("added").replace(/%2/g, await formatUsers(added)) + "\n";
        }
        if (removed.length) {
            msg += getLang("removed").replace(/%2/g, await formatUsers(removed)) + "\n";
        }
        if (existed.length) {
            msg += getLang("alreadyCreator").replace(/%2/g, await formatUsers(existed)) + "\n";
        }
        if (notFound.length) {
            msg += getLang("notCreator").replace(/%2/g, await formatUsers(notFound)) + "\n";
        }

        return message.reply(msg.trim() || usage);
    }
};
            
