function safeStr(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function formatNow() {
  try {
    if (typeof global?.utils?.getTime === "function") {
      return global.utils.getTime("DD/MM/YYYY HH:mm:ss");
    }
  } catch (_) {}

  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isBotAdmin(uid) {
  const admins = global?.GoatBot?.config?.adminBot;
  if (!Array.isArray(admins)) return false;
  return admins.map((id) => safeStr(id)).includes(safeStr(uid));
}

function extractTargetUidAndReason(event, args, needReason = false) {
  const safeEvent = event && typeof event === "object" ? event : {};
  const safeArgs = Array.isArray(args) ? args : [];
  const mentions =
    safeEvent.mentions && typeof safeEvent.mentions === "object"
      ? safeEvent.mentions
      : {};
  const mentionIds = Object.keys(mentions);

  // 1. Réponse à un message
  if (
    (safeEvent.type === "message_reply" || safeEvent.messageReply) &&
    safeEvent.messageReply?.senderID
  ) {
    return {
      uid: safeStr(safeEvent.messageReply.senderID),
      reason: needReason ? safeArgs.slice(1).join(" ") : ""
    };
  }

  // 2. Mention (@tag)
  if (mentionIds.length > 0) {
    const uid = safeStr(mentionIds[0]);
    let reason = needReason ? safeArgs.slice(1).join(" ") : "";
    const mentionText = safeStr(mentions[uid]);
    if (needReason && mentionText) {
      reason = reason.replace(new RegExp(escapeRegExp(mentionText), "gi"), "");
    }
    return { uid, reason };
  }

  // 3. UID passé en argument
  if (safeArgs[1]) {
    const rawTarget = safeStr(safeArgs[1]);
    const numericMatch = rawTarget.match(/(\d{6,})/);
    const uid = numericMatch ? numericMatch[1] : rawTarget;
    const reason = needReason ? safeArgs.slice(2).join(" ") : "";
    return { uid, reason };
  }

  return { uid: "", reason: "" };
}

async function resolveUserRecord(usersData, uid) {
  if (!usersData || !uid) return null;

  try {
    let data = await usersData.get?.(uid);
    if (!data && typeof usersData.create === "function") {
      data = await usersData.create(uid);
    }
    return data || null;
  } catch (_) {
    return null;
  }
}

module.exports = {
  config: {
    name: "user",
    aliases: ["users"],
    version: "2.2",
    author: "NTKhang",
    countDown: 5,
    role: 2,
    description: {
      fr: "Gérer les utilisateurs dans le système du bot (liste, recherche, ban, unban, banlist, statut)",
      vi: "Quản lý người dùng trong hệ thống bot",
      en: "Manage users in bot system"
    },
    category: "owner",
    guide: {
      fr:
        "   {pn} [list | all | -l] [page] : afficher la liste de tous les utilisateurs du bot" +
        "\n   {pn} [find | -f | search | -s] <nom> : rechercher un utilisateur par nom" +
        "\n   {pn} [ban | -b] [<uid> | @tag | reply] <raison> : bannir un utilisateur du bot" +
        "\n   {pn} [unban | -u] [<uid> | @tag | reply] : débannir un utilisateur" +
        "\n   {pn} [banlist | banned | -bl] : afficher la liste des utilisateurs bannis" +
        "\n   {pn} [info | check | -i] [<uid> | @tag | reply] : voir le statut d'un utilisateur",
      vi:
        "   {pn} [list | all | -l] [trang]: xem danh sách toàn bộ người dùng bot" +
        "\n   {pn} [find | -f | search | -s] <tên cần tìm>: tìm kiếm người dùng trong dữ liệu bot bằng tên" +
        "\n   {pn} [ban | -b] [<uid> | @tag | reply tin nhắn] <reason>: cấm người dùng sử dụng bot" +
        "\n   {pn} [unban | -u] [<uid> | @tag | reply tin nhắn]: bỏ cấm người dùng sử dụng bot" +
        "\n   {pn} [banlist | banned | -bl]: xem danh sách người dùng bị cấm",
      en:
        "   {pn} [list | all | -l] [page]: show list of all bot users" +
        "\n   {pn} [find | -f | search | -s] <name to find>: search for users in bot data by name" +
        "\n   {pn} [ban | -b] [<uid> | @tag | reply message] <reason>: ban user from using bot" +
        "\n   {pn} [unban | -u] [<uid> | @tag | reply message]: unban user" +
        "\n   {pn} [banlist | banned | -bl]: show list of banned users"
    }
  },

  langs: {
    fr: {
      noUsersInDb:
        "ℹ️ Aucun utilisateur n'est enregistré dans la base de données du bot.",
      allUsersList:
        "👥 Liste des utilisateurs du bot (%1 au total — Page %2/%3) :\n%4",
      pageFooter:
        "\n\n📄 Tape `user list %1` pour voir la page suivante.",
      keywordRequired:
        "⚠️ Indique un nom ou un mot-clé à rechercher. Exemple : `user find Alex`",
      noUserFound:
        "❌ Aucun utilisateur trouvé pour « %1 » dans les données du bot.",
      userFound:
        "🔎 %1 utilisateur(s) trouvé(s) pour « %2 » :\n%3",
      moreResults:
        "\n\n… et %1 autre(s) résultat(s).",
      uidRequired:
        "⚠️ Précise l'UID, mentionne (@tag) ou réponds au message de l'utilisateur ciblé.",
      reasonRequired:
        "⚠️ Indique une raison pour le bannissement.\nExemple : `user ban <uid/@tag/reply> <raison>`",
      cannotBanSelf:
        "❌ Tu ne peux pas te bannir toi-même.",
      cannotBanAdmin:
        "❌ Impossible de bannir un administrateur du bot [%1 | %2].",
      userNotExists:
        "⚠️ Aucun utilisateur trouvé avec l'UID `%1`.",
      userHasBanned:
        "⚠️ L'utilisateur [%1 | %2] est déjà banni :\n» Raison : %3\n» Date : %4",
      userBanned:
        "✅ L'utilisateur [%1 | %2] a été banni du bot.\n» Raison : %3\n» Date : %4",
      uidRequiredUnban:
        "⚠️ Précise l'UID, mentionne (@tag) ou réponds au message de l'utilisateur à débannir.",
      userNotBanned:
        "ℹ️ L'utilisateur [%1 | %2] n'est pas banni.",
      userUnbanned:
        "✅ L'utilisateur [%1 | %2] a été débanni et peut de nouveau utiliser le bot.",
      noBannedUsers:
        "✅ Aucun utilisateur n'est actuellement banni du bot.",
      bannedUsersList:
        "🚫 Liste des utilisateurs bannis (%1) :\n%2",
      userInfoBanned:
        "👤 Utilisateur : %1\n🆔 UID : %2\n🚫 Statut : Banni\n» Raison : %3\n» Date : %4",
      userInfoActive:
        "👤 Utilisateur : %1\n🆔 UID : %2\n✅ Statut : Actif (non banni)",
      actionError:
        "❌ Une erreur est survenue lors du traitement de la demande."
    },
    vi: {
      noUsersInDb:
        "ℹ️ Chưa có người dùng nào trong dữ liệu của bot.",
      allUsersList:
        "👥 Danh sách người dùng bot (Tổng: %1 — Trang %2/%3):\n%4",
      pageFooter:
        "\n\n📄 Nhập `user list %1` để xem trang tiếp theo.",
      keywordRequired:
        "⚠️ Vui lòng nhập từ khóa tên người dùng cần tìm.",
      noUserFound:
        '❌ Không tìm thấy người dùng nào có tên khớp với từ khóa: "%1" trong dữ liệu của bot',
      userFound:
        '🔎 Tìm thấy %1 người dùng có tên trùng với từ khóa "%2" trong dữ liệu của bot:\n%3',
      moreResults:
        "\n\n… và %1 kết quả khác.",
      uidRequired:
        "Uid của người cần ban không được để trống, vui lòng nhập uid hoặc tag hoặc reply tin nhắn.",
      reasonRequired:
        "Lý do ban người dùng không được để trống.",
      cannotBanSelf:
        "❌ Bạn không thể tự cấm chính mình.",
      cannotBanAdmin:
        "❌ Không thể cấm quản trị viên bot [%1 | %2].",
      userNotExists:
        "⚠️ Không tìm thấy người dùng có UID %1.",
      userHasBanned:
        "Người dùng mang id [%1 | %2] đã bị cấm từ trước:\n» Lý do: %3\n» Thời gian: %4",
      userBanned:
        "Đã cấm người dùng mang id [%1 | %2] sử dụng bot.\n» Lý do: %3\n» Thời gian: %4",
      uidRequiredUnban:
        "Uid của người cần unban không được để trống",
      userNotBanned:
        "Hiện tại người dùng mang id [%1 | %2] không bị cấm sử dụng bot",
      userUnbanned:
        "Đã bỏ cấm người dùng mang id [%1 | %2], hiện tại người này có thể sử dụng bot",
      noBannedUsers:
        "✅ Hiện tại không có người dùng nào bị cấm sử dụng bot.",
      bannedUsersList:
        "🚫 Danh sách người dùng bị cấm (%1):\n%2",
      userInfoBanned:
        "👤 Tên: %1\n🆔 UID: %2\n🚫 Trạng thái: Đã bị cấm\n» Lý do: %3\n» Thời gian: %4",
      userInfoActive:
        "👤 Tên: %1\n🆔 UID: %2\n✅ Trạng thái: Bình thường",
      actionError:
        "❌ Đã xảy ra lỗi khi xử lý yêu cầu."
    },
    en: {
      noUsersInDb:
        "ℹ️ There are no users registered in bot data.",
      allUsersList:
        "👥 Bot users list (%1 total — Page %2/%3):\n%4",
      pageFooter:
        "\n\n📄 Type `user list %1` to view the next page.",
      keywordRequired:
        "⚠️ Please provide a name keyword to search.",
      noUserFound:
        '❌ No user found with name matching keyword: "%1" in bot data',
      userFound:
        '🔎 Found %1 user with name matching keyword "%2" in bot data:\n%3',
      moreResults:
        "\n\n… and %1 more result(s).",
      uidRequired:
        "Uid of user to ban cannot be empty, please enter uid, tag or reply to a message.",
      reasonRequired:
        "Reason to ban user cannot be empty.",
      cannotBanSelf:
        "❌ You cannot ban yourself.",
      cannotBanAdmin:
        "❌ Cannot ban a bot admin [%1 | %2].",
      userNotExists:
        "⚠️ No user found with UID %1.",
      userHasBanned:
        "User with id [%1 | %2] has been banned before:\n» Reason: %3\n» Date: %4",
      userBanned:
        "User with id [%1 | %2] has been banned:\n» Reason: %3\n» Date: %4",
      uidRequiredUnban:
        "Uid of user to unban cannot be empty",
      userNotBanned:
        "User with id [%1 | %2] is not banned",
      userUnbanned:
        "User with id [%1 | %2] has been unbanned",
      noBannedUsers:
        "✅ There are currently no banned users.",
      bannedUsersList:
        "🚫 Banned users list (%1):\n%2",
      userInfoBanned:
        "👤 Name: %1\n🆔 UID: %2\n🚫 Status: Banned\n» Reason: %3\n» Date: %4",
      userInfoActive:
        "👤 Name: %1\n🆔 UID: %2\n✅ Status: Active",
      actionError:
        "❌ An error occurred while processing the request."
    }
  },

  onStart: async function ({ args, usersData, message, event, getLang }) {
    const safeArgs = Array.isArray(args) ? args : [];
    const safeEvent = event && typeof event === "object" ? event : {};
    const type = safeStr(safeArgs[0]).toLowerCase();

    try {
      switch (type) {
        // 1. LISTE DE TOUS LES UTILISATEURS DU BOT (AVEC PAGINATION)
        case "list":
        case "all":
        case "-l": {
          const allUser = (await usersData?.getAll?.()) || [];
          if (allUser.length === 0) {
            return message.reply(getLang("noUsersInDb"));
          }

          const PAGE_SIZE = 30;
          const totalPages = Math.max(1, Math.ceil(allUser.length / PAGE_SIZE));
          const requestedPage = parseInt(safeArgs[1], 10);
          const page =
            Number.isFinite(requestedPage) && requestedPage >= 1
              ? Math.min(requestedPage, totalPages)
              : 1;

          const startIdx = (page - 1) * PAGE_SIZE;
          const visible = allUser.slice(startIdx, startIdx + PAGE_SIZE);

          let listStr = visible.reduce((acc, user, idx) => {
            const num = startIdx + idx + 1;
            const name = safeStr(user?.name) || "Inconnu";
            const uid = safeStr(user?.userID);
            const badge = user?.banned?.status ? " 🚫" : "";
            return acc + `\n${num}. ${name}${badge}\n   ╰ ID : ${uid}`;
          }, "");

          if (page < totalPages) {
            listStr += getLang("pageFooter", page + 1);
          }

          return message.reply(
            getLang("allUsersList", allUser.length, page, totalPages, listStr)
          );
        }

        // 2. RECHERCHER UN UTILISATEUR
        case "find":
        case "-f":
        case "search":
        case "-s": {
          const keyWord = safeStr(safeArgs.slice(1).join(" "));
          if (!keyWord) {
            return message.reply(getLang("keywordRequired"));
          }

          const allUser = (await usersData?.getAll?.()) || [];
          const needle = keyWord.toLowerCase();

          const result = allUser.filter((item) =>
            safeStr(item?.name).toLowerCase().includes(needle)
          );

          if (result.length === 0) {
            return message.reply(getLang("noUserFound", keyWord));
          }

          const MAX_ITEMS = 30;
          const visible = result.slice(0, MAX_ITEMS);
          let listStr = visible.reduce(
            (acc, user) =>
              acc +
              `\n╭ Nom : ${safeStr(user?.name) || "Inconnu"}\n╰ ID : ${safeStr(user?.userID)}`,
            ""
          );

          if (result.length > MAX_ITEMS) {
            listStr += getLang("moreResults", result.length - MAX_ITEMS);
          }

          return message.reply(
            getLang("userFound", result.length, keyWord, listStr)
          );
        }

        // 3. BANNIR UN UTILISATEUR
        case "ban":
        case "-b": {
          const { uid, reason: rawReason } = extractTargetUidAndReason(
            safeEvent,
            safeArgs,
            true
          );

          if (!uid) {
            return message.reply(getLang("uidRequired"));
          }

          if (safeStr(uid) === safeStr(safeEvent.senderID)) {
            return message.reply(getLang("cannotBanSelf"));
          }

          const reason = safeStr(rawReason).replace(/\s+/g, " ");
          if (!reason) {
            return message.reply(getLang("reasonRequired"));
          }

          const userData = await resolveUserRecord(usersData, uid);
          if (!userData) {
            return message.reply(getLang("userNotExists", uid));
          }

          const name = safeStr(userData.name) || "Inconnu";

          if (isBotAdmin(uid)) {
            return message.reply(getLang("cannotBanAdmin", uid, name));
          }

          const bannedInfo =
            userData.banned && typeof userData.banned === "object"
              ? userData.banned
              : {};

          if (bannedInfo.status) {
            return message.reply(
              getLang(
                "userHasBanned",
                uid,
                name,
                bannedInfo.reason || "-",
                bannedInfo.date || "-"
              )
            );
          }

          const time = formatNow();
          await usersData.set(uid, {
            banned: {
              status: true,
              reason,
              date: time
            }
          });

          return message.reply(getLang("userBanned", uid, name, reason, time));
        }

        // 4. DÉBANNIR UN UTILISATEUR
        case "unban":
        case "-u": {
          const { uid } = extractTargetUidAndReason(safeEvent, safeArgs, false);

          if (!uid) {
            return message.reply(getLang("uidRequiredUnban"));
          }

          const userData = await usersData?.get?.(uid);
          if (!userData) {
            return message.reply(getLang("userNotExists", uid));
          }

          const name = safeStr(userData.name) || "Inconnu";
          const isBanned = Boolean(userData?.banned?.status);

          if (!isBanned) {
            return message.reply(getLang("userNotBanned", uid, name));
          }

          await usersData.set(uid, {
            banned: {}
          });

          return message.reply(getLang("userUnbanned", uid, name));
        }

        // 5. LISTE DES UTILISATEURS BANNIS
        case "banlist":
        case "banned":
        case "-bl": {
          const allUser = (await usersData?.getAll?.()) || [];
          const bannedUsers = allUser.filter(
            (user) => Boolean(user?.banned?.status)
          );

          if (bannedUsers.length === 0) {
            return message.reply(getLang("noBannedUsers"));
          }

          const MAX_ITEMS = 30;
          const visible = bannedUsers.slice(0, MAX_ITEMS);
          let listStr = visible.reduce((acc, user, idx) => {
            const name = safeStr(user?.name) || "Inconnu";
            const uid = safeStr(user?.userID);
            const reason = safeStr(user?.banned?.reason) || "-";
            const date = safeStr(user?.banned?.date) || "-";
            return (
              acc +
              `\n${idx + 1}. ${name} (${uid})\n   » Raison : ${reason}\n   » Date : ${date}`
            );
          }, "");

          if (bannedUsers.length > MAX_ITEMS) {
            listStr += getLang("moreResults", bannedUsers.length - MAX_ITEMS);
          }

          return message.reply(
            getLang("bannedUsersList", bannedUsers.length, listStr)
          );
        }

        // 6. VÉRIFIER LE STATUT D'UN UTILISATEUR
        case "info":
        case "check":
        case "-i": {
          const { uid } = extractTargetUidAndReason(safeEvent, safeArgs, false);

          if (!uid) {
            return message.reply(getLang("uidRequired"));
          }

          const userData = await usersData?.get?.(uid);
          if (!userData) {
            return message.reply(getLang("userNotExists", uid));
          }

          const name = safeStr(userData.name) || "Inconnu";
          const bannedInfo =
            userData.banned && typeof userData.banned === "object"
              ? userData.banned
              : {};

          if (bannedInfo.status) {
            return message.reply(
              getLang(
                "userInfoBanned",
                name,
                uid,
                bannedInfo.reason || "-",
                bannedInfo.date || "-"
              )
            );
          }

          return message.reply(getLang("userInfoActive", name, uid));
        }

        default:
          return message.SyntaxError();
      }
    } catch (err) {
      console.error("USER CMD ERROR:", err?.message || err);
      return message.reply(getLang("actionError"));
    }
  }
};
	  
