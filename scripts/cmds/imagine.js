
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const os = require("os");

module.exports = {
  config: {
    name: "imagine",
    aliases: ["img", "polli", "aiimage"],
    version: "2.0",
    author: "国︱PEDRI ぐ條",
    countDown: 15,
    role: 0,
    shortDescription: "Génération d'images IA",
    category: "IA",
    guide: "{pn} <description>"
  },

  onStart: async function ({ message, args }) {
    const API_KEY = "sk_g1giWC7qIDpAqZfeqIcAIWU8CVl9qs2u";

    const prompt = args.join(" ");

    if (!prompt) {
      return message.reply(
        "🖼️ Utilisation : .imagine un guerrier anime aux yeux rouges"
      );
    }

    let filePath;

    try {
      await message.reply("🎨 Génération de ton image en cours...");

      const url =
        `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?model=black-forest-labs/flux.1-schnell&width=1024&height=1024&nologo=true`;

      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${API_KEY}`
        },
        responseType: "arraybuffer",
        timeout: 180000,
        validateStatus: status => status === 200
      });

      const contentType = response.headers["content-type"] || "";

      if (!contentType.startsWith("image/")) {
        throw new Error("Pollinations n'a pas retourné une image.");
      }

      const extension = contentType.includes("png")
        ? ".png"
        : contentType.includes("svg")
        ? ".svg"
        : ".jpg";

      filePath = path.join(
        os.tmpdir(),
        `goatbot_${Date.now()}${extension}`
      );

      fs.writeFileSync(filePath, Buffer.from(response.data));

      if (fs.statSync(filePath).size < 1000) {
        throw new Error("Image reçue invalide.");
      }

      await message.reply({
        body: `✅ IMAGE GÉNÉRÉE !\n\n📝 Prompt : ${prompt}\n\n🤖 Powered by Pollinations AI`,
        attachment: fs.createReadStream(filePath)
      });

    } catch (error) {
      console.error("IMAGINE ERROR:", error.message);

      await message.reply(
        "❌ Erreur de génération ou d'envoi de l'image."
      );

    } finally {
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
  }
};
      
