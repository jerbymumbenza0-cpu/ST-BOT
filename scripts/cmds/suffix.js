const ECONOMY_SUFFIX_LIST = [
  "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No",               // 1 - 10
  "Dc", "UDc", "DDc", "TDc", "QaDc", "QiDc", "SxDc", "SpDc", "OcDc", "NoDc", // 11 - 20
  "Vg", "UVg", "DVg", "TVg", "QaVg", "QiVg", "SxVg", "SpVg", "OcVg", "NoVg", // 21 - 30
  "Tg", "UTg", "DTg", "TTg", "QaTg", "QiTg", "SxTg", "SpTg", "OcTg", "NoTg"  // 31 - 40
];

const ECONOMY_UNITS = ECONOMY_SUFFIX_LIST
  .map((suffix, idx) => ({
    value: Math.pow(10, (idx + 1) * 3),
    suffix
  }))
  .reverse(); // Ordre décroissant : NoTg (10^120) -> K (10^3)

function isBotAdmin(senderID) {
  const uid = String(senderID || "").trim();
  if (!uid) return false;
  const lists = [
    global.GoatBot?.config?.adminBot,
    global.config?.adminBot,
    global.AryanChauhan?.config?.adminBot
  ];
  return lists.some((list) => Array.isArray(list) && list.map(String).includes(uid));
}

function formatSci(value) {
  const exp = Math.round(Math.log10(value));
  return `10^${exp}`;
}

module.exports = {
  config: {
    name: "suffix",
    aliases: [],
    version: "1.2.0",
    author: "pedro",
    countDown: 2,
    role: 2,
    shortDescription: {
      en: "List economic symbols",
      fr: "Affiche les symboles économiques"
    },
    longDescription: {
      en: "Admin-only command to display all economic symbols up to NoTg (10^120).",
      fr: "Commande admin pour afficher tous les symboles économiques jusqu'à NoTg (10^120)."
    },
    category: "admin",
    guide: {
      fr: "{pn} [asc|desc] — Affiche la liste des symboles (défaut : croissant)"
    }
  },

  onStart: async function ({ message, event, args = [] }) {
    if (!isBotAdmin(event?.senderID)) {
      return message.reply("⛔ Accès refusé : réservé aux administrateurs du bot (rôle 2).");
    }

    const baseUnits = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
      ? global.ECONOMY_UNITS.map((u) => ({
          value: u.value,
          suffix: u.suffix || u.symbol
        }))
      : ECONOMY_UNITS;

    const mode = String(args[0] || "asc").toLowerCase();
    const sorted = mode === "desc"
      ? [...baseUnits].sort((a, b) => b.value - a.value)
      : [...baseUnits].sort((a, b) => a.value - b.value);

    const lines = sorted.map((u, i) => `${i + 1}. **${u.suffix}** — ${formatSci(u.value)}`);

    return message.reply(
      `『 🔣 SYMBOLES ÉCONOMIE 』\n` +
      `▸ Échelle : K (10³) → NoTg (10¹²⁰) (${mode === "desc" ? "décroissant" : "croissant"})\n\n` +
      lines.join("\n")
    );
  }
};
