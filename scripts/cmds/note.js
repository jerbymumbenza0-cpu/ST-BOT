const { getPrefix } = global.utils;
const { createCanvas } = require("canvas");
const fs = require("fs-extra");
const path = require("path");

const KINSHASA_TZ = "Africa/Kinshasa";
const PENDING_TTL_MS = 3 * 60 * 1000; // 3 minutes pour répondre
const pendingNotes = new Map();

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
  if (value === null || value === undefined || value === "") return "N/A";
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";

  return date.toLocaleString("fr-CD", {
    timeZone: KINSHASA_TZ,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
}

function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [""];

  const lines = [];
  let current = "";

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const test = current ? `${current} ${word}` : word;

    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        let cut = word;
        while (ctx.measureText(`${cut}...`).width > maxWidth && cut.length > 1) {
          cut = cut.slice(0, -1);
        }
        lines.push(`${cut}...`);
        current = "";
      }

      if (lines.length === maxLines) {
        if (i < words.length - 1 || current) {
          let last = lines[maxLines - 1];
          while (ctx.measureText(`${last}...`).width > maxWidth && last.length > 1) {
            last = last.slice(0, -1);
          }
          lines[maxLines - 1] = `${last}...`;
        }
        return lines;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines;
}

async function generateNoteCanvas(data, userID = "default") {
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  const imgPath = path.join(cacheDir, `note_${userID}_${Date.now()}.png`);

  const width = 920;
  const height = 430;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  const accent = data.accentColor || "#38bdf8";

  // 1. Fond dégradé sombre
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#090d16");
  bg.addColorStop(0.5, "#111a2e");
  bg.addColorStop(1, "#060911");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Grille discrète
  ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 35) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 35) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // 3. Bordure et coins
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  ctx.fillStyle = accent;
  ctx.fillRect(14, 14, 24, 7);
  ctx.fillRect(14, 14, 7, 24);
  ctx.fillRect(width - 38, height - 21, 24, 7);
  ctx.fillRect(width - 21, height - 38, 7, 24);

  // 4. Badge action en haut à gauche + ID à droite
  const badgeTitle = safeStr(data.badge || "MESSENGER NOTE");
  ctx.font = "bold 16px Sans-serif";
  const badgeWidth = Math.max(240, ctx.measureText(badgeTitle).width + 36);

  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fillRect(48, 42, badgeWidth, 34);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 42, badgeWidth, 34);

  ctx.fillStyle = accent;
  ctx.fillText(badgeTitle, 66, 65);

  if (data.noteId) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 15px Sans-serif";
    const idLabel = `ID : ${data.noteId}`;
    const idWidth = ctx.measureText(idLabel).width;
    ctx.fillText(idLabel, width - 48 - idWidth, 64);
  }

  // 5. Encadré principal du texte de la note
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fillRect(48, 96, width - 96, 152);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 96, width - 96, 152);

  ctx.font = "bold 26px Sans-serif";
  ctx.fillStyle = "#f8fafc";
  const lines = wrapLines(ctx, data.noteText || "", width - 140, 3);
  const startY = lines.length === 1 ? 180 : lines.length === 2 ? 162 : 146;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 72, startY + idx * 36);
  });

  // 6. Cartes d'infos en bas
  const metaItems = Array.isArray(data.meta) ? data.meta.slice(0, 3) : [];
  const gap = 20;
  const boxWidth =
    (width - 96 - gap * Math.max(0, metaItems.length - 1)) / Math.max(1, metaItems.length);

  metaItems.forEach((item, index) => {
    const bx = 48 + index * (boxWidth + gap);
    const by = 272;
    const bh = 108;

    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    ctx.fillRect(bx, by, boxWidth, bh);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, boxWidth, bh);

    ctx.fillStyle = accent;
    ctx.font = "bold 14px Sans-serif";
    ctx.fillText(safeStr(item.label).toUpperCase(), bx + 18, by + 32);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 19px Sans-serif";
    let val = safeStr(item.value || "N/A");
    while (ctx.measureText(val).width > boxWidth - 36 && val.length > 1) {
      val = val.slice(0, -1);
    }
    if (val !== safeStr(item.value || "N/A")) {
      val = `${val.trimEnd()}...`;
    }
    ctx.fillText(val, bx + 18, by + 68);
  });

  const buffer = canvas.toBuffer("image/png");
  await fs.writeFile(imgPath, buffer);
  return imgPath;
}

