const getPrefixSafe = (threadID) => {
    try {
        if (typeof global?.utils?.getPrefix === "function") {
            return global.utils.getPrefix(threadID) || "/";
        }
    } catch (_) {}
    return global?.GoatBot?.config?.prefix || global?.config?.prefix || "/";
};

function callActiveStatusApi(api, isActive) {
    return new Promise((resolve, reject) => {
        if (!api) {
            return reject(new Error("API instance is missing."));
        }

        if (typeof api.setActiveStatus === "function") {
            try {
                const res = api.setActiveStatus(isActive, (err, data) => {
                    if (err) reject(err);
                    else resolve(data);
                });
                if (res && typeof res.then === "function") {
                    res.then(resolve).catch(reject);
                }
            } catch (err) {
                reject(err);
            }
            return;
        }

        if (typeof api.setPresence === "function") {
            try {
                const res = api.setPresence(isActive ? "active" : "offline", (err, data) => {
                    if (err) reject(err);
                    else resolve(data);
                });
                if (res && typeof res.then === "function") {
                    res.then(resolve).catch(reject);
                }
            } catch (err) {
                reject(err);
            }
            return;
        }

        reject(new Error("setActiveStatus is not supported by this API."));
    });
}

module.exports = {
    config: {
        name: "activestatus",
        aliases: ["active", "onlinestatus"],
        version: "2.4.74",
        author: "Sheikh Tamim",
        countDown: 3,
        role: 2,
        description: "Set your active status on/off on Facebook",
        category: "owner",
        guide: {
            en: "{pn} on - Turn on active status\n{pn} off - Turn off active status\n{pn} status - Check current status",
            fr: "{pn} on - Activer le statut en ligne\n{pn} off - Désactiver le statut en ligne\n{pn} status - Afficher les infos du statut"
        }
    },

    ST: async function ({ message, args, api, event }) {
        const prefix = getPrefixSafe(event?.threadID);
        const action = String(args?.[0] || "").trim().toLowerCase();

        if (!action) {
            return message.reply(
                `📱 Active Status Commands:\n\n` +
                `• ${prefix}activestatus on - Turn on active status\n` +
                `• ${prefix}activestatus off - Turn off active status\n` +
                `• ${prefix}activestatus status - Check current status`
            );
        }

        try {
            switch (action) {
                case "on":
                case "true":
                case "1": {
                    await callActiveStatusApi(api, true);
                    return message.reply("✅ Active status turned ON");
                }

                case "off":
                case "false":
                case "0": {
                    await callActiveStatusApi(api, false);
                    return message.reply("✅ Active status turned OFF");
                }

                case "status":
                case "info": {
                    return message.reply(
                        `📱 Active Status Info:\n\n` +
                        `🔍 Use "on" or "off" to change your active status\n\n` +
                        `• ON: Friends can see when you're active\n` +
                        `• OFF: You appear offline to friends\n\n` +
                        `Note: This affects your visibility across Facebook Messenger.`
                    );
                }

                default:
                    return message.reply("❌ Invalid action! Use: on, off, or status");
            }
        } catch (error) {
            console.error("Active Status Error:", error);
            const reason = error?.message ? `\nReason: ${error.message}` : "";
            return message.reply(`❌ An error occurred while setting active status. Please try again later.${reason}`);
        }
    }
};
                    
