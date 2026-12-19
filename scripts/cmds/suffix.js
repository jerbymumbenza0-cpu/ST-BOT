const ECONOMY_UNITS = [
  { value: 1e93, suffix: "Tg",  alias: "tg",  name: "Trigintillion" },
  { value: 1e90, suffix: "Nov", alias: "nov", name: "Novemvigintillion" },
  { value: 1e87, suffix: "Ocv", alias: "ocv", name: "Octovigintillion" },
  { value: 1e84, suffix: "Spv", alias: "spv", name: "Septemvigintillion" },
  { value: 1e81, suffix: "Sxv", alias: "sxv", name: "Sexvigintillion" },
  { value: 1e78, suffix: "Qiv", alias: "qiv", name: "Quinvigintillion" },
  { value: 1e75, suffix: "Qav", alias: "qav", name: "Quattuorvigintillion" },
  { value: 1e72, suffix: "Tv",  alias: "tv",  name: "Tresvigintillion" },
  { value: 1e69, suffix: "Dv",  alias: "dv",  name: "Duovigintillion" },
  { value: 1e66, suffix: "Uv",  alias: "uv",  name: "Unvigintillion" },
  { value: 1e63, suffix: "Vg",  alias: "vg",  name: "Vigintillion" },
  { value: 1e60, suffix: "Nod", alias: "nod", name: "Novemdecillion" },
  { value: 1e57, suffix: "Ocd", alias: "ocd", name: "Octodecillion" },
  { value: 1e54, suffix: "Spd", alias: "spd", name: "Septendecillion" },
  { value: 1e51, suffix: "Sxd", alias: "sxd", name: "Sexdecillion" },
  { value: 1e48, suffix: "Qid", alias: "qid", name: "Quindecillion" },
  { value: 1e45, suffix: "Qad", alias: "qad", name: "Quattuordecillion" },
  { value: 1e42, suffix: "Td",  alias: "td",  name: "Tredecillion" },
  { value: 1e39, suffix: "Dd",  alias: "dd",  name: "Duodecillion" },
  { value: 1e36, suffix: "Ud",  alias: "ud",  name: "Undecillion" },
  { value: 1e33, suffix: "Dc",  alias: "dc",  name: "Decillion" },
  { value: 1e30, suffix: "No",  alias: "no",  name: "Nonillion" },
  { value: 1e27, suffix: "Oc",  alias: "oc",  name: "Octillion" },
  { value: 1e24, suffix: "Sp",  alias: "sp",  name: "Septillion" },
  { value: 1e21, suffix: "Sx",  alias: "sx",  name: "Sextillion" },
  { value: 1e18, suffix: "Qi",  alias: "qi",  name: "Quintillion" },
  { value: 1e15, suffix: "Qa",  alias: "qa",  name: "Quadrillion (q/qa)" },
  { value: 1e12, suffix: "T",   alias: "t",   name: "Trillion" },
  { value: 1e9,  suffix: "B",   alias: "b",   name: "Billion" },
  { value: 1e6,  suffix: "M",   alias: "m",   name: "Million" },
  { value: 1e3,  suffix: "K",   alias: "k",   name: "Kilo / Thousand" }
];

const ECONOMY_SUFFIX_MAP = {
  k: 1e3,   m: 1e6,   b: 1e9,   t: 1e12,
  q: 1e15,  qa: 1e15, qi: 1e18, sx: 1e21, sp: 1e24,
  oc: 1e27, no: 1e30, dc: 1e33, ud: 1e36,
  dd: 1e39, td: 1e42, qad: 1e45, qid: 1e48,
  sxd: 1e51, spd: 1e54, ocd: 1e57, nod: 1e60,
  vg: 1e63, uv: 1e66, dv: 1e69, tv: 1e72,
  qav: 1e75, qiv: 1e78, sxv: 1e81, spv: 1e84,
  ocv: 1e87, nov: 1e90, tg: 1e93
};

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

function parseTestAmount(input) {
  const cleaned = String(input || "").trim().toLowerCase().replace(/[$€£,\s]/g, "");
  if (!cleaned) return NaN;
  const match = cleaned.match(/^(\d+(?:\.\d+)?)(tg|nov|ocv|spv|sxv|qiv|qav|qad|qid|sxd|spd|ocd|nod|qa|qi|sx|sp|oc|no|dc|ud|dd|td|vg|uv|dv|tv|k|m|b|t|q)?$/i);
  if (!match) return NaN;
  let num = parseFloat(match[1]);
  const suf = (match[2] || "").toLowerCase();
  if (suf && ECONOMY_SUFFIX_MAP[suf]) num *= ECONOMY_SUFFIX_MAP[suf];
  return Number.isFinite(num) ? num : NaN;
}

