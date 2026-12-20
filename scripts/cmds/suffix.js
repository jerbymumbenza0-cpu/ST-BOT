const ECONOMY_UNITS = [
  { value: 1e93, suffix: "Tg" },
  { value: 1e90, suffix: "Nov" },
  { value: 1e87, suffix: "Ocv" },
  { value: 1e84, suffix: "Spv" },
  { value: 1e81, suffix: "Sxv" },
  { value: 1e78, suffix: "Qiv" },
  { value: 1e75, suffix: "Qav" },
  { value: 1e72, suffix: "Tv" },
  { value: 1e69, suffix: "Dv" },
  { value: 1e66, suffix: "Uv" },
  { value: 1e63, suffix: "Vg" },
  { value: 1e60, suffix: "Nod" },
  { value: 1e57, suffix: "Ocd" },
  { value: 1e54, suffix: "Spd" },
  { value: 1e51, suffix: "Sxd" },
  { value: 1e48, suffix: "Qid" },
  { value: 1e45, suffix: "Qad" },
  { value: 1e42, suffix: "Td" },
  { value: 1e39, suffix: "Dd" },
  { value: 1e36, suffix: "Ud" },
  { value: 1e33, suffix: "Dc" },
  { value: 1e30, suffix: "No" },
  { value: 1e27, suffix: "Oc" },
  { value: 1e24, suffix: "Sp" },
  { value: 1e21, suffix: "Sx" },
  { value: 1e18, suffix: "Qi" },
  { value: 1e15, suffix: "Qa" },
  { value: 1e12, suffix: "T" },
  { value: 1e9,  suffix: "B" },
  { value: 1e6,  suffix: "M" },
  { value: 1e3,  suffix: "K" }
];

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
    version: "1.1.0",
    author: "pedro",
    countDown: 2,
    role: 2,
    shortDescription: {
      en: "List economic symbols",
      fr: "Affiche les symboles économiques"
    },
    longDescription: {
      en: "Admin-only command to display all economic symbols up to Tg (10^93).",
      fr: "Commande admin pour afficher tous les symboles économiques jusqu'à Tg (10^93)."
    },
    category: "admin",
    guide: {
      fr: "{pn} — Affiche la liste des symboles"
    }
  },

  onStart: async function ({ message, event }) {
    if (!isBotAdmin(event?.senderID)) {
      return message.reply("⛔ Accès refusé : réservé aux administrateurs du bot (rôle 2).");
    }

    const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
      ? global.ECONOMY_UNITS.map((u) => ({
          value: u.value,
          suffix: u.suffix || u.symbol
        }))
      : ECONOMY_UNITS;

    const lines = units.map((u, i) => `${i + 1}. **${u.suffix}** — ${formatSci(u.value)}`);

    return message.reply(
      `『 🔣 SYMBOLES ÉCONOMIE 』\n` +
      `▸ Échelle : K (10³) → Tg (10⁹³)\n\n` +
      lines.join("\n")
    );
  }
};
