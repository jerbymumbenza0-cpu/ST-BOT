const { config } = global.GoatBot;
const { writeFileSync } = require("fs-extra");
const path = require("path");

function extractTargetUids(args, event) {
        const uidSet = new Set();

        // 1. Par @mention
        if (event.mentions && Object.keys(event.mentions).length > 0) {
                for (const id of Object.keys(event.mentions)) {
                        uidSet.add(String(id));
                }
        }

        // 2. Par réponse à un message (reply)
        if (event.messageReply && event.messageReply.senderID) {
                uidSet.add(String(event.messageReply.senderID));
        }

        // 3. Par UID direct dans les arguments (à partir de args[1])
        for (const arg of args.slice(1)) {
                const cleanId = arg.trim();
                if (/^\d+$/.test(cleanId)) {
                        uidSet.add(cleanId);
                }
        }

        return Array.from(uidSet);
}

function getConfigPath() {
        return global.GoatBot?.dirConfig || global.client?.dirConfig || path.join(process.cwd(), "config.json");
}

module.exports = {
        config: {
                name: "developer",
                aliases: ["dev"],
                version: "1.1",
                author: "NeoKEX",
                countDown: 5,
                role: 2,
                description: {
                        vi: "Thêm, xóa, sửa quyền developer",
                        en: "Add, remove, edit developer role"
                },
                category: "owner",
                guide: {
                        vi: '   {pn} [add | -a] <uid | @tag | reply>: Thêm quyền developer cho người dùng'
                                + '\n     {pn} [remove | -r] <uid | @tag | reply>: Xóa quyền developer của người dùng'
                                + '\n     {pn} [list | -l]: Liệt kê danh sách developers',
                        en: '   {pn} [add | -a] <uid | @tag | reply>: Add developer role for user'
                                + '\n     {pn} [remove | -r] <uid | @tag | reply>: Remove developer role of user'
                                + '\n     {pn} [list | -l]: List all developers'
                }
        },

        langs: {
                vi: {
                        added: "✓ | Đã thêm quyền developer cho %1 người dùng:\n%2",
                        alreadyDev: "\n⚠ | %1 người dùng đã có quyền developer từ trước rồi:\n%2",
                        missingIdAdd: "⚠ | Vui lòng nhập ID, tag hoặc trả lời tin nhắn người dùng muốn thêm quyền developer",
                        removed: "✓ | Đã xóa quyền developer của %1 người dùng:\n%2",
                        notDev: "⚠ | %1 người dùng không có quyền developer:\n%2",
                        missingIdRemove: "⚠ | Vui lòng nhập ID, tag hoặc trả lời tin nhắn người dùng muốn xóa quyền developer",
                        listDev: "⚙ | Danh sách developers:\n%1",
                        emptyList: "⚠ | Hiện chưa có developer nào."
                },
                en: {
                        added: "✓ | Added developer role for %1 users:\n%2",
                        alreadyDev: "\n⚠ | %1 users already have developer role:\n%2",
                        missingIdAdd: "⚠ | Please enter ID, tag, or reply to user to add developer role",
                        removed: "✓ | Removed developer role of %1 users:\n%2",
                        notDev: "⚠ | %1 users don't have developer role:\n%2",
                        missingIdRemove: "⚠ | Please enter ID, tag, or reply to user to remove developer role",
                        listDev: "⚙ | List of developers:\n%1",
                        emptyList: "⚠ | No developers found."
                }
        },

        onStart: async function ({ message, args, usersData, event, getLang }) {
                if (!Array.isArray(config.devUsers)) {
                        config.devUsers = [];
                }
                config.devUsers = config.devUsers.map(String);

                const configPath = getConfigPath();

                switch (args[0]?.toLowerCase()) {
                        case "add":
                        case "-a": {
                                const uids = extractTargetUids(args, event);
                                if (uids.length === 0) {
                                        return message.reply(getLang("missingIdAdd"));
                                }

                                const notDevIds = [];
                                const devIds = [];
                                for (const uid of uids) {
                                        if (config.devUsers.includes(uid))
                                                devIds.push(uid);
                                        else
                                                notDevIds.push(uid);
                                }

                                config.devUsers.push(...notDevIds);
                                const addedNames = await Promise.all(
                                        notDevIds.map(async uid => ({ uid, name: await usersData.getName(uid) }))
                                );
                                writeFileSync(configPath, JSON.stringify(config, null, 2));

                                return message.reply(
                                        (notDevIds.length > 0 ? getLang("added", notDevIds.length, addedNames.map(({ uid, name }) => `• ${name} (${uid})`).join("\n")) : "")
                                        + (devIds.length > 0 ? getLang("alreadyDev", devIds.length, devIds.map(uid => `• ${uid}`).join("\n")) : "")
                                );
                        }
                        case "remove":
                        case "-r": {
                                const uids = extractTargetUids(args, event);
                                if (uids.length === 0) {
                                        return message.reply(getLang("missingIdRemove"));
                                }

                                const notDevIds = [];
                                const devIds = [];
                                for (const uid of uids) {
                                        if (config.devUsers.includes(uid))
                                                devIds.push(uid);
                                        else
                                                notDevIds.push(uid);
                                }

                                for (const uid of devIds) {
                                        const idx = config.devUsers.indexOf(uid);
                                        if (idx !== -1) config.devUsers.splice(idx, 1);
                                }

                                const removedNames = await Promise.all(
                                        devIds.map(async uid => ({ uid, name: await usersData.getName(uid) }))
                                );
                                writeFileSync(configPath, JSON.stringify(config, null, 2));

                                return message.reply(
                                        (devIds.length > 0 ? getLang("removed", devIds.length, removedNames.map(({ uid, name }) => `• ${name} (${uid})`).join("\n")) : "")
                                        + (notDevIds.length > 0 ? getLang("notDev", notDevIds.length, notDevIds.map(uid => `• ${uid}`).join("\n")) : "")
                                );
                        }
                        case "list":
                        case "-l": {
                                if (!config.devUsers.length) {
                                        return message.reply(getLang("emptyList"));
                                }
                                const getNames = await Promise.all(
                                        config.devUsers.map(async uid => ({ uid, name: await usersData.getName(uid) }))
                                );
                                return message.reply(getLang("listDev", getNames.map(({ uid, name }) => `• ${name} (${uid})`).join("\n")));
                        }
                        default:
                                return message.SyntaxError();
                }
        }
};
                
