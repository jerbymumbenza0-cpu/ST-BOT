const getPrefixSafe = (threadID) => {
    try {
        if (typeof global?.utils?.getPrefix === "function") {
            return global.utils.getPrefix(threadID) || "/";
        }
    } catch (_) {}
    return global?.GoatBot?.config?.prefix || global?.config?.prefix || "/";
};

function invokeWithTimeout(fn, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
        let settled = false;

        const done = (err, data) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (err) reject(err);
            else resolve(data);
        };

        const timer = setTimeout(() => {
            done(new Error("API request timed out."));
        }, timeoutMs);

        try {
            const res = fn(done);
            if (res && typeof res.then === "function") {
                res.then((data) => done(null, data)).catch((err) => done(err));
            }
        } catch (err) {
            done(err);
        }
    });
}

function callActiveStatusApi(api, isActive) {
    if (!api) {
        return Promise.reject(new Error("API instance is missing."));
    }

    // 1. Standard GoatBot / ws3-fca / fca-unofficial
    if (typeof api.setActiveStatus === "function") {
        return invokeWithTimeout((cb) => api.setActiveStatus(isActive, cb));
    }

    // 2. Certaines variantes de fca
    if (typeof api.setActiveClient === "function") {
        return invokeWithTimeout((cb) => api.setActiveClient(isActive, cb));
    }

    // 3. setPresence("active" | "offline")
    if (typeof api.setPresence === "function") {
        return invokeWithTimeout((cb) =>
            api.setPresence(isActive ? "active" : "offline", cb)
        );
    }

    // 4. changeOnlineStatus (autres forks)
    if (typeof api.changeOnlineStatus === "function") {
        return invokeWithTimeout((cb) => api.changeOnlineStatus(isActive, cb));
    }

    // 5. Fallback via setOptions({ online: true/false }) si supporté
    if (typeof api.setOptions === "function") {
        try {
            api.setOptions({ online: isActive });
            return Promise.resolve({ fallback: "setOptions" });
        } catch (err) {
            return Promise.reject(err);
        }
    }

    return Promise.reject(
        new Error("Active status is not supported by this API wrapper.")
    );
}

async function runActiveStatus({ message, args, api, event }) {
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
                global.__activeStatusState = true;
                return message.reply("✅ Active status turned ON");
            }

            case "off":
            case "false":
            case "0": {
                await callActiveStatusApi(api, false);
                global.__activeStatusState = false;
                return message.reply("✅ Active status turned OFF");
            }

            case "status":
            case "info": {
                const current =
                    global.__activeStatusState === true
                        ? "ON (active)"
                        : global.__activeStatusState === false
                        ? "OFF (offline)"
                        : "Unknown (not set yet)";

                return message.reply(
                    `📱 Active Status Info:\n\n` +
                    `• Current state: ${current}\n\n` +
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
        const reason = error?.message || (typeof error === "string" ? error : "Unknown error");
        return message.reply(
            `❌ An error occurred while setting active status. Please try again later.\nReason: ${reason}`
        );
    }
}

module.exports = {
    config: {
        name: "activestatus",
        aliases: ["active", "onlinestatus"],
        version: "2.4.75",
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

    ST: runActiveStatus,
    onStart: runActiveStatus
};