async function replyWithCanvas(message, body, canvasData, userID, onSentCallback) {
  const imgPath = await generateNoteCanvas(canvasData, userID);
  return message.reply(
    {
      body,
      attachment: fs.createReadStream(imgPath)
    },
    (err, info) => {
      fs.remove(imgPath).catch(() => {});
      if (typeof onSentCallback === "function") {
        onSentCallback(err, info);
      }
    }
  );
}
async function publishNote({ api, message, noteText, privacy, durationHours, userID }) {
  const duration = durationHours * 3600;
  const result = await new Promise((resolve, reject) => {
    api.note.createAdvanced(noteText, { privacy, duration }, (err, data) => {
      if (err) reject(err);
      else resolve(data || {});
    });
  });

  const charCount = result.characterCount ?? noteText.length;
  const expiresAt = result.expiresAt ?? Date.now() + duration * 1000;
  const noteId = result.id || "N/A";
  const visibilityLabel = privacy === "EVERYONE" ? "EVERYONE (Public)" : "FRIENDS (Amis)";

  const replyText =
    "✅ **Note Facebook / Messenger créée !**\n\n" +
    `🆔 ID : ${noteId}\n` +
    `📄 Texte : ${noteText}\n` +
    `📊 Caractères : ${charCount}/280\n` +
    `🔒 Visibilité : ${visibilityLabel}\n` +
    `⏰ Durée : ${durationHours}h\n` +
    `🕒 Créée le (Kinshasa) : ${formatDateTime(Date.now())}\n` +
    `📅 Expire le (Kinshasa) : ${formatDateTime(expiresAt)}`;

  return replyWithCanvas(
    message,
    replyText,
    {
      badge: "✅ NOTE CRÉÉE",
      accentColor: "#10b981",
      noteId,
      noteText,
      meta: [
        { label: "Visibilité", value: visibilityLabel },
        { label: "Durée / Taille", value: `${durationHours}h • ${charCount}/280` },
        { label: "Expire (Kinshasa)", value: formatDateTime(expiresAt) }
      ]
    },
    userID
  );
}

function getPendingKey(threadID, userID) {
  return `${safeStr(threadID)}:${safeStr(userID)}`;
}

function parseVisibilityChoice(rawBody) {
  const cleaned = safeStr(rawBody).toLowerCase();
  if (!cleaned) return null;

  const parts = cleaned.split(/\s+/);
  const first = parts[0];
  let hoursOverride = null;

  if (parts[1]) {
    const parsedHours = parseInt(parts[1], 10);
    if (Number.isInteger(parsedHours) && parsedHours >= 1 && parsedHours <= 168) {
      hoursOverride = parsedHours;
    }
  }

  if (["1", "friends", "friend", "ami", "amis"].includes(first)) {
    return { privacy: "FRIENDS", hoursOverride };
  }
  if (["2", "public", "publics", "everyone", "tout", "tous"].includes(first)) {
    return { privacy: "EVERYONE", hoursOverride };
  }
  if (["cancel", "annuler", "stop", "non"].includes(first)) {
    return { cancel: true };
  }

  return null;
}

