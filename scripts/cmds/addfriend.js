function getPrefixSafe(threadID) {
    try {
        if (typeof global?.utils?.getPrefix === "function") {
            return global.utils.getPrefix(threadID) || "/";
        }
    } catch (_) {}
    return global?.GoatBot?.config?.prefix || global?.config?.prefix || "/";
}

function extractTargetUserId(rawInput, event) {
    const fallbackReplyId = event?.messageReply?.senderID
        ? String(event.messageReply.senderID).trim()
        : "";

    const candidate = String(rawInput || "").trim() || fallbackReplyId;
    if (!candidate) return "";

    if (/^\d+$/.test(candidate)) {
        return candidate;
    }

    if (candidate.includes("facebook.com") || candidate.includes("fb.com") || candidate.includes("m.facebook.com")) {
        const match = candidate.match(/(?:profile\.php\?id=|(?:\?|&)id=|facebook\.com\/|fb\.com\/|m\.facebook\.com\/)(\d+)/i);
        if (match && match[1]) {
            return match[1];
        }
        return "";
    }

    return candidate;
}

function callSendFriendRequest(api, userID) {
    return new Promise((resolve, reject) => {
        if (!api || typeof api.sendFriendRequest !== "function") {
            return reject(new Error("sendFriendRequest is not supported by this API."));
        }

        try {
            const res = api.sendFriendRequest(userID, (err, data) => {
                if (err) reject(err);
                else resolve(data);
            });

            if (res && typeof res.then === "function") {
                res.then(resolve).catch(reject);
            }
        } catch (err) {
            reject(err);
        }
    });
}

module.exports = {
    config: {
        name: "addfriend",
        aliases: [],
        version: "2.4.72",
        author: "ST | Sheikh Tamim",
        countDown: 10,
        role: 2,
        shortDescription: {
            en: "Send friend request to a user",
            fr: "Envoyer une demande d'ami"
        },
        description: {
            en: "Send friend request to a Facebook user by their ID or profile URL",
            fr: "Envoyer une demande d'ami Facebook via l'UID ou l'URL du profil"
        },
        category: "owner",
        guide: {
            en: "{pn} <userID> - Send friend request to user by ID\n{pn} <profile URL> - Send friend request to user by profile URL",
            fr: "{pn} <userID> - Envoyer une demande d'ami par ID\n{pn} <URL profil> - Envoyer une demande d'ami par URL"
        }
    },

    ST: async function ({ api, message, args, event }) {
        const prefix = getPrefixSafe(event?.threadID);

        try {
            const userID = extractTargetUserId(args?.[0], event);

            if (!userID) {
                return await message.reply(
                    `❌ Please provide a user ID or profile URL.\n\nUsage:\n• ${prefix}addfriend 61579896599103\n• ${prefix}addfriend https://www.facebook.com/profile.php?id=61579896599103`
                );
            }

            if (!/^\d+$/.test(userID)) {
                return await message.reply(
                    "❌ Invalid user ID format. Please provide a valid numeric user ID or Facebook profile URL."
                );
            }

            const result = await callSendFriendRequest(api, userID);

            if (result && (result.success === true || result.success === undefined)) {
                let responseMessage = "✅ FRIEND REQUEST SENT SUCCESSFULLY!\n";
                responseMessage += "═══════════════════════════════\n\n";
                responseMessage += `👤 User ID: ${result.userID || userID}\n`;
                responseMessage += `📝 Status: ${result.friendshipStatus || "PENDING"}\n`;

                if (result.actionTitle) {
                    responseMessage += `⚡ Action: ${result.actionTitle}\n`;
                }

                responseMessage += "\n═══════════════════════════════";
                responseMessage += "\n💡 The friend request has been sent successfully!";

                return await message.reply(responseMessage);
            }

            return await message.reply(`❌ Failed to send friend request to user ID: ${userID}`);
        } catch (error) {
            console.error("Error in addfriend command:", error);

            let errorMessage = "❌ An error occurred while sending friend request.\n\n";

            if (error?.message && error.message.includes("GraphQL")) {
                errorMessage += "🔍 Error: GraphQL request failed\n";
                errorMessage += "💡 This might happen if:\n";
                errorMessage += "• The user ID doesn't exist\n";
                errorMessage += "• The user has blocked friend requests\n";
                errorMessage += "• You've already sent a request to this user\n";
                errorMessage += "• Rate limiting is in effect\n";
            } else if (error?.error) {
                errorMessage += `🔍 Error: ${error.error}\n`;
            } else if (error?.message) {
                errorMessage += `🔍 Error: ${error.message}\n`;
            } else {
                errorMessage += "🔍 Error: Unknown error occurred\n";
            }

            errorMessage += "\nPlease try again later or check the user ID.";

            return await message.reply(errorMessage);
        }
    }
};
                                              
