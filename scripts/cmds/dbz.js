const fs = require("fs");
const path = require("path");

const characters = [
  {
    name: "国︱PEDRI ぐ條",
    power: 99,
    isJoker: true,
    basic: "Impact Dimensionnel du Joker 🌌⚡",
    ultimate: "Jugement du Joker • Colère Céleste 🃏☄️"
  },
  {
    name: "Le Grand Prêtre (Daishinkan)",
    power: 97,
    basic: "Contrôle de l'Énergie • Déviation Suprême ✨🌀",
    ultimate: "Jugement Angélique • Ondulation Cosmique 🌟⚡"
  },
  {
    name: "Whis (Ange)",
    power: 96,
    basic: "Frappe Céleste • Déviation Angélique ✨🌀",
    ultimate: "Onde Temporelle • Impact Angélique Suprême 🌠⚡"
  },
  {
    name: "Son Goku (Ultra Instinct Maîtrisé)",
    power: 96,
    basic: "Kamehameha Divin • Rafale d'Esquive ⚡🔵",
    ultimate: "Supreme Kamehameha • Vague d'Ultra Instinct 🌟💥"
  },
  {
    name: "Beerus (Dieu de la Destruction)",
    power: 95,
    basic: "Sphère de Destruction • Frappe du Dieu 🟣⚡",
    ultimate: "Hakai Absolu • Colère du Dieu de la Destruction 🌌💥"
  },
  {
    name: "Vegeta (Ultra Ego)",
    power: 95,
    basic: "Big Bang Attack • Destruction Violette 🟣⚡",
    ultimate: "Hakai • Déflagration de l'Égo Suprême 💀🔥"
  },
  {
    name: "Gogeta (Super Saiyan Blue / SSJ4)",
    power: 94,
    basic: "Stardust Breaker • Frappe de Fusion ✨🔵",
    ultimate: "Big Bang Kamehameha • Soul Punisher 🌟💥"
  },
  {
    name: "Vegito (Super Saiyan Blue)",
    power: 94,
    basic: "Épée Spirituelle • Final Kamehameha 🔵⚔️",
    ultimate: "Final Kamehameha • Déflagration de Fusion ⚡💥"
  },
  {
    name: "Broly (Super Saiyan Full Power - DBS)",
    power: 94,
    basic: "Blaster Meteor • Rugissement Sismique 🟢🔥",
    ultimate: "Gigantic Catastrophe • Explosion Légendaire 🌋💥"
  },
  {
    name: "Son Gohan (Beast)",
    power: 93,
    basic: "Masenko Bestial • Coup de Pied Foudroyant ⚡🟣",
    ultimate: "Special Beam Cannon Bestial • Makankosappo 💥✨"
  },
  {
    name: "Jiren (Pleines Forces)",
    power: 93,
    basic: "Impact Invisible • Onde de Choc Écarlate 🔴⚡",
    ultimate: "Overheat Magnetron • Explosion d'Énergie Pure 🔥💥"
  },
  {
    name: "Freezer (Black Freezer / Golden)",
    power: 92,
    basic: "Death Beam • Cage d'Énergie 🟣⚡",
    ultimate: "Supernova • Empereur de la Destruction ☄️💥"
  },
  {
    name: "Black Goku (Super Saiyan Rosé)",
    power: 91,
    basic: "Faux du Jugement • Lame d'Énergie Rose 🌸⚔️",
    ultimate: "Colère Divine Rosée • Tempête de Lames 🌹💥"
  },
  {
    name: "Zamasu Fusionné",
    power: 91,
    basic: "Éclairs de Lumière Divine • Lance Sacrée ⚡✨",
    ultimate: "Jugement des Dieux • Pilier de Lumière Céleste 🌟💥"
  },
  {
    name: "Moro (Mangeur de Planètes)",
    power: 91,
    basic: "Absorption d'Énergie • Frappe Magique 🟡⚡",
    ultimate: "Colère de la Planète • Explosion d'Énergie Vitale 🌍💥"
  },
  {
    name: "Toppo (Dieu de la Destruction)",
    power: 90,
    basic: "Sphère de Destruction • Frappe de Justice 🟣⚡",
    ultimate: "Hakai • Domination de la Destruction 💀🟣"
  },
  {
    name: "Son Goku (Super Saiyan Blue + Kaioken)",
    power: 90,
    basic: "Kamehameha x10 • Frappe Kaioken 🔴🔵",
    ultimate: "God Kamehameha • Déchaînement Kaioken ⚡💥"
  },
  {
    name: "Vegeta (Super Saiyan Blue Évolué)",
    power: 90,
    basic: "Gamma Burst Flash • Poing Explosif 🔵💥",
    ultimate: "Final Explosion • Sacrifice Royal 🌟💥"
  },
  {
    name: "Piccolo (Orange Piccolo)",
    power: 89,
    basic: "Makankosappo • Bras Extensible 🟠⚡",
    ultimate: "Special Beam Cannon • Colosse Orange 💥🟠"
  },
  {
    name: "Hit (Assassin de l'Univers 6)",
    power: 89,
    basic: "Saut Temporel • Coup Mortel Invisible 🟣⚡",
    ultimate: "Prison Temporelle • Frappe de l'Assassin ⏳💥"
  },
  {
    name: "Son Goku (Super Saiyan 4 - GT)",
    power: 89,
    basic: "Kamehameha x10 Rouge • Dragon Fist 🔴🐉",
    ultimate: "Dragon Fist • Poing du Dragon Doré 🐉💥"
  },
  {
    name: "Omega Shenron (Li Shenron)",
    power: 89,
    basic: "Piques Négatives • Onde de Choc Sombre 🖤⚡",
    ultimate: "Negative Karma Ball • Boule d'Énergie Négative 🌑💥"
  },
    {
    name: "Vegeta (Super Saiyan 4 - GT)",
    power: 88,
    basic: "Final Shine Attack • Rafale Rouge 🔴⚡",
    ultimate: "Final Shine Attack • Explosion SSJ4 💥🔥"
  },
  {
    name: "Cell (Super Parfait)",
    power: 88,
    basic: "Kamehameha Solaire • Rayon Mortel ⚡🟢",
    ultimate: "Solar Kamehameha • Destruction Totale ☀️💥"
  },
  {
    name: "Majin Buu (Super / Kid Buu)",
    power: 88,
    basic: "Rayon Chocolat • Tentacule Absorbant 🩷⚡",
    ultimate: "Vanishing Ball • Boule de Destruction Géante 🔴💥"
  },
  {
    name: "Kefla (Super Saiyan 2)",
    power: 88,
    basic: "Gigantic Burst • Rayons Laser Multiples 🟢⚡",
    ultimate: "Gigantic Breath • Rayon Ultime de Fusion 🌟💥"
  },
  {
    name: "Gogeta (Super Saiyan - Z)",
    power: 88,
    basic: "Stardust Breaker • Frappe Éclair 🟡✨",
    ultimate: "Soul Punisher • Arc-en-Ciel Purificateur 🌈💥"
  },
  {
    name: "Janemba (Super Janemba)",
    power: 88,
    basic: "Dimension Sword • Portail Dimensionnel 🟣⚔️",
    ultimate: "Lightning Shower Rain • Déluge d'Éclairs Rouges 🔴⚡"
  },
  {
    name: "Son Goku (Super Saiyan 3)",
    power: 87,
    basic: "Super Kamehameha • Rafale Dorée 🟡⚡",
    ultimate: "Dragon Fist • Explosion SSJ3 🐉💥"
  },
  {
    name: "Majin Vegeta",
    power: 87,
    basic: "Big Bang Attack • Décharge Majin ⚡💥",
    ultimate: "Final Explosion • Adieu à Tout le Monde 🌟💥"
  },
  {
    name: "Son Gohan (Ultimate / Mystic)",
    power: 87,
    basic: "Masenko • Rafale de Coups Rapides 🟡⚡",
    ultimate: "Ultimate Kamehameha • Libération Mystique 💥✨"
  },
  {
    name: "Son Gohan (Super Saiyan 2 - Ado)",
    power: 87,
    basic: "Kamehameha • Coup de Poing Foudroyant ⚡🔵",
    ultimate: "Father-Son Kamehameha • Vague Père-Fils 🌟💥"
  },
  {
    name: "Cooler (Final Form / Metal Cooler)",
    power: 87,
    basic: "Death Beam • Supernova Cooler 🟣⚡",
    ultimate: "Supernova • Frappe de Métal & Ki 🌟💥"
  },
  {
    name: "Broly (Z - Super Saiyan Légendaire)",
    power: 87,
    basic: "Eraser Cannon • Impact Brutal 🟢🔥",
    ultimate: "Omega Blaster • Boule Verte Dévastatrice 🟢💥"
  },
  {
    name: "Baby Vegeta (Super Baby 2)",
    power: 87,
    basic: "Revenge Death Ball • Frappe Parasite 🟣⚡",
    ultimate: "Revenge Death Ball Final • Boule Géante 🌑💥"
  },
  {
    name: "Trunks du Futur (Super Saiyan Rage)",
    power: 86,
    basic: "Épée de Ki • Masenko du Futur 🔵⚔️",
    ultimate: "Sword of Hope • Tranchant de l'Espoir 🌟⚔️"
  },
  {
    name: "C-17 (Ranger de l'Île)",
    power: 86,
    basic: "Barrière d'Énergie • Rafale d'Éclairs 🟢🛡️",
    ultimate: "Super Electric Strike • Décharge Illimitée ⚡💥"
  },
  {
    name: "Goku Black (Base / SSJ)",
    power: 86,
    basic: "Black Kamehameha • Coup Rapide 🖤⚡",
    ultimate: "Divine Lasso • Déflagration Sombre ⚡💥"
  },
  {
    name: "Gotenks (Super Saiyan 3)",
    power: 85,
    basic: "Galactic Donuts • Kamikaze Ghosts 👻🌀",
    ultimate: "Super Ghost Kamikaze Attack • Ultra Buu Volleyball 👻💥"
  },
  {
    name: "Kale (Super Saiyan Berserker)",
    power: 85,
    basic: "Gigantic Ray • Rayon Vert Explosif 🟢⚡",
    ultimate: "Gigantic Omega • Furie Contrôlée 🟢💥"
  },
  {
    name: "Dyspo (Super Maximum Light Speed)",
    power: 85,
    basic: "Light Bullet • Frappe à Vitesse Lumière ⚡🤍",
    ultimate: "Circle Flash • Assaut Supersonique 💫⚡"
  },
  {
    name: "Hirudegarn",
    power: 85,
    basic: "Souffle de Flammes • Queue Tranchante 🔥🐉",
    ultimate: "Colère du Monstre • Fracas Géant 🌋💥"
  },
  {
    name: "Uub (Majin Uub)",
    power: 85,
    basic: "Lightning Arrow • Rafale de Ki 🩷⚡",
    ultimate: "Chocolate Beam & Ki Rush • Fusion Majin 💥🩷"
  },
  {
    name: "Son Goku (Super Saiyan / SSJ2)",
    power: 85,
    basic: "Kamehameha • Instant Transmission 🟡⚡",
    ultimate: "Super Kamehameha • Déchaînement Saiyan 💥🟡"
  },
        {
    name: "Vegeta (Super Saiyan / SSJ2)",
    power: 85,
    basic: "Final Flash • Big Bang Attack ⚡🟡",
    ultimate: "Final Flash • Vague d'Énergie Royale 🌟💥"
  },
  {
    name: "C-18",
    power: 84,
    basic: "Infinity Bullet • Coup de Pied Rapide 🟡⚡",
    ultimate: "Sadistic 18 • Explosion d'Énergie 💥⚡"
  },
  {
    name: "Bardock (Super Saiyan)",
    power: 84,
    basic: "Riot Javelin • Frappe Saiyan ⚡🟠",
    ultimate: "Final Spirit Cannon • Défi au Destin 🌟💥"
  },
  {
    name: "Cabba (Super Saiyan 2)",
    power: 84,
    basic: "Galick Gun • Rafale de Ki ⚡🟣",
    ultimate: "Galick Cannon • Explosion Univers 6 💥🟣"
  },
  {
    name: "Caulifla (Super Saiyan 2)",
    power: 84,
    basic: "Crush Cannon • Rafale Sauvage ⚡🔥",
    ultimate: "Double Crush • Déferlante Saiyan 💥🔥"
  },
  {
    name: "Android 13 (Super 13)",
    power: 84,
    basic: "S.S. Deadly Bomber • Frappe d'Acier 🔵👊",
    ultimate: "S.S. Deadly Bomber • Déflagration Absolue 💥🔵"
  },
  {
    name: "Bojack (Full Power)",
    power: 84,
    basic: "Grand Smasher • Coup de Poing Galactique 🟢⚡",
    ultimate: "Galactic Buster • Explosion Solaire Verte 🟢💥"
  },
  {
    name: "Gohan Futur (Super Saiyan)",
    power: 84,
    basic: "Masenko • Frappe à un Bras 🟡👊",
    ultimate: "Ultimate Masenko • Dernier Rempart 💥🟡"
  },
  {
    name: "Babidi & Dabura",
    power: 83,
    basic: "Épée Démoniaque • Crachat de Pierre 🗡️🪨",
    ultimate: "Maléfice Majin • Déchaînement Démoniaque 🟣💥"
  },
  {
    name: "Android 16",
    power: 83,
    basic: "Rocket Punch • Hell's Flash 🟢👊",
    ultimate: "Hell's Flash • Explosion d'Énergie Totale 💥🟢"
  },
  {
    name: "Turles (Fruit de l'Arbre Sacré)",
    power: 83,
    basic: "Kill Driver • Rafale Sombre 🖤⚡",
    ultimate: "Meteor Burst • Énergie de l'Arbre Sacré 🌳💥"
  },
  {
    name: "Lord Slug (Super Namek)",
    power: 83,
    basic: "Darkness Twin Star • Coup Géant 🟢👊",
    ultimate: "Colère Namek • Explosion de Ki 🟢💥"
  },
  {
    name: "Master Roshi (Tortue Géniale - Max Power)",
    power: 82,
    basic: "Max Power Kamehameha • Frappe Martiale 🔴💪",
    ultimate: "Mafuba • Scellement de la Vague Démoniaque 🫙⚡"
  },
  {
    name: "Krillin",
    power: 81,
    basic: "Kienzan • Kamehameha 🟠🔪",
    ultimate: "Scatter Kamehameha • Triple Kienzan 🔪💥"
  },
  {
    name: "Tenshinhan (Tien Shinhan)",
    power: 81,
    basic: "Dodonpa • Multi-Bras ✋⚡",
    ultimate: "Shin Kikoho • Triangle Destructeur 🔺💥"
  },
  {
    name: "Son Goten",
    power: 81,
    basic: "Kamehameha • Coup de Poing Saiyan 🟡👊",
    ultimate: "Super Kamehameha • Frappe Fraternelle 💥🟡"
  },
  {
    name: "Chibi Trunks",
    power: 81,
    basic: "Finish Buster • Coup d'Épée Rapide 🟡⚔️",
    ultimate: "Buster Cannon • Déflagration Saiyan 💥🟡"
  },
  {
    name: "Tapion",
    power: 81,
    basic: "Ocarina & Sabre • Coup Précis 🎵⚔️",
    ultimate: "Tranchant du Héros • Frappe de l'Épée ⚔️✨"
  },
  {
    name: "Pan (GT)",
    power: 81,
    basic: "Kamehameha • Coup de Pied Aérien 🔴👊",
    ultimate: "Maiden Blast • Explosion d'Énergie 🩷💥"
  },
  {
    name: "Yamcha",
    power: 80,
    basic: "Rogafufuken • Kamehameha 🐺👊",
    ultimate: "Spirit Ball • Soukidan 🔵💥"
  },
  {
    name: "Videl",
    power: 80,
    basic: "Rush Kick • Frappe Martiale 👊💨",
    ultimate: "Eagle Kick • Coup de Pied Foudroyant 💥👟"
  },
  {
    name: "Garlic Jr. (Forme Démoniaque)",
    power: 80,
    basic: "Darkness Illusion • Coup Démoniaque 🟣👊",
    ultimate: "Dead Zone • Vortex de la Zone Morte 🕳️💥"
  },
  {
    name: "Gotenks (Base / SSJ)",
    power: 82,
    basic: "Die Die Missile Barrage • Coup Rapide 🟡⚡",
    ultimate: "Galactic Donut • Explosion de Fusion 💥🟡"
  },
  {
    name: "Piccolo (Kami Fusion)",
    power: 84,
    basic: "Hellzone Grenade • Makankosappo 🟢⚡",
    ultimate: "Light Grenade • Déflagration Namek 💥🟢"
  },
  {
    name: "Son Goku (Base - Kaioken x20)",
    power: 83,
    basic: "Kaioken Attack • Kamehameha 🔴⚡",
    ultimate: "Genki Dama • Boule d'Énergie Universelle 🌍💥"
  }
];
  const damageSystem = {
  basic: { min: 8, max: 15, staminaCost: 0 },
  special: { min: 15, max: 25, staminaCost: 20 },
  ultimate: { min: 30, max: 45, staminaCost: 75, failChance: 0.3 },
  charge: { staminaGain: 25 }
};

