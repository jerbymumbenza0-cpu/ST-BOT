let fonts;
try {
	fonts = require("../../func/font.js");
} catch (e) {
	fonts = {
		bold: (str) => String(str ?? "")
	};
}
if (!fonts || typeof fonts.bold !== "function") {
	fonts = {
		bold: (str) => String(str ?? "")
	};
}

// État global des duels actifs par thread
const duelState = {};

function ensureAcademieData(user) {
	if (!user) user = { money: 0, exp: 0, data: {} };
	if (!user.data) user.data = {};
	if (!user.data.academie || typeof user.data.academie !== "object") {
		user.data.academie = {};
	}
	const a = user.data.academie;
	if (typeof a.mana !== "number") a.mana = 100;
	if (typeof a.manaMax !== "number") a.manaMax = 100;
	if (!a.grade) a.grade = "APPRENTI";
	if (typeof a.xp !== "number") a.xp = 0;
	if (!Array.isArray(a.sortsAppris)) a.sortsAppris = [];
	if (!Array.isArray(a.familiers)) a.familiers = [];
	if (!Array.isArray(a.artefacts)) a.artefacts = [];
	if (!a.inventairePotions || typeof a.inventairePotions !== "object") a.inventairePotions = {};
	if (typeof a.totalGagne !== "number") a.totalGagne = 0;
	if (typeof a.totalDuels !== "number") a.totalDuels = 0;
	if (typeof a.duelsGagnes !== "number") a.duelsGagnes = 0;
	if (typeof a.reputation !== "number") a.reputation = 0;
	if (typeof a.streak !== "number") a.streak = 0;
	if (!Array.isArray(a.achievements)) a.achievements = [];
	if (typeof a.cristaux !== "number") a.cristaux = 0;
	if (!Array.isArray(a.transactions)) a.transactions = [];
	if (typeof user.money !== "number") user.money = 0;
	return user;
}