function buildFullList(page = 1) {
  const units = Array.isArray(global.ECONOMY_UNITS) && global.ECONOMY_UNITS.length
    ? global.ECONOMY_UNITS.map((u, idx) => {
        const base = ECONOMY_UNITS[idx];
        return {
          value: u.value,
          suffix: u.suffix || u.symbol,
          alias: (u.suffix || u.symbol || "").toLowerCase(),
          name: base?.name || u.suffix || u.symbol
        };
      })
    : ECONOMY_UNITS;

  const pageSize = 16;
  const totalPages = Math.max(1, Math.ceil(units.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  const slice = units.slice(start, start + pageSize);

  const lines = slice.map((u, i) => {
    const num = start + i + 1;
    const tag = u.suffix === "Qi" ? " (fixe 10^18)" : "";
    return `${num}. **${u.suffix}** — ${formatSci(u.value)}${tag}`;
  });

  return (
    `╔══════════════════════════════╗\n` +
    `   『 🔣 SUFFIXES ÉCONOMIE (${safePage}/${totalPages}) 』\n` +
    `╚══════════════════════════════╝\n` +
    `▸ Échelle : K (10³) → Tg (10⁹³)\n` +
    `▸ Qi = 10¹⁸  |  Qa/q = 10¹⁵\n\n` +
    lines.join("\n") +
    `\n\n▸ Page suivante : \`suffix <page>\`\n` +
    `▸ Recherche : \`suffix <symbole>\` (ex: \`suffix qi\`, \`suffix tg\`)\n` +
    `▸ Test valeur : \`suffix calc <montant>\` (ex: \`suffix calc 2.5qa\`)`
  );
}
module.exports = {
  config: {
    name: "suffix",
    aliases: [],
    version: "1.0.0",
    author: "pedro",
    countDown: 2,
    role: 2,
    shortDescription: {
      en: "List economic suffixes up to Tg",
      fr: "Liste des suffixes économiques jusqu'à Tg"
    },
    longDescription: {
      en: "Admin-only command to view, search, and test economic suffixes up to Tg (10^93).",
      fr: "Commande admin pour afficher, rechercher et tester les suffixes économiques jusqu'à Tg (10^93)."
    },
    category: "admin",
    guide: {
      fr:
        `▸ {pn} [page] — Liste des suffixes (1 à 2)\n` +
        `▸ {pn} <symbole> — Détails d'un suffixe (ex: qi, tg)\n` +
        `▸ {pn} calc <montant> — Convertit un montant (ex: 5sx)`
    }
  },

  onStart: async function ({ message, event, args }) {
    if (!isBotAdmin(event?.senderID)) {
      return message.reply("⛔ Accès refusé : réservé aux administrateurs du bot (rôle 2).");
    }

    const arg0 = (args[0] || "").toLowerCase();

    if (!arg0 || /^\d+$/.test(arg0)) {
      const page = arg0 ? parseInt(arg0, 10) : 1;
      return message.reply(buildFullList(page));
    }

    if (arg0 === "calc" || arg0 === "test") {
      const raw = args.slice(1).join("");
      const parsed = parseTestAmount(raw);
      if (!Number.isFinite(parsed)) {
        return message.reply("❌ Montant invalide. Exemple : `suffix calc 2.5qa` ou `suffix calc 1tg`.");
      }
      return message.reply(`🧮 **${raw}** = \`${parsed.toExponential(2)}\` (${parsed.toLocaleString("en-US")})`);
    }

    const found = ECONOMY_UNITS.find(
      (u) => u.suffix.toLowerCase() === arg0 || u.alias === arg0 || (arg0 === "q" && u.suffix === "Qa")
    );

    if (!found) {
      return message.reply(`❌ Suffixe inconnu : \`${args[0]}\`. Tape \`suffix\` pour voir la liste.`);
    }

    const note = found.suffix === "Qi" ? "\n▸ Note : maintenu strictement à 10¹⁸." : "";
    return message.reply(
      `╔══════════════════════════════╗\n` +
      `   『 🔎 SUFFIXE : ${found.suffix} 』\n` +
      `╚══════════════════════════════╝\n` +
      `▸ Nom : ${found.name}\n` +
      `▸ Puissance : ${formatSci(found.value)}\n` +
      `▸ Notation : \`${found.value.toExponential(0)}\`${note}`
    );
  }
};
