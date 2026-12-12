module.exports = {
  config: {
    name: "story",
    aliases: [],
    version: "2.5.0",
    author: "ST | Sheikh Tamim (Fix FR)",
    countDown: 3,
    role: 2,
    shortDescription: "Gestion complète des stories Facebook",
    longDescription: "Gère les stories : ajouter, lister, supprimer, réagir, marquer comme vue et répondre",
    category: "owner",
    guide: {
      en: "   {pn} add -> répondre à une photo/vidéo pour publier en story\n"
         + "   {pn} check -> lister vos stories actives\n"
         + "   {pn} delete <storyID> -> supprimer une story\n"
         + "   {pn} react <storyID> <réaction> -> réagir à une story\n"
         + "   {pn} seen <storyID> -> marquer une story comme vue"
    }
  },

  langs: {
    en: {
      loading: "⏳ Traitement de la requête en cours...",
      error: "❌ Une erreur est survenue : %1",
      invalidStoryId: "❌ ID de story invalide ou introuvable.",
      noMessage: "❌ Veuillez écrire un message de réponse.",
      replySuccess: "✅ Réponse envoyée à la story avec succès.",
      reactSuccess: "✅ Réaction ajoutée (%1) sur la story %2.",
      seenSuccess: "✅ Story %1 marquée comme vue.",
      storyAdded: "✅ Story publiée avec succès !",
      storyDeleted: "✅ Story supprimée avec succès.",
      noStories: "📭 Aucune story trouvée sur le compte.",
      menuPrompt: "📌 Story sélectionnée : %1\nChoisissez une action en répondant à ce message :\n\n"
                + "1️⃣ Répondre par message\n"
                + "2️⃣ Réagir (👍, ❤️, 😂, 😮, 😢, 😡)\n"
                + "3️⃣ Marquer comme vue\n"
                + "4️⃣ Actualiser la liste des stories\n"
                + "5️⃣ Supprimer cette story\n\n"
                + "💡 Astuce : vous pouvez aussi envoyer directement un emoji/réaction ou un texte de réponse."
    }
  },

  ST: async function ({ event, message, api, args, getLang }) {
    try {
      if (!args || args.length === 0) {
        return message.reply(module.exports.config.guide.en);
      }

      const action = args[0].toLowerCase();

      switch (action) {
        case "react":
          return await module.exports.handleStoryReaction(args, api, message, getLang);

        case "seen":
          return await module.exports.handleStorySeen(args, api, message, getLang);

        case "add":
          return await module.exports.handleAddStory(api, message, getLang, event);

        case "delete":
          return await module.exports.handleDeleteStory(args, api, message, getLang);

        case "check":
          return await module.exports.handleCheckStories(api, message, getLang, event);

        default:
          return message.reply(module.exports.config.guide.en);
      }
    } catch (error) {
      console.error("Story command error:", error);
      return message.reply(getLang("error", error.message || error));
    }
  },

  handleStoryReaction: async function (args, api, message, getLang) {
    if (args.length < 3) {
      return message.reply("Utilisation : story react <storyID> <réaction>");
    }

    const storyID = args[1];
    const reaction = normalizeReaction(args[2]);

    if (!reaction) {
      return message.reply("❌ Réaction invalide. Utilisez : 👍, ❤️, 😂, 😮, 😢, 😡 ou like, love, haha, wow, sad, angry.");
    }

    try {
      const result = await new Promise((resolve, reject) => {
        api.setStoryReaction(storyID, reaction, (err, data) => {
          if (err) reject(err);
          else resolve(data || {});
        });
      });

      const targetId = result.story_id || storyID;
      const appliedReaction = result.reaction || reaction;
      const ts = result.timestamp ? new Date(result.timestamp).toLocaleString() : new Date().toLocaleString();

      return message.reply(
        `${getLang("reactSuccess", appliedReaction, targetId)}\n🕐 Heure : ${ts}`
      );
    } catch (error) {
      return message.reply(getLang("error", error.message || error));
    }
  },

  handleStorySeen: async function (args, api, message, getLang) {
    if (args.length < 2) {
      return message.reply("Utilisation : story seen <storyID>");
    }

    const storyID = args[1];

    try {
      const result = await new Promise((resolve, reject) => {
        api.setStorySeen(storyID, (err, data) => {
          if (err) reject(err);
          else resolve(data || {});
        });
      });

      const targetId = result.story_id || storyID;
      const seenTime = result.seen_time ? new Date(result.seen_time).toLocaleString() : new Date().toLocaleString();

      let responseMsg = `${getLang("seenSuccess", targetId)}\n`;
      if (result.bucket_id) {
        responseMsg += `🗂️ Bucket ID : ${result.bucket_id}\n`;
      }
      responseMsg += `🕐 Vu à : ${seenTime}`;

      return message.reply(responseMsg);
    } catch (error) {
      return message.reply(getLang("error", error.message || error));
    }
  },

  handleAddStory: async function (api, message, getLang, event) {
    if (!event.messageReply || !event.messageReply.attachments || event.messageReply.attachments.length === 0) {
      return message.reply("❌ Répondez à une photo ou une vidéo avec `story add` pour la publier en story.");
    }

    const attachment = event.messageReply.attachments[0];
    if (!["photo", "video"].includes(attachment.type)) {
      return message.reply("❌ Seules les photos et vidéos sont acceptées pour une story.");
    }

    try {
      await message.reply(getLang("loading"));
      const attachmentStream = await global.utils.getStreamFromURL(attachment.url);

      const result = await new Promise((resolve, reject) => {
        api.storyManager({ action: "add", attachment: attachmentStream }, (err, data) => {
          if (err) reject(err);
          else resolve(data || {});
        });
      });

      let responseMsg = `${getLang("storyAdded")}\n`;
      responseMsg += `━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      if (result.story_id) responseMsg += `📖 Story ID : ${result.story_id}\n`;
      if (result.photoID) responseMsg += `📷 Média ID : ${result.photoID}\n`;
      responseMsg += `📊 Statut : ${result.success === false ? "Échec" : "Succès"}\n`;
      responseMsg += `🕐 Publié : ${new Date().toLocaleString()}`;

      return message.reply(responseMsg);
    } catch (error) {
      return message.reply(getLang("error", error.message || error));
    }
  },

  handleDeleteStory: async function (args, api, message, getLang) {
    if (args.length < 2) {
      return message.reply("Utilisation : story delete <storyID>");
    }

    const storyID = args[1];

    try {
      const result = await new Promise((resolve, reject) => {
        api.storyManager({ action: "delete", storyID }, (err, data) => {
          if (err) reject(err);
          else resolve(data || {});
        });
      });

      const deletedIds = Array.isArray(result.deleted_story_ids) && result.deleted_story_ids.length > 0
        ? result.deleted_story_ids.join(", ")
        : storyID;

      let responseMsg = `${getLang("storyDeleted")}\n`;
      responseMsg += `🗑️ ID(s) supprimé(s) : ${deletedIds}\n`;
      responseMsg += `📊 Statut : ${result.success === false ? "Échec" : "Succès"}\n`;
      responseMsg += `🕐 Supprimé : ${new Date().toLocaleString()}`;

      return message.reply(responseMsg);
    } catch (error) {
      return message.reply(getLang("error", error.message || error));
    }
  },

  handleCheckStories: async function (api, message, getLang, event) {
    try {
      const result = await new Promise((resolve, reject) => {
        api.storyManager({ action: "check" }, (err, data) => {
          if (err) reject(err);
          else resolve(data || {});
        });
      });

      const stories = Array.isArray(result.stories) ? result.stories : [];
      const storyCount = typeof result.count === "number" ? result.count : stories.length;

      if (stories.length === 0 && storyCount === 0) {
        return message.reply(getLang("noStories"));
      }

      let responseMsg = `📖 Vos Stories (${storyCount}) :\n`;
      responseMsg += `━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;

      if (stories.length > 0) {
        stories.slice(0, 10).forEach((story, index) => {
          const created = story.creation_time
            ? new Date(story.creation_time * 1000).toLocaleString()
            : "Date inconnue";
          const attachCount = Array.isArray(story.attachments) ? story.attachments.length : 0;

          responseMsg += `${index + 1}. ID : ${story.id}\n`;
          responseMsg += `   📅 Créée : ${created}\n`;
          responseMsg += `   📎 Pièces jointes : ${attachCount}\n`;
          if (story.bucket_id) {
            responseMsg += `   🗂️ Bucket ID : ${story.bucket_id}\n`;
          }
          responseMsg += `\n`;
        });

        if (stories.length > 10) {
          responseMsg += `... et ${stories.length - 10} autre(s) story(ies).\n\n`;
        }
        responseMsg += `💬 Répondez avec un numéro (1 à ${Math.min(stories.length, 10)}) pour gérer une story.`;
      } else {
        responseMsg += `📊 ${storyCount} story(ies) détectée(s) sans détail complet.\n`;
      }

      return message.reply({ body: responseMsg }, (err, info) => {
        if (!err && info) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: module.exports.config.name,
            messageID: info.messageID,
            author: event.senderID,
            stories,
            type: "story_list"
          });
        }
      });
    } catch (error) {
      return message.reply(getLang("error", error.message || error));
    }
  },

  onReply: async function ({ message, event, Reply, getLang, api }) {
    if (event.senderID !== Reply.author) return;

    const { storyID, stories, type, pendingAction } = Reply;
    const input = (event.body || "").trim();

    if (!input) {
      return message.reply(getLang("noMessage"));
    }

    // 1. Sélection d'une story depuis la liste affichée par `story check`
    if (type === "story_list") {
      const idx = parseInt(input, 10) - 1;
      if (isNaN(idx) || !Array.isArray(stories) || idx < 0 || idx >= stories.length) {
        return message.reply(`❌ Numéro invalide. Choisissez un chiffre entre 1 et ${stories.length}.`);
      }

      const selectedStory = stories[idx];
      if (!selectedStory || !selectedStory.id) {
        return message.reply(getLang("invalidStoryId"));
      }

      return message.reply({ body: getLang("menuPrompt", selectedStory.id) }, (err, info) => {
        if (!err && info) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: module.exports.config.name,
            messageID: info.messageID,
            author: event.senderID,
            storyID: selectedStory.id,
            stories,
            type: "options",
            pendingAction: null
          });
        }
      });
    }

    // 2. Menu interactif pour une story précise
    if (type === "options") {
      if (!storyID) {
        return message.reply(getLang("invalidStoryId"));
      }

      // Si l'utilisateur a choisi "1" (répondre) au tour précédent
      if (pendingAction === "awaiting_reply") {
        try {
          await new Promise((resolve, reject) => {
            api.sendStoryReply(storyID, input, (err, data) => {
              if (err) reject(err);
              else resolve(data);
            });
          });
          return message.reply(getLang("replySuccess"));
        } catch (error) {
          return message.reply(getLang("error", error.message || error));
        }
      }

      // Choix numérique du menu
      if (["1", "1️⃣"].includes(input)) {
        return message.reply({ body: `✍️ Envoyez le message de réponse pour la story ${storyID} :` }, (err, info) => {
          if (!err && info) {
            global.GoatBot.onReply.set(info.messageID, {
              commandName: module.exports.config.name,
              messageID: info.messageID,
              author: event.senderID,
              storyID,
              stories,
              type: "options",
              pendingAction: "awaiting_reply"
            });
          }
        });
      }

      if (["2", "2️⃣"].includes(input)) {
        return message.reply("👍 Envoyez une réaction (👍, ❤️, 😂, 😮, 😢, 😡 ou like, love, haha, wow, sad, angry) en réponse à ce message.");
      }

      if (["3", "3️⃣"].includes(input)) {
        try {
          await new Promise((resolve, reject) => {
            api.setStorySeen(storyID, (err, data) => {
              if (err) reject(err);
              else resolve(data);
            });
          });
          return message.reply(getLang("seenSuccess", storyID));
        } catch (error) {
          return message.reply(getLang("error", error.message || error));
        }
      }

      if (["4", "4️⃣"].includes(input)) {
        return await module.exports.handleCheckStories(api, message, getLang, event);
      }

      if (["5", "5️⃣"].includes(input)) {
        return await module.exports.handleDeleteStory(["delete", storyID], api, message, getLang);
      }

      // Si l'utilisateur envoie directement une réaction valide
      const reaction = normalizeReaction(input);
      if (reaction) {
        try {
          await new Promise((resolve, reject) => {
            api.setStoryReaction(storyID, reaction, (err, data) => {
              if (err) reject(err);
              else resolve(data);
            });
          });
          return message.reply(getLang("reactSuccess", reaction, storyID));
        } catch (error) {
          return message.reply(getLang("error", error.message || error));
        }
      }

      // Sinon, envoyer le texte saisi comme réponse à la story
      try {
        await new Promise((resolve, reject) => {
          api.sendStoryReply(storyID, input, (err, data) => {
            if (err) reject(err);
            else resolve(data);
          });
        });
        return message.reply(getLang("replySuccess"));
      } catch (error) {
        return message.reply(getLang("error", error.message || error));
      }
    }
  }
};

function normalizeReaction(raw) {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  const emojiMap = {
    "👍": "like",
    "❤️": "love",
    "❤": "love",
    "😂": "haha",
    "😮": "wow",
    "😢": "sad",
    "😡": "angry"
  };
  if (emojiMap[raw.trim()]) return emojiMap[raw.trim()];
  const validWords = ["like", "love", "haha", "wow", "sad", "angry"];
  return validWords.includes(cleaned) ? cleaned : null;
        }
      
