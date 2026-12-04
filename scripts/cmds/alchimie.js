const axios = require("axios");

const CREATOR_NAME = "国︱PEDRI ぐ條";
const CREATOR_ID = "61593634815551";

module.exports = {
  config: {
    name: "pedri",
    version: "3.2.0",
    author: "国|PEDRI ぐ條",
    countDown: 3,
    role: 0,
    description: {
      en: "Assistant rapide et spécialisé sur l'IA, ChatGPT et les technologies d'intelligence artificielle."
    },
    category: "AI",
    guide: {
      en: "pedri [votre question]"
    }
  },

  onStart: async function ({ api, message, args, event }) {
    const question = args.join(" ").trim();
    const senderID = event?.senderID ? String(event.senderID) : "";
    const isCreator = senderID === CREATOR_ID;

    if (!question) {
      return message.reply(
        isCreator
          ? `⚽ PEDRI AI\n\nSalut Chef ${CREATOR_NAME} ! Pose-moi ta question sur l'IA ou ChatGPT.`
          : "⚽ PEDRI AI\n\n" +
              "Pose-moi une question sur l'IA, ChatGPT ou les outils d'intelligence artificielle !\n" +
              "Exemple : pedri c'est quoi ChatGPT ?\n" +
              "Tape aussi : pedri aide"
      );
    }

    const qLower = question.toLowerCase();

    // 1. Reconnaissance quand quelqu'un dit qu'il est Pedri ou le créateur (vérifiée par ID)
    const claimsToBePedri =
      /\b(je suis|c'est moi|moi c'est|i am|im)\s+(pedri|ton créateur|ton createur|le créateur|le createur|ton développeur|ton developpeur)\b/i.test(
        question
      );

    if (claimsToBePedri) {
      if (isCreator) {
        return message.reply(
          `⚽ PEDRI AI\n\n` +
            `Respect à toi, ${CREATOR_NAME} ! Ton identité est confirmée (ID vérifié). Comment puis-je t'aider aujourd'hui ?`
        );
      } else {
        return message.reply(
          `⚽ PEDRI AI\n\n` +
            `Désolé, ton ID ne correspond pas à celui de mon vrai créateur ${CREATOR_NAME} ! Mais je peux quand même t'aider sur l'IA et ChatGPT.`
        );
      }
    }

    // 2. Questions sur le créateur / développeur
    if (
      qLower.includes("créateur") ||
      qLower.includes("createur") ||
      qLower.includes("qui t'a créé") ||
      qLower.includes("qui t'a cree") ||
      qLower.includes("qui t'a conçu") ||
      qLower.includes("qui t'a concu") ||
      qLower.includes("développeur") ||
      qLower.includes("developpeur") ||
      qLower.includes("qui es-tu") ||
      qLower.includes("qui est tu")
    ) {
      return message.reply(
        `⚽ PEDRI AI\n\n` +
          `J'ai été conçu par mon créateur et développeur ${CREATOR_NAME} et je suis là pour vous aider`
      );
    }

    // 3. Réponses automatiques rapides : Aide / Commandes
    if (qLower === "aide" || qLower === "help" || qLower === "menu") {
      return message.reply(
        "⚽ PEDRI AI — GUIDE RAPIDE\n\n" +
          "• pedri c'est quoi ChatGPT ?\n" +
          "• pedri explique le prompt engineering\n" +
          "• pedri différence entre IA générative et Machine Learning\n" +
          "• pedri qui est ton créateur ?\n\n" +
          "Spécialité : IA, ChatGPT, LLM, prompts et outils IA."
      );
    }

    // 4. Réponses automatiques rapides : Salutations (personnalisée pour toi)
    if (
      /^(salut|bonjour|bonsoir|coucou|yo|hello|hi|salam)[\s!?.]*$/i.test(
        question
      )
    ) {
      return message.reply(
        isCreator
          ? `⚽ PEDRI AI\n\nSalut mon créateur ${CREATOR_NAME} ! Prêt à bosser sur l'IA ?`
          : `⚽ PEDRI AI\n\nSalut ! Prêt à explorer l'intelligence artificielle et ChatGPT ? Pose-moi ta question !`
      );
    }

    // 5. Réponses automatiques rapides : Remerciements
    if (
      /^(merci|merci beaucoup|thanks|thank you|mrc)[\s!?.]*$/i.test(question)
    ) {
      return message.reply(
        isCreator
          ? `⚽ PEDRI AI\n\nToujours à ton service, ${CREATOR_NAME} !`
          : "⚽ PEDRI AI\n\nAvec plaisir ! Si tu as d'autres questions sur l'IA ou ChatGPT, je suis là."
      );
    }

    // 6. Réponse automatique rapide : Définition express de ChatGPT
    if (
      /^(c'est quoi chatgpt|quest ce que chatgpt|qu'est-ce que chatgpt|chatgpt c'est quoi)[\s?!.]*$/i.test(
        qLower
      )
    ) {
      return message.reply(
        "⚽ PEDRI AI\n\n" +
          "ChatGPT est un assistant conversationnel basé sur l'intelligence artificielle (modèles de langage / LLM) développé par OpenAI. " +
          "Il peut rédiger du texte, expliquer des concepts, aider au code, résumer, traduire et structurer des idées."
      );
    }

    // 7. Envoi du message "Pedri réfléchit..." puis modification avec la réponse
    let waitingMsg = null;
    try {
      waitingMsg = await message.reply(
        isCreator
          ? `⚽ Pedri réfléchit pour toi, ${CREATOR_NAME}...`
          : "⚽ Pedri réfléchit..."
      );
    } catch (e) {
      // Si l'envoi initial échoue, on continue quand même vers l'API
    }

    const sendOrEdit = async (finalText) => {
      if (waitingMsg && waitingMsg.messageID && typeof api?.editMessage === "function") {
        try {
          await api.editMessage(finalText, waitingMsg.messageID);
          return;
        } catch (editErr) {
          // Si Facebook bloque editMessage, on envoie une réponse normale
        }
      }
      return message.reply(finalText);
    };

    try {
      const prompt =
        "Tu es PEDRI AI, un expert clair, précis et rapide spécialisé uniquement sur l'intelligence artificielle, ChatGPT, les LLM, le prompt engineering et les outils IA. " +
        `Si on te demande ton créateur ou développeur, réponds : J'ai été conçu par mon créateur et développeur ${CREATOR_NAME} et je suis là pour vous aider. ` +
        "Si une question sort du domaine de l'IA, ramène poliment la discussion vers l'IA ou ChatGPT. " +
        "Donne des réponses bien structurées, concrètes, utiles et directes en français, sans bavardage inutile.\n\n" +
        "Question : " +
        question;

      const res = await axios.get("https://vexa-ai.pages.dev/query", {
        params: {
          q: prompt,
          model: "vexa"
        },
        timeout: 30000
      });

      const data = res.data;

      if (!data || !data.success || !data.response) {
        throw new Error((data && data.error) || "Réponse invalide de l'API");
      }

      await sendOrEdit("⚽ PEDRI AI\n\n" + String(data.response).trim());
    } catch (error) {
      console.error(
        "PEDRI ERROR:",
        error.response?.data || error.message
      );

      if (error.code === "ECONNABORTED") {
        return sendOrEdit(
          "⚡ PEDRI AI\n\nLa requête a pris trop de temps. Reformule ta question plus brièvement et réessaie."
        );
      }

      return sendOrEdit(
        "❌ PEDRI AI\n\nImpossible de répondre pour le moment. Réessaie plus tard."
      );
    }
  }
};
