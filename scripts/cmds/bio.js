const MAX_BIO_LENGTH = 101;

function callChangeBio(api, bioText) {
  return new Promise((resolve, reject) => {
    if (!api || typeof api.changeBio !== "function") {
      return reject(new Error("api.changeBio n'est pas disponible sur cette version de FCA."));
    }

    try {
      const maybePromise = api.changeBio(bioText, (err) => {
        if (err) reject(err);
        else resolve();
      });

      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(resolve).catch(reject);
      }
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = {
  config: {
    name: "bio",
    version: "2.0.0",
    author: "Aminul Sardar",
    countDown: 5,
    role: 2,
    shortDescription: {
      vi: "Đổi tiểu sử cho bot",
      en: "Change bot bio",
      fr: "Changer la bio du bot"
    },
    longDescription: {
      vi: "Đổi tiểu sử (bio) của tài khoản bot",
      en: "Change the Facebook bio of the bot account",
      fr: "Modifie la biographie du compte Facebook du bot"
    },
    category: "owner",
    guide: {
      en: "{pn} <text>",
      fr: "{pn} <nouvelle bio>"
    }
  },

  onStart: async function ({ args, message, api }) {
    const newBio = args.join(" ").trim();

    if (!newBio) {
      return message.reply("❌ Veuillez entrer une bio.\n▸ Exemple : `bio Bot actif 24/7 ⚡`");
    }

    if (newBio.length > MAX_BIO_LENGTH) {
      return message.reply(
        `❌ La bio est trop longue (**${newBio.length}/${MAX_BIO_LENGTH}** caractères maximum sur Facebook).`
      );
    }

    try {
      await callChangeBio(api, newBio);
      return message.reply(`✅ Bio du bot mise à jour :\n▸ **${newBio}**`);
    } catch (error) {
      console.error("Erreur bio:", error);
      return message.reply(
        `❌ Impossible de changer la bio pour le moment.\n▸ Détail : ${error?.message || "Erreur inconnue"}`
      );
    }
  }
};
