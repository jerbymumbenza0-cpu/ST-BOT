const ECONOMY_SUFFIX_LIST = [
	"K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No",               // 1 - 10
	"Dc", "UDc", "DDc", "TDc", "QaDc", "QiDc", "SxDc", "SpDc", "OcDc", "NoDc", // 11 - 20
	"Vg", "UVg", "DVg", "TVg", "QaVg", "QiVg", "SxVg", "SpVg", "OcVg", "NoVg", // 21 - 30
	"Tg", "UTg", "DTg", "TTg", "QaTg", "QiTg", "SxTg", "SpTg", "OcTg", "NoTg"  // 31 - 40
];

const ECONOMY_SUFFIX_ALIASES = {
	sa: "sx"
};

const ECONOMY_SUFFIX_MAP = (() => {
	const map = {};
	ECONOMY_SUFFIX_LIST.forEach((symbol, idx) => {
		map[symbol.toLowerCase()] = Math.pow(10, (idx + 1) * 3);
	});
	for (const [alias, target] of Object.entries(ECONOMY_SUFFIX_ALIASES)) {
		if (map[target]) map[alias] = map[target];
	}
	return map;
})();

const ECONOMY_UNITS = ECONOMY_SUFFIX_LIST
	.map((symbol, idx) => ({
		value: Math.pow(10, (idx + 1) * 3),
		symbol
	}))
	.reverse();

function parseGiveAmount(raw) {
	if (typeof global.parseAmount === "function") {
		const parsedGlobal = global.parseAmount(raw);
		if (Number.isFinite(parsedGlobal)) return parsedGlobal;
	}
	if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
	const cleaned = String(raw || "").trim().replace(/\s+/g, "").replace(",", ".");
	const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,6})$/);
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
		version: "1.2",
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
