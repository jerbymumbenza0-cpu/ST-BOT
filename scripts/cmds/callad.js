const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const path = require("path");

const { getStreamsFromAttachment, log } = global.utils;
const mediaTypes = ["photo", "png", "animated_image", "video", "audio"];

function supprimerFichierSecurise(filePath) {
	if (!filePath) return;
	setTimeout(() => {
		fs.remove(filePath).catch(() => {});
	}, 2000);
}

function dessinerTexteMultiligne(ctx, texte, x, y, maxWidth, lineHeight, maxLines = 6) {
	const mots = String(texte || "").split(/\s+/).filter(Boolean);
	let ligne = "";
	let currentY = y;
	let lignesDessinees = 0;

	for (let i = 0; i < mots.length; i++) {
		const testLigne = ligne ? `${ligne} ${mots[i]}` : mots[i];
		if (ctx.measureText(testLigne).width > maxWidth && ligne) {
			ctx.fillText(ligne, x, currentY);
			ligne = mots[i];
			currentY += lineHeight;
			lignesDessinees++;
			if (lignesDessinees >= maxLines - 1) {
				const reste = mots.slice(i).join(" ");
				const tronque = reste.length > 45 ? `${reste.slice(0, 45)}...` : reste;
				ctx.fillText(tronque, x, currentY);
				return;
			}
		} else {
			ligne = testLigne;
		}
	}

	if (ligne) {
		ctx.fillText(ligne, x, currentY);
	}
}

async function chargerAvatarSecurise(senderID, usersData) {
	const urls = [];
	try {
		if (usersData && typeof usersData.getAvatarUrl === "function") {
			const u = await usersData.getAvatarUrl(senderID);
			if (u) urls.push(u);
		}
	} catch (_) {}

	urls.push(
		`https://graph.facebook.com/${senderID}/picture?height=240&width=240&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`
	);

	for (const url of urls) {
		try {
			return await loadImage(url);
		} catch (_) {}
	}
	return null;
}

