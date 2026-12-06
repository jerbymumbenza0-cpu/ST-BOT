module.exports = {
  config: {
    name: "calculatrice",
    aliases: ["calc", "math"],
    version: "1.2.0",
    author: "国︱PEDRI ぐ條",
    countDown: 2,
    role: 0,
    shortDescription: {
      fr: "Calculatrice intelligente",
      en: "Smart calculator"
    },
    longDescription: {
      fr: "Effectue des calculs avec parenthèses, pourcentages et priorités opératoires",
      en: "Evaluates math expressions with parentheses, percentages, and operator precedence"
    },
    category: "utility",
    guide: {
      fr: "{pn} <expression>\nExemples :\n• {pn} 25+25\n• {pn} 100×5\n• {pn} 100÷4\n• {pn} 50%\n• {pn} (20+10)×3",
      en: "{pn} <expression>"
    }
  },

  onStart: async function ({ args, message }) {
    const rawInput = (args || []).join("").replace(/\s+/g, "");

    if (!rawInput) {
      return message.reply(
        `╭━━〔 🧮 CALCULATRICE 〕━━╮
┃
┃ 📌 Exemples :
┃ /calc 25+25
┃ /calc 100×5
┃ /calc 100÷4
┃ /calc 50%
┃ /calc (20+10)×3
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
      );
    }

    const normalizedInput = rawInput
      .replace(/[×xX*]/g, "*")
      .replace(/[÷/]/g, "/");

    const displayExpression = normalizedInput
      .replace(/\*/g, "×")
      .replace(/\//g, "÷");

    try {
      const tokens = normalizedInput.match(/\d+(?:\.\d*)?|\.\d+|[()+\-*/%]/g);

      if (!tokens || tokens.join("") !== normalizedInput) {
        throw new Error("Expression invalide");
      }

      let pos = 0;

      function expression() {
        let value = term();

        while (tokens[pos] === "+" || tokens[pos] === "-") {
          const op = tokens[pos++];
          const right = term();
          value = op === "+" ? value + right : value - right;
        }

        return value;
      }

      function term() {
        let value = factor();

        while (["*", "/", "%"].includes(tokens[pos])) {
          const op = tokens[pos++];
          const right = factor();

          if (op === "*") value *= right;

          if (op === "/") {
            if (right === 0) throw new Error("Division par zéro");
            value /= right;
          }

          if (op === "%") {
            if (right === 0) throw new Error("Modulo par zéro");
            value %= right;
          }
        }

        return value;
      }

      function factor() {
        if (tokens[pos] === "-") {
          pos++;
          return -factor();
        }

        if (tokens[pos] === "+") {
          pos++;
          return factor();
        }

        let value;

        if (tokens[pos] === "(") {
          pos++;
          value = expression();

          if (tokens[pos++] !== ")") {
            throw new Error("Parenthèse manquante");
          }
        } else {
          const token = tokens[pos++];

          if (!token || !/^(\d+(\.\d*)?|\.\d+)$/.test(token)) {
            throw new Error("Nombre invalide");
          }

          value = Number(token);
        }

        if (
          tokens[pos] === "%" &&
          (pos === tokens.length - 1 || tokens[pos + 1] === ")")
        ) {
          pos++;
          value /= 100;
        }

        return value;
      }

      const result = expression();

      if (pos !== tokens.length || !Number.isFinite(result)) {
        throw new Error("Expression invalide");
      }

      const answer = Number(result.toPrecision(12));

      return message.reply(
        `╭━━〔 🧮 CALCULATRICE 〕━━╮
┃
┃ ✏️ Calcul : ${displayExpression}
┃
┃ ✅ Résultat : ${answer}
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
      );
    } catch (_) {
      return message.reply(
        `❌ ERREUR DE CALCUL

Expression invalide ou division par zéro.

Exemple : /calc 25+25`
      );
    }
  }
};
            
