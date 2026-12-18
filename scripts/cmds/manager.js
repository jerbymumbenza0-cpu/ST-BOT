/**
 * @author Célestin
 * @name manager
 * @version 6.3.0
 * @description Modération et gestion à distance des membres et des paramètres du groupe.
 */

const MEMBERS_PER_PAGE = 15;

function extractIDs(source) {
    const ids = new Set();
    if (!source) return ids;

    if (typeof source === "string" || typeof source === "number") {
        const clean = String(source).trim();
        if (clean) ids.add(clean);
        return ids;
    }

    if (source instanceof Set) {
        for (const v of source) {
            for (const id of extractIDs(v)) ids.add(id);
        }
        return ids;
    }

    if (Array.isArray(source)) {
        for (const v of source) {
            for (const id of extractIDs(v)) ids.add(id);
        }
        return ids;
    }

    if (typeof source === "object") {
        for (const [k, v] of Object.entries(source)) {
            if (v === true) {
                const cleanKey = String(k).trim();
                if (cleanKey) ids.add(cleanKey);
            }
            for (const id of extractIDs(v)) ids.add(id);
        }
    }

    return ids;
}

function isBotAdmin(senderID) {
    const uid = String(senderID || "").trim();
    if (!uid) return false;

    const cfg = global.GoatBot?.config || {};
    const utilsCfg = global.utils?.config || {};

    const adminIDs = new Set([
        ...extractIDs(cfg.adminBot),
        ...extractIDs(cfg.admins),
        ...extractIDs(cfg.ndh),
        ...extractIDs(utilsCfg.adminBot),
        ...extractIDs(utilsCfg.admins)
    ]);

    return adminIDs.has(uid);
}

function buildMembersPageMessage(groupName, members, page, totalPages) {
    const start = (page - 1) * MEMBERS_PER_PAGE;
    const pageMembers = members.slice(start, start + MEMBERS_PER_PAGE);

    let msg = `👥 **LISTE DES MEMBRES (${groupName || "Sans nom"})**\n` +
              `📊 Total : ${members.length} membre(s) | 📄 Page **${page}/${totalPages}**\n\n`;

    pageMembers.forEach(m => {
        const badge = m.isBot ? "🤖 (Bot)" : (m.isAdmin ? "👑 (Admin)" : "");
        msg += `${m.index}. ${m.name} ${badge}\n   🆔 \`${m.id}\`\n`;
    });

    msg += "\n💬 Actions :\n" +
           "• Répondez avec le **NUMÉRO** du membre à expulser (Ex: `2`).\n" +
           "• Tapez `page 2`, `page 3`... (ou `suivant` / `précédent`) pour changer de page.";

    return msg;
}