async function runNoteCommand({ message, args, api, event }) {
  const prefix = getSafePrefix(event?.threadID);
  const safeArgs = Array.isArray(args) ? args : [];
  const firstArg = safeStr(safeArgs[0]).toLowerCase();
  const userID = safeStr(event?.senderID || "user");
  const threadID = safeStr(event?.threadID || "thread");

  if (!firstArg) {
    return message.reply(
      "📝 **Gestion des Notes Facebook / Messenger**\n\n" +
        `• \`${prefix}note create <texte> [--duration=heures]\` — Choisir ensuite Friends ou Public\n` +
        `• \`${prefix}note create <texte> --privacy=FRIENDS|EVERYONE\` — Publication directe\n` +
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

  const knownSubcommands = ["create", "check", "update", "delete", "schedule"];
  const action = knownSubcommands.includes(firstArg) ? firstArg : "create";
  const actionArgs = knownSubcommands.includes(firstArg) ? safeArgs.slice(1) : safeArgs;

  try {
    switch (action) {
      case "create": {
        if (!actionArgs.length) {
          return message.reply(
            `❌ Donne un texte pour la note.\n💡 Exemple : \`${prefix}note create Salut tout le monde\``
          );
        }

        let noteText = "";
        let explicitPrivacy = null;
        let durationHours = 24;

        for (const rawArg of actionArgs) {
          const arg = safeStr(rawArg);
          if (!arg) continue;

          if (/^--privacy=/i.test(arg)) {
            const val = safeStr(arg.split("=")[1]).toUpperCase();
            if (val === "FRIENDS" || val === "EVERYONE") {
              explicitPrivacy = val;
            } else if (val === "PUBLIC" || val === "PUBLICS") {
              explicitPrivacy = "EVERYONE";
            } else {
              return message.reply(
                "❌ Confidentialité invalide. Utilise `FRIENDS` ou `EVERYONE` (public)."
              );
            }
          } else if (/^--duration=/i.test(arg)) {
            const hours = parseInt(arg.split("=")[1], 10);
            if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
              return message.reply(
                "❌ La durée doit être un nombre d'heures entre 1 et 168 (7 jours max)."
              );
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

        if (explicitPrivacy) {
          return publishNote({
            api,
            message,
            noteText,
            privacy: explicitPrivacy,
            durationHours,
            userID
          });
        }

        const key = getPendingKey(threadID, userID);
        pendingNotes.set(key, {
          noteText,
          durationHours,
          userID,
          threadID,
          expiresAt: Date.now() + PENDING_TTL_MS
        });

        const promptMsg = await message.reply(
          "🔒 Choisis la visibilité de ta note :\n" +
            "1️⃣ Friends\n" +
            "2️⃣ Public"
        );

        if (global.GoatBot?.onReply && promptMsg?.messageID) {
          global.GoatBot.onReply.set(promptMsg.messageID, {
            commandName: module.exports.config.name,
            messageID: promptMsg.messageID,
            author: userID,
            noteText,
            durationHours
          });
        }

        return promptMsg;
      }

      case "check": {
        const result = await new Promise((resolve, reject) => {
          api.note.checkAdvanced((err, data) => {
            if (err) reject(err);
            else resolve(data || {});
          });
        });

        if (!result.hasActiveNote || !result.note) {
          const checkedAt = formatDateTime(result.timestamp || Date.now());
          const emptyBody =
            "📝 **Aucune note active**\n\n" +
            `👤 Compte : ${result.userId || "N/A"}\n` +
            `🕒 Vérifié (Kinshasa) : ${checkedAt}\n\n` +
            `💡 Utilise \`${prefix}note create <texte>\` pour en publier une.`;

          return replyWithCanvas(
            message,
            emptyBody,
            {
              badge: "📝 AUCUNE NOTE ACTIVE",
              accentColor: "#94a3b8",
              noteId: result.userId || "N/A",
              noteText: "Aucune note active publiée sur ce compte pour le moment.",
              meta: [
                { label: "Statut", value: "Inactif" },
                { label: "Vérifié (Kinshasa)", value: checkedAt },
                { label: "Commande", value: `${prefix}note create` }
              ]
            },
            userID
          );
        }

        const note = result.note;
        const { hours, minutes } = formatDurationLeft(result.expiresAt);
        const createdTimestamp = note.created_time ? Number(note.created_time) * 1000 : null;
        const noteText = note.description || "";
        const noteId = note.id || "N/A";
        const privacy = note.privacy || "N/A";

        let replyText =
          "📝 **Note active**\n\n" +
          `🆔 ID : ${noteId}\n` +
          `📄 Texte : ${noteText}\n` +
          `🔒 Visibilité : ${privacy}\n` +
          `⏰ Créée le (Kinshasa) : ${formatDateTime(createdTimestamp)}`;

        let leftLabel = "Expirée";
        if (result.expiresAt) {
          replyText += `\n📅 Expire le (Kinshasa) : ${formatDateTime(result.expiresAt)}`;
          if (Number(result.expiresAt) > Date.now()) {
            replyText += `\n⏳ Temps restant : ${hours}h ${minutes}m`;
            leftLabel = `${hours}h ${minutes}m`;
          }
        }

        return replyWithCanvas(
          message,
          replyText,
          {
            badge: "📝 NOTE ACTIVE",
            accentColor: "#38bdf8",
            noteId,
            noteText,
            meta: [
              { label: "Visibilité", value: privacy },
              { label: "Temps restant", value: leftLabel },
              { label: "Créée (Kinshasa)", value: formatDateTime(createdTimestamp) }
            ]
          },
          userID
        );
      }

      case "update": {
        const noteID = safeStr(actionArgs[0]);
        const newText = safeStr(actionArgs.slice(1).join(" "));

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
        const formattedUpdate = formatDateTime(updatedAt);

        const body =
          "✅ **Note mise à jour !**\n\n" +
          `🆔 ID : ${updatedId}\n` +
          `📄 Texte : ${newText}\n` +
          `📊 Caractères : ${newText.length}/280\n` +
          `⏰ Modifiée le (Kinshasa) : ${formattedUpdate}`;

        return replyWithCanvas(
          message,
          body,
          {
            badge: "✏️ NOTE MISE À JOUR",
            accentColor: "#38bdf8",
            noteId: updatedId,
            noteText: newText,
            meta: [
              { label: "Caractères", value: `${newText.length}/280` },
              { label: "Modifiée (Kinshasa)", value: formattedUpdate },
              { label: "État", value: "Synchronisée" }
            ]
          },
          userID
        );
      }

      case "delete": {
        const noteID = safeStr(actionArgs[0]);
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

        const deletedAt = formatDateTime(result.deletedAt || Date.now());
        const body =
          "🗑️ **Note supprimée !**\n\n" +
          `🆔 ID : ${noteID}\n` +
          `⏰ Supprimée le (Kinshasa) : ${deletedAt}`;

        return replyWithCanvas(
          message,
          body,
          {
            badge: "🗑️ NOTE SUPPRIMÉE",
            accentColor: "#f43f5e",
            noteId: noteID,
            noteText: `La note (${noteID}) a été supprimée avec succès.`,
            meta: [
              { label: "Statut", value: "Supprimée" },
              { label: "Supprimée (Kinshasa)", value: deletedAt },
              { label: "Fuseau", value: KINSHASA_TZ }
            ]
          },
          userID
        );
      }

      case "schedule": {
        const rawHours = actionArgs[actionArgs.length - 1];
        const hours = parseInt(safeStr(rawHours), 10);
        const noteText = safeStr(actionArgs.slice(0, -1).join(" "));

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
        const expiresAt = result.expiresAt ?? Date.now() + duration * 1000;
        const noteId = result.id || "N/A";
        const formattedExp = formatDateTime(expiresAt);

        const body =
          "⏰ **Note programmée créée !**\n\n" +
          `🆔 ID : ${noteId}\n` +
          `📄 Texte : ${noteText}\n` +
          `⏳ Durée : ${hours}h\n` +
          `🕒 Créée le (Kinshasa) : ${formatDateTime(Date.now())}\n` +
          `📅 Expire le (Kinshasa) : ${formattedExp}\n` +
          `📊 Caractères : ${charCount}/280`;

        return replyWithCanvas(
          message,
          body,
          {
            badge: "⏰ NOTE PROGRAMMÉE",
            accentColor: "#f59e0b",
            noteId,
            noteText,
            meta: [
              { label: "Durée", value: `${hours}h (${charCount}/280)` },
              { label: "Expire (Kinshasa)", value: formattedExp },
              { label: "Mode", value: "Programmée" }
            ]
          },
          userID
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
                                               async function handleVisibilityReply({ api, event, message, Reply }) {
  const userID = safeStr(event?.senderID || "user");
  const threadID = safeStr(event?.threadID || "thread");
  const key = getPendingKey(threadID, userID);
  const pending = pendingNotes.get(key);

  const noteText = Reply?.noteText || pending?.noteText;
  const durationHours = Reply?.durationHours || pending?.durationHours || 24;

  if (!noteText) return;
  if (pending && Date.now() > pending.expiresAt) {
    pendingNotes.delete(key);
    return message.reply("⏳ Temps écoulé pour choisir la visibilité. Relance la commande.");
  }

  const parsed = parseVisibilityChoice(event?.body);
  if (!parsed) {
    return message.reply("Réponds par `1` (Friends) ou `2` (Public).");
  }

  pendingNotes.delete(key);

  if (parsed.cancel) {
    return message.reply("❎ Création de note annulée.");
  }

  try {
    return await publishNote({
      api,
      message,
      noteText,
      privacy: parsed.privacy,
      durationHours: parsed.hoursOverride || durationHours,
      userID
    });
  } catch (error) {
    console.error("NOTE VISIBILITY REPLY ERROR:", error);
    return message.reply(
      `❌ Erreur lors de la publication : ${safeStr(error?.message) || "erreur inconnue"}`
    );
  }
}

module.exports = {
  config: {
    name: "note",
    aliases: ["nt"],
    version: "2.6.1",
    author: "Sheikh Tamim",
    countDown: 3,
    role: 2,
    description: "Gérer les notes Facebook / Messenger avec choix de visibilité et carte Canvas",
    category: "owner",
    guide: {
      fr:
        "{pn} create <texte> [--duration=heures] — Demande ensuite Friends ou Public\n" +
        "{pn} create <texte> --privacy=FRIENDS|EVERYONE\n" +
        "{pn} check\n" +
        "{pn} update <noteID> <texte>\n" +
        "{pn} delete <noteID>\n" +
        "{pn} schedule <texte> <heures>"
    }
  },

  onStart: async function ({ message, args, api, event }) {
    return runNoteCommand({ message, args, api, event });
  },

  onReply: async function ({ api, event, message, Reply }) {
    return handleVisibilityReply({ api, event, message, Reply });
  },

  handleReply: async function ({ api, event, message, Reply }) {
    return handleVisibilityReply({ api, event, message, Reply });
  },

  ST: async function ({ message, args, api, event }) {
    return runNoteCommand({ message, args, api, event });
  }
};
