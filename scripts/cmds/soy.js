const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

const VOIX_HOMMES_SE = {
  fr: ["Henri", "Mathieu", "Nicolas", "Antoine"],
  en: ["Brian", "Justin", "Matthew", "Russell", "Joey"],
  es: ["Enrique", "Miguel"],
  de: ["Hans", "Daniel"],
  it: ["Giorgio", "Matteo"]
};

const VOIX_HOMMES_TIKTOK = {
  fr: "fr_002",
  en: "en_us_006",
  es: "es_002",
  de: "de_001",
  it: "it_001"
};

// Détection automatique simple et rapide de la langue
function detecterLangue(texte) {
  const t = ` ${texte.toLowerCase().replace(/[^\p{L}\s']/gu, " ")} `;

  const scores = {
    fr: 0,
    en: 0,
    es: 0,
    de: 0,
    it: 0
  };

  // Indices de caractères spéciaux
  if (/[àâçéèêëîïôùûüÿœ]/i.test(texte)) scores.fr += 2;
  if (/[ñ¿¡]/i.test(texte)) scores.es += 4;
  if (/[äöüß]/i.test(texte)) scores.de += 4;

  // Mots fréquents par langue
  const mots = {
    fr: [" je ", " tu ", " il ", " elle ", " nous ", " vous ", " ils ", " elles ", " bonjour ", " salut ", " merci ", " comment ", " quoi ", " pour ", " avec ", " dans ", " est ", " suis ", " fais ", " veux ", " mon ", " ton ", " son ", " les ", " des ", " une "],
    en: [" i ", " you ", " he ", " she ", " we ", " they ", " hello ", " hi ", " thanks ", " thank ", " how ", " what ", " why ", " where ", " for ", " with ", " is ", " am ", " are ", " my ", " your ", " the ", " and ", " this ", " that "],
    es: [" yo ", " tú ", " tu ", " él ", " ella ", " nosotros ", " vosotros ", " ellos ", " hola ", " gracias ", " cómo ", " como ", " qué ", " que ", " por ", " con ", " para ", " estoy ", " eres ", " mi ", " los ", " las ", " una "],
    de: [" ich ", " du ", " er ", " sie ", " wir ", " ihr ", " hallo ", " danke ", " wie ", " was ", " warum ", " für ", " mit ", " ist ", " bin ", " mein ", " dein ", " der ", " die ", " das ", " und "],
    it: [" io ", " tu ", " lui ", " lei ", " noi ", " voi ", " loro ", " ciao ", " grazie ", " come ", " cosa ", " perché ", " per ", " con ", " sono ", " sei ", " mio ", " tuo ", " il ", " la ", " gli ", " una "]
  };

  for (const [lang, listeMots] of Object.entries(mots)) {
    for (const mot of listeMots) {
      if (t.includes(mot)) {
        scores[lang] += 2;
      }
    }
  }

  let meilleureLangue = "fr";
  let meilleurScore = 0;

  for (const [lang, score] of Object.entries(scores)) {
    if (score > meilleurScore) {
      meilleurScore = score;
      meilleureLangue = lang;
    }
  }

  return meilleureLangue;
}

async function essayerStreamElements(voix, texte) {
  const url = `https://api.streamelements.com/kappa/v2/speech?voice=${encodeURIComponent(voix)}&text=${encodeURIComponent(texte)}`;
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 15000,
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "Accept": "*/*"
    }
  });
  const buf = Buffer.from(res.data);
  if (!buf.length || buf.length < 200) {
    throw new Error(`Réponse audio vide ou invalide pour ${voix}`);
  }
  return buf;
}

async function essayerTikTok(voixId, texte) {
  const endpoints = [
    "https://tiktok-tts.weilnet.workers.dev/api/generation",
    "https://tiktoktts.com/api/generation"
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await axios.post(
        endpoint,
        { text: texte, voice: voixId },
        {
          timeout: 15000,
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0"
          }
        }
      );
      const b64 = res.data?.data || res.data?.audio;
      if (b64 && typeof b64 === "string") {
        const buf = Buffer.from(b64, "base64");
        if (buf.length > 200) return buf;
      }
    } catch (_) {
      // Essaie l'endpoint suivant
    }
  }
  throw new Error("TikTok TTS indisponible");
}

