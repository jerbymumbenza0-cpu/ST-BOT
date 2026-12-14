const activeSessions = new Map();

// Convertisseur vers la police stylisée : 𝗣ᥲs ᥱᥒᥴ᥆rᥱ ძ'ᥲ᥎ᥱᥒ𝗍ᥙrᥱ
function stylizeText(text = "") {
  const map = {
    A: "𝗔", B: "𝗕", C: "𝗖", D: "𝗗", E: "𝗘", F: "𝗙", G: "𝗚", H: "𝗛", I: "𝗜", J: "𝗝",
    K: "𝗞", L: "𝗟", M: "𝗠", N: "𝗡", O: "𝗢", P: "𝗣", Q: "𝗤", R: "𝗥", S: "𝗦", T: "𝗧",
    U: "𝗨", V: "𝗩", W: "𝗪", X: "𝗫", Y: "𝗬", Z: "𝗭",
    a: "ᥲ", b: "ᑲ", c: "ᥴ", d: "ძ", e: "ᥱ", f: "𝖿", g: "g", h: "һ", i: "і", j: "ȷ",
    k: "k", l: "ᥣ", m: "m", n: "ᥒ", o: "᥆", p: "⍴", q: "𝗊", r: "r", s: "s", t: "𝗍",
    u: "ᥙ", v: "᥎", w: "ᥕ", x: "x", y: "ᥡ", z: "z",
    "é": "ᥱ́", "è": "ᥱ̀", "ê": "ᥱ̂", "à": "ᥲ̀", "â": "ᥲ̂", "î": "і̂", "ï": "ї",
    "ô": "᥆̂", "ù": "ᥙ̀", "û": "ᥙ̂", "ç": "ᥴ̧",
    "É": "𝗘́", "È": "𝗘̀", "Ê": "𝗘̂", "À": "𝗔̀", "Ç": "𝗖̧"
  };

  return Array.from(text)
    .map((ch) => map[ch] || ch)
    .join("");
}