module.exports = {
	config: {
		name: "academie",
		aliases: ["magie", "wizard", "mage"],
		version: "1.1.1",
		author: "Christus",
		countDown: 3,
		role: 0,
		shortDescription: {
			fr: "Académie de Magie — Sorts, familiers, artefacts et duels",
			en: "Magic Academy — Spells, familiars, artifacts and duels"
		},
		longDescription: {
			fr: "🧙 Académie de Magie — Apprends des sorts, adopte des familiers, forge des artefacts, affronte d'autres mages en duel et deviens Archimage !",
			en: "🧙 Magic Academy — Learn spells, adopt familiars, craft artifacts, duel other mages and become Archmage!"
		},
		description: {
			fr: "🧙 Académie de Magie — Apprends des sorts, monte en grade et deviens Archimage !",
			en: "🧙 Magic Academy — Learn spells, rank up and become Archmage!"
		},
		category: "economy",
		guide: {
			fr: "   {pn} help : Afficher le menu complet de l'Académie"
				+ "\n   {pn} profil : Voir votre profil de mage"
				+ "\n   {pn} sorts : Voir le grimoire des sorts"
				+ "\n   {pn} apprendre <ID> : Apprendre un sort"
				+ "\n   {pn} lancer <ID> : Lancer un sort"
				+ "\n   {pn} duel <@mage> <mise> : Défier un autre mage",
			en: "   {pn} help : Show the full Academy menu"
				+ "\n   {pn} profil : View your mage profile"
				+ "\n   {pn} sorts : View the spell grimoire"
				+ "\n   {pn} apprendre <ID> : Learn a spell"
				+ "\n   {pn} lancer <ID> : Cast a spell"
				+ "\n   {pn} duel <@mage> <bet> : Challenge another mage"
		}
	},

	langs: {
		fr: {
			help: "Liste des commandes de l'Académie",
			success: "Succès",
			error: "Erreur",
			insufficientFunds: "Fonds insuffisants",
			invalidAmount: "Montant invalide"
		},
		en: {
			help: "Academy command list",
			success: "Success",
			error: "Error",
			insufficientFunds: "Insufficient funds",
			invalidAmount: "Invalid amount"
		}
	},

	grimoire: {
		sorts: {
			"ETINCELLE":    { cout: 200,    mana: 10,  niveau: 1, gain: [150, 350],      nom: "Étincelle",           ecole: "Évocation" },
			"PROJECTILE":   { cout: 500,    mana: 18,  niveau: 1, gain: [350, 700],      nom: "Projectile Astral",   ecole: "Évocation" },
			"GUERISON":     { cout: 800,    mana: 22,  niveau: 2, gain: [500, 1000],     nom: "Guérison Mineure",    ecole: "Soin" },
			"INVISIBILITE": { cout: 1500,   mana: 30,  niveau: 2, gain: [900, 1800],     nom: "Invisibilité",        ecole: "Illusion" },
			"TELEPORT":     { cout: 3000,   mana: 40,  niveau: 3, gain: [1800, 3500],    nom: "Téléportation",       ecole: "Conjuration" },
			"FOUDRE":       { cout: 6000,   mana: 55,  niveau: 3, gain: [3500, 7000],    nom: "Foudre Céleste",      ecole: "Évocation" },
			"METEORE":      { cout: 15000,  mana: 75,  niveau: 4, gain: [8000, 16000],   nom: "Météore Ardent",      ecole: "Destruction" },
			"RESURRECTION": { cout: 40000,  mana: 95,  niveau: 5, gain: [20000, 42000],  nom: "Résurrection",        ecole: "Soin" },
			"APOCALYPSE":   { cout: 120000, mana: 100, niveau: 6, gain: [60000, 130000], nom: "Apocalypse Arcanique",ecole: "Destruction" }
		},
		familiers: {
			"CHAT":    { cout: 1000,   bonus: 0.05, nom: "Chat Noir",        emoji: "🐈‍⬛" },
			"CORBEAU": { cout: 3000,   bonus: 0.10, nom: "Corbeau Mystique", emoji: "🐦‍⬛" },
			"RENARD":  { cout: 8000,   bonus: 0.15, nom: "Renard Spectral",  emoji: "🦊" },
			"LOUP":    { cout: 20000,  bonus: 0.22, nom: "Loup des Brumes",  emoji: "🐺" },
			"PHOENIX": { cout: 60000,  bonus: 0.35, nom: "Phénix",           emoji: "🔥" },
			"DRAGON":  { cout: 250000, bonus: 0.55, nom: "Dragonnet",        emoji: "🐉" }
		},
		artefacts: {
			"BAGUETTE": { cout: 2000,   bonus: "mana", val: 20,   nom: "Baguette en Bois de Saule" },
			"GRIMOIRE": { cout: 6000,   bonus: "sort", val: 0.10, nom: "Grimoire Ancien" },
			"AMULETTE": { cout: 15000,  bonus: "mana", val: 50,   nom: "Amulette de Protection" },
			"ANNEAU":   { cout: 40000,  bonus: "sort", val: 0.20, nom: "Anneau des Arcanes" },
			"BATON":    { cout: 100000, bonus: "mana", val: 120,  nom: "Bâton du Conjureur" },
			"COURONNE": { cout: 300000, bonus: "sort", val: 0.35, nom: "Couronne de l'Archimage" }
		},
		potions: {
			"MANA_MIN":  { cout: 150,  effet: "mana",   val: 30,   nom: "Potion de Mana Mineure" },
			"MANA_MAJ":  { cout: 600,  effet: "mana",   val: 100,  nom: "Potion de Mana Majeure" },
			"CHANCE":    { cout: 1200, effet: "chance", val: 0.15, nom: "Philtre de Chance" },
			"PUISSANCE": { cout: 3000, effet: "sort",   val: 0.25, nom: "Élixir de Puissance" }
		},
		grades: [
			{ id: "APPRENTI",   nom: "Apprenti",        min: 0,        emoji: "📘" },
			{ id: "INITIE",     nom: "Initié",          min: 5000,     emoji: "📗" },
			{ id: "MAGE",       nom: "Mage",            min: 50000,    emoji: "🔮" },
			{ id: "ENCHANTEUR", nom: "Enchanteur",      min: 300000,   emoji: "✨" },
			{ id: "ARCHIMAGE",  nom: "Archimage",       min: 2000000,  emoji: "🧙‍♂️" },
			{ id: "LEGENDE",    nom: "Légende Vivante", min: 15000000, emoji: "👑" }
		]
	},
	onStart: async function ({ message, args, event, usersData, api }) {
		try {
			const senderID = String(event.senderID);
			const command = args[0]?.toLowerCase();

			let user = await usersData.get(senderID);
			user = ensureAcademieData(user);

			const academie = user.data.academie;
			const walletBalance = user.money || 0;

			const save = async () => {
				academie.grade = this.getGrade(academie).id;
				await usersData.set(senderID, {
					money: user.money,
					exp: user.exp || 0,
					data: user.data
				});
			};

			switch (command) {
				case "help":
				case undefined:
					return this.showHelp(message, fonts);

				case "profil":
				case "stat":
				case "stats":
					return this.showProfil(message, academie, walletBalance, fonts);

				case "sorts":
				case "grimoire":
					return this.showSorts(message, args, academie, fonts);

				case "apprendre":
				case "learn":
					return await this.apprendreSort(message, args, user, academie, fonts, save);

				case "lancer":
				case "cast":
					return await this.lancerSort(message, args, user, academie, fonts, save);

				case "mediter":
				case "meditate":
					return await this.mediter(message, academie, fonts, save);

				case "familier":
				case "familiers":
					return await this.familiers(message, args, user, academie, fonts, save);

				case "artefact":
				case "artefacts":
					return await this.artefacts(message, args, user, academie, fonts, save);

				case "potion":
				case "potions":
					return await this.potions(message, args, user, academie, fonts, save);

				case "boire":
				case "drink":
					return await this.boirePotion(message, args, academie, fonts, save);

				case "duel":
					return await this.duel(message, args, user, academie, usersData, senderID, event, fonts, save);

				case "daily":
					return await this.dailyReward(message, user, academie, fonts, save);

				case "achievements":
				case "exploits":
					return this.achievements(message, academie, fonts);

				case "leaderboard":
				case "top":
				case "classement":
					return await this.leaderboard(message, usersData, fonts, api);

				case "histoire":
				case "history":
				case "historique":
					return this.showHistory(message, academie, fonts);

				default:
					return message.reply(fonts.bold("❌ Commande inconnue. Tapez 'academie help' pour voir toutes les commandes."));
			}
		} catch (err) {
			console.error("ACADEMIE ONSTART ERROR:", err);
			return message.reply("❌ Une erreur est survenue dans l'Académie de Magie.");
		}
	},
      	onChat: async function ({ event, message, usersData }) {
		try {
			const threadID = String(event.threadID);
			const userID = String(event.senderID);
			const body = (event.body || "").toLowerCase().trim();

			const state = duelState[threadID];
			if (!state) return;

			// Expiration automatique après 10 minutes d'inactivité
			if (Date.now() - state.updatedAt > 10 * 60 * 1000) {
				delete duelState[threadID];
				return;
			}

			// Seuls les 2 joueurs peuvent interagir
			if (userID !== state.p1ID && userID !== state.p2ID) return;

			// Annulation
			if (body === "annuler" || body === "cancel") {
				delete duelState[threadID];
				return message.reply(fonts.bold("🚫 Duel annulé."));
			}

			// Phase : attente acceptation
			if (state.step === "waiting_accept") {
				if (userID !== state.p2ID) return;

				if (body === "accepter" || body === "accept" || body === "oui") {
					let p1User = ensureAcademieData(await usersData.get(state.p1ID));
					let p2User = ensureAcademieData(await usersData.get(state.p2ID));

					if ((p1User.money || 0) < state.mise || (p2User.money || 0) < state.mise) {
						delete duelState[threadID];
						return message.reply(fonts.bold("❌ L'un des deux mages n'a plus assez d'or pour couvrir la mise. Duel annulé."));
					}

					state.step = "battle";
					state.turn = "p1";
					state.updatedAt = Date.now();

					const p1Name = p1User.name || `Mage ${state.p1ID.slice(-4)}`;
					const p2Name = p2User.name || `Mage ${state.p2ID.slice(-4)}`;
					const sorts1 = state.p1Sorts.slice(0, 3);

					const msg =
`⚔️ DUEL ARCANIQUE COMMENCE !
━━━━━━━━━━━━━━━━
${state.p1Grade} ${p1Name} VS ${state.p2Grade} ${p2Name}
💰 Mise: $${state.mise.toLocaleString()}

📖 Sorts équipés de ${p1Name} (utilisez leur numéro) :
━━━━━━━━━━━━━━━━
[1] Attaque basique — 🔵 0 mana | 💥 8-15 dégâts
[2] ${sorts1[0]?.nom || "—"} — 🔵 ${sorts1[0]?.mana ?? "?"} mana | 💥 ${sorts1[0] ? "spécial" : "—"}
[3] ${sorts1[1]?.nom || "—"} — 🔵 ${sorts1[1]?.mana ?? "?"} mana
[4] ${sorts1[2]?.nom || "—"} — 🔵 ${sorts1[2]?.mana ?? "?"} mana
[r] Récupérer mana (+25)
[d] Défense (réduit dégâts de 40%)

@${p1Name} c'est à TOI de jouer !`;

					return message.reply({
						body: msg,
						mentions: [{ tag: `@${p1Name}`, id: state.p1ID }]
					});
				}

				if (body === "refuser" || body === "non") {
					delete duelState[threadID];
					return message.reply(fonts.bold("❌ Duel refusé."));
				}
				return;
			}

			// Phase : combat
			if (state.step === "battle") {
				const isP1Turn = state.turn === "p1";
				const currentID = isP1Turn ? state.p1ID : state.p2ID;
				if (userID !== currentID) return;

				const attacker = isP1Turn ? state.p1 : state.p2;
				const defender = isP1Turn ? state.p2 : state.p1;
				const attackerSorts = isP1Turn ? state.p1Sorts : state.p2Sorts;

				let damage = 0;
				let techNom = "";
				let manaUsed = 0;
				let missed = false;
				let specialMsg = "";

				if (body === "1") {
					damage = Math.floor(Math.random() * 8) + 8; // 8-15
					techNom = "Attaque basique";
				} else if (["2", "3", "4"].includes(body)) {
					const idx = parseInt(body, 10) - 2;
					const sort = attackerSorts[idx];
					if (!sort) {
						return message.reply(fonts.bold("❌ Vous n'avez pas ce sort équipé."));
					}
					if (attacker.mana < sort.mana) {
						return message.reply(fonts.bold(`❌ Mana insuffisant ! (${attacker.mana}/${attacker.manaMax} — besoin: ${sort.mana})\nTapez [r] pour récupérer du mana.`));
					}
					const niveauMulti = [1, 1.3, 1.7, 2.2, 3.0, 4.5][sort.niveau - 1] || 1;
					const base = Math.floor(Math.random() * 12) + 14; // 14-25
					damage = Math.floor(base * niveauMulti);

					if (Math.random() < 0.10) {
						missed = true;
						techNom = sort.nom + " (raté !)";
					} else {
						techNom = sort.nom;
					}
					attacker.mana = Math.max(0, attacker.mana - sort.mana);
					manaUsed = sort.mana;
				} else if (body === "r") {
					attacker.mana = Math.min(attacker.manaMax, attacker.mana + 25);
					specialMsg = `🔵 Mana récupéré ! (+25) → ${attacker.mana}/${attacker.manaMax}`;
				} else if (body === "d") {
					attacker.defending = true;
					specialMsg = `🛡️ Position défensive adoptée !`;
				} else {
					return message.reply(fonts.bold("❌ Commande invalide.\n[1] Basique · [2/3/4] Sorts · [r] Récup mana · [d] Défense · [annuler]"));
				}

				state.updatedAt = Date.now();

				if (damage > 0 && !missed) {
					if (defender.defending) {
						damage = Math.floor(damage * 0.6);
						techNom += " (défendu)";
					}
					defender.hp = Math.max(0, defender.hp - damage);
				}

				// Réinitialiser défense de l'attaquant après son action (sauf s'il vient d'activer [d])
				if (body !== "d") {
					attacker.defending = false;
				}

				// Récup mana passive chaque tour
				if (body !== "r") {
					attacker.mana = Math.min(attacker.manaMax, attacker.mana + 8);
				}

				const p1Info = await usersData.get(state.p1ID);
				const p2Info = await usersData.get(state.p2ID);
				const p1Name = p1Info?.name || `Mage ${state.p1ID.slice(-4)}`;
				const p2Name = p2Info?.name || `Mage ${state.p2ID.slice(-4)}`;

				const hpBar = (hp) => {
					const full = Math.max(0, Math.min(10, Math.floor(hp / 10)));
					return "█".repeat(full) + "░".repeat(10 - full) + ` ${hp}%`;
				};
				const hpColor = (hp) => (hp >= 70 ? "💚" : hp >= 40 ? "💛" : hp > 0 ? "❤️" : "💔");

				let combatMsg = "";
				if (specialMsg) {
					combatMsg += `✦ ${specialMsg}\n\n`;
				} else if (missed) {
					combatMsg += `✦ ${techNom} — Sort dissipé dans le vide !\n\n`;
				} else if (damage > 0) {
					combatMsg += `✦ ${techNom}${manaUsed > 0 ? ` (-${manaUsed} 🔵)` : ""}\n`;
					combatMsg += `  💥 ${damage} dégâts !\n\n`;
				}

				combatMsg +=
`━━━━━━━━━━━━━━━━
${hpColor(state.p1.hp)} ${p1Name}
   HP  : ${hpBar(state.p1.hp)}
   Mana: ${state.p1.mana}/${state.p1.manaMax}
━━━━━━━━━━━━━━━━
${hpColor(state.p2.hp)} ${p2Name}
   HP  : ${hpBar(state.p2.hp)}
   Mana: ${state.p2.mana}/${state.p2.manaMax}
━━━━━━━━━━━━━━━━`;

				// Vérifier fin de duel
				if (state.p1.hp <= 0 || state.p2.hp <= 0) {
					const winnerIsP1 = state.p2.hp <= 0;
					const winnerID = winnerIsP1 ? state.p1ID : state.p2ID;
					const loserID = winnerIsP1 ? state.p2ID : state.p1ID;
					const winnerName = winnerIsP1 ? p1Name : p2Name;

					let winner = ensureAcademieData(await usersData.get(winnerID));
					let loser = ensureAcademieData(await usersData.get(loserID));

					winner.money = (winner.money || 0) + state.mise;
					loser.money = Math.max(0, (loser.money || 0) - state.mise);

					winner.data.academie.duelsGagnes += 1;
					winner.data.academie.totalDuels += 1;
					winner.data.academie.totalGagne += state.mise;
					winner.data.academie.reputation += 5;
					winner.data.academie.grade = this.getGrade(winner.data.academie).id;
					winner.data.academie.transactions.push({
						type: "duel",
						montant: state.mise,
						desc: "Duel gagné",
						date: Date.now()
					});
					this.checkAchievements(winner.data.academie);

					loser.data.academie.totalDuels += 1;
					loser.data.academie.transactions.push({
						type: "duel",
						montant: -state.mise,
						desc: "Duel perdu",
						date: Date.now()
					});

					await usersData.set(winnerID, {
						money: winner.money,
						exp: winner.exp || 0,
						data: winner.data
					});
					await usersData.set(loserID, {
						money: loser.money,
						exp: loser.exp || 0,
						data: loser.data
					});
					delete duelState[threadID];

					return message.reply({
						body: fonts.bold(
`${combatMsg}

🏆 VICTOIRE DE @${winnerName} !
━━━━━━━━━━━━━━━━
💰 Gain: $${state.mise.toLocaleString()}
⭐ Réputation: +5`
						),
						mentions: [{ tag: `@${winnerName}`, id: winnerID }]
					});
				}

				// Changer de tour
				state.turn = isP1Turn ? "p2" : "p1";
				const nextID = state.turn === "p1" ? state.p1ID : state.p2ID;
				const nextName = state.turn === "p1" ? p1Name : p2Name;
				const nextSorts = state.turn === "p1" ? state.p1Sorts : state.p2Sorts;

				const sortsDisplay = nextSorts
					.map((s, i) => (s ? `[${i + 2}] ${s.nom} — 🔵 ${s.mana} mana` : ""))
					.filter(Boolean)
					.join("\n");

				combatMsg += `\n[1] Basique\n${sortsDisplay ? sortsDisplay + "\n" : ""}[r] Récup mana · [d] Défense`;
				combatMsg += `\n\n@${nextName} à TOI !`;

				return message.reply({
					body: combatMsg,
					mentions: [{ tag: `@${nextName}`, id: nextID }]
				});
			}
		} catch (err) {
			console.error("ACADEMIE ONCHAT ERROR:", err);
		}
	},
   	showHelp: function (message, fonts) {
		const helpText = `
${fonts.bold("🧙 ACADÉMIE DE MAGIE")}
━━━━━━━━━━━━━━━━
${fonts.bold("✨ Maîtrisez les arcanes et devenez Légende ✨")}

${fonts.bold("📘 BASES")} ${fonts.bold("━━━━━━━━━━━━━")}
🔮 academie profil - Voir votre profil de mage complet
📖 academie sorts - Voir votre grimoire de sorts
📚 academie apprendre <ID> - Apprendre un nouveau sort
⚡ academie lancer <ID> - Lancer un sort pour gagner de l'or
🧘 academie mediter - Régénérer votre mana (cooldown 1h)
🎁 academie daily - Récompense quotidienne du mage

${fonts.bold("🐾 FAMILIERS")} ${fonts.bold("━━━━━━━━━━━━━")}
🐈‍⬛ academie familier liste - Voir les familiers disponibles
🐾 academie familier acheter <ID> - Adopter un familier

${fonts.bold("🔮 ARTEFACTS")} ${fonts.bold("━━━━━━━━━━━━━")}
💍 academie artefact liste - Voir les artefacts magiques
✨ academie artefact acheter <ID> - Acquérir un artefact

${fonts.bold("🧪 POTIONS")} ${fonts.bold("━━━━━━━━━━━━━")}
⚗️ academie potion liste - Voir les potions disponibles
🧪 academie potion acheter <ID> <nb> - Acheter une potion
🍷 academie boire <ID> - Boire une potion de votre inventaire

${fonts.bold("⚔️ DUELS & SOCIAL")} ${fonts.bold("━━━━━━━━━━━━━")}
⚔️ academie duel <@mage> <mise> - Défier un autre mage
🏆 academie achievements - Vos exploits magiques
🏆 academie leaderboard - Classement des mages
📋 academie histoire - Vos 15 dernières actions magiques
`;
		return message.reply(helpText.trim());
	},

	getGrade: function (academie) {
		const grimoire = this.grimoire;
		let grade = grimoire.grades[0];
		for (const g of grimoire.grades) {
			if ((academie.totalGagne || 0) >= g.min) grade = g;
			else break;
		}
		return grade;
	},

	getBonusMana: function (academie) {
		let bonus = 0;
		for (const aId of academie.artefacts || []) {
			const a = this.grimoire.artefacts[aId];
			if (a && a.bonus === "mana") bonus += a.val;
		}
		return bonus;
	},

	getActiveTempEffect: function (academie, type) {
		const eff = academie.effetTemporaire;
		if (!eff || eff.type !== type) return 0;
		if (Date.now() > eff.expire) {
			delete academie.effetTemporaire;
			return 0;
		}
		return eff.val || 0;
	},

	getBonusSort: function (academie) {
		let bonus = 0;
		for (const aId of academie.artefacts || []) {
			const a = this.grimoire.artefacts[aId];
			if (a && a.bonus === "sort") bonus += a.val;
		}
		for (const fId of academie.familiers || []) {
			const f = this.grimoire.familiers[fId];
			if (f) bonus += f.bonus;
		}
		bonus += this.getActiveTempEffect(academie, "sort");
		return bonus;
	},

	showProfil: function (message, academie, walletBalance, fonts) {
		const grade = this.getGrade(academie);
		const grimoire = this.grimoire;
		const idx = grimoire.grades.findIndex(g => g.id === grade.id);
		const next = grimoire.grades[idx + 1] || null;
		const manaMax = 100 + this.getBonusMana(academie);
		const bonusSort = this.getBonusSort(academie);
		const bonusChance = this.getActiveTempEffect(academie, "chance");

		const winRate = academie.totalDuels > 0 ? Math.round((academie.duelsGagnes / academie.totalDuels) * 100) : 0;

		const profilText = `
${fonts.bold("🧙 PROFIL DE MAGE")} ${grade.emoji}
━━━━━━━━━━━━━━━━
${fonts.bold(grade.emoji + " " + grade.nom)} ${academie.streak > 0 ? `• 🔥 ${academie.streak} jours` : ""}

${fonts.bold("💰 RICHESSE")} ${fonts.bold("━━━━━━━━━━━━━")}
💵 Bourse: ${fonts.bold("$" + walletBalance.toLocaleString())}
💎 Cristaux Arcaniques: ${fonts.bold((academie.cristaux || 0).toLocaleString())}
⭐ Or Total Gagné: ${fonts.bold("$" + (academie.totalGagne || 0).toLocaleString())}
${next ? `📈 Prochain grade: ${fonts.bold("$" + next.min.toLocaleString())} (${next.emoji} ${next.nom})` : "👑 Grade Maximum Atteint !"}

${fonts.bold("🔵 MANA & POUVOIR")} ${fonts.bold("━━━━━━━━━━━━━")}
🔵 Mana: ${fonts.bold(academie.mana + "/" + manaMax)}
✨ Bonus de Sort: ${fonts.bold("+" + Math.round(bonusSort * 100) + "%")}${bonusChance > 0 ? `\n🍀 Philtre de Chance actif: +${Math.round(bonusChance * 100)}%` : ""}
📖 Sorts Appris: ${fonts.bold(academie.sortsAppris.length + "/" + Object.keys(grimoire.sorts).length)}

${fonts.bold("🐾 COMPAGNONS & RELIQUES")} ${fonts.bold("━━━━━━━━━━━━━")}
🐾 Familiers: ${fonts.bold(academie.familiers.length)}
💍 Artefacts: ${fonts.bold(academie.artefacts.length)}

${fonts.bold("⚔️ COMBAT")} ${fonts.bold("━━━━━━━━━━━━━")}
⚔️ Duels Livrés: ${fonts.bold(academie.totalDuels)}
🏅 Duels Gagnés: ${fonts.bold(academie.duelsGagnes)} (${winRate}%)
⭐ Réputation: ${fonts.bold(academie.reputation)} ${academie.reputation >= 100 ? "👑" : ""}

${fonts.bold("🏆 PROGRESSION")} ${fonts.bold("━━━━━━━━━━━━━")}
🏆 Exploits: ${fonts.bold((academie.achievements?.length || 0) + "/10")}`;
		return message.reply(profilText.trim());
	},

	showSorts: function (message, args, academie, fonts) {
		const grimoire = this.grimoire;
		let text = `${fonts.bold("📖 GRIMOIRE DE SORTS")}\n━━━━━━━━━━━━━━━━\n\n`;
		for (const [id, s] of Object.entries(grimoire.sorts)) {
			const appris = academie.sortsAppris.includes(id);
			text += `${appris ? "✅" : "🔒"} ${fonts.bold(s.nom)} [${id}]\n`;
			text += `   École: ${s.ecole} · Niveau: ${s.niveau}\n`;
			text += `   💰 Coût: $${s.cout.toLocaleString()} · 🔵 Mana: ${s.mana}\n`;
			text += `   💵 Gain: $${s.gain[0].toLocaleString()}-$${s.gain[1].toLocaleString()}\n\n`;
		}
		text += `Apprendre: academie apprendre <ID>\nLancer: academie lancer <ID>`;
		return message.reply(text);
	},

	apprendreSort: async function (message, args, user, academie, fonts, save) {
		const sId = (args[1] || "").toUpperCase();
		const sort = this.grimoire.sorts[sId];
		if (!sort) {
			return message.reply(fonts.bold("❌ Sort inconnu. Tapez 'academie sorts' pour voir le grimoire."));
		}
		if (academie.sortsAppris.includes(sId)) {
			return message.reply(fonts.bold("❌ Vous connaissez déjà ce sort."));
		}
		const walletBalance = user.money || 0;
		if (walletBalance < sort.cout) {
			return message.reply(fonts.bold(`❌ Fonds insuffisants.\nCoût: $${sort.cout.toLocaleString()}\nBourse: $${walletBalance.toLocaleString()}`));
		}
		user.money -= sort.cout;
		academie.sortsAppris.push(sId);
		academie.transactions.push({ type: "apprentissage", montant: -sort.cout, desc: `Sort appris: ${sort.nom}`, date: Date.now() });
		const nouveaux = this.checkAchievements(academie);
		await save();
		return message.reply(fonts.bold(`
✨ SORT APPRIS !
━━━━━━━━━━━━━━━━

📖 Sort: ${sort.nom}
🏫 École: ${sort.ecole}
💰 Coût: $${sort.cout.toLocaleString()}
🔵 Coût en Mana: ${sort.mana}
${nouveaux.length > 0 ? `\n🏆 Exploits débloqués: ${nouveaux.join(", ")}` : ""}

💡 Lancez-le avec: academie lancer ${sId}
		`.trim()));
	},

	lancerSort: async function (message, args, user, academie, fonts, save) {
		const sId = (args[1] || "").toUpperCase();
		const sort = this.grimoire.sorts[sId];
		if (!sort) {
			return message.reply(fonts.bold("❌ Sort inconnu. Tapez 'academie sorts' pour voir le grimoire."));
		}
		if (!academie.sortsAppris.includes(sId)) {
			return message.reply(fonts.bold("❌ Vous ne connaissez pas ce sort. Apprenez-le d'abord !"));
		}
		const manaMax = 100 + this.getBonusMana(academie);
		if (academie.mana < sort.mana) {
			return message.reply(fonts.bold(`❌ Mana insuffisant.\n🔵 Requis: ${sort.mana}\n🔵 Disponible: ${academie.mana}/${manaMax}\n\n💡 Méditez avec: academie mediter`));
		}
		const cdRestant = academie.lastLancer ? (3 * 60 * 1000) - (Date.now() - academie.lastLancer) : 0;
		if (cdRestant > 0) {
			const m = Math.ceil(cdRestant / 60000);
			return message.reply(fonts.bold(`⏰ Vous devez attendre encore ${m} min avant de relancer un sort.`));
		}

		academie.mana -= sort.mana;
		const bonusSort = this.getBonusSort(academie);
		const bonusChance = this.getActiveTempEffect(academie, "chance");
		let gain = Math.floor(Math.random() * (sort.gain[1] - sort.gain[0] + 1)) + sort.gain[0];
		gain = Math.floor(gain * (1 + bonusSort));

		// 8% de chance d'échec critique (réduit par le philtre de chance)
		const failRate = Math.max(0.01, 0.08 - bonusChance * 0.4);
		const echec = Math.random() < failRate;
		if (echec) {
			academie.lastLancer = Date.now();
			await save();
			return message.reply(fonts.bold(`
💥 SORT RATÉ !
━━━━━━━━━━━━━━━━

${sort.nom} a échoué et s'est dissipé dans le vide.
🔵 Mana perdu: ${sort.mana}
😔 Aucun gain cette fois...
			`.trim()));
		}

		user.money = (user.money || 0) + gain;
		academie.totalGagne += gain;
		academie.xp += 10;
		academie.lastLancer = Date.now();
		const cristalChance = 0.15 + bonusChance;
		const gotCristal = Math.random() < cristalChance;
		if (gotCristal) academie.cristaux += 1;
		academie.transactions.push({ type: "lancer", montant: gain, desc: `Sort lancé: ${sort.nom}`, date: Date.now() });

		const nouveaux = this.checkAchievements(academie);
		await save();

		return message.reply(fonts.bold(`
⚡ SORT LANCÉ AVEC SUCCÈS !
━━━━━━━━━━━━━━━━

📖 Sort: ${sort.nom} (${sort.ecole})
🔵 Mana utilisé: ${sort.mana} (${academie.mana}/${manaMax} restant)
💰 Gain: $${gain.toLocaleString()}
${gotCristal ? "💎 Cristal Arcanique trouvé : +1 !\n" : ""}${bonusSort > 0 ? `✨ Bonus appliqué: +${Math.round(bonusSort * 100)}%` : ""}
${nouveaux.length > 0 ? `\n🏆 Exploits débloqués: ${nouveaux.join(", ")}` : ""}
		`.trim()));
	},

	mediter: async function (message, academie, fonts, save) {
		const cdRestant = academie.lastMeditation ? (60 * 60 * 1000) - (Date.now() - academie.lastMeditation) : 0;
		if (cdRestant > 0) {
			const m = Math.ceil(cdRestant / 60000);
			return message.reply(fonts.bold(`🧘 Vous méditez déjà en esprit... Revenez dans ${m} min.`));
		}
		const manaMax = 100 + this.getBonusMana(academie);
		if (academie.mana >= manaMax) {
			return message.reply(fonts.bold(`🔵 Votre mana est déjà au maximum (${academie.mana}/${manaMax}).`));
		}
		const recupere = Math.floor(manaMax * 0.6);
		academie.mana = Math.min(manaMax, academie.mana + recupere);
		academie.lastMeditation = Date.now();
		await save();
		return message.reply(fonts.bold(`
🧘 MÉDITATION TERMINÉE
━━━━━━━━━━━━━━━━

🔵 Mana régénéré: +${recupere}
🔵 Mana actuel: ${academie.mana}/${manaMax}

💡 Revenez méditer dans 1h.
		`.trim()));
	},
                              	familiers: async function (message, args, user, academie, fonts, save) {
		const sub = (args[1] || "liste").toLowerCase();
		const grimoire = this.grimoire;

		if (sub === "liste" || sub === "list") {
			let text = `${fonts.bold("🐾 FAMILIERS DISPONIBLES")}\n━━━━━━━━━━━━━━━━\n\n`;
			for (const [id, f] of Object.entries(grimoire.familiers)) {
				const possede = academie.familiers.includes(id);
				text += `${f.emoji} ${fonts.bold(f.nom)} [${id}]\n`;
				text += `   💰 Coût: $${f.cout.toLocaleString()} · ✨ Bonus sorts: +${Math.round(f.bonus * 100)}%\n`;
				text += `   ${possede ? "✅ ADOPTÉ" : "🔒 Non adopté"}\n\n`;
			}
			text += `Adopter: academie familier acheter <ID>`;
			return message.reply(text);
		}

		if (sub === "acheter" || sub === "buy") {
			const fId = (args[2] || "").toUpperCase();
			const familier = grimoire.familiers[fId];
			if (!familier) return message.reply(fonts.bold("❌ Familier inconnu. Tapez 'academie familier liste'."));
			if (academie.familiers.includes(fId)) return message.reply(fonts.bold("❌ Vous avez déjà ce familier."));
			const walletBalance = user.money || 0;
			if (walletBalance < familier.cout) {
				return message.reply(fonts.bold(`❌ Fonds insuffisants. Coût: $${familier.cout.toLocaleString()}, Bourse: $${walletBalance.toLocaleString()}.`));
			}
			user.money -= familier.cout;
			academie.familiers.push(fId);
			academie.transactions.push({ type: "familier", montant: -familier.cout, desc: `Familier adopté: ${familier.nom}`, date: Date.now() });
			const nouveaux = this.checkAchievements(academie);
			await save();
			return message.reply(fonts.bold(`
${familier.emoji} FAMILIER ADOPTÉ !
━━━━━━━━━━━━━━━━

Familier: ${familier.nom}
Coût: $${familier.cout.toLocaleString()}
Bonus permanent: +${Math.round(familier.bonus * 100)}% sur tous vos sorts
${nouveaux.length > 0 ? `\n🏆 Exploits: ${nouveaux.join(", ")}` : ""}
			`.trim()));
		}

		return message.reply(fonts.bold("❓ Usage: academie familier [liste|acheter <ID>]"));
	},

	artefacts: async function (message, args, user, academie, fonts, save) {
		const sub = (args[1] || "liste").toLowerCase();
		const grimoire = this.grimoire;

		if (sub === "liste" || sub === "list") {
			let text = `${fonts.bold("💍 ARTEFACTS MAGIQUES")}\n━━━━━━━━━━━━━━━━\n\n`;
			for (const [id, a] of Object.entries(grimoire.artefacts)) {
				const possede = academie.artefacts.includes(id);
				const effetTxt = a.bonus === "mana" ? `+${a.val} Mana Max` : `+${Math.round(a.val * 100)}% Sorts`;
				text += `🔮 ${fonts.bold(a.nom)} [${id}]\n`;
				text += `   💰 Coût: $${a.cout.toLocaleString()} · ✨ Effet: ${effetTxt}\n`;
				text += `   ${possede ? "✅ POSSÉDÉ" : "🔒 Non acquis"}\n\n`;
			}
			text += `Acquérir: academie artefact acheter <ID>`;
			return message.reply(text);
		}

		if (sub === "acheter" || sub === "buy") {
			const aId = (args[2] || "").toUpperCase();
			const artefact = grimoire.artefacts[aId];
			if (!artefact) return message.reply(fonts.bold("❌ Artefact inconnu. Tapez 'academie artefact liste'."));
			if (academie.artefacts.includes(aId)) return message.reply(fonts.bold("❌ Vous possédez déjà cet artefact."));
			const walletBalance = user.money || 0;
			if (walletBalance < artefact.cout) {
				return message.reply(fonts.bold(`❌ Fonds insuffisants. Coût: $${artefact.cout.toLocaleString()}, Bourse: $${walletBalance.toLocaleString()}.`));
			}
			user.money -= artefact.cout;
			academie.artefacts.push(aId);
			academie.manaMax = 100 + this.getBonusMana(academie);
			academie.transactions.push({ type: "artefact", montant: -artefact.cout, desc: `Artefact acquis: ${artefact.nom}`, date: Date.now() });
			const nouveaux = this.checkAchievements(academie);
			await save();
			return message.reply(fonts.bold(`
🔮 ARTEFACT ACQUIS !
━━━━━━━━━━━━━━━━

Artefact: ${artefact.nom}
Coût: $${artefact.cout.toLocaleString()}
Effet permanent: ${artefact.bonus === "mana" ? `+${artefact.val} Mana Max` : `+${Math.round(artefact.val * 100)}% sur tous vos sorts`}
${nouveaux.length > 0 ? `\n🏆 Exploits: ${nouveaux.join(", ")}` : ""}
			`.trim()));
		}

		return message.reply(fonts.bold("❓ Usage: academie artefact [liste|acheter <ID>]"));
	},

	potions: async function (message, args, user, academie, fonts, save) {
		const sub = (args[1] || "liste").toLowerCase();
		const grimoire = this.grimoire;

		if (sub === "liste" || sub === "list") {
			let text = `${fonts.bold("🧪 POTIONS & ÉLIXIRS")}\n━━━━━━━━━━━━━━━━\n\n`;
			for (const [id, p] of Object.entries(grimoire.potions)) {
				const qte = academie.inventairePotions[id] || 0;
				const effetTxt = p.effet === "mana" ? `+${p.val} Mana` : `+${Math.round(p.val * 100)}% ${p.effet === "chance" ? "Chance (1h)" : "Sorts (1h)"}`;
				text += `🧪 ${fonts.bold(p.nom)} [${id}]\n`;
				text += `   💰 Coût: $${p.cout.toLocaleString()} · ✨ Effet: ${effetTxt}\n`;
				text += `   📦 En inventaire: ${qte}\n\n`;
			}
			text += `Acheter: academie potion acheter <ID> <nb>\nBoire: academie boire <ID>`;
			return message.reply(text);
		}

		if (sub === "acheter" || sub === "buy") {
			const pId = (args[2] || "").toUpperCase();
			const nb = parseInt(args[3], 10) || 1;
			if (nb <= 0 || nb > 100) {
				return message.reply(fonts.bold("❌ Quantité invalide (1 à 100)."));
			}
			const potion = grimoire.potions[pId];
			if (!potion) return message.reply(fonts.bold("❌ Potion inconnue. Tapez 'academie potion liste'."));
			const coutTotal = potion.cout * nb;
			const walletBalance = user.money || 0;
			if (walletBalance < coutTotal) {
				return message.reply(fonts.bold(`❌ Fonds insuffisants. Coût: $${coutTotal.toLocaleString()}, Bourse: $${walletBalance.toLocaleString()}.`));
			}
			user.money -= coutTotal;
			academie.inventairePotions[pId] = (academie.inventairePotions[pId] || 0) + nb;
			academie.transactions.push({ type: "potion", montant: -coutTotal, desc: `Achat ${nb}x ${potion.nom}`, date: Date.now() });
			await save();
			return message.reply(fonts.bold(`
🧪 POTION(S) ACHETÉE(S) !
━━━━━━━━━━━━━━━━

Potion: ${potion.nom}
Quantité: ${nb}
Coût total: $${coutTotal.toLocaleString()}
📦 En inventaire: ${academie.inventairePotions[pId]}
			`.trim()));
		}

		return message.reply(fonts.bold("❓ Usage: academie potion [liste|acheter <ID> <nb>]"));
	},

	boirePotion: async function (message, args, academie, fonts, save) {
		const pId = (args[1] || "").toUpperCase();
		const potion = this.grimoire.potions[pId];
		if (!potion) return message.reply(fonts.bold("❌ Potion inconnue."));
		if (!academie.inventairePotions[pId] || academie.inventairePotions[pId] <= 0) {
			return message.reply(fonts.bold("❌ Vous n'avez pas cette potion en inventaire."));
		}
		academie.inventairePotions[pId]--;
		if (academie.inventairePotions[pId] <= 0) delete academie.inventairePotions[pId];

		let effetTxt = "";
		if (potion.effet === "mana") {
			const manaMax = 100 + this.getBonusMana(academie);
			academie.mana = Math.min(manaMax, academie.mana + potion.val);
			effetTxt = `🔵 Mana restauré: +${potion.val} (${academie.mana}/${manaMax})`;
		} else {
			academie.effetTemporaire = { type: potion.effet, val: potion.val, expire: Date.now() + 60 * 60 * 1000 };
			effetTxt = `✨ Effet actif 1h: +${Math.round(potion.val * 100)}% ${potion.effet === "chance" ? "Chance" : "Puissance des Sorts"}`;
		}

		academie.transactions.push({ type: "consommation", montant: 0, desc: `Potion bue: ${potion.nom}`, date: Date.now() });
		await save();
		return message.reply(fonts.bold(`
🍷 POTION CONSOMMÉE !
━━━━━━━━━━━━━━━━

${potion.nom}
${effetTxt}
		`.trim()));
	},

	duel: async function (message, args, user, academie, usersData, senderID, event, fonts, save) {
		const numericArgs = args.slice(1).filter(a => /^\d+$/.test(a));
		const mise = numericArgs.length ? parseInt(numericArgs[numericArgs.length - 1], 10) : 0;
		const mentions = event.mentions || {};
		const targetID = Object.keys(mentions)[0] ? String(Object.keys(mentions)[0]) : null;
		const threadID = String(event.threadID);

		if (!targetID || !mise || mise <= 0) {
			return message.reply(fonts.bold(
`⚔️ DUEL DE MAGES
━━━━━━━━━━━━━━━━

Usage: academie duel @mage <mise>

Défiez un autre mage en combat tour par tour !
  [1] Attaque basique
  [2/3/4] Sorts appris (les 3 premiers)
  [r] Récupérer du mana
  [d] Position défensive
  [annuler] Abandonner le duel

Le vainqueur remporte la mise !`
			));
		}
		if (targetID === String(senderID)) {
			return message.reply(fonts.bold("❌ Vous ne pouvez pas vous défier vous-même."));
		}

		const walletBalance = user.money || 0;
		if (walletBalance < mise) {
			return message.reply(fonts.bold(`❌ Mise trop élevée. Bourse: $${walletBalance.toLocaleString()}.`));
		}

		const cdRestant = academie.lastDuel ? (10 * 60 * 1000) - (Date.now() - academie.lastDuel) : 0;
		if (cdRestant > 0) {
			const m = Math.ceil(cdRestant / 60000);
			return message.reply(fonts.bold(`⏰ Vous devez attendre ${m} min avant un nouveau duel.`));
		}

		if (duelState[threadID]) {
			if (Date.now() - duelState[threadID].updatedAt > 10 * 60 * 1000) {
				delete duelState[threadID];
			} else {
				return message.reply(fonts.bold("❌ Un duel est déjà en cours dans ce groupe. Attendez qu'il se termine (ou tapez 'annuler')."));
			}
		}

		let target = ensureAcademieData(await usersData.get(targetID));
		const targetAcademie = target.data.academie;

		if ((target.money || 0) < mise) {
			return message.reply(fonts.bold(`❌ Votre adversaire n'a pas assez d'or pour cette mise ($${mise.toLocaleString()}).`));
		}

		const grimoire = this.grimoire;
		const getSorts = (sortsAppris) => (sortsAppris || []).slice(0, 3).map(id => grimoire.sorts[id]).filter(Boolean);

		const p1Sorts = getSorts(academie.sortsAppris);
		const p2Sorts = getSorts(targetAcademie.sortsAppris);
		const p1ManaMax = 100 + this.getBonusMana(academie);
		const p2ManaMax = 100 + this.getBonusMana(targetAcademie);

		const challengerInfo = await usersData.get(senderID);
		const targetInfo = await usersData.get(targetID);
		const p1Name = challengerInfo?.name || `Mage ${String(senderID).slice(-4)}`;
		const p2Name = targetInfo?.name || `Mage ${targetID.slice(-4)}`;

		const p1Grade = this.getGrade(academie).emoji;
		const p2Grade = this.getGrade(targetAcademie).emoji;

		duelState[threadID] = {
			step: "waiting_accept",
			updatedAt: Date.now(),
			p1ID: String(senderID),
			p2ID: targetID,
			mise,
			p1Grade,
			p2Grade,
			p1Sorts,
			p2Sorts,
			p1: { hp: 100, mana: p1ManaMax, manaMax: p1ManaMax, defending: false },
			p2: { hp: 100, mana: p2ManaMax, manaMax: p2ManaMax, defending: false },
			turn: "p1"
		};

		academie.lastDuel = Date.now();
		await save();

		const sorts1Txt = p1Sorts.map((s, i) => `  [${i + 2}] ${s.nom}`).join("\n") || "  Aucun sort appris";
		const sorts2Txt = p2Sorts.map((s, i) => `  [${i + 2}] ${s.nom}`).join("\n") || "  Aucun sort appris";

		return message.reply({
			body: fonts.bold(
`⚔️ DÉFI ARCANIQUE !
━━━━━━━━━━━━━━━━
${p1Grade} ${p1Name} défie @${p2Name} en duel !
💰 Mise: $${mise.toLocaleString()}

Sorts de ${p1Name}:
${sorts1Txt}

Sorts de ${p2Name}:
${sorts2Txt}

@${p2Name} tapez "accepter" ou "refuser" !
(Tapez "annuler" pour abandonner)`
			),
			mentions: [{ tag: `@${p2Name}`, id: targetID }]
		});
	},
        	dailyReward: async function (message, user, academie, fonts, save) {
		const now = Date.now();
		const cdRestant = academie.lastDaily ? (24 * 60 * 60 * 1000) - (now - academie.lastDaily) : 0;
		if (cdRestant > 0) {
			const h = Math.floor(cdRestant / 3600000);
			const m = Math.floor((cdRestant % 3600000) / 60000);
			return message.reply(fonts.bold(`⏰ Récompense déjà réclamée ! Revenez dans ${h}h ${m}m.`));
		}

		if (academie.lastDaily && (now - academie.lastDaily) < 48 * 60 * 60 * 1000) {
			academie.streak = (academie.streak || 0) + 1;
		} else {
			academie.streak = 1;
		}

		const grade = this.getGrade(academie);
		const idx = this.grimoire.grades.findIndex(g => g.id === grade.id);
		const base = 400;
		const streakBonus = Math.min(academie.streak * 80, 1500);
		const gradeBonus = Math.max(0, idx) * 400;
		const total = base + streakBonus + gradeBonus;

		user.money = (user.money || 0) + total;
		academie.lastDaily = now;
		academie.totalGagne += total;
		academie.cristaux += 1;
		academie.transactions.push({
			type: "daily",
			montant: total,
			desc: `Don quotidien de l'Académie (série ${academie.streak})`,
			date: now
		});

		const nouveaux = this.checkAchievements(academie);
		await save();

		return message.reply(fonts.bold(`
🎁 DON QUOTIDIEN DE L'ACADÉMIE !
━━━━━━━━━━━━━━━━

💵 Base: $${base.toLocaleString()}
🔥 Bonus série: +$${streakBonus.toLocaleString()} (${academie.streak} jours)
${grade.emoji} Bonus de grade: +$${gradeBonus.toLocaleString()}
💰 TOTAL: $${total.toLocaleString()} (ajouté à votre bourse)
💎 Cristaux Arcaniques: +1 (${academie.cristaux})
${nouveaux.length > 0 ? `\n🏆 Exploits: ${nouveaux.join(", ")}` : ""}
		`.trim()));
	},

	checkAchievements: function (academie) {
		const ACHIEV = {
			PREMIER_SORT:     () => academie.sortsAppris.length >= 1,
			CINQ_SORTS:       () => academie.sortsAppris.length >= 5,
			GRIMOIRE_COMPLET: () => academie.sortsAppris.length >= 9,
			PREMIER_FAMILIER: () => academie.familiers.length >= 1,
			MENAGERIE:        () => academie.familiers.length >= 3,
			COLLECTIONNEUR:   () => academie.artefacts.length >= 3,
			DUELLISTE:        () => academie.totalDuels >= 5,
			CHAMPION:         () => academie.duelsGagnes >= 10,
			RICHE_MAGE:       () => academie.totalGagne >= 100000,
			LEGENDE_VIVANTE:  () => academie.totalGagne >= 15000000
		};
		const nouveaux = [];
		for (const [id, cond] of Object.entries(ACHIEV)) {
			if (!academie.achievements.includes(id) && cond()) {
				academie.achievements.push(id);
				nouveaux.push(id.replace(/_/g, " "));
			}
		}
		return nouveaux;
	},

	achievements: function (message, academie, fonts) {
		const LISTE = {
			PREMIER_SORT:     "📖 Apprendre votre premier sort",
			CINQ_SORTS:       "📚 Apprendre 5 sorts",
			GRIMOIRE_COMPLET: "🎓 Apprendre tous les sorts",
			PREMIER_FAMILIER: "🐾 Adopter votre premier familier",
			MENAGERIE:        "🐺 Posséder 3 familiers",
			COLLECTIONNEUR:   "💍 Posséder 3 artefacts",
			DUELLISTE:        "⚔️ Livrer 5 duels",
			CHAMPION:         "🏅 Gagner 10 duels",
			RICHE_MAGE:       "💰 Gagner $100,000 au total",
			LEGENDE_VIVANTE:  "👑 Gagner $15,000,000 au total"
		};
		let text = `${fonts.bold("🏆 EXPLOITS MAGIQUES")}\n━━━━━━━━━━━━━━━━\n\n`;
		text += `${fonts.bold("Progression:")} ${academie.achievements.length}/${Object.keys(LISTE).length}\n\n`;
		for (const [id, desc] of Object.entries(LISTE)) {
			const obtenu = academie.achievements.includes(id);
			text += `${obtenu ? "✅" : "🔒"} ${desc}\n`;
		}
		return message.reply(fonts.bold(text.trim()));
	},

	leaderboard: async function (message, usersData, fonts, api) {
		try {
			const tous = await usersData.getAll();
			const entries = Array.isArray(tous)
				? tous.map(u => [u.userID || u.id, u])
				: Object.entries(tous || {});

			const mages = [];
			for (const [uid, u] of entries) {
				const a = u?.data?.academie;
				if (a && (a.totalGagne || 0) > 0) {
					const grade = this.getGrade(a);
					mages.push({
						uid: String(uid),
						nom: u.name || `Mage ${String(uid).slice(-4)}`,
						totalGagne: a.totalGagne || 0,
						grade: grade.nom,
						gradeEmoji: grade.emoji,
						duelsGagnes: a.duelsGagnes || 0
					});
				}
			}
			mages.sort((a, b) => b.totalGagne - a.totalGagne);
			const top10 = mages.slice(0, 10);

			let text = `${fonts.bold("🏆 CLASSEMENT DE L'ACADÉMIE")}\n━━━━━━━━━━━━━━━━\n${fonts.bold("TOP 10 DES MAGES")}\n\n`;
			if (top10.length === 0) {
				text += "Aucun mage classé pour le moment.\n";
			} else {
				top10.forEach((m, i) => {
					const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;
					text += `${medal} ${fonts.bold(m.nom)}\n`;
					text += `   ${m.gradeEmoji} ${m.grade} | ⚔️ ${m.duelsGagnes} victoires\n`;
					text += `   💰 Or Total: $${m.totalGagne.toLocaleString()}\n\n`;
				});
			}
			return message.reply(text.trim());
		} catch (e) {
			console.error("Academie leaderboard error:", e);
			return message.reply(fonts.bold("❌ Erreur lors du chargement du classement."));
		}
	},

	showHistory: function (message, academie, fonts) {
		const txs = (academie.transactions || []).slice(-15).reverse();
		if (txs.length === 0) return message.reply(fonts.bold("📋 Aucune action enregistrée."));
		const EMOJI = {
			apprentissage: "📚",
			lancer: "⚡",
			familier: "🐾",
			artefact: "🔮",
			potion: "🧪",
			consommation: "🍷",
			duel: "⚔️",
			daily: "🎁"
		};
		let text = `${fonts.bold("📋 HISTOIRE MAGIQUE (15 dernières)")}\n━━━━━━━━━━━━━━━━\n\n`;
		txs.forEach(tx => {
			const e = EMOJI[tx.type] || "📌";
			const sign = tx.montant > 0 ? "+" : tx.montant < 0 ? "-" : "";
			const date = new Date(tx.date).toLocaleDateString("fr-FR");
			text += `${e} ${tx.desc}\n   ${tx.montant !== 0 ? `${sign}$${Math.abs(tx.montant).toLocaleString()}` : ""} (${date})\n\n`;
		});
		return message.reply(fonts.bold(text.trim()));
	}
};
  
