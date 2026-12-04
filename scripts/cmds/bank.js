const title = "🏦| 𝗣𝗲𝗱𝗿𝗼𝗕𝗮𝗻𝗸 v1.0";
const API_BASE = "https://secure-bank-api.vercel.app";

function cleanUrl(base, endpoint) {
  const b = String(base || API_BASE).replace(/\/+$/, "");
  const e = String(endpoint || "").replace(/^\/+/, "");
  return `${b}/${e}`;
}

function formatMoney(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n.toLocaleString("fr-FR") : "0";
}

async function httpRequest(url, options = {}) {
  let fetchFn = globalThis.fetch;
  if (typeof fetchFn !== "function") {
    try {
      const mod = await import("node-fetch");
      fetchFn = mod.default;
    } catch (_) {
      throw new Error("Fetch indisponible dans cet environnement Node.js");
    }
  }
  const res = await fetchFn(url, options);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch (_) {
    throw new Error(`Réponse API invalide (HTTP ${res.status})`);
  }
  if (!res.ok && json && typeof json === "object" && json.success === undefined) {
    throw new Error(json.message || `Erreur HTTP ${res.status}`);
  }
  return json;
}
async function getSafeUser(usersData, senderID) {
  if (!usersData || typeof usersData.get !== "function") {
    return { name: "Utilisateur", money: 0 };
  }
  const raw = (await usersData.get(senderID).catch(() => null)) || {};
  const rawMoney = raw?.money ?? raw?.data?.money ?? 0;
  const money = Number.isFinite(Number(rawMoney)) ? Math.max(0, Number(rawMoney)) : 0;
  const name = raw?.name || raw?.userName || raw?.data?.name || "Utilisateur";
  return { ...raw, name, money };
}

async function updateUserMoney(usersData, senderID, newMoney) {
  if (!usersData || typeof usersData.set !== "function") return;
  const clamped = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Number(newMoney) || 0));
  if (typeof usersData.get === "function") {
    const current = (await usersData.get(senderID).catch(() => null)) || {};
    if (current && typeof current === "object" && current.data && typeof current.data === "object") {
      await usersData.set(senderID, { ...current, data: { ...current.data, money: clamped } });
      return;
    }
    await usersData.set(senderID, { ...current, money: clamped });
    return;
  }
  await usersData.set(senderID, { money: clamped });
}

