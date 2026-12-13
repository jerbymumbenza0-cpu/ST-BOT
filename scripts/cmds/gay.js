const DIG = require("@zorner/discord-image-generation");
const axios = require("axios");
const fs = require("fs");
const os = require("os");
const path = require("path");

module.exports = {
    config: {
        name: "gay",
        aliases: ["gay"],
        version: "2.1",
        author: "Rômeo",
        countDown: 5,
        role: 0,
        shortDescription: "Rainbowify someone's avatar",
        longDescription: "Transforme la photo de profil d'une personne avec un effet arc-en-ciel.",
        category: "fun",
        guide: "{pn} [@mention] ou réponds au message d'une personne."
    },

    onStart: async function ({ message, event, usersData }) {
        let filePath = null;

        const cleanup = () => {
            if (filePath && fs.existsSync(filePath)) {
                try {
                    fs.unlinkSync(filePath);
                } catch (err) {
                    console.error("Cleanup error:", err.message);
                }
            }
        };

        try {
            const mentions = Object.keys(event.mentions || {});

            let targetID;
            if (event.type === "message_reply" && event.messageReply?.senderID) {
                targetID = event.messageReply.senderID;
            } else if (mentions.length > 0) {
                targetID = mentions[0];
            } else {
                targetID = event.senderID;
            }

            let avatarUrl;
            if (usersData && typeof usersData.getAvatarUrl === "function") {
                avatarUrl = await usersData.getAvatarUrl(targetID);
            }

            if (!avatarUrl && usersData && typeof usersData.get === "function") {
                const userData = await usersData.get(targetID);
                avatarUrl = userData?.avatar;
            }

            if (!avatarUrl) {
                avatarUrl = `https://graph.facebook.com/${targetID}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;
            }

            const response = await axios.get(avatarUrl, {
                responseType: "arraybuffer",
                timeout: 20000,
                maxRedirects: 5,
                headers: {
                    "User-Agent": "Mozilla/5.0"
                }
            });

            const avatarBuffer = Buffer.from(response.data);
            if (!avatarBuffer.length) {
                throw new Error("Avatar vide ou inaccessible");
            }

            // Certaines versions attendent un buffer ou une URL/dataURI ; on passe le buffer
            const rawResult = await new DIG.Gay().getImage(avatarBuffer);
            const generatedImage = Buffer.isBuffer(rawResult)
                ? rawResult
                : Buffer.from(rawResult);

            if (!generatedImage.length) {
                throw new Error("La génération de l'image a échoué");
            }

            filePath = path.join(
                os.tmpdir(),
                `gay_${Date.now()}_${Math.floor(Math.random() * 10000)}.png`
            );

            fs.writeFileSync(filePath, generatedImage);

            const sent = await message.reply({
                body: "🏳️‍🌈 Voici le résultat !",
                attachment: fs.createReadStream(filePath)
            });

            // Nettoyer après un court délai pour laisser le stream terminer l'envoi
            setTimeout(cleanup, 5000);
            return sent;

        } catch (error) {
            cleanup();
            console.error("GAY COMMAND ERROR:", error);

            return message.reply(
                `❌ Impossible de récupérer ou transformer cette photo de profil : ${error.message}`
            );
        }
    }
};
        
