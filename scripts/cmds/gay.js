
const DIG = require("@zorner/discord-image-generation");
const axios = require("axios");
const fs = require("fs");
const os = require("os");
const path = require("path");

module.exports = {
    config: {
        name: "gay",
        aliases: ["gay"],
        version: "2.0",
        author: "Rômeo",
        countDown: 5,
        role: 0,
        shortDescription: "Rainbowify someone's avatar",
        longDescription: "Transforme la photo de profil d'une personne avec un effet arc-en-ciel.",
        category: "fun",
        guide: "{pn} [@mention] ou réponds au message d'une personne."
    },

    onStart: async function ({ message, event, usersData }) {
        let filePath;

        try {
            const mentions = Object.keys(event.mentions || {});

            // Déterminer la cible
            let targetID;

            if (event.type === "message_reply" && event.messageReply?.senderID) {
                targetID = event.messageReply.senderID;
            } else if (mentions.length > 0) {
                targetID = mentions[0];
            } else {
                targetID = event.senderID;
            }

            // Récupérer la photo de profil depuis GoatBot
            let avatarUrl;

            if (usersData && typeof usersData.getAvatarUrl === "function") {
                avatarUrl = await usersData.getAvatarUrl(targetID);
            }

            if (!avatarUrl && usersData && typeof usersData.get === "function") {
                const userData = await usersData.get(targetID);
                avatarUrl = userData?.avatar;
            }

            // Secours : URL Facebook Graph
            if (!avatarUrl) {
                avatarUrl = `https://graph.facebook.com/${targetID}/picture?width=512&height=512`;
            }

            // Télécharger la photo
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

            // Appliquer l'effet gay
            const generatedImage = await new DIG.Gay().getImage(avatarBuffer);

            if (!Buffer.isBuffer(generatedImage)) {
                throw new Error("La génération de l'image a échoué");
            }

            // Créer le fichier temporaire
            filePath = path.join(
                os.tmpdir(),
                `gay_${Date.now()}_${Math.floor(Math.random() * 10000)}.png`
            );

            fs.writeFileSync(filePath, generatedImage);

            // Envoyer l'image transformée
            return message.reply({
                body: "🏳️‍🌈 Voici le résultat !",
                attachment: fs.createReadStream(filePath)
            });

        } catch (error) {
            console.error("GAY COMMAND ERROR:", error);

            return message.reply(
                "❌ Impossible de récupérer ou transformer cette photo de profil. Réessaie."
            );

        } finally {
            if (filePath && fs.existsSync(filePath)) {
                try {
                    fs.unlinkSync(filePath);
                } catch (error) {
                    console.error("Cleanup error:", error.message);
                }
            }
        }
    }
};
            