const bankHandlers = {
  showHelp: async function (message, usersData, senderID) {
    const userData = await getSafeUser(usersData, senderID);
    const helpText = `${title}\n━━━━━━━━━━━━━\nBonjour ${userData.name} ! Choisissez votre service :\n\n💰 BANQUE DE BASE\n• pedrobank balance - Voir le solde du compte\n• pedrobank deposit <montant> - Déposer de l'argent\n• pedrobank withdraw <montant> - Retirer de l'argent\n• pedrobank interest - Collecter les intérêts quotidiens\n• pedrobank history - Voir l'historique des transactions\n• pedrobank leaderboard - Voir les meilleurs utilisateurs\n\n💳 CARTE DE DÉBIT\n• pedrobank card create - Créer une carte de débit\n• pedrobank card deposit <montant> - Déposer sur la carte\n• pedrobank card withdraw <montant> - Retirer de la carte\n\n📈 INVESTISSEMENTS\n• pedrobank stocks list - Voir les actions disponibles\n• pedrobank stocks buy <symbole> <parts> - Acheter des actions\n• pedrobank stocks sell <symbole> <parts> - Vendre des actions\n\n₿ CRYPTOMONNAIE\n• pedrobank crypto list - Voir les cryptos disponibles\n• pedrobank crypto buy <nom> <montant> - Acheter des cryptos\n• pedrobank crypto sell <nom> <montant> - Vendre des cryptos\n\n🎰 LOTERIE\n• pedrobank lottery info - Voir les infos de la loterie\n• pedrobank lottery buy <numéro> - Acheter un ticket (1-100)\n\n━━━━━━━━━━━━━\nCommencez avec \`pedrobank balance\` pour voir votre compte !`;
    return message.reply(helpText);
  },

  showBalance: async function (message, senderID, usersData) {
    try {
      const data = await httpRequest(cleanUrl(API_BASE, `/balance/${senderID}`));
      const userData = await getSafeUser(usersData, senderID);
      if (data && data.success && data.data) {
        const d = data.data;
        const txt = `${title}\n━━━━━━━━━━━━━\nBonjour ${userData.name} !\n\n💳 APERÇU DE VOTRE COMPTE\n\n💰 ACTIFS LIQUIDES\n• Espèces en portefeuille (bot): $${formatMoney(userData.money)}\n• Espèces (banque): $${formatMoney(d.cash)}\n• Compte bancaire: $${formatMoney(d.bank)}\n• Carte de débit: $${formatMoney(d.card)}\n\n📊 PORTEFEUILLE D'INVESTISSEMENT\n• Actions: $${formatMoney(d.stocks)}\n• Cryptomonnaies: $${formatMoney(d.crypto)}\n\n💎 RÉSUMÉ DU COMPTE\n• Patrimoine net: $${formatMoney(d.totalAssets)}\n• Score de crédit: ${d.creditScore ?? "N/A"}/850\n• Tickets de loterie: ${d.lotteryTickets ?? 0} actifs\n• ID du compte: ${d.userId || senderID}\n\n💡 ASTUCE: Diversifiez votre portefeuille avec des actions et des cryptos !`;
        return message.reply(txt);
      }
      return message.reply(`${title}\n\n❌ ${data?.message || "Impossible de lire le solde."}`);
    } catch (error) {
      console.error("Balance error:", error);
      return message.reply(`${title}\n\n❌ Erreur lors de la récupération du solde.`);
    }
  },
    deposit: async function (message, args, usersData, senderID) {
    const amount = parseInt(args[1], 10);
    if (!Number.isFinite(amount) || amount <= 0) {
      return message.reply(`${title}\n\n❌ Veuillez entrer un montant valide à déposer.`);
    }
    try {
      const currentUserData = await getSafeUser(usersData, senderID);
      if (currentUserData.money < amount) {
        return message.reply(`${title}\n\nBonjour ${currentUserData.name} !\n\n❌ Fonds insuffisants dans votre portefeuille. Vous avez $${formatMoney(currentUserData.money)}, mais il vous faut $${formatMoney(amount)}.`);
      }
      const data = await httpRequest(cleanUrl(API_BASE, "/deposit"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: senderID, amount })
      });
      if (data && data.success) {
        const newMoney = Math.max(0, currentUserData.money - amount);
        await updateUserMoney(usersData, senderID, newMoney);
        const bonusMessage = Number(data.depositInterest) > 0 ? `\n💰 Intérêts bonus: $${formatMoney(data.depositInterest)}` : "";
        return message.reply(`${title}\n\nBonjour ${currentUserData.name} !\n\n✅ ${data.message || "Dépôt effectué"}${bonusMessage}\nPortefeuille: $${formatMoney(newMoney)} | Banque: $${formatMoney(data.newBank)}`);
      }
      return message.reply(`${title}\n\n❌ ${data?.message || "Dépôt refusé."}`);
    } catch (error) {
      console.error("Deposit error:", error);
      return message.reply(`${title}\n\n❌ Erreur lors du traitement du dépôt. Veuillez réessayer.`);
    }
  },

  withdraw: async function (message, args, usersData, senderID) {
    const amount = parseInt(args[1], 10);
    if (!Number.isFinite(amount) || amount <= 0) {
      return message.reply(`${title}\n\n❌ Veuillez entrer un montant valide à retirer.`);
    }
    try {
      const balanceData = await httpRequest(cleanUrl(API_BASE, `/balance/${senderID}`));
      if (!balanceData || !balanceData.success || !balanceData.data) {
        return message.reply(`${title}\n\n❌ Erreur d'accès à votre compte bancaire.`);
      }
      const bankBalance = Number(balanceData.data.bank || 0);
      const gstAmount = Math.floor(amount * 0.02);
      const totalNeeded = amount + gstAmount;
      if (bankBalance < totalNeeded) {
        return message.reply(`${title}\n\n❌ Solde bancaire insuffisant. Vous avez $${formatMoney(bankBalance)} mais il vous faut $${formatMoney(totalNeeded)} (incluant $${formatMoney(gstAmount)} de taxe).`);
      }
      const data = await httpRequest(cleanUrl(API_BASE, "/withdraw"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: senderID, amount })
      });
      if (data && data.success) {
        const currentUserData = await getSafeUser(usersData, senderID);
        const newMoney = Math.min(Number.MAX_SAFE_INTEGER, currentUserData.money + amount);
        await updateUserMoney(usersData, senderID, newMoney);
        const gstMessage = Number(data.gstAmount) > 0 ? `\n💸 Taxe déduite: $${formatMoney(data.gstAmount)}` : "";
        return message.reply(`${title}\n\nBonjour ${currentUserData.name} !\n\n✅ ${data.message || "Retrait effectué"}${gstMessage}\nPortefeuille: $${formatMoney(newMoney)} | Banque: $${formatMoney(data.newBank)}`);
      }
      return message.reply(`${title}\n\n❌ ${data?.message || "Retrait refusé."}`);
    } catch (error) {
      console.error("Withdraw error:", error);
      return message.reply(`${title}\n\n❌ Erreur lors du traitement du retrait. Veuillez réessayer.`);
    }
  },

  collectInterest: async function (message, senderID) {
    try {
      const data = await httpRequest(cleanUrl(API_BASE, `/interest/collect/${senderID}`), { method: "POST" });
      if (data && data.success) {
        return message.reply(`${title}\n\n💰 Intérêts collectés ! Vous avez gagné $${formatMoney(data.interest)} après ${data.hoursWaited ?? 0} heures d'attente.\nNouveau solde bancaire: $${formatMoney(data.newBank)}`);
      }
      return message.reply(`${title}\n\n❌ ${data?.message || "Aucun intérêt disponible."}`);
    } catch (error) {
      console.error("Interest error:", error);
      return message.reply(`${title}\n\n❌ Erreur lors de la collecte des intérêts.`);
    }
  },

  showLeaderboard: async function (message, api) {
    try {
      const data = await httpRequest(cleanUrl(API_BASE, "/leaderboard"));
      if (data && data.success && Array.isArray(data.leaderboard)) {
        let leaderboardText = `${title}\n\n🏆 CLASSEMENT DES JOUEURS LES PLUS RICHES\n━━━━━━━━━━\n\n`;
        const userIds = data.leaderboard.map((u) => u.userId).filter(Boolean);
        let userInfos = {};
        try {
          if (api && typeof api.getUserInfo === "function" && userIds.length > 0) {
            userInfos = (await api.getUserInfo(userIds)) || {};
          }
        } catch (_) {}
        data.leaderboard.forEach((user, index) => {
          const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `${index + 1}.`;
          const userName = userInfos[user.userId]?.name || "Utilisateur inconnu";
          leaderboardText += `${medal} ${userName}\n   🆔 UID: ${user.userId}\n   📅 Inscrit le: ${user.createdDate || "N/A"}\n   💎 Actifs totaux: $${formatMoney(user.totalAssets)}\n   💰 Espèces: $${formatMoney(user.cash)}\n   🏦 Banque: $${formatMoney(user.bank)}\n   💳 Carte: $${formatMoney(user.card)}\n   📈 Actions: $${formatMoney(user.stocksValue)}\n   ₿ Crypto: $${formatMoney(user.cryptoValue)}\n   📊 Crédit: ${user.creditScore ?? "N/A"}\n━━━━━━━━━━\n\n`;
        });
        leaderboardText += `💡 ASTUCE: Investissez dans les actions et les cryptos pour grimper dans le classement !`;
        return message.reply(leaderboardText.trim());
      }
      return message.reply(`${title}\n\n❌ ${data?.message || "Classement indisponible."}`);
    } catch (error) {
      console.error("Leaderboard error:", error);
      return message.reply(`${title}\n\n❌ Erreur lors de la récupération du classement.`);
    }
  },
          handleCard: async function (message, args, usersData, senderID) {
    const action = args[1]?.toLowerCase();
    const amount = parseInt(args[2], 10);
    if (action === "create") {
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/card/create"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: senderID })
        });
        if (data && data.success) {
          return message.reply(`${title}\n\n✅ Carte de débit créée !\nNuméro de carte: ${data.cardNumber}\nLimite quotidienne: $${formatMoney(data.dailyLimit)}`);
        }
        return message.reply(`${title}\n\n❌ ${data?.message || "Impossible de créer la carte."}`);
      } catch (error) {
        console.error("Card create error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de la création de la carte.`);
      }
    }
    if (action === "deposit") {
      if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${title}\n\n❌ Veuillez entrer un montant valide.`);
      const currentUserData = await getSafeUser(usersData, senderID);
      if (currentUserData.money < amount) return message.reply(`${title}\n\n❌ Fonds insuffisants dans le portefeuille.`);
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/card/deposit"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: senderID, amount })
        });
        if (data && data.success) {
          const newMoney = Math.max(0, currentUserData.money - amount);
          await updateUserMoney(usersData, senderID, newMoney);
          return message.reply(`${title}\n\n✅ Dépôt de $${formatMoney(amount)} sur la carte effectué.\nSolde de la carte: $${formatMoney(data.newCardBalance)}`);
        }
        return message.reply(`${title}\n\n❌ ${data?.message || "Dépôt carte refusé."}`);
      } catch (error) {
        console.error("Card deposit error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors du dépôt sur la carte.`);
      }
    }
    if (action === "withdraw") {
      if (!Number.isFinite(amount) || amount <= 0) return message.reply(`${title}\n\n❌ Veuillez entrer un montant valide.`);
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/card/withdraw"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: senderID, amount })
        });
        if (data && data.success) {
          const currentUserData = await getSafeUser(usersData, senderID);
          const newMoney = Math.min(Number.MAX_SAFE_INTEGER, currentUserData.money + amount);
          await updateUserMoney(usersData, senderID, newMoney);
          return message.reply(`${title}\n\n✅ Retrait de $${formatMoney(amount)} de la carte effectué.\nPortefeuille: $${formatMoney(newMoney)}`);
        }
        return message.reply(`${title}\n\n❌ ${data?.message || "Retrait carte refusé."}`);
      } catch (error) {
        console.error("Card withdraw error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors du retrait de la carte.`);
      }
    }
    return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank card <create/deposit/withdraw> [montant]\``);
  },

  handleStocks: async function (message, args, usersData, senderID) {
    const action = args[1]?.toLowerCase();
    if (action === "list") {
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/stocks/list"));
        if (data && data.success && Array.isArray(data.stocks)) {
          let stockList = `${title}\n\n📈 MARCHÉ BOURSIER - POTENTIEL DE GAIN ÉLEVÉ\n━━━━━━━━━━\n\n`;
          data.stocks.forEach((stock) => {
            const mult = Number(stock.multiplier || 1);
            const vol = Number(stock.volatility || 0);
            stockList += `${stock.trend || "📊"} ${stock.symbol}: $${formatMoney(stock.price)}\n   💰 Multiplicateur de gain: ${mult}x\n   📊 Volatilité: ${(vol * 100).toFixed(1)}%\n   🎯 Potentiel: ${mult > 2 ? "ÉLEVÉ" : mult > 1.5 ? "MOYEN" : "STABLE"}\n\n`;
          });
          stockList += `💡 CONSEILS:\n• Multiplicateurs élevés = Plus de potentiel de profit\n• Prix bas = Point d'entrée facile\n• Vérifiez les tendances avant d'acheter\n\nUtilisation:\n• pedrobank stocks buy <symbole> <parts>\n• pedrobank stocks sell <symbole> <parts>`;
          return message.reply(stockList.trim());
        }
        return message.reply(`${title}\n\n❌ ${data?.message || "Actions indisponibles."}`);
      } catch (error) {
        console.error("Stocks list error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de la récupération des actions.`);
      }
    }
    const symbol = args[2]?.toUpperCase();
    const shares = parseInt(args[3], 10);
    if (action === "buy") {
      if (!symbol || !Number.isFinite(shares) || shares <= 0) return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank stocks buy <symbole> <parts>\``);
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/stocks/buy"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: senderID, symbol, shares })
        });
        if (data && data.success) return message.reply(`${title}\n\n✅ Achat de ${data.shares} parts de ${data.symbol} pour $${formatMoney(data.totalCost)}`);
        return message.reply(`${title}\n\n❌ ${data?.message || "Achat d'actions impossible."}`);
      } catch (error) {
        console.error("Stocks buy error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de l'achat d'actions.`);
      }
    }
    if (action === "sell") {
      if (!symbol || !Number.isFinite(shares) || shares <= 0) return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank stocks sell <symbole> <parts>\``);
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/stocks/sell"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: senderID, symbol, shares })
        });
        if (data && data.success) return message.reply(`${title}\n\n✅ Vente de ${data.shares} parts de ${data.symbol} pour $${formatMoney(data.totalValue)}`);
        return message.reply(`${title}\n\n❌ ${data?.message || "Vente d'actions impossible."}`);
      } catch (error) {
        console.error("Stocks sell error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de la vente d'actions.`);
      }
    }
    return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank stocks <list/buy/sell>\``);
  },
        handleCrypto: async function (message, args, usersData, senderID) {
    const action = args[1]?.toLowerCase();
    if (action === "list") {
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/crypto/list"));
        if (data && data.success && Array.isArray(data.cryptos)) {
          let cryptoList = `${title}\n\n₿ CRYPTOMONNAIES - POTENTIEL ÉNORME\n━━━━━━━━━━\n\n`;
          data.cryptos.forEach((crypto) => {
            const mult = Number(crypto.multiplier || 1);
            const vol = Number(crypto.volatility || 0);
            const price = Number(crypto.price || 0);
            cryptoList += `${crypto.trend || "₿"} ${String(crypto.name || "").toUpperCase()} (${crypto.symbol}): $${price.toFixed(3)}\n   🚀 Multiplicateur de gain: ${mult}x\n   📊 Volatilité: ${(vol * 100).toFixed(1)}%\n   🎯 Niveau de risque: ${mult > 2.5 ? "EXTRÊME" : mult > 2 ? "ÉLEVÉ" : "MOYEN"}\n\n`;
          });
          cryptoList += `💡 CONSEILS CRYPTO:\n• Multiplicateurs élevés = Risque/récompense élevé\n• DOGE a une volatilité extrême pour de gros gains\n• Commencez petit, réinvestissez les profits\n\nUtilisation:\n• pedrobank crypto buy <nom> <montant>\n• pedrobank crypto sell <nom> <montant>`;
          return message.reply(cryptoList.trim());
        }
        return message.reply(`${title}\n\n❌ ${data?.message || "Cryptos indisponibles."}`);
      } catch (error) {
        console.error("Crypto list error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de la récupération des cryptos.`);
      }
    }
    const cryptoName = args[2]?.toLowerCase();
    const amount = parseFloat(args[3]);
    if (action === "buy") {
      if (!cryptoName || !Number.isFinite(amount) || amount <= 0) return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank crypto buy <nom> <montant>\``);
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/crypto/buy"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: senderID, cryptoName, amount })
        });
        if (data && data.success) return message.reply(`${title}\n\n✅ Achat de ${data.amount} ${String(data.cryptoName || cryptoName).toUpperCase()} pour $${formatMoney(data.totalCost)}`);
        return message.reply(`${title}\n\n❌ ${data?.message || "Achat crypto impossible."}`);
      } catch (error) {
        console.error("Crypto buy error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de l'achat de cryptos.`);
      }
    }
    if (action === "sell") {
      if (!cryptoName || !Number.isFinite(amount) || amount <= 0) return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank crypto sell <nom> <montant>\``);
      try {
        const data = await httpRequest(cleanUrl(API_BASE, "/crypto/sell"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: senderID, cryptoName, amount })
        });
        if (data && data.success) return message.reply(`${title}\n\n✅ Vente de ${data.amount} ${String(data.cryptoName || cryptoName).toUpperCase()} pour $${formatMoney(data.totalValue)}`);
        return message.reply(`${title}\n\n❌ ${data?.message || "Vente crypto impossible."}`);
      } catch (error) {
        console.error("Crypto sell error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de la vente de cryptos.`);
      }
    }
    return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank crypto <list/buy/sell>\``);
  },
        handleLottery: async function (message, args, usersData, senderID) {
    const action = args[1]?.toLowerCase();
    if (action === "info") {
      try {
        const data = await httpRequest(cleanUrl(API_BASE, `/lottery/info/${senderID}`));
        if (data && data.success) {
          const txt = `${title}\n🎰 INFORMATIONS SUR LA LOTERIE\n━━━━━━━━━━\n\n💰 Cagnotte: $${formatMoney(data.prizePool)}\n🎫 Prix du ticket: $${formatMoney(data.ticketPrice)}\n🎟️ Vos tickets: ${data.userTickets ?? 0}\n⏰ Prochain tirage: ${data.nextDraw || "Bientôt"}\n\n🎯 Comment jouer:\n• Choisissez un nombre entre 1-100\n• Achetez des tickets avec \`pedrobank lottery buy <numéro>\`\n• Gagnez si votre numéro est tiré !\n\n💡 ASTUCE: Chaque ticket vous donne une chance de gagner la cagnotte !`;
          return message.reply(txt);
        }
        return message.reply(`${title}\n\n❌ ${data?.message || "Infos loterie indisponibles."}`);
      } catch (error) {
        console.error("Lottery info error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de la récupération des infos de la loterie.`);
      }
    }
    if (action === "buy") {
      const number = parseInt(args[2], 10);
      if (!Number.isFinite(number) || number < 1 || number > 100) return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank lottery buy <numéro>\` (1-100)`);
      try {
        const currentUserData = await getSafeUser(usersData, senderID);
        const data = await httpRequest(cleanUrl(API_BASE, "/lottery/buy"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: senderID, number })
        });
        if (data && data.success) {
          const ticketPrice = Number(data.ticketPrice || 0);
          if (ticketPrice > 0) {
            const newMoney = Math.max(0, currentUserData.money - ticketPrice);
            await updateUserMoney(usersData, senderID, newMoney);
          }
          return message.reply(`${title}\n\n🎫 Ticket de loterie #${data.number ?? number} acheté pour $${formatMoney(ticketPrice)} !\nCagnotte: $${formatMoney(data.prizePool)}`);
        }
        return message.reply(`${title}\n\n❌ ${data?.message || "Achat de ticket impossible."}`);
      } catch (error) {
        console.error("Lottery buy error:", error);
        return message.reply(`${title}\n\n❌ Erreur lors de l'achat du ticket de loterie.`);
      }
    }
    return message.reply(`${title}\n\n❌ Utilisation: \`pedrobank lottery <info/buy>\``);
  },

  showHistory: async function (message, senderID) {
    try {
      const data = await httpRequest(cleanUrl(API_BASE, `/transactions/${senderID}?limit=10`));
      if (data && data.success && Array.isArray(data.transactions)) {
        let historyText = `${title}\n\n📋 HISTORIQUE DES TRANSACTIONS (10 dernières)\n━━━━━━━━━━\n\n`;
        if (data.transactions.length === 0) {
          historyText += `📭 Aucune transaction trouvée\nCommencez à utiliser la banque pour voir votre historique ici !`;
        } else {
          data.transactions.forEach((tx) => {
            historyText += `${tx.icon || "•"} ${tx.description}\n   🕒 ${tx.timeAgo || ""} (${tx.date || ""})\n`;
            if (tx.type === "stock_buy" || tx.type === "stock_sell") {
              historyText += `   💹 ${tx.type === "stock_buy" ? "Investissement" : "Profit"}: $${formatMoney(tx.amount)}\n`;
            } else if (tx.type === "crypto_buy" || tx.type === "crypto_sell") {
              historyText += `   ₿ ${tx.type === "crypto_buy" ? "Investissement" : "Profit"}: $${formatMoney(tx.amount)}\n`;
            }
            historyText += `━━━━━━━━━━\n`;
          });
          historyText += `\n📊 RÉSUMÉ:\n• Total des transactions: ${data.totalTransactions ?? data.transactions.length}\n• Affichage: ${data.transactions.length} dernières transactions\n\n💡 ASTUCE: Utilisez \`pedrobank balance\` pour voir la valeur actuelle du portefeuille !`;
        }
        return message.reply(historyText.trim());
      }
      return message.reply(`${title}\n\n❌ ${data?.message || "Historique indisponible."}`);
    } catch (error) {
      console.error("History error:", error);
      return message.reply(`${title}\n\n❌ Erreur lors de la récupération de l'historique des transactions.`);
    }
  }
};