module.exports = {
	config: {
		name: "callad",
		version: "2.2.0",
		author: "NTKhang",
		countDown: 5,
		role: 0,
		description: {
			vi: "gửi báo cáo, góp ý, báo lỗi,... của bạn về admin bot",
			en: "send report, feedback, bug,... to admin bot",
			fr: "envoyer un rapport, un bug ou un message privé aux admins du bot"
		},
		category: "contacts admin",
		guide: {
			vi: "   {pn} <tin nhắn>",
			en: "   {pn} <message>",
			fr: "   {pn} <message>"
		}
	},

	langs: {
		vi: {
			missingMessage: "Vui lòng nhập tin nhắn bạn muốn gửi về admin",
			sendByGroup: "\n- Được gửi từ nhóm: %1\n- Thread ID: %2",
			sendByUser: "\n- Được gửi từ người dùng",
			content: "\n\nNội dung:\n─────────────────\n%1\n─────────────────\nPhản hồi tin nhắn này để gửi tin nhắn về người dùng",
			success: "Đã gửi tin nhắn của bạn về %1 admin thành công!\n%2",
			failed: "Đã có lỗi xảy ra khi gửi tin nhắn của bạn về %1 admin\n%2\nKiểm tra console để biết thêm chi tiết",
			reply: "📍 Phản hồi từ admin %1:\n─────────────────\n%2\n─────────────────\nPhản hồi tin nhắn này để tiếp tục gửi tin nhắn về admin",
			replySuccess: "Đã gửi phản hồi của bạn về admin thành công!",
			feedback: "📝 Phản hồi từ người dùng %1:\n- User ID: %2%3\n\nNội dung:\n─────────────────\n%4\n─────────────────\nPhản hồi tin nhắn này để gửi tin nhắn về người dùng",
			replyUserSuccess: "Đã gửi phản hồi của bạn về người dùng thành công!",
			noAdmin: "Hiện tại bot chưa có admin nào"
		},
		en: {
			missingMessage: "Please enter the message you want to send to admin",
			sendByGroup: "\n- Sent from group: %1\n- Thread ID: %2",
			sendByUser: "\n- Sent from user",
			content: "\n\nContent:\n─────────────────\n%1\n─────────────────\nReply this message to send message to user",
			success: "Sent your message to %1 admin successfully!\n%2",
			failed: "An error occurred while sending your message to %1 admin\n%2\nCheck console for more details",
			reply: "📍 Reply from admin %1:\n─────────────────\n%2\n─────────────────\nReply this message to continue send message to admin",
			replySuccess: "Sent your reply to admin successfully!",
			feedback: "📝 Feedback from user %1:\n- User ID: %2%3\n\nContent:\n─────────────────\n%4\n─────────────────\nReply this message to send message to user",
			replyUserSuccess: "Sent your reply to user successfully!",
			noAdmin: "Bot has no admin at the moment"
		},
		fr: {
			missingMessage: "❌ Écris le message que tu veux envoyer en privé aux admins.",
			sendByGroup: "\n- Envoyé depuis le groupe : %1\n- Thread ID : %2",
			sendByUser: "\n- Envoyé en message privé",
			content: "\n\nContenu :\n─────────────────\n%1\n─────────────────\nRéponds à ce message pour envoyer une réponse à l'utilisateur",
			success: "✅ Message envoyé en privé à %1 admin(s) :\n%2",
			failed: "⚠️ Échec de l'envoi en privé à %1 admin(s) :\n%2",
			reply: "📍 Réponse de l'admin %1 :\n─────────────────\n%2\n─────────────────\nRéponds à ce message pour continuer la discussion avec l'admin",
			replySuccess: "✅ Ta réponse a bien été envoyée à l'admin !",
			feedback: "📝 Réponse de %1 :\n- User ID : %2%3\n\nContenu :\n─────────────────\n%4\n─────────────────\nRéponds à ce message pour répondre à l'utilisateur",
			replyUserSuccess: "✅ Réponse envoyée en privé à l'utilisateur !",
			noAdmin: "❌ Aucun admin n'est configuré sur le bot pour le moment."
		}
	},

	onStart: async function ({ args, message, event, usersData, threadsData, api, commandName, getLang }) {
		const { config } = global.GoatBot;
		if (!args || !args[0])
			return message.reply(getLang("missingMessage"));

		const { senderID, threadID, isGroup } = event;
		const adminList = Array.isArray(config.adminBot) ? config.adminBot : [];
		if (adminList.length === 0)
			return message.reply(getLang("noAdmin"));

		const senderName = await usersData.getName(senderID).catch(() => String(senderID));
		let groupName = "Private Chat";
		if (isGroup) {
			try {
				const threadData = await threadsData.get(threadID);
				groupName = threadData?.threadName || "Groupe";
			} catch (_) {
				groupName = "Groupe";
			}
		}

		const userMsg = args.join(" ").trim();
		let reportCardPath = null;
		let confirmCardPath = null;

		try {
			reportCardPath = await createCalladCard({
				title: "📩 REPORT TO ADMIN",
				senderName,
				senderID,
				subTitle: isGroup ? `Group: ${groupName}` : "Direct Message",
				content: userMsg,
				themeColor: "#6366F1",
				usersData
			});

			const msgText = "==📨️ CALL ADMIN (PV) 📨️=="
				+ `\n- User Name: ${senderName}`
				+ `\n- User ID: ${senderID}`
				+ (isGroup ? getLang("sendByGroup", groupName, threadID) : getLang("sendByUser"))
				+ getLang("content", userMsg);

			const rawAttachments = [
				...(event.attachments || []),
				...(event.messageReply?.attachments || [])
			].filter(item => mediaTypes.includes(item.type));

			const successIDs = [];
			const failedIDs = [];
			const adminNames = await Promise.all(adminList.map(async item => ({
				id: String(item),
				name: await usersData.getName(item).catch(() => String(item))
			})));

			for (const uid of adminList) {
				const adminID = String(uid);
				try {
					const extraStreams = rawAttachments.length > 0
						? await getStreamsFromAttachment(rawAttachments)
						: [];

					const attachments = [...extraStreams];
					if (reportCardPath && await fs.pathExists(reportCardPath)) {
						attachments.unshift(fs.createReadStream(reportCardPath));
					}

					const formMessage = {
						body: msgText,
						attachment: attachments
					};

					let messageSend = null;
					try {
						messageSend = await api.sendMessage(formMessage, adminID);
					} catch (_) {
						// Secours en message privé texte pur si l'attachement est rejeté en PV
						messageSend = await api.sendMessage({ body: msgText }, adminID);
					}

					successIDs.push(adminID);

					if (messageSend && messageSend.messageID) {
						global.GoatBot.onReply.set(messageSend.messageID, {
							commandName,
							messageID: messageSend.messageID,
							threadID,
							messageIDSender: event.messageID,
							type: "userCallAdmin"
						});
					}
				} catch (err) {
					failedIDs.push({
						adminID,
						error: err
					});
				}
			}

			let msg2 = "";
			if (successIDs.length > 0) {
				msg2 += getLang(
					"success",
					successIDs.length,
					adminNames
						.filter(item => successIDs.includes(item.id))
						.map(item => `• <@${item.id}> (${item.name})`)
						.join("\n")
				);
			}
			if (failedIDs.length > 0) {
				msg2 += (msg2 ? "\n" : "") + getLang(
					"failed",
					failedIDs.length,
					failedIDs
						.map(item => `• <@${item.adminID}> (${adminNames.find(a => a.id === item.adminID)?.name || item.adminID})`)
						.join("\n")
				);
				log.err("CALL ADMIN", failedIDs);
			}

			const sentAdminsList = adminNames.filter(item => successIDs.includes(item.id));
			confirmCardPath = await createConfirmCard({
				senderName,
				senderID,
				admins: sentAdminsList.length > 0 ? sentAdminsList : adminNames,
				successCount: successIDs.length,
				totalCount: adminList.length,
				previewText: userMsg,
				usersData
			});

			const confirmAttachments = [];
			if (confirmCardPath && await fs.pathExists(confirmCardPath)) {
				confirmAttachments.push(fs.createReadStream(confirmCardPath));
			}

			return message.reply({
				body: msg2,
				attachment: confirmAttachments,
				mentions: adminNames.map(item => ({
					id: item.id,
					tag: item.name
				}))
			});
		} catch (err) {
			console.error("Erreur commande callad :", err);
			return message.reply("❌ Impossible d'envoyer le message aux admins pour le moment.");
		} finally {
			supprimerFichierSecurise(reportCardPath);
			supprimerFichierSecurise(confirmCardPath);
		}
	},

	onReply: async ({ args, event, api, message, Reply, usersData, commandName, getLang }) => {
		const { type, threadID, messageIDSender } = Reply;
		const senderName = await usersData.getName(event.senderID).catch(() => String(event.senderID));
		const { isGroup } = event;
		const replyMsg = args.join(" ").trim();

		if (!replyMsg && (!event.attachments || event.attachments.length === 0)) {
			return message.reply("❌ Écris une réponse avant d'envoyer.");
		}

		let canvasPath = null;

		try {
			switch (type) {
				case "userCallAdmin": {
					canvasPath = await createCalladCard({
						title: "👑 ADMIN RESPONSE",
						senderName,
						senderID: event.senderID,
						subTitle: "Official Private Reply",
						content: replyMsg || "[Pièce jointe]",
						themeColor: "#10B981",
						usersData
					});

					const attachments = await getStreamsFromAttachment(
						(event.attachments || []).filter(item => mediaTypes.includes(item.type))
					);
					if (canvasPath && await fs.pathExists(canvasPath)) {
						attachments.unshift(fs.createReadStream(canvasPath));
					}

					const formMessage = {
						body: getLang("reply", senderName, replyMsg || "[Pièce jointe]"),
						attachment: attachments
					};

					const info = await api.sendMessage(formMessage, String(threadID), messageIDSender);
					await message.reply(getLang("replyUserSuccess"));

					if (info && info.messageID) {
						global.GoatBot.onReply.set(info.messageID, {
							commandName,
							messageID: info.messageID,
							messageIDSender: event.messageID,
							threadID: event.threadID,
							type: "adminReply"
						});
					}
					break;
				}

				case "adminReply": {
					let sendByGroup = "";
					let groupName = "Private Chat";
					if (isGroup) {
						try {
							const threadInfo = await api.getThreadInfo(event.threadID);
							groupName = threadInfo?.threadName || "le groupe";
							sendByGroup = getLang("sendByGroup", groupName, event.threadID);
						} catch (_) {
							sendByGroup = getLang("sendByGroup", "le groupe", event.threadID);
						}
					}

					canvasPath = await createCalladCard({
						title: "💬 USER FEEDBACK",
						senderName,
						senderID: event.senderID,
						subTitle: isGroup ? `Group: ${groupName}` : "Direct Message",
						content: replyMsg || "[Pièce jointe]",
						themeColor: "#EC4899",
						usersData
					});

					const attachments = await getStreamsFromAttachment(
						(event.attachments || []).filter(item => mediaTypes.includes(item.type))
					);
					if (canvasPath && await fs.pathExists(canvasPath)) {
						attachments.unshift(fs.createReadStream(canvasPath));
					}

					const formMessage = {
						body: getLang("feedback", senderName, event.senderID, sendByGroup, replyMsg || "[Pièce jointe]"),
						attachment: attachments
					};

					const info = await api.sendMessage(formMessage, String(threadID), messageIDSender);
					await message.reply(getLang("replySuccess"));

					if (info && info.messageID) {
						global.GoatBot.onReply.set(info.messageID, {
							commandName,
							messageID: info.messageID,
							messageIDSender: event.messageID,
							threadID: event.threadID,
							type: "userCallAdmin"
						});
					}
					break;
				}

				default:
					break;
			}
		} catch (err) {
			console.error("Erreur onReply callad :", err);
			return message.reply("❌ Impossible d'envoyer la réponse.");
		} finally {
			supprimerFichierSecurise(canvasPath);
		}
	}
};

