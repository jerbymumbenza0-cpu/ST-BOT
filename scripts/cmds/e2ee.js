function callApiSafe(fn, ...args) {
  return new Promise((resolve) => {
    if (typeof fn !== "function") return resolve(false);
    try {
      const res = fn(...args, (err) => resolve(!err));
      if (res && typeof res.then === "function") {
        res.then(() => resolve(true)).catch(() => resolve(false));
      }
    } catch (_) {
      resolve(false);
    }
  });
}

module.exports = {
  config: {
    name: "e2ee",
    version: "1.1",
    author: "ST",
    countDown: 5,
    role: 0,
    description: {
      en: "Test end-to-end encrypted (E2EE) messaging"
    },
    category: "system",
    guide: {
      en: "{pn} — send an E2EE test message with interactive reply"
    }
  },

  langs: {
    en: {
      notE2EE: "⚠️ This command only works in E2EE (end-to-end encrypted) chats.",
      testMsg: "🔒 E2EE Test\n━━━━━━━━━━━━━━━━\nYour message is end-to-end encrypted.\n\nReply with a number:\n1️⃣  1 — Ping test\n2️⃣  2 — Thread info",
      reply1: "✅ Pong! E2EE bridge is working perfectly.",
      reply2: "📋 E2EE Thread Info\n━━━━━━━━━━━━━━━━\n• Thread: {threadID}\n• Encrypted: {encrypted}\n• Protocol: Labyrinth\n• Bridge: Active",
      replyOther: "❓ Unknown option. Reply with 1 or 2."
    }
  },

  onStart: async function ({ message, event, api, getLang }) {
    const isE2EE = Boolean(
      event.isE2EE ??
      event.threadIsE2EE ??
      event.isEncrypted ??
      event.e2ee
    );

    if (!isE2EE) {
      return message.reply(getLang("notE2EE"));
    }

    await callApiSafe(api.setMessageReaction, "🔒", event.messageID);

    const typingStarted = await callApiSafe(api.sendTypingIndicator, event.threadID);
    if (typingStarted) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    const sentInfo = await message.reply(getLang("testMsg"));
    const replyMap = global?.GoatBot?.onReply;

    if (sentInfo && sentInfo.messageID && replyMap && typeof replyMap.set === "function") {
      replyMap.set(sentInfo.messageID, {
        commandName: "e2ee",
        messageID: sentInfo.messageID,
        author: event.senderID,
        threadID: event.threadID,
        isE2EE
      });
    }
  },

  onReply: async function ({ message, event, Reply, getLang }) {
    const choice = (event.body || "").trim();

    if (choice === "1") {
      return message.reply(getLang("reply1"));
    }
    if (choice === "2") {
      const encryptedLabel = Reply?.isE2EE ? "✅ Yes" : "⚠️ Unverified";
      return message.reply(
        getLang("reply2")
          .replace("{threadID}", event.threadID)
          .replace("{encrypted}", encryptedLabel)
      );
    }
    return message.reply(getLang("replyOther"));
  }
};
