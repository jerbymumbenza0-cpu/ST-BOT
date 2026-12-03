const { createCanvas } = require("canvas");
const fs = require("fs");
const path = require("path");

module.exports = {
	config: {
		name: "roulette",
		version: "1.0.0",
		author: "Gemini",
		countDown: 10,
		role: 0,
		shortDescription: {
			en: "Neon Canvas target game",
			fr: "Jeu de cibles néon en Canvas"
		},
		longDescription: {
			en: "Pick a target slot (1 to 6) on a generated Canvas board to win points or hit a trap!",
			fr: "Choisis une case (1 à 6) sur un plateau généré en Canvas pour gagner des points ou éviter un piège !"
		},
		category: "game",
		guide: {
			en: "{pn} [points]",
			fr: "{pn} [mise_points]"
		}
	},

	onStart: async function ({ api, event, args, message, usersData }) {
		const bet = Math.max(10, parseInt(args[0], 10) || 50);
		const senderID = event.senderID;

		// Vérifie le solde si usersData est disponible dans ton GoatBot
		let userMoney = null;
		if (usersData && typeof usersData.get === "function") {
			const userData = await usersData.get(senderID);
			if (userData && typeof userData.money === "number") {
				userMoney = userData.money;
				if (userMoney < bet) {
					return message.reply(`❌ Tu n'as pas assez de points ! Solde actuel : ${userMoney} pts (Mise min : ${bet} pts).`);
				}
			}
		}

		// Génère 6 cases : 4 multiplicateurs positifs et 2 pièges ("TRAP")
		const pool = [
			{ label: "x1.5", mult: 1.5, color: "#00f5d4", isTrap: false },
			{ label: "x2.0", mult: 2.0, color: "#00bbf9", isTrap: false },
			{ label: "x3.0", mult: 3.0, color: "#fee440", isTrap: false },
			{ label: "JACKPOT x5", mult: 5.0, color: "#ff70a6", isTrap: false },
			{ label: "PIÈGE", mult: 0, color: "#ff2a55", isTrap: true },
			{ label: "PIÈGE", mult: 0, color: "#ff2a55", isTrap: true }
		];

		// Mélange aléatoire (Fisher-Yates)
		for (let i = pool.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[pool[i], pool[j]] = [pool[j], pool[i]];
		}

		const slots = pool.map((item, idx) => ({
			num: idx + 1,
			...item
		}));

		const tempDir = path.join(__dirname, "cache");
		if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
		const imgPath = path.join(tempDir, `roulette_${senderID}_${Date.now()}.png`);

		try {
			const buffer = renderBoardCanvas({
				title: "CYBER ROULETTE",
				subtitle: `Joueur ID: ${senderID}  •  Mise: ${bet} pts`,
				slots,
				revealedIndex: null
			});
			fs.writeFileSync(imgPath, buffer);

			const sentMsg = await message.reply({
				body:
					`🎮 **CYBER ROULETTE**\n` +
					`💰 Mise : **${bet} pts**\n` +
					`🎯 Réponds à ce message avec un chiffre de **1 à 6** pour tirer sur une case !`,
				attachment: fs.createReadStream(imgPath)
			});

			global.GoatBot.onReply.set(sentMsg.messageID, {
				commandName: module.exports.config.name,
				messageID: sentMsg.messageID,
				author: senderID,
				bet,
				slots,
				imgPath
			});
		} catch (err) {
			if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
			return message.reply(`⚠️ Erreur lors de la génération du jeu : ${err.message}`);
		}
	},

	onReply: async function ({ event, message, Reply, usersData }) {
		const { author, bet, slots, imgPath } = Reply;

		if (event.senderID !== author) {
			return message.reply("🚫 Seul le joueur qui a lancé la partie peut choisir une case !");
		}

		const choice = parseInt(event.body.trim(), 10);
		if (isNaN(choice) || choice < 1 || choice > 6) {
			return message.reply("🔢 Choisis un numéro valide entre **1** et **6**.");
		}

		const pickedIndex = choice - 1;
		const pickedSlot = slots[pickedIndex];
		const resultImgPath = path.join(
			path.dirname(imgPath),
			`roulette_res_${author}_${Date.now()}.png`
		);

		try {
			const buffer = renderBoardCanvas({
				title: pickedSlot.isTrap ? "💥 PIÈGE DÉCLENCHÉ !" : "🏆 RÉSULTAT DÉVOILÉ !",
				subtitle: pickedSlot.isTrap
					? `Case #${choice} : Tu perds ${bet} pts !`
					: `Case #${choice} : ${pickedSlot.label} (+${Math.round(bet * pickedSlot.mult)} pts)`,
				slots,
				revealedIndex: pickedIndex
			});
			fs.writeFileSync(resultImgPath, buffer);

			// Mise à jour du solde si usersData est disponible
			let balanceNote = "";
			if (usersData && typeof usersData.get === "function" && typeof usersData.set === "function") {
				const userData = await usersData.get(author);
				if (userData && typeof userData.money === "number") {
					const winAmount = pickedSlot.isTrap ? 0 : Math.round(bet * pickedSlot.mult);
					const netChange = pickedSlot.isTrap ? -bet : (winAmount - bet);
					const newMoney = Math.max(0, userData.money + netChange);
					await usersData.set(author, { money: newMoney });
					balanceNote = `\n💳 Nouveau solde : **${newMoney} pts**`;
				}
			}

			const winPoints = pickedSlot.isTrap ? 0 : Math.round(bet * pickedSlot.mult);
			const statusText = pickedSlot.isTrap
				? `💀 **Aïe !** La case **#${choice}** était un piège. Tu perds **${bet} pts**.`
				: `🎉 **Bravo !** La case **#${choice}** t'offre **${pickedSlot.label}**, soit **+${winPoints} pts** !`;

			await message.reply({
				body: `${statusText}${balanceNote}`,
				attachment: fs.createReadStream(resultImgPath)
			});

			// Retire la session active
			global.GoatBot.onReply.delete(Reply.messageID);
		} catch (err) {
			await message.reply(`⚠️ Erreur lors de l'affichage du résultat : ${err.message}`);
		} finally {
			// Nettoyage des fichiers temporaires
			for (const file of [imgPath, resultImgPath]) {
				if (file && fs.existsSync(file)) {
					try { fs.unlinkSync(file); } catch (_) {}
				}
			}
		}
	}
};