const CHARACTERS = {
  nadia: {
    id: "nadia",
    name: "Nadia",
    tag: "Le Cinéma Condamné",
    intro:
      "Attends, j'ai la main qui tremble. Je suis coincée dans l'arrière-boutique d'un vieux cinéma condamné. La porte du fond vient de claquer, et j'entends des pas lents dans le couloir.",
    clues: [
      "Un badge d'entretien marqué 'SECTEUR B - 1998' coincé sous le bureau.",
      "Le compteur électrique a été coupé de l'intérieur il y a moins d'une heure.",
      "Une note griffonnée : 'Ne répondez pas à celui qui frappe trois fois'."
    ],
    items: [
      "Clé en laiton tordue",
      "Briquet tempête presque vide",
      "Plan de secours déchiré"
    ],
    traps: [
      {
        triggerScene: 2,
        warning: "⚠️ PIÈGE : Un fil de pêche tendu à ras du sol relie l'étagère à une clochette métallique !",
        defuseKeywords: /(coupe|enjambe|passe au dessus|evite|doucement|regarde le sol|baisse|attention|fil)/,
        failPenalty: "J'ai accroché un fil au sol... une clochette a tinté dans tout le couloir !"
      }
    ],
    scenes: [
      "La lumière d'une lampe torche passe sous la porte. Un trousseau de clés tinte doucement. Qu'est-ce que je fais ?",
      "J'aperçois une trappe d'aération à demi-dévissée près du sol et un vieux tableau électrique. On tente quoi ?",
      "Quelqu'un vient de frapper deux coups secs contre la porte. Mon téléphone chauffe. Votre plan ?",
      "La serrure craque légèrement, mais une issue de secours est à trois mètres sur ma gauche. Dernier appel : qu'est-ce qu'on fait ?"
    ]
  },

  kael: {
    id: "kael",
    name: "Kael",
    tag: "Le Cargo à la Dérive",
    intro:
      "Vous me recevez ? Je suis bloqué dans la salle des machines d'un cargo rouillé au large. L'eau monte aux chevilles et quelqu'un a verrouillé l'écoutille depuis le pont supérieur.",
    clues: [
      "Le journal de bord indique que l'équipage a évacué sans lancer de signal de détresse.",
      "Une caisse scellée porte le même matricule que le cadenas de l'écoutille.",
      "La radio interne capte une respiration régulière sur le canal 4."
    ],
    items: [
      "Pince multiprise lourde",
      "Lampe frontale étanche",
      "Fusée de détresse humide"
    ],
    traps: [
      {
        triggerScene: 2,
        warning: "⚠️ PIÈGE : Une conduite de vapeur fissurée siffle juste au-dessus de la vanne principale !",
        defuseKeywords: /(ferme|valve|tourne|protege|gant|chiffon|contourne|attends|vapeur)/,
        failPenalty: "Un jet de vapeur brûlante m'a obligé à reculer d'un coup, j'ai heurté la cloison !"
      }
    ],
    scenes: [
      "Des bruits de bottes lourdes résonnent sur la passerelle juste au-dessus de ma tête. Je fais quoi ?",
      "J'ai accès au panneau de pompage et à un conduit de ventilation étroit. Quelle option je prends ?",
      "La radio grésille : une voix demande si quelqu'un est encore en bas. Je réponds ou je coupe tout ?",
      "L'eau atteint mes genoux, mais le verrou de l'écoutille montre un jeu. On force maintenant ou on passe par le conduit ?"
    ]
  },

  sara: {
    id: "sara",
    name: "Sara",
    tag: "Les Archives Souterraines",
    intro:
      "Parlez pas trop fort... je suis enfermée au sous-sol des archives municipales après la fermeture. Les grilles automatiques sont descendues et les caméras viennent de pivoter vers mon allée.",
    clues: [
      "Un dossier rouge marqué 'DOSSIER 04 - EFFACEMENT' était ouvert sur la table.",
      "Le badge du vigile de nuit est posé près du terminal, encore chaud.",
      "L'ascenseur de service a été bloqué au niveau -2 avec une cale en fer."
    ],
    items: [
      "Carte magnétique visiteur",
      "Tournevis plat",
      "Batterie externe à 1 barre"
    ],
    traps: [
      {
        triggerScene: 2,
        warning: "⚠️ PIÈGE : Un capteur infrarouge balaie l'entrée du couloir toutes les 4 secondes !",
        defuseKeywords: /(rampe|sol|capteur|laser|attends|rythme|passe dessous|cache|eteins)/,
        failPenalty: "Le capteur m'a flashée une fraction de seconde... un bip discret a retenti au poste de garde !"
      }
    ],
    scenes: [
      "Une ombre traverse la vitre dépolie du bureau d'accueil. Je me planque où ou je fais quoi ?",
      "J'ai devant moi le boîtier de commande des grilles et un escalier de maintenance. Votre décision ?",
      "Mon téléphone vibre : un numéro masqué essaie d'appeler. Je rejette l'appel ou je laisse sonner en silencieux ?",
      "Les pas s'arrêtent devant mon rayon. J'ai une seule fenêtre de 5 secondes pour agir. Dites-moi !"
    ]
  }
};
    function normalizeText(str = "") {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s']/g, " ")
    .trim();
}

