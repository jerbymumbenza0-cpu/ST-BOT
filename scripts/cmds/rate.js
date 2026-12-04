function buildProgressBar(percent, length = 10) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const filled = Math.round((clamped / 100) * length);
  const empty = length - filled;
  return "█".repeat(filled) + "░".repeat(empty);
}

function getScoreComment(rating) {
  if (rating < 40) {
    const lowComments = [
      "😅 On est sur un démarrage timide, ça peut remonter demain !",
      "📉 Petit score aujourd'hui, garde la pêche !"
    ];
    return lowComments[Math.floor(Math.random() * lowComments.length)];
  }

  if (rating < 75) {
    const midComments = [
      "🙂 Score solide dans la moyenne, rien à dire !",
      "👍 C'est propre, régulier et efficace."
    ];
    return midComments[Math.floor(Math.random() * midComments.length)];
  }

  const highComments = [
    "🔥 Niveau au sommet, ça brille fort aujourd'hui !",
    "👑 Score énorme, la barre est placée très haut !"
  ];
  return highComments[Math.floor(Math.random() * highComments.length)];
}

function extractSubject(args = [], mentions = {}, messageReply = null) {
  const mentionNames = Object.values(mentions || {}).filter(Boolean);
  let text = (args || []).join(" ").trim();

  if (text) {
    text = text.replace(/^\d{5,20}\s*|\s*\d{5,20}$/g, "").trim();

    for (const name of mentionNames) {
      const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      text = text.replace(new RegExp(`@?${escaped}`, "gi"), "").trim();
    }

    const cleaned = text.replace(/\s+/g, " ").trim();
    if (cleaned) return cleaned;
  }

  if (messageReply) {
    const replyBody = messageReply.body ? String(messageReply.body).replace(/\s+/g, " ").trim() : "";
    if (replyBody) {
      return replyBody.length > 70 ? `${replyBody.slice(0, 67)}...` : replyBody;
    }
    return "ce message";
  }

  return "";
}

module.exports = {
  config: {
    name: "rate",
    aliases: ["rating"],
    version: "1.6",
    author: "Nisanxnx",
    countDown: 5,
    role: 0,
    shortDescription: {
      en: "Give a random rating",
      fr: "Donne une note aléatoire"
    },
    longDescription: {
      en: "Rates a user, UID, custom text, or a replied message (with or without text)",
      fr: "Note un utilisateur, un UID, un texte libre ou un message cité (avec ou sans texte)"
    },
    category: "fun",
    guide: {
      en: "{pn} [@tag|uid] [text] (or reply to a message)",
      fr: "{pn} [@tag|uid] [texte] (ou en réponse à un message)"
    }
  },

  onStart: async function ({ args, event, message, usersData }) {
    const mentionedUID = Object.keys(event.mentions || {})[0];
    const firstArg = args?.[0]?.trim() || "";
    const argUID = !mentionedUID && /^\d{5,20}$/.test(firstArg) ? firstArg : null;
    const replySenderID = event.messageReply?.senderID;
    const targetID = mentionedUID || argUID || replySenderID || event.senderID;

    let userName = "Joueur";
    try {
      const fetchedName = await usersData?.getName?.(targetID);
      if (fetchedName) userName = fetchedName;
    } catch (_) {}

    const rawText = (args || []).join(" ").trim();
    const subject = extractSubject(args, event.mentions, event.messageReply);
    const isRepliedMessage = !rawText && Boolean(event.messageReply);

    const rating = Math.floor(Math.random() * 101); // 0 à 100 %
    const bar = buildProgressBar(rating, 10);
    const comment = getScoreComment(rating);

    const categories = [
      `😍 **${userName}** est mignon(ne) aujourd'hui !`,
      `🔥 Score de charisme de **${userName}** !`,
      `😂 Niveau d'humour de **${userName}** !`,
      `✨ Note de style de **${userName}** aujourd'hui !`,
      `😎 Niveau de swag de **${userName}** !`
    ];

    let headline;
    if (subject) {
      headline = isRepliedMessage
        ? `💬 Message de **${userName}** : **« ${subject} »**`
        : `📝 Évaluation de **${userName}** sur **« ${subject} »**`;
    } else {
      headline = categories[Math.floor(Math.random() * categories.length)];
    }

    const finalMessage =
      `${headline}\n` +
      `\`[${bar}]\` **${rating}%**\n` +
      `💬 *${comment}*`;

    return message.reply(finalMessage);
  }
};
      