module.exports = {
  config: {
    name: "pedrobank",
    aliases: ["bank", "pbank"],
    version: "2.2",
    author: "Christus & Pedro",
    countDown: 2,
    role: 0,
    description: {
      fr: "Système bancaire PedroBank avec portefeuille, carte, bourse, crypto et loterie",
      en: "PedroBank banking system with wallet, card, stocks, crypto, and lottery"
    },
    category: "game",
    guide: {
      fr: "Utilisez {pn} help pour voir toutes les commandes",
      en: "Use {pn} help to see all commands"
    }
  },
  langs: {
    fr: { help: "Liste des commandes bancaires", success: "Succès", error: "Erreur", insufficientFunds: "Fonds insuffisants", invalidAmount: "Montant invalide" },
    en: { help: "Banking commands list", success: "Success", error: "Error", insufficientFunds: "Insufficient funds", invalidAmount: "Invalid amount" }
  },
  onStart: async function ({ message, args, event, usersData, api }) {
    const { senderID } = event;
    const command = args[0]?.toLowerCase();
    switch (command) {
      case "help":
      case undefined:
        return bankHandlers.showHelp(message, usersData, senderID);
      case "balance":
      case "bal":
        return bankHandlers.showBalance(message, senderID, usersData);
      case "deposit":
      case "dep":
        return bankHandlers.deposit(message, args, usersData, senderID);
      case "withdraw":
      case "wd":
        return bankHandlers.withdraw(message, args, usersData, senderID);
      case "interest":
        return bankHandlers.collectInterest(message, senderID);
      case "leaderboard":
      case "top":
        return bankHandlers.showLeaderboard(message, api);
      case "card":
        return bankHandlers.handleCard(message, args, usersData, senderID);
      case "stocks":
        return bankHandlers.handleStocks(message, args, usersData, senderID);
      case "crypto":
        return bankHandlers.handleCrypto(message, args, usersData, senderID);
      case "lottery":
        return bankHandlers.handleLottery(message, args, usersData, senderID);
      case "history":
      case "transactions":
        return bankHandlers.showHistory(message, senderID);
      default:
        return message.reply(`${title}\n\n❌ Commande inconnue. Utilisez \`pedrobank help\` pour voir toutes les commandes.`);
    }
  }
};
      