function analyzeFreeText(rawText) {
  const text = normalizeText(rawText);
  const words = text.split(/\s+/).filter(Boolean);

  const patterns = {
    calm: /\b(calme|respire|doucement|tranquille|t'inquiete|t inquiete|panique pas|surtout pas de bruit|chut|silence|doux|courage|avec toi|rassure)\b/,
    stealth: /\b(cache|planque|cache-toi|sous le|derriere|discret|discretion|bouge pas|ne bouge|immobile|eteins|noir|ombres|grille|aeration|rampe)\b/,
    action: /\b(fonce|cours|court|ouvre|force|defonce|casse|frappe|sors|sortir|fuis|fuir|attaque|pousse|attrape|prends|utilise)\b/,
    investigate: /\b(regarde|inspecte|fouille|cherche|ecoute|observe|indice|compteur|fenetre|porte|bureau|couloir|lampe|cle|clef|mur|papier|carnet|dossier|objet)\b/,
    aggressive: /\b(bouge|stupide|idiot|nul|depeche|fais quelque chose|arrete de pleurer|t'es lente|t es lente|merde|con|imbecile)\b/
  };

  const scores = {
    calm: patterns.calm.test(text) ? 1 : 0,
    stealth: patterns.stealth.test(text) ? 1 : 0,
    action: patterns.action.test(text) ? 1 : 0,
    investigate: patterns.investigate.test(text) ? 1 : 0,
    aggressive: patterns.aggressive.test(text) ? 1 : 0
  };

  let dominant = "mixed";
  let bestScore = 0;
  for (const [intent, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      dominant = intent;
    }
  }

  return {
    raw: rawText.trim(),
    normalized: text,
    wordCount: words.length,
    scores,
    dominant
  };
}

function evaluateGroupReplies(replies, session) {
  const charData = CHARACTERS[session.characterId];
  const analyses = replies.map((r) => ({
    senderID: r.senderID,
    senderName: r.senderName,
    ...analyzeFreeText(r.body)
  }));

  const combinedNormalized = analyses.map((a) => a.normalized).join(" ");

  let trustDelta = 0;
  let batteryPenalty = 2;
  let clueFound = null;
  let itemFound = null;
  let trapOutcome = null;

  const intentsCount = {
    calm: 0,
    stealth: 0,
    action: 0,
    investigate: 0,
    aggressive: 0
  };

  for (const a of analyses) {
    for (const k of Object.keys(intentsCount)) {
      intentsCount[k] += a.scores[k];
    }
    if (a.dominant === "calm") trustDelta += 2;
    if (a.dominant === "stealth" || a.dominant === "investigate") trustDelta += 1;
    if (a.dominant === "aggressive") trustDelta -= 3;
    if (a.wordCount <= 1 && session.trust < 40) trustDelta -= 1;
  }

  const hasAction = intentsCount.action > 0;
  const hasStealthOrCalm = intentsCount.stealth > 0 || intentsCount.calm > 0;
  const conflicted = analyses.length >= 2 && hasAction && hasStealthOrCalm;
  if (conflicted) {
    trustDelta -= 1;
    batteryPenalty += 1;
  }

  if (session.activeTrap) {
    if (session.activeTrap.defuseKeywords.test(combinedNormalized)) {
      trapOutcome = { avoided: true, text: "Ouf... j'ai suivi votre conseil juste à temps, le piège est évité !" };
      trustDelta += 2;
    } else {
      trapOutcome = { avoided: false, text: session.activeTrap.failPenalty };
      trustDelta -= 2;
      batteryPenalty += 1;
    }
    session.activeTrap = null;
  }

  if ((intentsCount.investigate > 0 || intentsCount.action > 0) && session.inventory.length < charData.items.length) {
    itemFound = charData.items[session.inventory.length];
    session.inventory.push(itemFound);
  }

  if ((intentsCount.investigate > 0 || intentsCount.stealth > 0 || session.scene >= 2) && session.clues.length < charData.clues.length) {
    clueFound = charData.clues[session.clues.length];
    session.clues.push(clueFound);
  }

  const upcomingTrap = charData.traps.find((t) => t.triggerScene === session.scene);
  if (upcomingTrap) {
    session.activeTrap = upcomingTrap;
  }

  let turnAxis = "stealth";
  if (intentsCount.aggressive >= 2 && intentsCount.calm === 0) {
    turnAxis = "tense";
  } else if (intentsCount.investigate > intentsCount.stealth && intentsCount.investigate >= intentsCount.action) {
    turnAxis = "investigate";
  } else if (intentsCount.action > intentsCount.stealth && intentsCount.action > intentsCount.calm) {
    turnAxis = "action";
  } else if (intentsCount.calm > 0 && intentsCount.stealth === 0) {
    turnAxis = "calm";
  }

  session.trust = Math.max(0, Math.min(100, session.trust + trustDelta));
  session.battery = Math.max(0, session.battery - batteryPenalty);

  return { analyses, conflicted, clueFound, itemFound, trapOutcome, turnAxis };
}

function getEndingOutcome(session) {
  if (session.trust >= 65 && (session.clues.length >= 2 || session.inventory.length >= 2)) {
    return {
      tier: "perfect",
      points: 100,
      survived: true,
      title: "Fin Parfaite — Évasion maîtrisée",
      speech:
        "Grâce à vos conseils, aux objets récupérés et à votre sang-froid, j'ai réussi à déverrouiller l'issue de secours sans faire un bruit. Je suis dehors, en sécurité. Merci à vous."
    };
  }
  if (session.trust >= 45) {
    return {
      tier: "close",
      points: 50,
      survived: true,
      title: "Fin — Sur le fil",
      speech:
        "J'ai bloqué l'accès derrière moi et je me suis faufilée dehors de justesse. J'ai encore le cœur à cent à l'heure, mais je suis saine et sauve."
    };
  }
  return {
    tier: "fail",
    points: 10,
    survived: false,
    title: "Fin — L'ombre se referme",
    speech:
      "L'écran lâche d'un coup. Dans le noir complet, je tente le tout pour le tout pendant que la serrure cède derrière moi..."
  };
}

async function recordPlayersStats(usersData, session, outcome) {
  for (const player of session.players) {
    try {
      const userData = await usersData.get(player.id);
      const data = userData?.data || {};
      const currentStats = data.survieStats || {
        played: 0,
        survived: 0,
        perfect: 0,
        score: 0
      };

      const updatedStats = {
        played: currentStats.played + 1,
        survived: currentStats.survived + (outcome.survived ? 1 : 0),
        perfect: currentStats.perfect + (outcome.tier === "perfect" ? 1 : 0),
        score: currentStats.score + outcome.points
      };

      await usersData.set(player.id, updatedStats, "data.survieStats");
    } catch (_) {}
  }
}

function buildCharacterMessage(session, evaluation = null) {
  const charData = CHARACTERS[session.characterId];
  const namesList = session.players.map((p) => p.name).join(", ");
  const invText = session.inventory.length > 0 ? session.inventory.join(", ") : "Aucun objet";
  const header =
    `🔋 ${session.battery}% | 🤝 ${session.trust}% | 👥 ${session.playerCount}J (${namesList})\n` +
    `🎒 ${stylizeText("Inventaire")} : ${stylizeText(invText)}`;

  if (!evaluation) {
    const introAddress =
      session.playerCount === 1
        ? `${session.players[0].name}... tu es là ?`
        : `${namesList}... vous êtes là ?`;

    const voiceLines =
      `${introAddress} ${charData.intro}\n` +
      `J'ai ${session.battery} % de batterie, Messenger passe par à-coups.\n` +
      `Dis-moi librement ce que je dois faire maintenant — je t'écoute.`;

    return (
      `${header}\n\n` +
      `🎧 *${stylizeText(charData.name)}* (${stylizeText(charData.tag)}) :\n` +
      `${stylizeText(voiceLines)}`
    );
  }

  if (session.battery === 0 || session.scene >= 4) {
    const outcome = getEndingOutcome(session);
    const cluesBlock =
      session.clues.length > 0
        ? `\n\n🔎 *${stylizeText("Indices réunis")} :*\n• ${session.clues.map(stylizeText).join("\n• ")}`
        : "";

    return (
      `🏁 *${stylizeText(outcome.title)}*\n` +
      `${header}\n` +
      `⭐ +${outcome.points} ${stylizeText("pts de survie")}\n\n` +
      `🎧 *${stylizeText(charData.name)} :*\n` +
      `${stylizeText(outcome.speech)}${cluesBlock}\n\n` +
      `${stylizeText("Tape survie solo (ou 2, 3, 4) pour rejouer, ou survie top pour le classement.")}`
    );
  }

  const { conflicted, clueFound, itemFound, trapOutcome, turnAxis, analyses } = evaluation;
  const lastSpeaker = analyses[analyses.length - 1]?.senderName || "toi";

  let reaction = "";
  if (conflicted) {
    reaction = `Vous n'êtes pas d'accord entre vous... pendant que vous hésitez, le danger se rapproche juste devant moi.`;
  } else if (turnAxis === "tense") {
    reaction = `Doucement sur le ton, ${lastSpeaker}... j'ai déjà les nerfs à vif, me brusquer ne va pas m'aider à sortir d'ici.`;
  } else if (turnAxis === "calm") {
    reaction = `Merci ${lastSpeaker}... tes mots posent un peu les choses. Je respire un grand coup et je garde la tête froide.`;
  } else if (turnAxis === "investigate") {
    reaction = `Bonne idée d'observer autour de moi avant de foncer. J'ai baissé la luminosité de l'écran pour rester discrète.`;
  } else if (turnAxis === "action") {
    reaction = `D'accord, on bouge — mais chaque bruit ici peut m'attirer des ennuis. Je reste prête à réagir.`;
  } else {
    reaction = `Ok, j'ai bien noté ce que tu dis. Je reste aux aguets.`;
  }

  const trapResultLine = trapOutcome ? `\n${stylizeText(trapOutcome.text)}` : "";
  const itemLine = itemFound ? `\n🎒 *${stylizeText("Objet récupéré")} :* ${stylizeText(itemFound)}` : "";
  const clueLine = clueFound ? `\n🔎 *${stylizeText("Nouvel indice")} :* ${stylizeText(clueFound)}` : "";
  const trapAlertLine = session.activeTrap ? `\n\n${stylizeText(session.activeTrap.warning)}` : "";
  const nextPrompt = charData.scenes[Math.min(session.scene - 1, charData.scenes.length - 1)];

  return (
    `${header}\n\n` +
    `🎧 *${stylizeText(charData.name)} :*\n` +
    `${stylizeText(reaction)}${trapResultLine}${itemLine}${clueLine}${trapAlertLine}\n\n` +
    `${stylizeText(nextPrompt)}`
  );
}
  async function finishTurn(api, event, session, usersData) {
  if (session.timeoutId) {
    clearTimeout(session.timeoutId);
    session.timeoutId = null;
  }

  session.scene += 1;
  const evaluation = evaluateGroupReplies(session.pendingReplies, session);
  session.pendingReplies = [];
  session.repliedUserIds.clear();

  const isGameOver = session.battery === 0 || session.scene >= 4;
  const text = buildCharacterMessage(session, evaluation);

  if (isGameOver) {
    const outcome = getEndingOutcome(session);
    await recordPlayersStats(usersData, session, outcome);
    activeSessions.delete(session.sessionId);
    return api.sendMessage(text, event.threadID, event.messageID);
  }

  return api.sendMessage(
    text,
    event.threadID,
    (err, info) => {
      if (err || !info) return;
      global.GoatBot.onReply.set(info.messageID, {
        commandName: module.exports.config.name,
        messageID: info.messageID,
        author: session.creatorID,
        sessionId: session.sessionId
      });
    },
    event.messageID
  );
}

module.exports = {
  config: {
    name: "survie",
    version: "2.1.0",
    author: "国︱PEDRI ぐ條",
    countDown: 3,
    role: 0,
    description: "Jeu de rôle immersif en réponse libre de 1 à 4 joueurs avec arrêt manuel et classement",
    category: "game",
    guide: {
      fr: "{pn} [solo | 2 | 3 | 4 | join | stop | top] [nadia | kael | sara]"
    }
  },

  onStart: async function ({ api, event, args, usersData, role }) {
    const param1 = (args[0] || "solo").toLowerCase();
    const param2 = (args[1] || "").toLowerCase();

    if (param1 === "stop" || param1 === "quitter") {
      const currentSession = Array.from(activeSessions.values()).find(
        (s) => s.threadID === event.threadID
      );
      if (!currentSession) {
        return api.sendMessage(
          stylizeText("Aucune partie ou salon en cours dans cette discussion."),
          event.threadID,
          event.messageID
        );
      }

      const isParticipant = currentSession.players.some((p) => p.id === event.senderID);
      if (!isParticipant && role < 1) {
        return api.sendMessage(
          stylizeText("Seul un joueur de la partie ou un administrateur peut arrêter la session."),
          event.threadID,
          event.messageID
        );
      }

      if (currentSession.timeoutId) {
        clearTimeout(currentSession.timeoutId);
      }
      activeSessions.delete(currentSession.sessionId);

      return api.sendMessage(
        `🛑 ${stylizeText("La liaison radio a été coupée. Partie arrêtée proprement.")}`,
        event.threadID,
        event.messageID
      );
    }

    if (param1 === "top" || param1 === "rank" || param1 === "classement") {
      const allUsers = await usersData.getAll();
      const ranked = allUsers
        .filter((u) => u.data && u.data.survieStats && u.data.survieStats.played > 0)
        .map((u) => ({
          userID: u.userID,
          name: u.name || "Survivant",
          ...u.data.survieStats
        }))
        .sort((a, b) => b.score - a.score || b.survived - a.survived)
        .slice(0, 10);

      if (ranked.length === 0) {
        return api.sendMessage(
          `🏆 *${stylizeText("Classement des Survivants")}*\n\n${stylizeText("Pas encore d'aventure terminée. Lance une partie avec survie solo !")}`,
          event.threadID,
          event.messageID
        );
      }

      const medals = ["🥇", "🥈", "🥉"];
      const lines = ranked.map((u, idx) => {
        const prefix = medals[idx] || `${idx + 1}.`;
        return `${prefix} *${stylizeText(u.name)}* — ${u.score} pts (${u.survived}/${u.played} ${stylizeText("sauvetages")}, ${u.perfect} ⭐)`;
      });

      return api.sendMessage(
        `🏆 *${stylizeText("Classement des Survivants — Survie")}*\n\n` +
        lines.join("\n"),
        event.threadID,
        event.messageID
      );
    }

    if (param1 === "join") {
      const lobby = Array.from(activeSessions.values()).find(
        (s) => s.threadID === event.threadID && s.status === "lobby"
      );
      if (!lobby) {
        return api.sendMessage(
          stylizeText("Aucun lobby en attente ici. Lance une partie avec survie 2, 3 ou 4."),
          event.threadID,
          event.messageID
        );
      }
      if (lobby.players.some((p) => p.id === event.senderID)) {
        return api.sendMessage(
          stylizeText("Tu es déjà inscrit dans cette partie."),
          event.threadID,
          event.messageID
        );
      }
      if (lobby.players.length >= lobby.playerCount) {
        return api.sendMessage(
          stylizeText("Le nombre maximum de joueurs est déjà atteint."),
          event.threadID,
          event.messageID
        );
      }

      const name = (await usersData.getName(event.senderID)) || "Joueur";
      lobby.players.push({ id: event.senderID, name });

      if (lobby.players.length === lobby.playerCount) {
        lobby.status = "playing";
        const startMsg = buildCharacterMessage(lobby, null);
        return api.sendMessage(startMsg, event.threadID, (err, info) => {
          if (err || !info) return;
          global.GoatBot.onReply.set(info.messageID, {
            commandName: module.exports.config.name,
            messageID: info.messageID,
            author: lobby.creatorID,
            sessionId: lobby.sessionId
          });
        });
      }

      return api.sendMessage(
        `✅ *${stylizeText(name)}* ${stylizeText(`a rejoint la partie (${lobby.players.length}/${lobby.playerCount}). En attente avec survie join...`)}`,
        event.threadID,
        event.messageID
      );
    }

    const existing = Array.from(activeSessions.values()).find(
      (s) => s.threadID === event.threadID
    );
    if (existing) {
      return api.sendMessage(
        stylizeText("Une partie est déjà active ici. Termine-la ou tape survie stop."),
        event.threadID,
        event.messageID
      );
    }

    let playerCount = 1;
    if (["solo", "1", "1p"].includes(param1)) playerCount = 1;
    else if (["2", "2p", "duo"].includes(param1)) playerCount = 2;
    else if (["3", "3p", "trio"].includes(param1)) playerCount = 3;
    else if (["4", "4p", "quatuor"].includes(param1)) playerCount = 4;
    else {
      return api.sendMessage(
        stylizeText("Paramètre invalide. Utilise : solo, 2, 3, 4, join, stop ou top."),
        event.threadID,
        event.messageID
      );
    }

    const characterKeys = Object.keys(CHARACTERS);
    const chosenChar = CHARACTERS[param2]
      ? param2
      : characterKeys[Math.floor(Math.random() * characterKeys.length)];

    const creatorName = (await usersData.getName(event.senderID)) || "Joueur 1";
    const sessionId = `${event.threadID}_${Date.now()}`;

    const session = {
      sessionId,
      threadID: event.threadID,
      creatorID: event.senderID,
      characterId: chosenChar,
      playerCount,
      players: [{ id: event.senderID, name: creatorName }],
      status: playerCount === 1 ? "playing" : "lobby",
      battery: 15,
      trust: 50,
      scene: 0,
      clues: [],
      inventory: [],
      activeTrap: null,
      pendingReplies: [],
      repliedUserIds: new Set(),
      timeoutId: null
    };

    activeSessions.set(sessionId, session);

    if (playerCount > 1) {
      return api.sendMessage(
        `🎮 *${stylizeText(`Survie — Mode ${playerCount} joueurs`)}*\n` +
        `👤 ${stylizeText(`Personnage : ${CHARACTERS[chosenChar].name} (${CHARACTERS[chosenChar].tag})`)}\n` +
        `• *${stylizeText(creatorName)}* ${stylizeText(`a créé la partie (1/${playerCount}).`)}\n` +
        `• ${stylizeText("Les autres joueurs doivent taper survie join pour entrer.")}\n` +
        `• ${stylizeText("Tape survie stop à tout moment pour annuler.")}`,
        event.threadID,
        event.messageID
      );
    }

    const firstMsg = buildCharacterMessage(session, null);
    return api.sendMessage(firstMsg, event.threadID, (err, info) => {
      if (err || !info) return;
      global.GoatBot.onReply.set(info.messageID, {
        commandName: module.exports.config.name,
        messageID: info.messageID,
        author: session.creatorID,
        sessionId: session.sessionId
      });
    });
  },

  onReply: async function ({ api, event, Reply, usersData }) {
    const session = activeSessions.get(Reply.sessionId);
    if (!session || session.status !== "playing") return;

    const isRegistered = session.players.some((p) => p.id === event.senderID);
    if (!isRegistered) return;

    const body = (event.body || "").trim();
    if (!body) return;

    const senderName =
      session.players.find((p) => p.id === event.senderID)?.name ||
      (await usersData.getName(event.senderID)) ||
      "Joueur";

    if (!session.repliedUserIds.has(event.senderID)) {
      session.repliedUserIds.add(event.senderID);
      session.pendingReplies.push({
        senderID: event.senderID,
        senderName,
        body
      });
    }

    if (session.playerCount === 1) {
      return finishTurn(api, event, session, usersData);
    }

    if (session.pendingReplies.length >= session.playerCount) {
      return finishTurn(api, event, session, usersData);
    }

    if (!session.timeoutId) {
      session.timeoutId = setTimeout(() => {
        if (activeSessions.has(session.sessionId) && session.pendingReplies.length > 0) {
          finishTurn(api, event, session, usersData);
        }
      }, 35000);
    }
  }
};
                                                   
