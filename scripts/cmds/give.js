const ECONOMY_SUFFIX_MAP = {
	k: 1e3,   m: 1e6,   b: 1e9,   t: 1e12,
	qa: 1e15, qi: 1e18, sx: 1e21, sp: 1e24,
	oc: 1e27, no: 1e30, dc: 1e33, ud: 1e36,
	dd: 1e39, td: 1e42, qad: 1e45, qid: 1e48,
	sxd: 1e51, spd: 1e54, ocd: 1e57, nod: 1e60,
	vg: 1e63, uv: 1e66, dv: 1e69, tv: 1e72,
	qav: 1e75, qiv: 1e78, sxv: 1e81, spv: 1e84,
	ocv: 1e87, nov: 1e90, tg: 1e93
};

const ECONOMY_UNITS = [
	{ value: 1e93, symbol: "Tg" },
	{ value: 1e90, symbol: "Nov" },
	{ value: 1e87, symbol: "Ocv" },
	{ value: 1e84, symbol: "Spv" },
	{ value: 1e81, symbol: "Sxv" },
	{ value: 1e78, symbol: "Qiv" },
	{ value: 1e75, symbol: "Qav" },
	{ value: 1e72, symbol: "Tv" },
	{ value: 1e69, symbol: "Dv" },
	{ value: 1e66, symbol: "Uv" },
	{ value: 1e63, symbol: "Vg" },
	{ value: 1e60, symbol: "Nod" },
	{ value: 1e57, symbol: "Ocd" },
	{ value: 1e54, symbol: "Spd" },
	{ value: 1e51, symbol: "Sxd" },
	{ value: 1e48, symbol: "Qid" },
	{ value: 1e45, symbol: "Qad" },
	{ value: 1e42, symbol: "Td" },
	{ value: 1e39, symbol: "Dd" },
	{ value: 1e36, symbol: "Ud" },
	{ value: 1e33, symbol: "Dc" },
	{ value: 1e30, symbol: "No" },
	{ value: 1e27, symbol: "Oc" },
	{ value: 1e24, symbol: "Sp" },
	{ value: 1e21, symbol: "Sx" },
	{ value: 1e18, symbol: "Qi" },
	{ value: 1e15, symbol: "Qa" },
	{ value: 1e12, symbol: "T" },
	{ value: 1e9,  symbol: "B" },
	{ value: 1e6,  symbol: "M" },
	{ value: 1e3,  symbol: "K" }
];

function parseGiveAmount(raw) {
	if (typeof global.parseAmount === "function") {
		const parsedGlobal = global.parseAmount(raw);
		if (Number.isFinite(parsedGlobal)) return parsedGlobal;
	}
	if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
	const cleaned = String(raw || "").trim().replace(/\s+/g, "").replace(",", ".");
	const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,3})$/);
	if (!match) return NaN;
	const value = Number(match[1]);
	const suffix = match[2].toLowerCase();
	if (!Number.isFinite(value)) return NaN;
	if (!suffix) return value;
	const mult = ECONOMY_SUFFIX_MAP[suffix];
	return mult ? value * mult : NaN;
}

function formatGiveMoney(amount) {
	if (typeof global.formatMoney === "function") {
		return global.formatMoney(amount);
	}
	const n = Number(amount);
	if (!Number.isFinite(n)) return "0";
	const sign = n < 0 ? "-" : "";
	const abs = Math.abs(n);
	for (const unit of ECONOMY_UNITS) {
		if (abs >= unit.value) {
			const short = (abs / unit.value).toFixed(2).replace(/\.?0+$/, "");
			return `${sign}${short}${unit.symbol}`;
		}
	}
	return `${sign}${Math.round(abs).toLocaleString("fr-FR")}`;
}