function renderBoardCanvas({ title, subtitle, slots, revealedIndex }) {
	const width = 900;
	const height = 540;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext("2d");

	// Fond sombre dégradé
	const bgGrad = ctx.createLinearGradient(0, 0, width, height);
	bgGrad.addColorStop(0, "#0b0f19");
	bgGrad.addColorStop(0.5, "#131b2e");
	bgGrad.addColorStop(1, "#090d16");
	ctx.fillStyle = bgGrad;
	ctx.fillRect(0, 0, width, height);

	// Grille subtile en arrière-plan
	ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
	ctx.lineWidth = 1;
	for (let x = 0; x < width; x += 40) {
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x, height);
		ctx.stroke();
	}
	for (let y = 0; y < height; y += 40) {
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(width, y);
		ctx.stroke();
	}

	// Bordure néon extérieure
	ctx.strokeStyle = "#00f5d4";
	ctx.lineWidth = 3;
	roundRect(ctx, 18, 18, width - 36, height - 36, 20);
	ctx.stroke();

	// Titre & sous-titre
	ctx.fillStyle = "#ffffff";
	ctx.font = "bold 36px sans-serif";
	ctx.textAlign = "center";
	ctx.fillText(title, width / 2, 72);

	ctx.fillStyle = "#94a3b8";
	ctx.font = "20px sans-serif";
	ctx.fillText(subtitle, width / 2, 108);

	// Grille de 3x2 cases
	const cols = 3;
	const cardW = 240;
	const cardH = 155;
	const gapX = 30;
	const gapY = 26;
	const startX = (width - (cols * cardW + (cols - 1) * gapX)) / 2;
	const startY = 142;

	slots.forEach((slot, idx) => {
		const col = idx % cols;
		const row = Math.floor(idx / cols);
		const x = startX + col * (cardW + gapX);
		const y = startY + row * (cardH + gapY);

		const isPicked = revealedIndex === idx;
		const showAll = revealedIndex !== null;

		// Couleur de carte
		ctx.save();
		if (isPicked) {
			ctx.shadowColor = slot.color;
			ctx.shadowBlur = 24;
			ctx.fillStyle = "#1e293b";
			ctx.strokeStyle = slot.color;
			ctx.lineWidth = 4;
		} else if (showAll) {
			ctx.fillStyle = "rgba(30, 41, 59, 0.55)";
			ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
			ctx.lineWidth = 2;
		} else {
			ctx.fillStyle = "#182235";
			ctx.strokeStyle = "#334155";
			ctx.lineWidth = 2;
		}

		roundRect(ctx, x, y, cardW, cardH, 16);
		ctx.fill();
		ctx.stroke();
		ctx.restore();

		// Badge numéro de case
		ctx.fillStyle = isPicked ? slot.color : "#64748b";
		ctx.font = "bold 18px sans-serif";
		ctx.textAlign = "left";
		ctx.fillText(`CASE #${slot.num}`, x + 16, y + 30);

		// Contenu de la case (masqué avant le choix, révélé après)
		ctx.textAlign = "center";
		if (!showAll) {
			ctx.fillStyle = "#e2e8f0";
			ctx.font = "bold 42px sans-serif";
			ctx.fillText("?", x + cardW / 2, y + 96);

			ctx.fillStyle = "#64748b";
			ctx.font = "14px sans-serif";
			ctx.fillText("Réponds avec ce numéro", x + cardW / 2, y + 128);
		} else {
			ctx.fillStyle = isPicked ? slot.color : "#cbd5e1";
			ctx.font = slot.label.length > 7 ? "bold 26px sans-serif" : "bold 32px sans-serif";
			ctx.fillText(slot.label, x + cardW / 2, y + 92);

			ctx.fillStyle = isPicked ? "#ffffff" : "#94a3b8";
			ctx.font = "15px sans-serif";
			ctx.fillText(
				isPicked ? "TON CHOIX" : slot.isTrap ? "Piège évité" : "Non choisi",
				x + cardW / 2,
				y + 126
			);
		}
	});

	return canvas.toBuffer("image/png");
}

function roundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
				}
			
