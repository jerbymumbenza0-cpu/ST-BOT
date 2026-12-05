const { getPrefix } = global.utils;

function safeStr(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function getSafePrefix(threadID) {
  try {
    return typeof getPrefix === "function" ? getPrefix(threadID) : "";
  } catch (_) {
    return "";
  }
}

function formatDurationLeft(expiresAt) {
  const remainingMs = Math.max(0, Number(expiresAt || 0) - Date.now());
  const totalMinutes = Math.floor(remainingMs / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return { hours, minutes };
}

function formatDateTime(value) {
  if (!value) return "N/A";
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? "N/A" : date.toLocaleString();
}

async function runNoteCommand({ message, args, api, event }) {
  const prefix = getSafePrefix(event?.threadID);
  const safeArgs = Array.isArray(args) ? args : [];
  const action = safeStr(safeArgs[0]).toLowerCase();

  if (!action) {
    return message.reply(
      "📝 **Gestion des Notes Facebook / Messenger**\n\n" +
        `• \`${prefix}note create <texte> [--privacy=FRIENDS|EVERYONE] [--duration=heures]\`\n` +
        `• \`${prefix}note check\` — Voir la note active\n` +
        `• \`${prefix}note update <noteID> <nouveau texte>\` — Modifier une note\n` +
        `• \`${prefix}note delete <noteID>\` — Supprimer une note\n` +
        `• \`${prefix}note schedule <texte> <heures>\` — Durée personnalisée (1 à 168h)`
    );
  }

  if (!api || !api.note) {
    return message.reply(
      "❌ Le module `api.note` n'est pas disponible sur cet account/API."
    );
  }

  try {
    switch (action) {
      case "create": {
        const noteArgs = safeArgs.slice(1);
        if (!noteArgs.length) {
          return message.reply(
            `❌ Donne un texte pour la note.\n💡 Exemple : \`${prefix}note create Salut tout le monde --privacy=FRIENDS\``
          );
        }

        let noteText = "";
        let privacy = "FRIENDS";
        let durationHours = 24;

        for (const rawArg of noteArgs) {
          const arg = safeStr(rawArg);
          if (!arg) continue;

          if (/^--privacy=/i.test(arg)) {
            const val = safeStr(arg.split("=")[1]).toUpperCase();
            if (val === "FRIENDS" || val === "EVERYONE") {
              privacy = val;
            } else {
              return message.reply("❌ Confidentialité invalide. Utilise `FRIENDS` ou `EVERYONE`.");
            }
          } else if (/^--duration=/i.test(arg)) {
            const hours = parseInt(arg.split("=")[1], 10);
            if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
              return message.reply("❌ La durée doit être un nombre d'heures entre 1 et 168 (7 jours max).");
            }
            durationHours = hours;
          } else {
            noteText += `${arg} `;
          }
        }

        noteText = noteText.trim();
        if (!noteText) {
          return message.reply("❌ Donne un texte valide pour la note.");
        }
        if (noteText.length > 280) {
          return message.reply(`❌ Texte trop long (${noteText.length}/280 caractères max).`);
        }

        const duration = durationHours * 3600;
        const result = await new Promise((resolve, reject) => {
          api.note.createAdvanced(noteText, { privacy, duration }, (err, data) => {
            if (err) reject(err);
            else resolve(data || {});
          });
        });

        const charCount = result.characterCount ?? noteText.length;
        let replyText =
          "✅ **Note Facebook / Messenger créée !**\n\n" +
          `🆔 ID : ${result.id || "N/A"}\n` +
          `📄 Texte : ${noteText}\n` +
          `📊 Caractères : ${charCount}/280\n` +
          `🔒 Visibilité : ${privacy}\n` +
          `⏰ Durée : ${durationHours}h`;

        if (result.expiresAt) {
          replyText += `\n📅 expire le : ${formatDateTime(result.expiresAt)}`;
        }

        return message.reply(replyText);
      }

      case "check": {
        const result = await new Promise((resolve, reject) => {
          api.note.checkAdvanced((err, data) => {
            if (err) reject(err);
            else resolve(data || {});
          });
        });

        if (!result.hasActiveNote || !result.note) {
          return message.reply(
            "📝 **Aucune note active**\n\n" +
              `👤 Compte : ${result.userId || "N/A"}\n` +
              `🕒 Vérifié : ${formatDateTime(result.timestamp || Date.now())}\n\n` +
              `💡 Utilise \`${prefix}note create <texte>\` pour en publier une.`
          );
        }

        const note = result.note;
        const { hours, minutes } = formatDurationLeft(result.expiresAt);
        const createdTimestamp = note.created_time ? Number(note.created_time) * 1000 : null;

        let replyText =
          "📝 **Note active**\n\n" +
          `🆔 ID : ${note.id || "N/A"}\n` +
          `📄 Texte : ${note.description || ""}\n` +
          `🔒 Visibilité : ${note.privacy || "N/A"}\n` +
          `⏰ Créée le : ${formatDateTime(createdTimestamp)}`;

        if (result.expiresAt) {
          replyText += `\n📅 Expire le : ${formatDateTime(result.expiresAt)}`;
          if (Number(result.expiresAt) > Date.now()) {
            replyText += `\n⏳ Temps restant : ${hours}h ${minutes}m`;
          }
        }

        return message.reply(replyText);
      }

      case "update": {
        const noteID = safeStr(safeArgs[1]);
        const newText = safeStr(safeArgs.slice(2).join(" "));

        if (!noteID || !newText) {
          return message.reply(
            `❌ Indique l'ID de la note et le nouveau texte.\n💡 Exemple : \`${prefix}note update <noteID> Nouveau texte\``
          );
        }
        if (newText.length > 280) {
          return message.reply(`❌ Texte trop long (${newText.length}/280 caractères max).`);
        }

        const result = await new Promise((resolve, reject) => {
          api.note.update(noteID, newText, (err, data) => {
            if (err) reject(err);
            else resolve(data || {});
          });
        });

        const updatedId = result.created?.id || result.id || noteID;
        const updatedAt = result.updatedAt || Date.now();

        return message.reply(
          "✅ **Note mise à jour !**\n\n" +
            `🆔 ID : ${updatedId}\n` +
            `📄 Texte : ${newText}\n` +
            `📊 Caractères : ${newText.length}/280\n` +
            `⏰ Modifiée le : ${formatDateTime(updatedAt)}`
        );
      }

      case "delete": {
        const noteID = safeStr(safeArgs[1]);
        if (!noteID) {
          return message.reply(
            `❌ Indique l'ID de la note à supprimer.\n💡 Exemple : \`${prefix}note delete <noteID>\``
          );
        }

        const result = await new Promise((resolve, reject) => {
          api.note.deleteAdvanced(noteID, (err, data) => {
            if (err) reject(err);
            else resolve(data || {});
          });
        });

        return message.reply(
          "🗑️ **Note supprimée !**\n\n" +
            `🆔 ID : ${noteID}\n` +
            `⏰ Supprimée le : ${formatDateTime(result.deletedAt || Date.now())}`
        );
      }

      case "schedule": {
        const rawHours = safeArgs[safeArgs.length - 1];
        const hours = parseInt(safeStr(rawHours), 10);
        const noteText = safeStr(safeArgs.slice(1, -1).join(" "));

        if (!noteText || !Number.isInteger(hours) || hours < 1 || hours > 168) {
          return message.reply(
            `❌ Format invalide.\n💡 Exemple : \`${prefix}note schedule Bonne soirée 12\`\n⚠️ Durée autorisée : 1 à 168 heures (7 jours max).`
          );
        }
        if (noteText.length > 280) {
          return message.reply(`❌ Texte trop long (${noteText.length}/280 caractères max).`);
        }

        const duration = hours * 3600;
        const result = await new Promise((resolve, reject) => {
          api.note.createAdvanced(noteText, { duration }, (err, data) => {
            if (err) reject(err);
            else resolve(data || {});
          });
        });

        const charCount = result.characterCount ?? noteText.length;

        return message.reply(
          "⏰ **Note programmée créée !**\n\n" +
            `🆔 ID : ${result.id || "N/A"}\n` +
            `📄 Texte : ${noteText}\n` +
            `⏳ Durée : ${hours}h\n` +
            `📅 Expire le : ${formatDateTime(result.expiresAt)}\n` +
            `📊 Caractères : ${charCount}/280`
        );
      }

      default:
        return message.reply(
          "❌ Action inconnue. Utilise : `create`, `check`, `update`, `delete` ou `schedule`."
        );
    }
  } catch (error) {
    console.error("NOTE CMD ERROR:", error);
    return message.reply(
      `❌ Erreur lors de l'opération : ${safeStr(error?.message) || "erreur inconnue"}\n\n` +
        "💡 Vérifie :\n" +
        "• Que l'ID de la note est exact\n" +
        "• Que le texte ne dépasse pas 280 caractères\n" +
        "• Que le compte connecté a bien accès aux notes Messenger"
    );
  }
}

module.exports = {
  config: {
    name: "note",
    aliases: [],
    version: "2.4.74",
    author: "Sheikh Tamim",
    countDown: 3,
    role: 2,
    description: "Gérer les notes Facebook / Messenger du compte bot",
    category: "owner",
    guide: {
      fr:
        "{pn} create <texte> [--privacy=FRIENDS|EVERYONE] [--duration=heures]\n" +
        "{pn} check\n" +
        "{pn} update <noteID> <texte>\n" +
        "{pn} delete <noteID>\n" +
        "{pn} schedule <texte> <heures>"
    }
  },

  onStart: async function ({ message, args, api, event }) {
    return runNoteCommand({ message, args, api, event });
  },

  ST: async function ({ message, args, api, event }) {
    return runNoteCommand({ message, args, api, event });
  }
};
              