module.exports = {
	config: {
		name: "give",
		aliases: ["pay", "transfer"],
		version: "1.1",
		author: "PEDRI",
		countDown: 5,
		role: 0,
		acceptShortMoney: true,
		description: {
			en: "Transfer money from your balance to another user",
			fr: "Transférer de l'argent de votre solde vers un autre utilisateur"
		},
		category: "economy",
		guide: {
			en: "   {pn} <amount> [@tag | userID | reply]\n   Example:\n   {pn} 500 @user\n   {pn} 10qa (reply to a message)",
			fr: "   {pn} <montant> [@mention | ID | répondre à un message]\n   Exemple :\n   {pn} 500 @utilisateur\n   {pn} 10qa (en répondant au message de la personne)"
		}
	},

	langs: {
		en: {
			noTarget: "⚠️ Please mention someone, provide a user ID, or reply to a message to transfer money.",
			cannotSelf: "⚠️ You cannot transfer money to yourself.",
			invalidAmount: "⚠️ Please enter a valid positive number for the amount.",
			notEnoughMoney: "⚠️ Insufficient balance! You only have %1$.",
			transferSuccess: "✅ Transferred %1$ to %2%!\n💰 Your new balance: %3$."
		},
		fr: {
			noTarget: "⚠️ Mentionnez quelqu'un, indiquez un ID ou répondez au message de la personne à qui envoyer de l'argent.",
			cannotSelf: "⚠️ Vous ne pouvez pas vous transférer de l'argent à vous-même.",
			invalidAmount: "⚠️ Veuillez entrer un montant valide supérieur à 0.",
			notEnoughMoney: "⚠️ Solde insuffisant ! Vous n'avez que %1$.",
			transferSuccess: "✅ Transfert de %1$ effectué vers %2% !\n💰 Votre nouveau solde : %3$."
		}
	},

	onStart: async function ({ message, event, args, rawArgs, usersData, getLang }) {
		const { senderID, messageReply, mentions } = event;
		const sourceArgs = Array.isArray(rawArgs) && rawArgs.length ? rawArgs : args;

		// Déterminer le destinataire : réponse > mention > ID dans les arguments
		let targetID = null;

		if (messageReply) {
			targetID = String(messageReply.senderID);
		} else if (mentions && Object.keys(mentions).length > 0) {
			targetID = String(Object.keys(mentions)[0]);
		} else if (sourceArgs[1] && /^\d+$/.test(String(sourceArgs[1]))) {
			targetID = String(sourceArgs[1]);
		} else if (sourceArgs[0] && /^\d+$/.test(String(sourceArgs[0])) && sourceArgs[1] !== undefined) {
			targetID = String(sourceArgs[0]);
		}

		if (!targetID) {
			return message.reply(getLang("noTarget"));
		}

		if (String(targetID) === String(senderID)) {
			return message.reply(getLang("cannotSelf"));
		}

		// Extraire le montant (souvent sourceArgs[0], ou sourceArgs[1] si l'ID était en sourceArgs[0])
		let rawAmount = sourceArgs[0];
		if (String(rawAmount) === String(targetID)) {
			rawAmount = sourceArgs[1];
		}

		const parsedAmount = parseGiveAmount(rawAmount);
		const amount = Math.floor(parsedAmount);
		if (rawAmount === undefined || rawAmount === null || !Number.isFinite(parsedAmount) || amount <= 0) {
			return message.reply(getLang("invalidAmount"));
		}

		// Récupérer les données des deux utilisateurs
		const senderData = await usersData.get(senderID);
		const targetData = await usersData.get(targetID);

		if (!senderData || !targetData) {
			return message.reply(getLang("noTarget"));
		}

		const senderMoney = Number(senderData.money || 0);
		if (senderMoney < amount) {
			return message.reply(getLang("notEnoughMoney", formatGiveMoney(senderMoney)));
		}

		// Effectuer le transfert sans écraser les autres propriétés du profil
		const newSenderMoney = senderMoney - amount;
		const newTargetMoney = Number(targetData.money || 0) + amount;

		await usersData.set(senderID, { ...senderData, money: newSenderMoney });
		await usersData.set(targetID, { ...targetData, money: newTargetMoney });

		const targetName = targetData.name || targetID;

		return message.reply(
			getLang(
				"transferSuccess",
				formatGiveMoney(amount),
				targetName,
				formatGiveMoney(newSenderMoney)
			)
		);
	}
};
