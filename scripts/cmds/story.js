function invokeApi(fn) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, data) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(data || {});
    };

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

function extractStoriesList(result) {
  if (!result) return { stories: [], count: 0 };

  if (Array.isArray(result)) {
    return { stories: result, count: result.length };
  }

  if (Array.isArray(result.stories)) {
    const count = typeof result.count === "number" ? result.count : result.stories.length;
    return { stories: result.stories, count };
  }

  if (Array.isArray(result.buckets)) {
    const flattened = [];
    for (const bucket of result.buckets) {
      const bucketId = bucket?.id || bucket?.bucket_id;
      const items = Array.isArray(bucket?.stories) ? bucket.stories : [];
      for (const item of items) {
        flattened.push({
          ...item,
          id: item?.id || item?.story_id || bucketId,
          bucket_id: item?.bucket_id || bucketId
        });
      }
    }
    const count = typeof result.count === "number" ? result.count : flattened.length;
    return { stories: flattened, count };
  }

  if (result.data) {
    return extractStoriesList(result.data);
  }

  return { stories: [], count: typeof result.count === "number" ? result.count : 0 };
}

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

async function runStoryCommand({ event, message, api, args, getLang }) {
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
      case "del":
      case "rm":
        return await module.exports.handleDeleteStory(args, api, message, getLang, event);
      case "check":
      case "list":
        return await module.exports.handleCheckStories(api, message, getLang, event);
      default:
        return message.reply(module.exports.config.guide.en);
    }
  } catch (error) {
    console.error("Story command error:", error);
    return message.reply(getLang("error", error.message || error));
  }
}
module.exports = {
  config: {
    name: "story",
    aliases: [],
    version: "2.6.0",
    author: "ST | Sheikh Tamim (Fix FR)",
    countDown: 3,
    role: 2,
    shortDescription: "Gestion complète des stories Facebook",
    longDescription: "Gère les stories : ajouter, lister, supprimer par numéro, réagir, marquer comme vue et répondre",
    category: "owner",
    guide: {
      en: "   {pn} add -> répondre à une photo/vidéo pour publier en story\n"
         + "   {pn} check -> lister vos stories actives\n"
         + "   {pn} delete -> afficher la liste et répondre avec un numéro (ex: 1)\n"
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
      noStories: "📭 Aucune story active trouvée en ligne sur le compte.",
      menuPrompt: "📌 Story sélectionnée : %1\nChoisissez une action en répondant à ce message :\n\n"
                + "1️⃣ Répondre par message\n"
                + "2️⃣ Réagir (👍, ❤️, 😂, 😮, 😢, 😡)\n"
                + "3️⃣ Marquer comme vue\n"
                + "4️⃣ Actualiser la liste des stories\n"
                + "5️⃣ Supprimer cette story\n\n"
                + "💡 Astuce : vous pouvez aussi envoyer directement un emoji/réaction ou un texte de réponse."
    }
  },

  ST: runStoryCommand,
  onStart: runStoryCommand,

  fetchOnlineStories: async function (api) {
    if (typeof api?.storyManager !== "function") {
      throw new Error("api.storyManager n'est pas disponible sur cette API.");
    }
    const raw = await invokeApi((cb) => api.storyManager({ action: "check" }, cb));
    return extractStoriesList(raw);
  },

  deleteStoryById: async function (api, storyID) {
    return await invokeApi((cb) => api.storyManager({ action: "delete", storyID }, cb));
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
      const result = await invokeApi((cb) => api.setStoryReaction(storyID, reaction, cb));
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
      const result = await invokeApi((cb) => api.setStorySeen(storyID, cb));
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

      const result = await invokeApi((cb) =>
        api.storyManager({ action: "add", attachment: attachmentStream }, cb)
      );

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
  handleDeleteStory: async function (args, api, message, getLang, event) {
    const target = args[1];

    if (!target) {
      try {
        const { stories } = await module.exports.fetchOnlineStories(api);
        const validStories = stories.filter((s) => s && (s.id || s.story_id));

        if (validStories.length === 0) {
          return message.reply(getLang("noStories"));
        }

        const shown = validStories.slice(0, 10);
        let msg = `🗑️ Choisissez la story à supprimer (répondez avec le numéro) :\n`;
        msg += `━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;

        shown.forEach((story, index) => {
          const id = story.id || story.story_id;
          const created = story.creation_time
            ? new Date(story.creation_time * 1000).toLocaleString()
            : "Date inconnue";
          msg += `${index + 1}. Créée : ${created} (ID : ${id})\n`;
        });

        if (validStories.length > 10) {
          msg += `\n... et ${validStories.length - 10} autre(s) story(ies).\n`;
        }
        msg += `\n💬 Exemple : répondez simplement \`1\`.`;

        return message.reply({ body: msg }, (err, info) => {
          if (!err && info) {
            global.GoatBot.onReply.set(info.messageID, {
              commandName: module.exports.config.name,
              messageID: info.messageID,
              author: event.senderID,
              stories: shown,
              type: "delete_select"
            });
          }
        });
      } catch (error) {
        return message.reply(getLang("error", error.message || error));
      }
    }

    try {
      const result = await module.exports.deleteStoryById(api, target);
      const deletedIds = Array.isArray(result.deleted_story_ids) && result.deleted_story_ids.length > 0
        ? result.deleted_story_ids.join(", ")
        : target;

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
      const { stories, count } = await module.exports.fetchOnlineStories(api);

      if (stories.length === 0 && count === 0) {
        return message.reply(getLang("noStories"));
      }

      const shown = stories.slice(0, 10);
      let responseMsg = `📖 Vos Stories (${count}) :\n`;
      responseMsg += `━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;

      if (shown.length > 0) {
        shown.forEach((story, index) => {
          const id = story.id || story.story_id || "Inconnu";
          const created = story.creation_time
            ? new Date(story.creation_time * 1000).toLocaleString()
            : "Date inconnue";
          const attachCount = Array.isArray(story.attachments) ? story.attachments.length : 0;

          responseMsg += `${index + 1}. ID : ${id}\n`;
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
        responseMsg += `💬 Répondez avec un numéro (1 à ${shown.length}) pour gérer une story.`;
      } else {
        responseMsg += `📊 ${count} story(ies) détectée(s) sans détail complet.\n`;
      }

      return message.reply({ body: responseMsg }, (err, info) => {
        if (!err && info) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: module.exports.config.name,
            messageID: info.messageID,
            author: event.senderID,
            stories: shown,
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

    if (type === "delete_select") {
      const idx = parseInt(input, 10) - 1;
      if (isNaN(idx) || !Array.isArray(stories) || idx < 0 || idx >= stories.length) {
        return message.reply(`❌ Numéro invalide. Répondez avec un chiffre entre 1 et ${stories.length}.`);
      }

      const selectedStory = stories[idx];
      const targetId = selectedStory?.id || selectedStory?.story_id;
      if (!targetId) {
        return message.reply(getLang("invalidStoryId"));
      }

      return await module.exports.handleDeleteStory(["delete", targetId], api, message, getLang, event);
    }

    if (type === "story_list") {
      const idx = parseInt(input, 10) - 1;
      if (isNaN(idx) || !Array.isArray(stories) || idx < 0 || idx >= stories.length) {
        return message.reply(`❌ Numéro invalide. Choisissez un chiffre entre 1 et ${stories.length}.`);
      }

      const selectedStory = stories[idx];
      const selectedId = selectedStory?.id || selectedStory?.story_id;
      if (!selectedId) {
        return message.reply(getLang("invalidStoryId"));
      }

      return message.reply({ body: getLang("menuPrompt", selectedId) }, (err, info) => {
        if (!err && info) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: module.exports.config.name,
            messageID: info.messageID,
            author: event.senderID,
            storyID: selectedId,
            stories,
            type: "options",
            pendingAction: null
          });
        }
      });
    }

    if (type === "options") {
      if (!storyID) {
        return message.reply(getLang("invalidStoryId"));
      }

      if (pendingAction === "awaiting_reply") {
        try {
          await invokeApi((cb) => api.sendStoryReply(storyID, input, cb));
          return message.reply(getLang("replySuccess"));
        } catch (error) {
          return message.reply(getLang("error", error.message || error));
        }
      }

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
          await invokeApi((cb) => api.setStorySeen(storyID, cb));
          return message.reply(getLang("seenSuccess", storyID));
        } catch (error) {
          return message.reply(getLang("error", error.message || error));
        }
      }

      if (["4", "4️⃣"].includes(input)) {
        return await module.exports.handleCheckStories(api, message, getLang, event);
      }

      if (["5", "5️⃣"].includes(input)) {
        return await module.exports.handleDeleteStory(["delete", storyID], api, message, getLang, event);
      }

      const reaction = normalizeReaction(input);
      if (reaction) {
        try {
          await invokeApi((cb) => api.setStoryReaction(storyID, reaction, cb));
          return message.reply(getLang("reactSuccess", reaction, storyID));
        } catch (error) {
          return message.reply(getLang("error", error.message || error));
        }
      }

      try {
        await invokeApi((cb) => api.sendStoryReply(storyID, input, cb));
        return message.reply(getLang("replySuccess"));
      } catch (error) {
        return message.reply(getLang("error", error.message || error));
      }
    }
  }
};
