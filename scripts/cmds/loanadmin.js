
const moment = require("moment-timezone");

const LOAN_DUE_DAYS = 7;
const BAN_COOLDOWN_DAYS = 30;

module.exports = {
  config: {
    name: "loanadmin",
    aliases: ["loanadm"],
    version: "3.0.0",
    author: "Fixed by Pedri",
    countDown: 5,
    role: 2,
    description: {
      en: "Manage bank loans and bans"
    },
    category: "economy",
    guide: {
      en:
        "{pn} pending - View pending requests\n" +
        "{pn} active - View active loans\n" +
        "{pn} banned - View banned users\n" +
        "{pn} unban - Reply to a banned user\n" +
        "Reply to pending list: 1 yes / 1 no"
    }
  },

  onStart: async function ({
    args,
    message,
    event,
    usersData,
    bankData,
    api
  }) {
    const command = args[0]?.toLowerCase();

    // Ignore empty command
    if (!command) return;

    const allBanks = global.db.allBankData || [];

    switch (command) {

      // PENDING LOANS
      case "pending": {
        const pending = [];

        for (const bank of allBanks) {
          const requests = bank.loanRequests || [];

          for (const req of requests) {
            if (req.status !== "pending") continue;

            const user = await usersData.get(bank.userID);

            let threadName = "Unknown";

            try {
              const info = await api.getThreadInfo(req.threadID);
              threadName = info.threadName || "Unknown";
            } catch (e) {}

            pending.push({
              user: user?.name || "Unknown",
              userID: bank.userID,
              amount: Number(req.amount) || 0,
              totalRepay: Number(req.totalRepay) || 0,
              requestID: req.requestID,
              threadID: req.threadID,
              threadName,
              requestedAt: req.requestedAt
            });
          }
        }

        if (!pending.length) {
          return message.reply("✅ No pending loan requests!");
        }

        let msg = "📋 PENDING LOAN REQUESTS\n";
        msg += "━━━━━━━━━━━━━━━━━━\n";

        pending.forEach((req, i) => {
          msg += `\n${i + 1}. ${req.user}\n`;
          msg += `🆔 ${req.userID}\n`;
          msg += `💰 Amount: $${req.amount.toLocaleString()}\n`;
          msg += `💳 Repay: $${req.totalRepay.toLocaleString()}\n`;
          msg += `📍 Group: ${req.threadName}\n`;
          msg += `⏰ ${req.requestedAt ? moment(req.requestedAt).fromNow() : "Unknown"}\n`;
        });

        msg += "\n━━━━━━━━━━━━━━━━━━\n";
        msg += "Reply with: NUMBER yes / NUMBER no\n";
        msg += "Example: 1 yes";

        return message.reply(msg, (err, info) => {
          if (!err && info?.messageID) {
            global.GoatBot.onReply.set(info.messageID, {
              commandName: module.exports.config.name,
              author: event.senderID,
              type: "loanApprovalList",
              requests: pending
            });
          }
        });
      }

      // ACTIVE LOANS
      case "active": {
        const active = [];

        for (const bank of allBanks) {
          const loan = bank.loan || {};

          if (Number(loan.amount) > 0) {
            const user = await usersData.get(bank.userID);
            const dueDate = loan.dueDate
              ? new Date(loan.dueDate)
              : null;

            const isOverdue =
              dueDate && !isNaN(dueDate) && new Date() > dueDate;

            active.push({
              user: user?.name || "Unknown",
              userID: bank.userID,
              amount: loan.amount,
              takenAt: loan.takenAt,
              dueDate: loan.dueDate,
              isOverdue
            });
          }
        }

        if (!active.length) {
          return message.reply("✅ No active loans!");
        }

        let msg = "💳 ACTIVE LOANS\n━━━━━━━━━━━━━━━━━━\n";

        active.forEach((loan, i) => {
          msg += `\n${i + 1}. ${loan.user}\n`;
          msg += `🆔 ${loan.userID}\n`;
          msg += `💰 Remaining: $${Number(loan.amount).toLocaleString()}\n`;
          msg += `📅 Taken: ${loan.takenAt ? moment(loan.takenAt).format("DD/MM/YYYY") : "Unknown"}\n`;
          msg += `⏰ Due: ${loan.dueDate ? moment(loan.dueDate).format("DD/MM/YYYY") : "Unknown"}\n`;

          if (loan.isOverdue) {
            msg += `🚨 Overdue by ${moment().diff(moment(loan.dueDate), "days")} days\n`;
          } else {
            msg += "✅ Loan active\n";
          }
        });

        return message.reply(msg);
      }

      // BANNED USERS
      case "banned": {
        const banned = [];

        for (const bank of allBanks) {
          const ban = bank.banned || {};

          if (ban.isBanned) {
            const user = await usersData.get(bank.userID);

            banned.push({
              user: user?.name || "Unknown",
              userID: bank.userID,
              reason: ban.reason || "Not specified",
              bannedAt: ban.bannedAt,
              canUnbanAt: ban.canUnbanAt
            });
          }
        }

        if (!banned.length) {
          return message.reply("✅ No banned users!");
        }

        let msg = "🚫 BANNED USERS\n━━━━━━━━━━━━━━━━━━\n";

        banned.forEach((ban, i) => {
          const canUnban =
            !ban.canUnbanAt || new Date() >= new Date(ban.canUnbanAt);

          msg += `\n${i + 1}. ${ban.user}\n`;
          msg += `🆔 ${ban.userID}\n`;
          msg += `📛 Reason: ${ban.reason}\n`;
          msg += `📅 Banned: ${ban.bannedAt ? moment(ban.bannedAt).format("DD/MM/YYYY") : "Unknown"}\n`;
          msg += canUnban
            ? "✅ Can unban now\n"
            : `⏰ Unban: ${moment(ban.canUnbanAt).format("DD/MM/YYYY HH:mm")}\n`;
        });

        return message.reply(msg);
      }

      // UNBAN
      case "unban": {
        if (!event.messageReply) {
          return message.reply(
            "❌ Reply to a banned user's message with !loanadmin unban"
          );
        }

        const targetID = event.messageReply.senderID;
        const target = await bankData.get(targetID);

        if (!target || !target.banned?.isBanned) {
          return message.reply("❌ This user is not banned!");
        }

        const canUnbanAt = target.banned.canUnbanAt
          ? new Date(target.banned.canUnbanAt)
          : moment(target.banned.bannedAt)
              .add(BAN_COOLDOWN_DAYS, "days")
              .toDate();

        if (new Date() < canUnbanAt) {
          return message.reply(
            `❌ Cannot unban yet!\nAvailable: ${moment(canUnbanAt).format("DD/MM/YYYY HH:mm")}`
          );
        }

        target.banned = {
          isBanned: false,
          reason: null,
          bannedAt: null,
          canUnbanAt: null
        };

        target.loan = {
          amount: 0,
          takenAt: null,
          interestRate: 5,
          dueDate: null,
          threadID: null
        };

        await bankData.set(targetID, target);

        if (typeof bankData.addTransaction === "function") {
          await bankData.addTransaction(targetID, {
            type: "unbanned",
            amount: 0
          });
        }

        return message.reply("✅ User successfully unbanned!");
      }

      default:
        return message.reply(
          "❌ Unknown command!\nUse:\n" +
          "!loanadmin pending\n" +
          "!loanadmin active\n" +
          "!loanadmin banned\n" +
          "!loanadmin unban"
        );
    }
  },

  // APPROVE / REJECT LOANS
  onReply: async function ({
    event,
    Reply,
    message,
    usersData,
    api
  }) {
    if (Reply.type !== "loanApprovalList") return;

    const adminConfig = global.GoatBot.config.adminBot || [];

    if (!adminConfig.includes(event.senderID)) return;

    const parts = event.body.trim().split(/\s+/);
    const serial = Number(parts[0]);
    const response = parts[1]?.toLowerCase();

    if (!Number.isInteger(serial) || serial < 1 ||
        serial > Reply.requests.length ||
        !["yes", "no"].includes(response)) {
      return message.reply(
        "❌ Format incorrect!\nExample: 1 yes\nOr: 1 no"
      );
    }

    const request = Reply.requests[serial - 1];
    const bankData = global.db.bankData;

    const userBank = await bankData.get(request.userID);

    if (!userBank) {
      return message.reply("❌ Bank account not found!");
    }

    const requests = userBank.loanRequests || [];

    const index = requests.findIndex(
      r => r.requestID === request.requestID &&
           r.status === "pending"
    );

    if (index === -1) {
      return message.reply("❌ This request was already processed or no longer exists!");
    }

    const user = await usersData.get(request.userID);
    const userName = user?.name || "User";

    if (response === "yes") {
      if (Number(userBank.loan?.amount) > 0) {
        return message.reply("❌ This user already has an active loan!");
      }

      const dueDate = moment()
        .add(LOAN_DUE_DAYS, "days")
        .toDate();

      userBank.loan = {
        amount: request.totalRepay,
        takenAt: new Date(),
        interestRate: 5,
        dueDate,
        threadID: request.threadID
      };

      userBank.loanRequests[index].status = "approved";
      userBank.bankBalance =
        (Number(userBank.bankBalance) || 0) + request.amount;

      await bankData.set(request.userID, userBank);

      if (typeof bankData.addTransaction === "function") {
        await bankData.addTransaction(request.userID, {
          type: "loan_approved",
          amount: request.amount,
          totalRepay: request.totalRepay
        });
      }

      try {
        await api.sendMessage({
          body:
            `✅ LOAN APPROVED!\n━━━━━━━━━━━━━━━━\n` +
            `💰 Amount: $${request.amount.toLocaleString()}\n` +
            `💳 Total repayment: $${request.totalRepay.toLocaleString()}\n` +
            `📅 Due date: ${moment(dueDate).format("DD/MM/YYYY")}\n` +
            `⚠️ Repay within ${LOAN_DUE_DAYS} days.`,
          mentions: [{
            tag: `@${userName}`,
            id: request.userID
          }]
        }, request.threadID);
      } catch (e) {
        console.error("Loan notification error:", e);
      }

      return message.reply(`✅ Loan approved for ${userName}!`);
    }

    userBank.loanRequests[index].status = "rejected";

    await bankData.set(request.userID, userBank);

    try {
      await api.sendMessage({
        body:
          `❌ LOAN REJECTED\n━━━━━━━━━━━━━━━━\n` +
          `Your loan request for $${request.amount.toLocaleString()} was rejected.`,
        mentions: [{
          tag: `@${userName}`,
          id: request.userID
        }]
      }, request.threadID);
    } catch (e) {
      console.error("Loan notification error:", e);
    }

    return message.reply(`❌ Loan rejected for ${userName}.`);
  }
};
						
