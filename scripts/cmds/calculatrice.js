
module.exports.config = {
  name: "calculatrice",
  aliases: ["calc"],
  version: "1.0.0",
  hasPermssion: 0,
  credits: "PEDRI",
  description: "Calculatrice intelligente",
  commandCategory: "utility",
  usages: "[nombre] [opération] [nombre]",
  cooldowns: 2
};

module.exports.run = async function ({ api, event, args }) {
  const input = args.join("").replace(/\s/g, "");

  if (!input) {
    return api.sendMessage(
      `╭━━〔 🧮 CALCULATRICE 〕━━╮
┃
┃ 📌 Exemples :
┃ /calc 25+25
┃ /calc 100*5
┃ /calc 100/4
┃ /calc 50%
┃ /calc (20+10)*3
┃
╰━━━━━━━━━━━━━━━━━━━━╯`,
      event.threadID
    );
  }

  try {
    const tokens = input.match(/\d+(?:\.\d*)?|\.\d+|[()+\-*/%]/g);

    if (!tokens || tokens.join("") !== input) {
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

        if (op === "%") value %= right;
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

      if (tokens[pos] === "%" &&
          (pos === tokens.length - 1 || tokens[pos + 1] === ")")) {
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

    return api.sendMessage(
      `╭━━〔 🧮 CALCULATRICE 〕━━╮
┃
┃ ✏️ Calcul : ${input}
┃
┃ ✅ Résultat : ${answer}
┃
╰━━━━━━━━━━━━━━━━━━━━╯`,
      event.threadID
    );

  } catch (error) {
    return api.sendMessage(
      `❌ ERREUR DE CALCUL

Expression invalide ou division par zéro.

Exemple : /calc 25+25`,
      event.threadID
    );
  }
};
      
