module.exports = {
  config: {
    name: "destin",
    aliases: ["vaggo", "bhobisshot", "fate"],
    version: "2.3",
    author: "Chitron Bhattacharjee",
    countDown: 3,
    role: 0,
    shortDescription: {
      fr: "🔮 Système de prédiction du destin",
      en: "🔮 Personal fate prediction system"
    },
    longDescription: {
      fr: "Prédictions détaillées pour un utilisateur (mort, enfants, amour, talent, chance, richesse, vie antérieure), renouvelées toutes les heures.",
      en: "Detailed predictions for a user (death, children, love, talent, luck, wealth, past life), refreshed hourly."
    },
    category: "fun",
    guide: {
      fr: "{pn} [@mention | UID | réponse à un message | nom] (optionnel)",
      en: "{pn} [@mention | UID | reply | name] (optional)"
    }
  },

  onStart: async function ({ api, event, args }) {
    try {
      const mentions = event?.mentions && typeof event.mentions === "object" ? event.mentions : {};
      const mentionIDs = Object.keys(mentions);

      let targetID = String(event.senderID || "");
      let targetName = "";

      if (event.messageReply?.senderID) {
        targetID = String(event.messageReply.senderID);
      } else if (mentionIDs.length > 0) {
        targetID = String(mentionIDs[0]);
        targetName = String(mentions[targetID] || "").replace(/^@/, "").trim();
      } else if (args.length > 0) {
        const rawArg = args.join(" ").trim();
        targetID = rawArg;
        if (!/^\d+$/.test(rawArg)) {
          targetName = rawArg;
        }
      }

      if (api?.getUserInfo && /^\d+$/.test(targetID)) {
        try {
          const userInfo = await api.getUserInfo(targetID);
          const fetchedName = userInfo?.[targetID]?.name;
          if (fetchedName) targetName = fetchedName;
        } catch (_) {}
      }

      if (!targetName) targetName = targetID || "Voyageur";

      // Hash déterministe renouvelé toutes les 1 heure (3600000 ms)
      const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000));

      const hashString = (str) => {
        let h = 2166136261;
        const s = String(str);
        for (let i = 0; i < s.length; i++) {
          h ^= s.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        return h >>> 0;
      };

      const baseHash = hashString(`${targetID}:${targetName}:${hourBucket}`);
      const pick = (arr, salt = 0) => {
        const h = hashString(`${baseHash}:${salt}`);
        return arr[h % arr.length];
      };
      const randInt = (min, max, salt = 0) => {
        const h = hashString(`${baseHash}:${salt}`);
        return min + (h % (max - min + 1));
      };

      const months = ["avril", "octobre", "décembre", "juillet", "février"];
      const childPaths = ["mélomane", "ingénieur", "sportif", "artiste", "écrivain"];
      const lovePlaces = ["un salon du livre", "un voyage", "le bureau", "un café", "en ligne"];
      const ageDiffs = ["plus âgé(e)", "plus jeune", "du même âge"];
      const talents = ["poète", "inventeur", "leader", "artiste", "chercheur"];
      const arts = ["le chant", "le dessin", "l'écriture", "la danse", "le théâtre"];
      const colors = ["rouge", "bleu", "blanc", "vert", "violet"];
      const days = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
      const directions = ["l'est", "l'ouest", "le nord", "le sud"];
      const gems = ["diamant", "topaze", "perle", "saphir", "émeraude"];
      const deeds = ["planter un arbre", "nourrir les oiseaux", "aider quelqu'un dans le besoin"];
      const times = ["7h du matin", "midi", "18h", "23h"];
      const flowers = ["rose", "jasmin", "dahlia", "tournesol", "orchidée"];
      const supports = ["une feuille blanche", "un ruban rouge", "une feuille verte"];
      const animals = ["chat", "chien", "oiseau", "poisson"];
      const places = ["au bord d'une rivière", "au sommet d'une colline", "au bord de la mer"];
      const rituals = ["regarder le ciel", "marcher sous la pluie", "compter les étoiles"];
      const habits = ["marcher", "écouter de la musique", "lire un poème"];
      const planets = ["la Lune", "le Soleil", "Vénus", "Mars"];
      const luckyNums = ["3", "7", "9", "11"];
      const rooms = ["la pièce à l'est", "le balcon à l'ouest", "la fenêtre au nord"];
      const moments = ["au réveil", "avant de dormir", "en plein après-midi"];
      const wealthTriggers = ["un ami", "une idée", "un choix", "un voyage", "un imprévu"];
      const wealthSources = ["l'effort", "la chance", "un héritage", "l'investissement", "la créativité"];
      const wealthActions = ["garder patience", "oser au bon moment", "aider les autres"];
      const wealthTools = ["ton esprit", "tes mains", "ta voix"];
      const wealthDreams = ["suivre ton rêve", "aider les autres", "apprendre un nouvel art"];
      const wealthArts = ["écrivant", "chantant", "dessinant"];
      const pastRoles = ["guerrier", "poète", "paysan", "artiste", "érudit", "marchand", "guérisseur"];
      const pastOrigins = ["une famille royale", "un foyer modeste", "un monastère", "un atelier", "un campement"];
      const pastEnds = ["une bataille", "un accident", "une épidémie", "une tempête"];
      const pastActs = ["aimé en secret", "percé un mystère", "commis une erreur"];
      const pastWorks = ["un livre", "une mélodie", "une toile"];
      const pastChoices = ["une décision majeure", "un grand sacrifice", "une maladresse"];
      const pastEvents = ["changé de pays", "appris une langue", "traversé une guerre"];
      const pastInstitutions = ["une école", "une guilde secrète", "une lignée"];
      const pastStatuses = ["prospère", "humble", "respecté(e)"];
      const pastTraces = ["un savoir caché", "une lettre", "un symbole"];
      const pastBuilds = ["une cité", "un pont", "un jardin"];

      const predictions = {
        death: [
          `⚰️ ${targetName}, tu t'endormiras paisiblement par une nuit d'hiver...`,
          `⚰️ ${targetName}, tu vivras jusqu'à 82 ans, entouré(e) d'une personne précieuse.`,
          `⚰️ ${targetName}, un tournant inattendu changera ta façon de voir la vie.`,
          `⚰️ ${targetName}, tu laisseras une trace durable dans ce que tu crées de tes mains.`,
          `⚰️ ${targetName}, tes derniers jours seront proches de la nature.`,
          `⚰️ ${targetName}, on racontera ton histoire pendant des années.`,
          `⚰️ ${targetName}, le destin frappera au moment où tu t'y attendras le moins.`,
          `⚰️ ${targetName}, ton dernier souhait sera de partir le sourire aux lèvres sous le ciel.`,
          `⚰️ ${targetName}, ton œuvre survivra dans la mémoire des gens.`,
          `⚰️ ${targetName}, tu trouveras la paix dans l'endroit qui t'apaise le plus.`,
          `⚰️ ${targetName}, tu partiras quand tout le monde te croira au sommet du bonheur.`,
          `⚰️ ${targetName}, ta vie s'achèvera comme une chanson douce mais inachevée.`,
          `⚰️ ${targetName}, tu laisseras derrière toi de belles énigmes sans réponse.`,
          `⚰️ ${targetName}, même dans le silence, personne ne t'oubliera.`,
          `⚰️ ${targetName}, un malentendu mettra fin à un chapitre important.`,
          `⚰️ ${targetName}, une personne de confiance jouera un rôle clé dans ton dénouement.`,
          `⚰️ ${targetName}, tes carnets resteront gravés dans les mémoires.`,
          `⚰️ ${targetName}, tes derniers mots résonneront comme un poème.`,
          `⚰️ ${targetName}, tu partiras alors que tous te pensaient invincible.`,
          `⚰️ ${targetName}, ton parcours restera un roman fascinant.`
        ],
        child: [
          `👶 ${targetName}, ton prochain enfant sera une fille dont l'esprit surprendra tout le monde.`,
          `👶 ${targetName}, ton enfant sera discret mais grand rêveur.`,
          `👶 ${targetName}, ton enfant naîtra en ${pick(months, 1)}.`,
          `👶 ${targetName}, ton enfant sera ${pick(childPaths, 2)}.`,
          `👶 ${targetName}, ton enfant ira encore plus loin que toi en notoriété.`,
          `👶 ${targetName}, ton enfant naîtra avec un talent rare.`,
          `👶 ${targetName}, ton enfant étudiera à l'étranger.`,
          `👶 ${targetName}, ton enfant sera ta plus grande fierté.`,
          `👶 ${targetName}, ton enfant imaginera quelque chose qui marquera son époque.`,
          `👶 ${targetName}, dans le regard de ton enfant, on reconnaîtra le tien.`,
          `👶 ${targetName}, ton enfant aura un tempérament à l'opposé du tien.`,
          `👶 ${targetName}, ton enfant connaîtra le succès très jeune.`,
          `👶 ${targetName}, ton enfant aimera vivre au contact de la nature.`,
          `👶 ${targetName}, ton enfant aura un don pour la cuisine.`,
          `👶 ${targetName}, ton enfant recevra une distinction importante.`,
          `👶 ${targetName}, ton enfant accomplira de grandes actions pour les autres.`,
          `👶 ${targetName}, ton enfant sera d'une sensibilité remarquable.`,
          `👶 ${targetName}, ton enfant se passionnera pour les sciences.`,
          `👶 ${targetName}, ton enfant œuvrera pour l'environnement.`,
          `👶 ${targetName}, ton enfant bâtira une grande maison ou entreprise.`
        ],
        love: [
          `💞 ${targetName}, ton âme sœur est quelqu'un que tu n'avais jamais vraiment remarqué.`,
          `💞 ${targetName}, l'amour arrivera par surprise, peut-être lors de ${pick(lovePlaces, 3)}.`,
          `💞 ${targetName}, une belle histoire t'attend avec une personne d'ailleurs.`,
          `💞 ${targetName}, tu tomberas amoureux/amoureuse quand tu n'y penseras plus.`,
          `💞 ${targetName}, ton/ta partenaire pourrait être un(e) ancien(ne) ami(e).`,
          `💞 ${targetName}, tu t'attacheras à quelqu'un avec qui tu débats souvent.`,
          `💞 ${targetName}, ton/ta partenaire sera une personne créative.`,
          `💞 ${targetName}, le mariage se fera vers ${randInt(25, 40, 4)} ans.`,
          `💞 ${targetName}, votre histoire aura des rebondissements dignes d'un film.`,
          `💞 ${targetName}, le coup de foudre viendra au milieu d'une période calme.`,
          `💞 ${targetName}, quelqu'un te découvrira sous un jour totalement nouveau.`,
          `💞 ${targetName}, tu aimeras une personne qui ne t'avait pas séduit au début.`,
          `💞 ${targetName}, ton/ta partenaire sera ${pick(ageDiffs, 5)}.`,
          `💞 ${targetName}, le jour de ton mariage sera accompagné d'une pluie porte-bonheur.`,
          `💞 ${targetName}, tu vivras deux grands amours, mais un seul mariage.`,
          `💞 ${targetName}, ton/ta partenaire gardera une part de mystère.`,
          `💞 ${targetName}, tu croiseras une personne qui partage tes racines.`,
          `💞 ${targetName}, votre relation surmontera des épreuves pour finir heureuse.`,
          `💞 ${targetName}, l'amour frappera quand tu seras le plus occupé(e).`,
          `💞 ${targetName}, tu ne reconnaîtras pas tout de suite celui ou celle qui comptera le plus.`
        ],
        talent: [
          `🧠 ${targetName}, en toi sommeille l'âme d'un(e) ${pick(talents, 6)}.`,
          `🧠 ${targetName}, tu as le don des mots : un texte de toi pourra émouvoir des foules.`,
          `🧠 ${targetName}, ta créativité est encore en veille, prête à s'éveiller.`,
          `🧠 ${targetName}, tu possèdes une compétence que tu n'as pas encore exploitée.`,
          `🧠 ${targetName}, tes mains ont une précision rare.`,
          `🧠 ${targetName}, tu sais lire les gens mieux que la moyenne.`,
          `🧠 ${targetName}, ton esprit relie des idées que d'autres ne voient pas.`,
          `🧠 ${targetName}, si tu tentes ${pick(arts, 7)}, tu connaîtras de belles réussites.`,
          `🧠 ${targetName}, tu as l'étoffe d'un grand mentor.`,
          `🧠 ${targetName}, ta façon de résoudre les problèmes te distingue.`,
          `🧠 ${targetName}, ta vision est singulière et précieuse.`,
          `🧠 ${targetName}, en structurant ton don, tu accompliras l'inattendu.`,
          `🧠 ${targetName}, ta mémoire retient des détails que d'autres oublient.`,
          `🧠 ${targetName}, tu as une facilité naturelle pour les langues.`,
          `🧠 ${targetName}, ta sensibilité peut devenir un art puissant.`,
          `🧠 ${targetName}, tu es particulièrement réceptif/réceptive aux lieux naturels.`,
          `🧠 ${targetName}, tu as le profil d'un médiateur apaisant.`,
          `🧠 ${targetName}, tu simplifies les sujets complexes avec aisance.`,
          `🧠 ${targetName}, ta parole a un réel pouvoir d'entraînement.`,
          `🧠 ${targetName}, en explorant la science, tu pourrais faire une trouvaille marquante.`
        ],
        luck: [
          `🍀 ${targetName}, tes chiffres chance : ${randInt(1, 9, 8)}, ${randInt(10, 20, 9)}, ${randInt(21, 30, 10)}.`,
          `🍀 ${targetName}, la couleur ${pick(colors, 11)} te portera chance.`,
          `🍀 ${targetName}, le ${randInt(5, 30, 12)} du mois sera une date à surveiller.`,
          `🍀 ${targetName}, le ${pick(days, 13)} est ton jour le plus favorable.`,
          `🍀 ${targetName}, voyager vers ${pick(directions, 14)} attirera la chance.`,
          `🍀 ${targetName}, la pierre ${pick(gems, 15)} est en harmonie avec toi.`,
          `🍀 ${targetName}, ${pick(deeds, 16)} fera tourner la roue en ta faveur.`,
          `🍀 ${targetName}, ton année la plus faste se situe entre ${randInt(2026, 2040, 17)} et 2042.`,
          `🍀 ${targetName}, le créneau de ${pick(times, 18)} te sera particulièrement propice.`,
          `🍀 ${targetName}, noter tes objectifs dans un carnet accélérera ta chance.`,
          `🍀 ${targetName}, la fleur ${pick(flowers, 19)} symbolise ta prochaine ouverture.`,
          `🍀 ${targetName}, écrire ton vœu sur ${pick(supports, 20)} clarifiera ta route.`,
          `🍀 ${targetName}, la présence d'un(e) ${pick(animals, 21)} est un bon présage.`,
          `🍀 ${targetName}, passer du temps ${pick(places, 22)} rechargera ta chance.`,
          `🍀 ${targetName}, ${pick(rituals, 23)} t'aidera à garder le cap.`,
          `🍀 ${targetName}, dans les moments gris, ${pick(habits, 24)} fera revenir l'élan.`,
          `🍀 ${targetName}, l'influence de ${pick(planets, 25)} te soutient en ce moment.`,
          `🍀 ${targetName}, garde en tête le chiffre ${pick(luckyNums, 26)}.`,
          `🍀 ${targetName}, ${pick(rooms, 27)} favorisera ta concentration.`,
          `🍀 ${targetName}, formuler une intention ${pick(moments, 28)} t'alignera.`
        ],
        wealth: [
          `💰 ${targetName}, une hausse soudaine viendra grâce à ${pick(wealthTriggers, 29)}.`,
          `💰 ${targetName}, ta prospérité naîtra surtout de ${pick(wealthSources, 30)}.`,
          `💰 ${targetName}, ton plus grand capital, ce sont tes idées et ta parole.`,
          `💰 ${targetName}, tu lanceras un projet capable de transformer ton quotidien.`,
          `💰 ${targetName}, tu gagneras ta vie en faisant ce que tu aimes vraiment.`,
          `💰 ${targetName}, une source de revenus inattendue se révélera.`,
          `💰 ${targetName}, la richesse matérielle s'accompagnera d'une vraie sérénité.`,
          `💰 ${targetName}, tu auras une intuition commerciale très rentable.`,
          `💰 ${targetName}, en choisissant de ${pick(wealthActions, 31)}, l'argent suivra.`,
          `💰 ${targetName}, ton cap financier majeur se dessinera autour de ${randInt(2026, 2040, 32)}.`,
          `💰 ${targetName}, une rencontre clé ouvrira des portes financières.`,
          `💰 ${targetName}, tu monétiseras ${pick(wealthTools, 33)}.`,
          `💰 ${targetName}, en choisissant de ${pick(wealthDreams, 34)}, tu attireras l'abondance.`,
          `💰 ${targetName}, un gain viendra d'un domaine que tu n'avais pas envisagé.`,
          `💰 ${targetName}, une mission ou un poste valorisera fortement ton profil.`,
          `💰 ${targetName}, tu pourras générer des revenus en ${pick(wealthArts, 35)}.`,
          `💰 ${targetName}, constance et stratégie feront la différence sur ton patrimoine.`,
          `💰 ${targetName}, un soutien précieux t'aidera à franchir un palier.`,
          `💰 ${targetName}, une opportunité rare redéfinira ton budget.`,
          `💰 ${targetName}, tu te démarqueras par une approche originale.`
        ],
        pastLife: [
          `🌌 ${targetName}, dans une vie antérieure, tu étais ${pick(pastRoles, 36)}.`,
          `🌌 ${targetName}, ton âme a connu ${pick(pastOrigins, 37)}.`,
          `🌌 ${targetName}, tu achèves ici un chapitre laissé ouvert autrefois.`,
          `🌌 ${targetName}, ta vie passée s'est achevée lors de ${pick(pastEnds, 38)}.`,
          `🌌 ${targetName}, autrefois, tu as ${pick(pastActs, 39)}.`,
          `🌌 ${targetName}, un lieu précis réveillera une impression de déjà-vu.`,
          `🌌 ${targetName}, tu as jadis composé ${pick(pastWorks, 40)}.`,
          `🌌 ${targetName}, tu retrouveras dans cette vie une âme déjà croisée.`,
          `🌌 ${targetName}, une leçon de ton passé te sert aujourd'hui de boussole.`,
          `🌌 ${targetName}, autrefois, tu as assumé ${pick(pastChoices, 41)}.`,
          `🌌 ${targetName}, un secret ancien finira par s'éclaircir.`,
          `🌌 ${targetName}, dans une autre époque, tu as ${pick(pastEvents, 42)}.`,
          `🌌 ${targetName}, un lien ancien se retissera sous une autre forme.`,
          `🌌 ${targetName}, tu as jadis participé à la fondation de ${pick(pastInstitutions, 43)}.`,
          `🌌 ${targetName}, un réflexe de cette vie vient d'un savoir ancien.`,
          `🌌 ${targetName}, autrefois, ton statut était ${pick(pastStatuses, 44)}.`,
          `🌌 ${targetName}, un souvenir fugace refera surface au bon moment.`,
          `🌌 ${targetName}, tu avais laissé derrière toi ${pick(pastTraces, 45)}.`,
          `🌌 ${targetName}, un ancien rival pourrait devenir un allié.`,
          `🌌 ${targetName}, tu as jadis contribué à bâtir ${pick(pastBuilds, 46)}.`
        ]
      };

      const finalMessage =
        `🔮 ${targetName}, voici ce que dit ton destin...\n\n` +
        `${pick(predictions.death, 101)}\n\n` +
        `${pick(predictions.child, 102)}\n\n` +
        `${pick(predictions.love, 103)}\n\n` +
        `${pick(predictions.talent, 104)}\n\n` +
        `${pick(predictions.luck, 105)}\n\n` +
        `${pick(predictions.wealth, 106)}\n\n` +
        `${pick(predictions.pastLife, 107)}\n\n` +
        `✨ Le destin reste modulable : tes choix façonnent la suite ✨`;

      return api.sendMessage(finalMessage, event.threadID, event.messageID);
    } catch (error) {
      console.error("Erreur calcul destin (destin):", error);
      return api.sendMessage(
        "🔮 Impossible de lire le destin pour le moment, réessaie plus tard.",
        event.threadID,
        event.messageID
      );
    }
  }
};