const GAME_TIMEOUT_MS = 15 * 60 * 1000;
const gameState = {};

function clearGame(threadID) {
  if (gameState[threadID]?.timer) {
    clearTimeout(gameState[threadID].timer);
  }
  delete gameState[threadID];
}

function touchGameTimer(threadID) {
  if (!gameState[threadID]) return;
  if (gameState[threadID].timer) {
    clearTimeout(gameState[threadID].timer);
  }
  gameState[threadID].timer = setTimeout(() => {
    delete gameState[threadID];
  }, GAME_TIMEOUT_MS);
}

function getHealthColor(hp) {
  if (hp >= 85) return "💚";
  if (hp >= 55) return "💛";
  if (hp >= 25) return "🧡";
  if (hp > 0) return "❤️";
  return "💔";
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function formatCharacterEntry(char, index) {
  const jokerTag = char.isJoker ? " • 🃏 JOKER" : "";
  return `${index + 1}. ${char.name} (${char.power}★${jokerTag})`;
}

async function safeGetUserName(api, uid, fallback) {
  try {
    if (!api || typeof api.getUserInfo !== "function") return fallback;
    const info = await Promise.race([
      api.getUserInfo(uid),
      new Promise((resolve) => setTimeout(() => resolve(null), 2000))
    ]);
    const name = info?.[uid]?.name;
    return typeof name === "string" && name.trim().length > 0 ? name.trim() : fallback;
  } catch (_) {
    return fallback;
  }
}

async function getBannerAttachment(bannerURL) {
  if (bannerURL && /^https?:\/\//i.test(bannerURL) && global.utils?.getStreamFromURL) {
    try {
      const stream = await Promise.race([
        global.utils.getStreamFromURL(bannerURL),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000))
      ]);
      if (stream) return stream;
    } catch (_) {}
  }

  const localBannerPath = path.join(__dirname, "assets", "goku-vs-vegeta.jpg");
  if (fs.existsSync(localBannerPath)) {
    return fs.createReadStream(localBannerPath);
  }

  return undefined;
}
module.exports = {
  config: {
    name: "dbz",
    aliases: ["dragon-ball", "dragonball", "db-storm"],
    version: "5.5",
    author: "国︱PEDRI ぐ條",
    role: 0,
    category: "game",
    shortDescription: "Jeu de combat DRAGON BALL multijoueur rapide",
    longDescription: "Simule un combat entre deux joueurs dans l'univers DRAGON BALL",
    guide: { en: "{p}dbz" }
  },

  onStart: async function ({ message, event }) {
    try {
      const threadID = String(event?.threadID || "");
      if (!threadID) return;

      if (gameState[threadID]) {
        return message.reply("⛔ 𝖴𝗇𝖾 𝗉𝖺𝗋𝗍𝗂𝖾 𝖾𝗌𝗍 𝖽𝖾́𝗃𝖺̀ 𝖾𝗇 𝖼𝗈𝗎𝗋𝗌 𝖽𝖺𝗇𝗌 𝖼𝖾 𝗀𝗋𝗈𝗎𝗉𝖾. 𝖳𝖺𝗉𝖾𝗓 'fin' 𝗉𝗈𝗎𝗋 𝗅𝖺 𝗍𝖾𝗋𝗆𝗂𝗇𝖾𝗋.");
      }

      gameState[threadID] = {
        step: "waiting_start",
        players: {},
        playerNames: {},
        turn: null,
        p1Character: null,
        p2Character: null,
        p1HP: 100,
        p2HP: 100,
        p1Stamina: 100,
        p2Stamina: 100,
        staminaRegen: 5,
        defending: null,
        lastAction: null,
        lastPlayer: null,
        timer: null
      };
      touchGameTimer(threadID);

      const dbzBannerURL = "";
      const welcomeAttachment = await getBannerAttachment(dbzBannerURL);

      const payload = {
        body: `🎮 𝗗𝗥𝗔𝗚𝗢𝗡 𝗕𝗔𝗟𝗟\n━━━━━━━━━━━━━━\n𝗘𝗻𝘃𝗼𝘆𝗲𝘇 "start" 𝗽𝗼𝘂𝗿 𝗰𝗼𝗺𝗺𝗲𝗻𝗰𝗲𝗿`
      };
      if (welcomeAttachment) {
        payload.attachment = welcomeAttachment;
      }

      return message.reply(payload);
    } catch (_) {
      return;
    }
  },

  onChat: async function ({ event, message, api }) {
    try {
      const threadID = String(event?.threadID || "");
      const userID = String(event?.senderID || "");
      const body = typeof event?.body === "string" ? event.body.trim().toLowerCase() : "";

      if (!threadID || !userID || !body) return;
      const state = gameState[threadID];
      if (!state) return;

      touchGameTimer(threadID);

      if (body === "fin" || body === "quit") {
        clearGame(threadID);
        return message.reply("👋 𝖫𝖺 𝗉𝖺𝗋𝗍𝗂𝖾 𝖺 𝖾́𝗍𝖾́ 𝖺𝗇𝗇𝗎𝗅𝖾́𝖾. 𝖤𝗇𝗏𝗈𝗒𝖾𝗓 'start' 𝗉𝗈𝗎𝗋 𝗋𝖾𝖼𝗈𝗆𝗆𝖾𝗇𝖼𝖾𝗋.");
      }

      if (
        state.step !== "waiting_start" &&
        state.step !== "choose_p1" &&
        state.step !== "choose_p2" &&
        userID !== state.players.p1 &&
        userID !== state.players.p2
      ) {
        return;
      }

      if (state.step === "waiting_start" && body === "start") {
        state.step = "choose_p1";
        state.players.p1 = userID;
        state.playerNames.p1 = await safeGetUserName(api, userID, "Joueur 1");
        return message.reply("🐉 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭\n𝗧𝗮𝗽𝗲𝘇 'p1' 𝗽𝗼𝘂𝗿 𝘀𝗲́𝗹𝗲𝗰𝘁𝗶𝗼𝗻𝗻𝗲𝗿 𝘃𝗼𝘁𝗿𝗲 𝗽𝗲𝗿𝘀𝗼𝗻𝗻𝗮𝗴𝗲");
      }

      if (state.step === "choose_p1" && body === "p1") {
        if (userID !== state.players.p1) return;
        state.step = "choose_p2";
        return message.reply("⚡ 𝗝𝗼𝘂𝗲𝘂𝗿 𝟮\n𝗧𝗮𝗽𝗲𝘇 'p2' 𝗽𝗼𝘂𝗿 𝘃𝗼𝘂𝘀 𝗶𝗻𝘀𝗰𝗿𝗶𝗿𝗲");
      }

      if (state.step === "choose_p2" && body === "p2") {
        if (userID === state.players.p1) {
          return message.reply("❌ 𝖵𝗈𝗎𝗌 𝗇𝖾 𝗉𝗈𝗎𝗏𝖾𝗓 𝗉𝖺𝗌 𝖾̂𝗍𝗋𝖾 𝗅𝖾𝗌 𝖽𝖾𝗎𝗑 𝗃𝗈𝗎𝖾𝗎𝗋𝗌 !");
        }

        state.players.p2 = userID;
        state.playerNames.p2 = await safeGetUserName(api, userID, "Joueur 2");
        if (!state.playerNames.p1) {
          state.playerNames.p1 = await safeGetUserName(api, state.players.p1, "Joueur 1");
        }
        state.step = "choose_characters_p1";

        const p1Name = state.playerNames.p1;
        const characterList =
          "🎭 𝗖𝗛𝗢𝗜𝗦𝗜𝗦𝗦𝗘𝗭 𝗩𝗢𝗧𝗥𝗘 𝗣𝗘𝗥𝗦𝗢𝗡𝗡𝗔𝗚𝗘 • 𝗗𝗥𝗔𝗚𝗢𝗡 𝗕𝗔𝗟𝗟\n━━━━━━━━━━━━━━\n" +
          characters.map((char, i) => formatCharacterEntry(char, i)).join("\n");

        return message.reply({
          body: `${characterList}\n\n@${p1Name} 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭, 𝗿𝗲́𝗽𝗼𝗻𝗱𝗲𝘇 𝗮𝘃𝗲𝗰 𝗹𝗲 𝗻𝘂𝗺𝗲́𝗿𝗼 𝗱𝘂 𝗽𝗲𝗿𝘀𝗼𝗻𝗻𝗮𝗴𝗲`,
          mentions: [{ tag: `@${p1Name}`, id: state.players.p1 }]
        });
            }
                if (state.step.startsWith("choose_characters")) {
        if (!/^\d+$/.test(body)) return;
        const index = parseInt(body, 10) - 1;

        if (isNaN(index) || index < 0 || index >= characters.length) {
          return message.reply("❌ 𝖭𝗎𝗆𝖾́𝗋𝗈 𝗂𝗇𝗏𝖺𝗅𝗂𝖽𝖾. 𝖱𝖾́𝖾𝗌𝗌𝖺𝗒𝖾𝗓.");
        }

        if (state.step === "choose_characters_p1" && userID === state.players.p1) {
          state.p1Character = characters[index];
          state.step = "choose_characters_p2";
          const p2Name = state.playerNames.p2 || "Joueur 2";
          const jokerBadge = state.p1Character.isJoker ? " 🃏" : "";

          return message.reply({
            body: `✅ 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭: ${state.p1Character.name}${jokerBadge}\n\n@${p2Name} 𝗝𝗼𝘂𝗲𝘂𝗿 𝟮, 𝗰𝗵𝗼𝗶𝘀𝗶𝘀𝘀𝗲𝘇 𝘃𝗼𝘁𝗿𝗲 𝗽𝗲𝗿𝘀𝗼𝗻𝗻𝗮𝗴𝗲`,
            mentions: [{ tag: `@${p2Name}`, id: state.players.p2 }]
          });
        }

        if (state.step === "choose_characters_p2" && userID === state.players.p2) {
          state.p2Character = characters[index];
          state.turn = "p1";
          state.step = "battle";

          const p1Name = state.playerNames.p1 || "Joueur 1";
          const p2Name = state.playerNames.p2 || "Joueur 2";

          const battleStartMsg =
            `⚔️ 𝗖𝗢𝗠𝗕𝗔𝗧 𝗗𝗘𝗕𝗨𝗧 • 𝗗𝗥𝗔𝗚𝗢𝗡 𝗕𝗔𝗟𝗟\n━━━━━━━━━━━━━━\n` +
            `✦ ${state.p1Character.name} (${p1Name}) 𝗩𝗦 ${state.p2Character.name} (${p2Name})\n\n` +
            `𝗖𝗼𝗺𝗺𝗮𝗻𝗱𝗲𝘀 𝗱𝗶𝘀𝗽𝗼𝗻𝗶𝗯𝗹𝗲𝘀:\n` +
            `» 𝗮 - 𝗔𝘁𝘁𝗮𝗾𝘂𝗲 𝗯𝗮𝘀𝗶𝗾𝘂𝗲 (${damageSystem.basic.min}-${damageSystem.basic.max}%)\n` +
            `» 𝗯 - 𝗧𝗲𝗰𝗵𝗻𝗶𝗾𝘂𝗲 𝗦𝗽𝗲́𝗰𝗶𝗮𝗹𝗲 (-${damageSystem.special.staminaCost} énergie)\n` +
            `» 𝘅 - 𝗧𝗲𝗰𝗵𝗻𝗶𝗾𝘂𝗲 𝗨𝗹𝘁𝗶𝗺𝗲 (-${damageSystem.ultimate.staminaCost} énergie)\n` +
            `» 𝗰 - 𝗖𝗵𝗮𝗿𝗴𝗲𝗿 𝗹'𝗲́𝗻𝗲𝗿𝗴𝗶𝗲 (+${damageSystem.charge.staminaGain}%)\n` +
            `» 𝗱 - 𝗗𝗲́𝗳𝗲𝗻𝘀𝗲 (𝗿𝗲́𝗱𝘂𝗶𝘁 𝗹𝗲𝘀 𝗱𝗲́𝗴𝗮̂𝘁𝘀)\n\n` +
            `@${p1Name} 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭, 𝗰'𝗲𝘀𝘁 𝗮̀ 𝘁𝗼𝗶 𝗱𝗲 𝗷𝗼𝘂𝗲𝗿 !`;

          return message.reply({
            body: battleStartMsg,
            mentions: [{ tag: `@${p1Name}`, id: state.players.p1 }]
          });
        }
        return;
      }

      if (state.step === "battle") {
        if (!state.p1Character || !state.p2Character) {
          clearGame(threadID);
          return message.reply("❌ 𝖤𝗋𝗋𝖾𝗎𝗋 𝖽𝖾 𝗌𝖾𝗌𝗌𝗂𝗈𝗇. 𝖳𝖺𝗉𝖾𝗓 'start' 𝗉𝗈𝗎𝗋 𝗋𝖾𝗅𝖺𝗇𝖼𝖾𝗋 𝗗𝗥𝗔𝗚𝗢𝗡 𝗕𝗔𝗟𝗟.");
        }

        const currentPlayer = state.turn === "p1" ? state.players.p1 : state.players.p2;
        if (userID !== currentPlayer) return;

        if (body === "c" && state.lastAction === "c" && state.lastPlayer === userID) {
          return message.reply("❌ 𝖵𝗈𝗎𝗌 𝗇𝖾 𝗉𝗈𝗎𝗏𝖾𝗓 𝗉𝖺𝗌 𝖼𝗁𝖺𝗋𝗀𝖾𝗋 𝗏𝗈𝗍𝗋𝖾 𝖾́𝗇𝖾𝗋𝗀𝗂𝖾 𝖽𝖾𝗎𝗑 𝖿𝗈𝗂𝗌 𝗅'𝗎𝗇𝖾 𝖺𝗉𝗋𝖾̀𝗌 𝗅'𝖺𝗎𝗍𝗋𝖾 !");
        }

        const attacker = state.turn === "p1" ? state.p1Character : state.p2Character;
        const defender = state.turn === "p1" ? state.p2Character : state.p1Character;
        const hpKey = state.turn === "p1" ? "p2HP" : "p1HP";
        const staminaKey = state.turn === "p1" ? "p1Stamina" : "p2Stamina";

        let damage = 0;
        let tech = "𝖠𝗍𝗍𝖺𝗊𝗎𝖾 𝖻𝖺𝗌𝗂𝗊𝗎𝖾";
        let effect = "👊";
        let staminaUsed = 0;
        let missed = false;
        let missReason = "";
        let chargeMessage = "";

        switch (body) {
          case "a":
            damage = randomBetween(damageSystem.basic.min, damageSystem.basic.max);
            if (attacker.isJoker) damage += 5;
            tech = attacker.isJoker ? "𝖥𝗋𝖺𝗉𝗉𝖾 𝖩𝗈𝗄𝖾𝗋 𝖽𝖾 𝖯𝖾𝖽𝗋𝗂" : "𝖠𝗍𝗍𝖺𝗊𝗎𝖾 𝖻𝖺𝗌𝗂𝗊𝗎𝖾";
            effect = attacker.isJoker ? "🃏" : "👊";
            break;

          case "b":
            if (state[staminaKey] < damageSystem.special.staminaCost) {
              missed = true;
              missReason = "Énergie insuffisante";
              tech = attacker.basic;
            } else {
              damage = randomBetween(damageSystem.special.min, damageSystem.special.max);
              if (attacker.isJoker) damage += 8;
              staminaUsed = damageSystem.special.staminaCost;
              tech = attacker.basic;
              effect = attacker.basic.split(" ").pop() || "⚡";
            }
            break;

          case "x":
            if (state[staminaKey] < damageSystem.ultimate.staminaCost) {
              missed = true;
              missReason = "Énergie insuffisante";
              tech = attacker.ultimate;
            } else {
              staminaUsed = damageSystem.ultimate.staminaCost;
              if (Math.random() < damageSystem.ultimate.failChance) {
                missed = true;
                missReason = "Technique ratée";
                tech = `${attacker.ultimate} (échoué)`;
                effect = "❌";
              } else {
                damage = randomBetween(damageSystem.ultimate.min, damageSystem.ultimate.max);
                if (attacker.isJoker) damage += 12;
                tech = attacker.ultimate;
                effect = attacker.ultimate.split(" ").pop() || "💥";
              }
            }
            break;

          case "c": {
            const gain = attacker.isJoker ? damageSystem.charge.staminaGain + 10 : damageSystem.charge.staminaGain;
            state[staminaKey] = Math.min(100, Math.max(0, state[staminaKey] + gain));
            chargeMessage = `🔋 ${attacker.name} charge +${gain}% d'énergie !`;
            state.lastAction = "c";
            state.lastPlayer = userID;
            return sendBattleMessage();
          }

          case "d": {
            state.defending = state.turn;
            state.lastAction = "d";
            state.lastPlayer = userID;
            state.turn = state.turn === "p1" ? "p2" : "p1";
            const nextTurnKey = state.turn;
            const nextPlayerID = nextTurnKey === "p1" ? state.players.p1 : state.players.p2;
            const nextPlayerName = state.playerNames[nextTurnKey] || "Joueur";
            return message.reply({
              body: `🛡️ ${attacker.name} 𝗌𝖾 𝗆𝖾𝗍 𝖾𝗇 𝗉𝗈𝗌𝗂𝗍𝗂𝗈𝗇 𝖽𝖾́𝖿𝖾𝗇𝗌𝗂𝗏𝖾 !\n@${nextPlayerName} 𝗝𝗈𝗎𝖾𝗎𝗿 ${nextTurnKey === "p1" ? "1" : "2"}, 𝗰'𝖾𝗌𝗍 𝖺̀ 𝗍𝗈𝗂 𝗃𝗈𝗎𝖾𝗋 !`,
              mentions: [{ tag: `@${nextPlayerName}`, id: nextPlayerID }]
            });
          }

          default:
            return message.reply("❌ 𝖢𝗈𝗆𝗆𝖺𝗇𝖽𝖾 𝗂𝗇𝗏𝖺𝗅𝗂𝖽𝖾\n» 𝗮 - 𝖠𝗍𝗍𝖺𝗊𝗎𝖾\n» 𝗯 - 𝗦𝗽𝗲́𝗰𝗶𝗮𝗹\n» 𝘅 - 𝖴𝗅𝗍𝗂𝗆𝖾\n» 𝗰 - 𝗖𝗵𝗮𝗿𝗴𝗲𝗿\n» 𝗱 - 𝗗𝖾́𝖿𝖾𝗇𝗌𝖾");
        }

        if (!missed) {
          if (state.defending && state.defending !== state.turn) {
            damage = Math.floor(damage * 0.6);
            tech += " (défendu)";
            state.defending = null;
          }

          state[staminaKey] = Math.max(0, Math.min(100, state[staminaKey] - staminaUsed));
          state[hpKey] = Math.max(0, Math.min(100, state[hpKey] - damage));
        }

        state.lastAction = body;
        state.lastPlayer = userID;

        if (state.turn === "p1") {
          state.p1Stamina = Math.min(100, Math.max(0, state.p1Stamina + state.staminaRegen));
        } else {
          state.p2Stamina = Math.min(100, Math.max(0, state.p2Stamina + state.staminaRegen));
        }

        function sendBattleMessage() {
          let msg = "";

          if (body !== "c" && !missed) {
            msg += `⚡ ${attacker.name} utilise ${tech} ${effect}\n`;
            msg += `💥 inflige ${damage}% de dégâts à ${defender.name} !\n\n`;
          } else if (missed) {
            msg += `⚡ ${attacker.name} tente ${tech}...\n`;
            msg += `❌ Échoué ! (${missReason})\n\n`;
          }

          msg += `━━━━━━━━━━━━━━\n`;
          msg += `${getHealthColor(state.p1HP)}|${state.p1Character.name}: HP ${state.p1HP}%\n`;
          msg += `⚡| Énergie ${state.p1Stamina}%\n`;
          msg += `━━━━━━━━━━━━━━\n`;
          msg += `${getHealthColor(state.p2HP)}|${state.p2Character.name}: HP ${state.p2HP}%\n`;
          msg += `⚡| Énergie ${state.p2Stamina}%\n`;
          msg += `━━━━━━━━━━━━━━\n`;

          if (chargeMessage) msg += `${chargeMessage}\n`;

          if (state.p1HP <= 0 || state.p2HP <= 0) {
            const p1Won = state.p1HP > 0 && state.p2HP <= 0;
            const winnerChar = p1Won ? state.p1Character.name : state.p2Character.name;
            const winnerName = p1Won
              ? (state.playerNames.p1 || "Joueur 1")
              : (state.playerNames.p2 || "Joueur 2");
            msg += `🏆 𝗩𝗜𝗖𝗧𝗢𝗜𝗥𝗘 𝗗𝗘 ${winnerChar} (${winnerName}) !\n`;
            msg += `𝗙𝗶𝗻 𝗱𝘂 𝗰𝗼𝗺𝗯𝗮𝘁. 𝖳𝖺𝗉𝖾𝗓 'start' 𝗉𝗈𝗎𝗋 𝗋𝖾𝖼𝗈𝗆𝗆𝖾𝗇𝖼𝖾𝗋.`;
            clearGame(threadID);
            return message.reply({ body: msg });
          }

          if (body !== "c") {
            state.turn = state.turn === "p1" ? "p2" : "p1";
          }

          const nextPlayer = state.turn === "p1" ? state.players.p1 : state.players.p2;
          const nextName = state.playerNames[state.turn] || (state.turn === "p1" ? "Joueur 1" : "Joueur 2");
          msg += `@${nextName} 𝗝𝗈𝗎𝖾𝗎𝗿 ${state.turn === "p1" ? "1" : "2"}, 𝗰'𝖾𝗌𝗍 𝖺̀ 𝗍𝗈𝗂 𝗃𝗈𝗎𝖾𝗋 !`;

          return message.reply({
            body: msg,
            mentions: [{ tag: `@${nextName}`, id: nextPlayer }]
          });
        }

        return sendBattleMessage();
      }
    } catch (_) {
      return;
    }
  }
};
            
