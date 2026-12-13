
const DIG = require("@zorner/discord-image-generation");
const axios = require("axios");
const fs = require("fs");
const os = require("os");
const path = require("path");

module.exports = {
    config: {
        name: "gay",
        aliases: ["gay"],
        version: "1.3",
        author: "Rômeo",
        countDown: 5,
        role: 0,
        shortDescription: "Rainbowify someone's avatar",
        longDescription: "Add a rainbow filter to someone's profile picture.",
        category: "fun",
        guide: "{pn} [@mention]"
    },

    onStart: async function ({ message, event }) {
        let pth;

        try {
            const mentions = Object.keys(event.mentions || {});
            const senderID = event.senderID;

            const targetID = event.type === "message_reply"
                ? event.messageReply.senderID
                : mentions.length > 0
                    ? mentions[0]
                    : senderID;

            pth = await makeGay(targetID);

            await message.reply({
                body: "Hey 🏳️‍🌈",
                attachment: fs.createReadStream(pth)
            });

        } catch (error) {
            console.error("GAY COMMAND ERROR:", error);

            return message.reply(
                "❌ Impossible de générer l'image. Vérifie l'accès à l'avatar et réessaie."
            );

        } finally {
            if (pth && fs.existsSync(pth)) {
                try {
                    fs.unlinkSync(pth);
                } catch (e) {
                    console.error("Cleanup error:", e.message);
                }
            }
        }
    }
};

async function getAvatarBuffer(uid) {
    const url = `https://graph.facebook.com/${uid}/picture?width=512&height=512`;

    const response = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 15000,
        maxRedirects: 5,
        headers: {
            "User-Agent": "Mozilla/5.0"
        }
    });

    return Buffer.from(response.data);
}

async function makeGay(uid) {
    const avatar = await getAvatarBuffer(uid);

    const img = await new DIG.Gay().getImage(avatar);

    if (!img || !Buffer.isBuffer(img)) {
        throw new Error("Image generation failed");
    }

    const pth = path.join(
        os.tmpdir(),
        `gay_${Date.now()}_${Math.floor(Math.random() * 10000)}.png`
    );

    fs.writeFileSync(pth, img);

    return pth;
}
