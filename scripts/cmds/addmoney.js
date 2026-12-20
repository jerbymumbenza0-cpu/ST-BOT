module.exports = {
    config: {
        name: "addmoney",
        aliases: [],
        version: "2.4.79",
        author: "国︱PEDRI ぐ條",
        countDown: 5,
        role: 2,
        shortDescription: "Add money to another user's balance",
        longDescription: {
            en: "Add money to another user's balance using the addmoney command. Supports suffixes (K, M, B, T, Qa, Qi, ..., NoTg). Reply to a user's message or mention them.",
            fr: "Ajoute de l'argent au solde d'un utilisateur (supporte les suffixes K, M, B, T, Qa, Qi, ..., NoTg). Réponds à son message ou mentionne-le."
        },
        category: "economy",
        guide: {
            en: "{pn} <amount> - Reply to a message or mention a user to add money.\nExample: {pn} 5Qa | {pn} @JohnDoe 10T",
            fr: "{pn} <montant> - Réponds à un message ou mentionne un utilisateur pour ajouter de l'argent.\nExemple : {pn} 5Qa | {pn} @JohnDoe 10T"
        },
    },
    ST: async function ({ api, event, args, usersData, message }) {
        const { getPrefix } = global.utils;
        const p = getPrefix(event.threadID);
        const parseAmount = global.parseAmount || global.utils.parseAmount;
        const formatMoney = global.formatMoney || global.utils.formatMoney;

        let recipientID;
        let rawAmount;

        // Determine recipient and amount (reply or mention)
        if (event.messageReply) {
            recipientID = event.messageReply.senderID;
            rawAmount = args[0];
        } else if (Object.keys(event.mentions || {}).length) {
            recipientID = Object.keys(event.mentions)[0];
            // Récupère le premier argument qui n'est pas une mention
            rawAmount = args.find((a) => !a.startsWith("@"));
        } else {
            return message.reply(
                `Please reply to a user or mention a user to add money.\n` +
                `Usage: ${p}addmoney @mention <amount>\n` +
                `Example: ${p}addmoney @JohnDoe 5Qa`
            );
        }

        const addAmount = parseAmount(rawAmount);

        // Validate the amount to add
        if (isNaN(addAmount) || !Number.isFinite(addAmount) || addAmount <= 0) {
            return message.reply(
                `Invalid amount. Please enter a valid amount (supports K, M, B, T, Qa, Qi, ..., NoTg).\n` +
                `Usage: ${p}addmoney <amount>\n` +
                `Example: ${p}addmoney 100 | ${p}addmoney 2.5Qa`
            );
        }

        // Fetch user data for the recipient
        const recipientData = await usersData.get(recipientID);

        // Check if recipient exists
        if (!recipientData) {
            return message.reply("Recipient not found. Please ensure the mentioned user is valid.");
        }

        // Update recipient's balance
        recipientData.money = (Number(recipientData.money) || 0) + addAmount;

        // Save the updated data
        await usersData.set(recipientID, recipientData);

        // Send a confirmation message with formatted suffix
        return message.reply(
            `✅ Successfully added **${formatMoney(addAmount)}** to **${recipientData.name}**'s balance.\n` +
            `💰 New balance: **${formatMoney(recipientData.money)}**`
        );
    },
};
