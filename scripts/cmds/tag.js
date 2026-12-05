module.exports = {
  config: {
    name: "tag",
    aliases: ["mention"],
    version: "3.2",
    author: "Aryan Chauhan",
    role: 0,
    shortDescription: { fr: "Mentionner un membre ou tout le groupe" },
    longDescription: { fr: "Taguer un utilisateur par nom, en réponse, soi-même ou tout le groupe (admins uniquement)" },
    category: "box chat",
    guide: {
      fr: "{p}tag <nom> [message]\n{p}tag all [message]\n{p}tag (en réponse à un message ou soi-même)",
    },
  },

  onStart: async function ({ event, message, args, usersData, api }) {
    const threadID = event.threadID;
    const senderID = event.senderID;
    const messageReply = event.messageReply;

    const threadInfo = await api.getThreadInfo(threadID);
    const adminIDs = (threadInfo.adminIDs || []).map((u) => String(u.id));
    const userInfoList = threadInfo.userInfo || [];
    const botID = String(api.getCurrentUserID());

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // Mentionner tout le groupe (réservé aux admins)
    if (args[0]?.toLowerCase() === "all") {
      if (!adminIDs.includes(String(senderID))) {
        return message.reply("🚫 Seuls les administrateurs peuvent mentionner tout le groupe.");
      }

      const participantIDs = (threadInfo.participantIDs || [])
        .map((id) => String(id))
        .filter((id) => id !== botID);

      const mentions = participantIDs.map((id) => {
        const info = userInfoList.find((u) => String(u.id) === id);
        const name = info?.name || "Membre";
        return { id, tag: `@${name}` };
      });

      if (mentions.length === 0) {
        return message.reply("ℹ️ Aucun autre membre à mentionner dans ce groupe.");
      }

      const customText = args.slice(1).join(" ") || "Salut tout le monde ✨";

      for (let i = 0; i < mentions.length; i += 15) {
        const chunk = mentions.slice(i, i + 15);
        await message.reply({
          body: `${customText}\n${chunk.map((m) => m.tag).join(" ")}`,
          mentions: chunk,
        });
        if (i + 15 < mentions.length) {
          await sleep(1000);
        }
      }
      return;
    }

    let targetID;
    let extraMessage = "";

    // Cherche un membre dans le groupe correspondant au texte saisi
    const findMemberInThread = async (searchText) => {
      const normalized = searchText.trim().toLowerCase();
      if (!normalized) return null;

      const candidateIDs = (threadInfo.participantIDs || []).map((id) => String(id));
      const allUsers = await usersData.getAll();

      for (const id of candidateIDs) {
        const dbUser = allUsers.find((u) => String(u.userID) === id);
        const threadUser = userInfoList.find((u) => String(u.id) === id);
        const name = (dbUser?.name || threadUser?.name || "").trim();

        if (name && name.toLowerCase().includes(normalized)) {
          return { userID: id, name };
        }
      }
      return null;
    };

    if (args.length > 0) {
      let matchedUser = null;
      let matchedWordCount = 0;

      const maxWords = Math.min(4, args.length);
      for (let count = maxWords; count >= 1; count--) {
        const candidateName = args.slice(0, count).join(" ");
        const found = await findMemberInThread(candidateName);
        if (found) {
          matchedUser = found;
          matchedWordCount = count;
          break;
        }
      }

      if (!matchedUser) {
        return message.reply("❌ Aucun membre correspondant trouvé dans ce groupe.");
      }

      targetID = matchedUser.userID;
      extraMessage = args.slice(matchedWordCount).join(" ");
    } else if (messageReply?.senderID) {
      targetID = String(messageReply.senderID);
      extraMessage = args.join(" ");
    } else {
      targetID = String(senderID);
      extraMessage = args.join(" ");
    }

    const dbData = await usersData.get(targetID);
    const threadUser = userInfoList.find((u) => String(u.id) === String(targetID));
    const targetName = dbData?.name || threadUser?.name;

    if (!targetName) {
      return message.reply("❌ Impossible de récupérer les informations de cet utilisateur.");
    }

    const mentions = [{ id: targetID, tag: `@${targetName}` }];
    const body = `${extraMessage} ${mentions[0].tag}`.trim();

    return message.reply({ body, mentions });
  },
};
      