// CARTE CANVAS DE CONFIRMATION D'ENVOI
async function createConfirmCard({ senderName, senderID, admins, successCount, totalCount, previewText, usersData }) {
	const W = 900;
	const H = 460;
	const canvas = createCanvas(W, H);
	const ctx = canvas.getContext("2d");

	const allSent = successCount === totalCount && totalCount > 0;
	const noneSent = successCount === 0;
	const accent = allSent ? "#10B981" : noneSent ? "#EF4444" : "#F59E0B";

	const bg = ctx.createLinearGradient(0, 0, W, H);
	bg.addColorStop(0, "#090D16");
	bg.addColorStop(0.55, "#111827");
	bg.addColorStop(1, "#1E1B4B");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, W, H);

	// Lueur d'ambiance
	ctx.save();
	ctx.globalAlpha = 0.22;
	const glow = ctx.createRadialGradient(W - 120, 90, 15, W - 120, 90, 260);
	glow.addColorStop(0, accent);
	glow.addColorStop(1, "transparent");
	ctx.fillStyle = glow;
	ctx.fillRect(0, 0, W, H);
	ctx.restore();

	// Carte principale
	ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
	ctx.beginPath();
	ctx.roundRect(24, 24, W - 48, H - 48, 22);
	ctx.fill();

	ctx.strokeStyle = accent;
	ctx.lineWidth = 2.5;
	ctx.beginPath();
	ctx.roundRect(24, 24, W - 48, H - 48, 22);
	ctx.stroke();

	// Badge statut en haut à gauche
	const badgeText = allSent
		? "✓ ENVOYÉ EN PRIVÉ"
		: noneSent
			? "✕ ÉCHEC D'ENVOI"
			: "⚠ ENVOI PARTIEL";
	ctx.fillStyle = accent;
	ctx.beginPath();
	ctx.roundRect(52, 48, 230, 34, 17);
	ctx.fill();

	ctx.fillStyle = "#061018";
	ctx.font = "bold 14px Sans-Serif";
	ctx.fillText(badgeText, 70, 70);

	// Compteur à droite
	ctx.fillStyle = "#E2E8F0";
	ctx.font = "bold 18px Sans-Serif";
	ctx.textAlign = "right";
	ctx.fillText(`${successCount}/${totalCount} ADMIN(S)`, W - 56, 71);
	ctx.textAlign = "left";

	// Avatar expéditeur
	const avatarImg = await chargerAvatarSecurise(senderID, usersData);
	const ax = 102;
	const ay = 152;
	const ar = 44;

	ctx.save();
	ctx.shadowColor = accent;
	ctx.shadowBlur = 18;
	ctx.strokeStyle = accent;
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.arc(ax, ay, ar + 3, 0, Math.PI * 2);
	ctx.stroke();
	ctx.restore();

	if (avatarImg) {
		ctx.save();
		ctx.beginPath();
		ctx.arc(ax, ay, ar, 0, Math.PI * 2);
		ctx.clip();
		ctx.drawImage(avatarImg, ax - ar, ay - ar, ar * 2, ar * 2);
		ctx.restore();
	} else {
		ctx.fillStyle = "#1E293B";
		ctx.beginPath();
		ctx.arc(ax, ay, ar, 0, Math.PI * 2);
		ctx.fill();
	}

	// Infos expéditeur
	ctx.fillStyle = "#94A3B8";
	ctx.font = "14px Sans-Serif";
	ctx.fillText("EXPÉDITEUR", 168, 128);

	ctx.fillStyle = "#FFFFFF";
	ctx.font = "bold 24px Sans-Serif";
	ctx.fillText(String(senderName || "Utilisateur"), 168, 158);

	ctx.fillStyle = "#64748B";
	ctx.font = "15px Sans-Serif";
	ctx.fillText(`ID : ${senderID}`, 168, 184);

	// Bloc destinataires (Admins)
	ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
	ctx.beginPath();
	ctx.roundRect(52, 216, 385, 188, 14);
	ctx.fill();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
	ctx.lineWidth = 1;
	ctx.stroke();

	ctx.fillStyle = accent;
	ctx.font = "bold 14px Sans-Serif";
	ctx.fillText("DESTINATAIRES (PV)", 72, 244);

	ctx.fillStyle = "#F8FAFC";
	ctx.font = "16px Sans-Serif";
	const displayedAdmins = (admins || []).slice(0, 4);
	displayedAdmins.forEach((adm, idx) => {
		const label = `• ${adm.name || adm.id}`;
		const court = label.length > 32 ? `${label.slice(0, 32)}...` : label;
		ctx.fillText(court, 72, 274 + idx * 30);
	});
	if ((admins || []).length > 4) {
		ctx.fillStyle = "#94A3B8";
		ctx.fillText(`+${admins.length - 4} autre(s)...`, 72, 394);
	}

	// Bloc aperçu du message
	ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
	ctx.beginPath();
	ctx.roundRect(457, 216, 391, 188, 14);
	ctx.fill();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
	ctx.lineWidth = 1;
	ctx.stroke();

	ctx.fillStyle = "#818CF8";
	ctx.font = "bold 14px Sans-Serif";
	ctx.fillText("MESSAGE TRANSMIS", 477, 244);

	ctx.fillStyle = "#E2E8F0";
	ctx.font = "16px Sans-Serif";
	dessinerTexteMultiligne(ctx, previewText, 477, 274, 351, 26, 5);

	const cacheDir = path.join(process.cwd(), "cache");
	await fs.ensureDir(cacheDir);
	const cachePath = path.join(cacheDir, `callad_confirm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
	await fs.writeFile(cachePath, canvas.toBuffer("image/png"));

	return cachePath;
}

// FONCTION DE CRÉATION DE LA CARTE CANVAS DU MESSAGE
async function createCalladCard({ title, senderName, senderID, subTitle, content, themeColor, usersData }) {
	const canvas = createCanvas(900, 450);
	const ctx = canvas.getContext("2d");

	const bgGrad = ctx.createLinearGradient(0, 0, 900, 450);
	bgGrad.addColorStop(0, "#0F172A");
	bgGrad.addColorStop(1, "#1E293B");
	ctx.fillStyle = bgGrad;
	ctx.fillRect(0, 0, 900, 450);

	ctx.fillStyle = themeColor;
	ctx.globalAlpha = 0.15;
	ctx.beginPath(); ctx.arc(100, 80, 180, 0, Math.PI * 2); ctx.fill();
	ctx.beginPath(); ctx.arc(800, 370, 200, 0, Math.PI * 2); ctx.fill();
	ctx.globalAlpha = 1.0;

	ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
	ctx.beginPath();
	ctx.roundRect(30, 30, 840, 390, 20);
	ctx.fill();

	ctx.strokeStyle = themeColor;
	ctx.lineWidth = 3;
	ctx.stroke();

	ctx.fillStyle = themeColor;
	ctx.font = "bold 26px Sans-Serif";
	ctx.fillText(title, 180, 75);

	ctx.fillStyle = "#94A3B8";
	ctx.font = "18px Sans-Serif";
	ctx.fillText(subTitle, 180, 105);

	ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
	ctx.lineWidth = 1;
	ctx.beginPath();
	ctx.moveTo(180, 120);
	ctx.lineTo(830, 120);
	ctx.stroke();

	const avatarImg = await chargerAvatarSecurise(senderID, usersData);
	if (avatarImg) {
		ctx.save();
		ctx.shadowColor = themeColor;
		ctx.shadowBlur = 15;
		ctx.beginPath();
		ctx.arc(95, 95, 45, 0, Math.PI * 2);
		ctx.fillStyle = themeColor;
		ctx.fill();
		ctx.restore();

		ctx.save();
		ctx.beginPath();
		ctx.arc(95, 95, 42, 0, Math.PI * 2);
		ctx.clip();
		ctx.drawImage(avatarImg, 53, 53, 84, 84);
		ctx.restore();
	}

	ctx.fillStyle = "#FFFFFF";
	ctx.font = "bold 22px Sans-Serif";
	ctx.fillText(String(senderName || "Utilisateur"), 50, 180);

	ctx.fillStyle = "rgba(30, 41, 59, 0.8)";
	ctx.beginPath();
	ctx.roundRect(50, 205, 800, 185, 12);
	ctx.fill();
	ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
	ctx.stroke();

	ctx.fillStyle = "#F1F5F9";
	ctx.font = "20px Sans-Serif";
	dessinerTexteMultiligne(ctx, content, 70, 245, 760, 32, 5);

	const cacheDir = path.join(process.cwd(), "cache");
	await fs.ensureDir(cacheDir);
	const cachePath = path.join(cacheDir, `callad_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
	await fs.writeFile(cachePath, canvas.toBuffer("image/png"));

	return cachePath;
			}
					