async function baisserTonaliteAvecFFmpeg(inputPath, outputPath, semitones = -5) {
  const factor = Math.pow(2, semitones / 12);
  await execFileAsync("ffmpeg", [
    "-y",
    "-i", inputPath,
    "-af", `asetrate=24000*${factor},aresample=24000,atempo=${1 / factor}`,
    outputPath
  ], { timeout: 20000 });
}

module.exports = {
  config: {
    name: "soy",
    aliases: ["vochomme", "vh", "malevoice"],
    version: "2.1",
    author: "国︱PEDRI ぐ條",
    countDown: 2,
    role: 0,
    shortDescription: "Envoyer un message vocal (voix d'homme)",
    longDescription: "Détecte la langue et génère un message vocal masculin dans cette langue",
    category: "Voice Generator",
    guide: {
      fr: "{pn} [langue: fr/en/es/de/it] <texte>\nExemple : {pn} Hello, how are you today?",
      en: "{pn} [lang: fr/en/es/de/it] <text>"
    }
  },

  onStart: async function ({ message, args, event }) {
    const cacheDir = path.join(process.cwd(), "cache");
    const stamp = `${event.senderID || "user"}_${Date.now()}`;
    const rawMp3 = path.join(cacheDir, `soy_raw_${stamp}.mp3`);
    const pitchMp3 = path.join(cacheDir, `soy_male_${stamp}.mp3`);

    try {
      if (!args || !args.length) {
        return message.reply("❌ Écris un texte à convertir en vocal !");
      }

      const languesConnues = Object.keys(VOIX_HOMMES_SE);
      let lngForcee = null;

      if (languesConnues.includes(args[0].toLowerCase())) {
        lngForcee = args.shift().toLowerCase();
      }

      const texte = args.join(" ").trim();
      if (!texte) {
        return message.reply("❌ Écris un texte à convertir en vocal !");
      }
      if (texte.length > 350) {
        return message.reply("❌ Texte trop long (350 caractères maximum).");
      }

      const lng = lngForcee || detecterLangue(texte);

      await fs.ensureDir(cacheDir);

      let audioBuffer = null;
      let forcePitchDown = false;

      // 1. Essaie les voix masculines StreamElements dans la langue détectée/choisie
      const candidatsSE = VOIX_HOMMES_SE[lng] || VOIX_HOMMES_SE.fr;
      for (const voix of candidatsSE) {
        try {
          audioBuffer = await essayerStreamElements(voix, texte);
          break;
        } catch (_) {
          // Passe à la voix suivante
        }
      }

      // 2. Sinon essaie les voix masculines TikTok TTS dans cette langue
      if (!audioBuffer) {
        const voixTT = VOIX_HOMMES_TIKTOK[lng] || VOIX_HOMMES_TIKTOK.fr;
        try {
          audioBuffer = await essayerTikTok(voixTT, texte);
        } catch (_) {
          // Passe au repli final
        }
      }

      // 3. Dernier recours : Google TTS dans cette langue + réglage grave ffmpeg
      if (!audioBuffer) {
        const googleUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lng)}&client=tw-ob&q=${encodeURIComponent(texte)}`;
        const gRes = await axios.get(googleUrl, {
          responseType: "arraybuffer",
          timeout: 15000,
          headers: { "User-Agent": "Mozilla/5.0" }
        });
        audioBuffer = Buffer.from(gRes.data);
        forcePitchDown = true;
      }

      await fs.writeFile(rawMp3, audioBuffer);

      let finalPath = rawMp3;
      if (forcePitchDown) {
        try {
          await baisserTonaliteAvecFFmpeg(rawMp3, pitchMp3, -5);
          finalPath = pitchMp3;
        } catch (_) {
          // Garde rawMp3 si ffmpeg n'est pas installé
        }
      }

      await message.reply({
        body: "",
        attachment: fs.createReadStream(finalPath)
      });
    } catch (error) {
      console.error("Erreur commande soy :", error?.response?.status || error?.message || error);
      return message.reply("❌ Impossible de générer le vocal.");
    } finally {
      setTimeout(() => {
        fs.remove(rawMp3).catch(() => {});
        fs.remove(pitchMp3).catch(() => {});
      }, 2000);
    }
  }
};
    