module.exports = {
    config: {
        name: "manager",
        aliases: ["groupmanager", "kickremote", "gadmin"],
        version: "6.3.0",
        author: "Célestin",
        countDown: 5,
        role: 0, // Contrôle dynamique via isBotAdmin() pour suivre les nominations à chaud
        category: "admin",
        guide: {
            fr: "• {p}manager : Modération à distance (réservée aux admins du bot)."
        }
    },

    onStart: async function ({ api, event, message, commandName }) {
        const senderID = String(event.senderID || "").trim();

        if (!isBotAdmin(senderID)) {
            return message.reply(`⛔ Accès refusé : cette commande est réservée aux administrateurs du bot (ID : \`${senderID}\`).`);
        }

        try {
            const inboxList = await api.getThreadList(50, null, ["INBOX"]);
            const groupList = inboxList.filter(group => group.isGroup && group.isSubscribed);

            if (groupList.length === 0) {
                return message.reply("❌ Le bot ne fait partie d'aucun groupe actuellement.");
            }

            let msg = "🛠️ **MODÉRATION DE GROUPE À DISTANCE** 🛠️\n\n";
            groupList.forEach((group, index) => {
                msg += `${index + 1}. **${group.name || "Sans nom"}**\n` +
                       `   🆔 TID : \`${group.threadID}\`\n\n`;
            });

            msg += "💬 Répondez avec le **NUMÉRO** du groupe à administrer.";

            const sentMsg = await message.reply(msg);

            global.GoatBot?.onReply?.set(sentMsg.messageID, {
                commandName,
                author: senderID,
                step: "SELECT_GROUP",
                groupList: groupList
            });

        } catch (error) {
            console.error(error);
            return message.reply("❌ Erreur lors de la récupération de la liste des groupes.");
        }
    },

    onReply: async function ({ api, event, Reply, message, commandName }) {
        const senderID = String(event.senderID || "").trim();
        const { body } = event;
        const { author, step, groupList, selectedGroup, membersList, currentPage = 1 } = Reply || {};

        if (!isBotAdmin(senderID)) {
            return message.reply("⛔ Accès refusé : vous n'êtes plus administrateur du bot.");
        }

        if (String(author || "").trim() !== senderID) return;

        const input = (body || "").trim();

        // -------------------------------------------------------------
        // ÉTAPE 1 : SELECTION DU GROUPE
        // -------------------------------------------------------------
        if (step === "SELECT_GROUP") {
            const choice = parseInt(input, 10);
            if (isNaN(choice) || choice < 1 || choice > groupList.length) {
                return message.reply(`❌ Choisissez un numéro valide entre 1 et ${groupList.length}.`);
            }

            const group = groupList[choice - 1];

            let msg = `⚙️ **PANNEAU DU GROUPE : ${group.name || "Sans nom"}**\n\n` +
                   `1. 👥 **EXPULSER UN MEMBRE À DISTANCE**\n` +
                   `2. 👻 **RENDRE LE NOM INVISIBLE**\n` +
                   `3. ✏️ **CHANGER LE NOM**\n` +
                   `4. 👍 **RÉINITIALISER L'ÉMOJI**\n\n` +
                   `💬 Répondez par 1, 2, 3 ou 4.`;

            const sentMsg = await message.reply(msg);

            global.GoatBot?.onReply?.set(sentMsg.messageID, {
                commandName,
                author: senderID,
                step: "SELECT_ACTION",
                selectedGroup: group
            });
            return;
        }

        // -------------------------------------------------------------
        // ÉTAPE 2 : SÉLECTION DE L'ACTION
        // -------------------------------------------------------------
        if (step === "SELECT_ACTION") {
            const choice = parseInt(input, 10);

            // OPTION 1 : LISTER ET EXPULSER UN MEMBRE (RÉCUPÉRATION ROBUSTE + PAGINATION)
            if (choice === 1) {
                try {
                    const threadInfo = await api.getThreadInfo(selectedGroup.threadID);
                    const participantIDs = threadInfo.participantIDs || [];

                    if (participantIDs.length === 0) {
                        return message.reply("❌ Aucun membre trouvé dans ce groupe.");
                    }

                    // 1. Extraction depuis threadInfo.userInfo
                    const infoMap = {};
                    if (Array.isArray(threadInfo.userInfo)) {
                        for (const u of threadInfo.userInfo) {
                            if (u && u.id) {
                                infoMap[u.id] = u.name || u.firstName || null;
                            }
                        }
                    }

                    // 2. Appel ciblé par lots pour les IDs sans nom
                    const missingIDs = participantIDs.filter(id => !infoMap[id]);
                    if (missingIDs.length > 0 && typeof api.getUserInfo === "function") {
                        const chunkSize = 20;
                        for (let i = 0; i < missingIDs.length; i += chunkSize) {
                            const chunk = missingIDs.slice(i, i + chunkSize);
                            try {
                                const fetched = await api.getUserInfo(chunk);
                                for (const id of chunk) {
                                    if (fetched?.[id]?.name) {
                                        infoMap[id] = fetched[id].name;
                                    }
                                }
                            } catch (errChunk) {
                                console.warn("Impossible de récupérer un lot de profils :", errChunk.message);
                            }
                        }
                    }

                    const adminSet = new Set((threadInfo.adminIDs || []).map(a => String(a.id)));
                    const botID = String(api.getCurrentUserID());
                    const nicknames = threadInfo.nicknames || {};

                    const members = participantIDs.map((rawId, index) => {
                        const id = String(rawId);
                        const baseName = infoMap[id] || nicknames[id] || `Utilisateur (${id.slice(-4)})`;
                        const nicknameSuffix = (infoMap[id] && nicknames[id] && nicknames[id] !== infoMap[id])
                            ? ` [${nicknames[id]}]`
                            : "";

                        return {
                            index: index + 1,
                            id,
                            name: `${baseName}${nicknameSuffix}`,
                            isAdmin: adminSet.has(id),
                            isBot: id === botID
                        };
                    });

                    const totalPages = Math.max(1, Math.ceil(members.length / MEMBERS_PER_PAGE));
                    const msg = buildMembersPageMessage(selectedGroup.name, members, 1, totalPages);

                    const sentMsg = await message.reply(msg);

                    global.GoatBot?.onReply?.set(sentMsg.messageID, {
                        commandName,
                        author: senderID,
                        step: "CONFIRM_KICK_USER",
                        selectedGroup: selectedGroup,
                        membersList: members,
                        currentPage: 1
                    });

                } catch (e) {
                    console.error(e);
                    return message.reply("❌ Impossible de charger la liste des membres.");
                }
                return;
            }

            // OPTION 2 : RENDRE LE NOM INVISIBLE
            if (choice === 2) {
                const invisibleName = "⠀"; // Caractère Braille invisible (U+2800)
                return api.setTitle(invisibleName, selectedGroup.threadID, (err) => {
                    if (err) return message.reply("❌ Échec lors du changement de nom.");
                    return message.reply(`✅ Nom du groupe effacé (rendu invisible).`);
                });
            }

            // OPTION 3 : CHANGER LE NOM
            if (choice === 3) {
                const sentMsg = await message.reply("✏️ Saisissez le nouveau nom :");
                global.GoatBot?.onReply?.set(sentMsg.messageID, {
                    commandName,
                    author: senderID,
                    step: "INPUT_NEW_NAME",
                    selectedGroup: selectedGroup
                });
                return;
            }

            // OPTION 4 : RÉINITIALISER L'ÉMOJI
            if (choice === 4) {
                const setEmoji = api.changeThreadEmoji || api.changeGroupEmoji;
                if (typeof setEmoji !== "function") return message.reply("❌ Fonction émoji indisponible.");

                return setEmoji("👍", selectedGroup.threadID, (err) => {
                    if (err) return message.reply("❌ Échec lors de la réinitialisation de l'émoji.");
                    return message.reply("✅ Émoji réinitialisé sur 👍.");
                });
            }

            return message.reply("❌ Choisissez entre 1, 2, 3 ou 4.");
        }

        // -------------------------------------------------------------
        // ÉTAPE 3A : PAGINATION OU EXPULSION CIBLÉE DU MEMBRE
        // -------------------------------------------------------------
        if (step === "CONFIRM_KICK_USER") {
            const totalPages = Math.max(1, Math.ceil((membersList || []).length / MEMBERS_PER_PAGE));
            const lower = input.toLowerCase();

            let targetPage = null;
            const pageMatch = lower.match(/^(?:page|p)\s*(\d+)$/) || lower.match(/^(\d+)\s*p$/);

            if (pageMatch) {
                targetPage = parseInt(pageMatch[1], 10);
            } else if (["suivant", "next", ">", ">>"].includes(lower)) {
                targetPage = currentPage + 1;
            } else if (["precedent", "précédent", "prev", "<", "<<"].includes(lower)) {
                targetPage = currentPage - 1;
            }

            if (targetPage !== null) {
                if (targetPage < 1 || targetPage > totalPages) {
                    return message.reply(`❌ Page invalide. Choisissez entre **1** et **${totalPages}**.`);
                }

                const msg = buildMembersPageMessage(selectedGroup.name, membersList, targetPage, totalPages);
                const sentMsg = await message.reply(msg);

                global.GoatBot?.onReply?.set(sentMsg.messageID, {
                    commandName,
                    author: senderID,
                    step: "CONFIRM_KICK_USER",
                    selectedGroup,
                    membersList,
                    currentPage: targetPage
                });
                return;
            }

            const memberIndex = parseInt(input, 10);
            if (isNaN(memberIndex)) {
                return message.reply(`❌ Veuillez saisir un numéro valide ou \`page 2\` (1-${totalPages}).`);
            }

            const targetUser = membersList.find(m => m.index === memberIndex);
            if (!targetUser) return message.reply("❌ Numéro introuvable dans la liste.");

            if (targetUser.isBot) {
                return message.reply("⚠️ Vous ne pouvez pas expulser le bot lui-même via cette option.");
            }

            return api.removeUserFromGroup(targetUser.id, selectedGroup.threadID, (err) => {
                if (err) return message.reply(`❌ Impossible d'expulser **${targetUser.name}** (Droits insuffisants du bot).`);
                return message.reply(`✅ **${targetUser.name}** (\`${targetUser.id}\`) a été expulsé(e) du groupe.`);
            });
        }

        // -------------------------------------------------------------
        // ÉTAPE 3B : CHANGEMENT DE NOM
        // -------------------------------------------------------------
        if (step === "INPUT_NEW_NAME") {
            if (!input) return message.reply("❌ Le nom ne peut pas être vide.");

            return api.setTitle(input, selectedGroup.threadID, (err) => {
                if (err) return message.reply("❌ Échec de la modification du nom.");
                return message.reply(`✅ Le nom du groupe a été modifié en : **"${input}"**`);
            });
        }
    }
};
        
