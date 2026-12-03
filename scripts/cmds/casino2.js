const { createCanvas } = require("canvas");
const GIFEncoder = require("gif-encoder-2");
const fs = require("fs");
const path = require("path");

function yieldToEventLoop() {
  return new Promise((resolve) => setImmediate(resolve));
}

function renderGifBuffer({ userName, userMoney, betAmount, isWin, isJackpot, winAmount, finalReels, symbols }) {
  return new Promise((resolve, reject) => {
    // Résolution optimisée (600x450) pour éviter de bloquer le bot
    const width = 600;
    const height = 450;
    const encoder = new GIFEncoder(width, height);
    const chunks = [];

    const readStream = encoder.createReadStream();
    readStream.on("data", (chunk) => chunks.push(chunk));
    readStream.on("end", () => resolve(Buffer.concat(chunks)));
    readStream.on("error", reject);

    encoder.start();
    encoder.setRepeat(0);
    encoder.setDelay(80);
    encoder.setQuality(15);

    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");

    class Particle {
      constructor(x, y, color, isCoin) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 9;
        this.vy = Math.random() * -10 - 3;
        this.life = 1;
        this.color = color;
        this.size = Math.random() * 5 + 2;
        this.isCoin = isCoin;
      }

      update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.4;
        this.life -= 0.05;
      }

      draw(context) {
        if (this.life <= 0) return;
        context.save();
        context.globalAlpha = Math.max(0, this.life);
        context.fillStyle = this.isCoin ? "#ffd700" : this.color;
        context.beginPath();
        context.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    }

    let particles = [];
    const totalFrames = 32;
    const stopFrames = [14, 20, 26];

    (async () => {
      try {
        for (let frame = 0; frame < totalFrames; frame++) {
          ctx.fillStyle = "#120424";
          ctx.fillRect(0, 0, width, height);

          // Cadre principal
          ctx.fillStyle = "#241438";
          ctx.fillRect(25, 70, width - 50, 310);
          ctx.strokeStyle = "#8a6db1";
          ctx.lineWidth = 4;
          ctx.strokeRect(25, 70, width - 50, 310);

          // Titre
          ctx.fillStyle = "#ff3366";
          ctx.font = "bold 26px Arial";
          ctx.textAlign = "center";
          ctx.fillText("🎰 CASINO ROYALE 🎰", width / 2, 42);

          // Infos joueur et mise
          ctx.fillStyle = "#00ffcc";
          ctx.font = "bold 16px Arial";
          ctx.textAlign = "left";
          ctx.fillText(`PLAYER: ${String(userName).slice(0, 14).toUpperCase()}`, 45, 98);

          ctx.fillStyle = "#ffd700";
          ctx.textAlign = "right";
          ctx.fillText(`BET: ${betAmount.toLocaleString()}`, width - 45, 98);

          ctx.fillStyle = "#ffffff";
          ctx.font = "14px Arial";
          ctx.textAlign = "center";
          ctx.fillText(`BALANCE: ${userMoney.toLocaleString()} COINS`, width / 2, 122);

          // 3 Rouleaux
          const reelW = 145;
          const reelH = 185;
          const spacing = 22;
          const totalReelsW = reelW * 3 + spacing * 2;
          const startX = (width - totalReelsW) / 2;
          const reelY = 145;

          for (let i = 0; i < 3; i++) {
            const reelX = startX + i * (reelW + spacing);
            const stopped = frame >= stopFrames[i];
            const sym = stopped ? finalReels[i] : symbols[(frame + i * 2) % symbols.length];

            ctx.fillStyle = "#191936";
            ctx.fillRect(reelX, reelY, reelW, reelH);
            ctx.strokeStyle = stopped ? sym.color : "#4488ff";
            ctx.lineWidth = 3;
            ctx.strokeRect(reelX, reelY, reelW, reelH);

            ctx.font = stopped ? "72px Arial" : "60px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.globalAlpha = stopped ? 1 : 0.65;
            ctx.fillText(sym.emoji, reelX + reelW / 2, reelY + reelH / 2 + 4);
            ctx.globalAlpha = 1;
          }

          ctx.textBaseline = "alphabetic";

          // Résultat sur les dernières frames
          if (frame >= 27) {
            if (isWin && frame === 27) {
              for (let p = 0; p < 35; p++) {
                particles.push(
                  new Particle(
                    width / 2 + (Math.random() - 0.5) * 260,
                    340,
                    finalReels[0].color,
                    Math.random() < 0.4
                  )
                );
              }
            }

            ctx.fillStyle = "rgba(0, 0, 0, 0.88)";
            ctx.fillRect(30, 338, width - 60, 72);

            const newBalance = Math.max(0, userMoney + winAmount);
            if (isWin) {
              ctx.fillStyle = isJackpot ? "#ffd700" : "#00ff88";
              ctx.font = "bold 22px Arial";
              ctx.textAlign = "center";
              ctx.fillText(
                isJackpot ? `💰 JACKPOT +${winAmount.toLocaleString()}!` : `🎉 WIN +${winAmount.toLocaleString()}!`,
                width / 2,
                365
              );
            } else {
              ctx.fillStyle = "#ff4757";
              ctx.font = "bold 20px Arial";
              ctx.textAlign = "center";
              ctx.fillText(`😔 NO MATCH (-${betAmount.toLocaleString()})`, width / 2, 365);
            }

            ctx.fillStyle = "#ffffff";
            ctx.font = "14px Arial";
            ctx.fillText(`NEW BALANCE: ${newBalance.toLocaleString()}`, width / 2, 392);

            if (isWin) {
              particles = particles.filter((pt) => pt.life > 0);
              for (const pt of particles) {
                pt.update();
                pt.draw(ctx);
              }
            }
          }

          // Footer
          ctx.fillStyle = "#aaaaaa";
          ctx.font = "12px Arial";
          ctx.textAlign = "center";
          ctx.fillText("🎰 Casino Royale 🎰", width / 2, height - 12);

          encoder.addFrame(ctx);

          // Libère l'event loop toutes les 4 frames
          if (frame % 4 === 0) {
            await yieldToEventLoop();
          }
        }

        encoder.finish();
      } catch (err) {
        reject(err);
      }
    })();
  });
}

module.exports = {
  config: {
    name: "casino2",
    aliases: [],
    version: "2.5.0",
    author: "ST | Sheikh Tamim",
    description: "3-reel casino slot machine GIF (optimized)",
    usage: "casino2 [bet]",
    category: "game",
    role: 0,
    countDown: 5
  },

  onStart: async function ({ api, event, message, args, usersData }) {
    return runCasino({ api, event, message, args, usersData });
  },

  ST: async function ({ api, event, message, args, usersData }) {
    return runCasino({ api, event, message, args, usersData });
  }
};

async function runCasino({ api, event, message, args, usersData }) {
  const { threadID, senderID } = event || {};
  if (!threadID || !senderID) return;

  const betAmount = parseInt(args?.[0], 10) || 100;
  if (betAmount < 50 || betAmount > 50000) {
    return message.reply("❌ Mise autorisée : 50 à 50,000 coins.");
  }

  const userData = (await usersData?.get?.(senderID)) || {};
  const userMoney = Number(userData.money) || 0;

  if (userMoney < betAmount) {
    return message.reply(`❌ Solde insuffisant : ${userMoney.toLocaleString()} coins.`);
  }

  const userName = userData.name || "Player";
  let loadingMsg = null;

  try {
    loadingMsg = await message.reply("🎰 Spinning the reels...");
  } catch (_) {}

  const tempFilePath = path.join(__dirname, `casinoslot_${senderID}_${Date.now()}.gif`);

  try {
    const symbols = [
      { emoji: "🍒", name: "Cherry", value: 3, color: "#ff3366" },
      { emoji: "🍋", name: "Lemon", value: 5, color: "#ffeb3b" },
      { emoji: "🍊", name: "Orange", value: 8, color: "#ff9800" },
      { emoji: "🔔", name: "Bell", value: 15, color: "#ffd700" },
      { emoji: "💎", name: "Diamond", value: 25, color: "#00bcd4" },
      { emoji: "⭐", name: "Star", value: 50, color: "#ffeb3b" },
      { emoji: "7️⃣", name: "Lucky 7", value: 100, color: "#f44336" }
    ];

    const getRandomSymbol = () => symbols[Math.floor(Math.random() * symbols.length)];
    const isWin = Math.random() < 0.3;

    let finalReels;
    let winAmount;
    let isJackpot = false;

    if (isWin) {
      const winSymbol = getRandomSymbol();
      finalReels = [winSymbol, winSymbol, winSymbol];
      winAmount = betAmount * winSymbol.value;
      isJackpot = winSymbol.emoji === "7️⃣";
    } else {
      finalReels = [getRandomSymbol(), getRandomSymbol(), getRandomSymbol()];
      while (
        finalReels[0].emoji === finalReels[1].emoji &&
        finalReels[1].emoji === finalReels[2].emoji
      ) {
        finalReels[2] = getRandomSymbol();
      }
      winAmount = -betAmount;
    }

    const gifBuffer = await renderGifBuffer({
      userName,
      userMoney,
      betAmount,
      isWin,
      isJackpot,
      winAmount,
      finalReels,
      symbols
    });

    await fs.promises.writeFile(tempFilePath, gifBuffer);

    const newBalance = Math.max(0, userMoney + winAmount);
    if (usersData?.set) {
      await usersData.set(senderID, { ...userData, money: newBalance });
    }

    if (loadingMsg?.messageID && api?.unsendMessage) {
      try {
        api.unsendMessage(loadingMsg.messageID);
      } catch (_) {}
    }

    await message.reply({
      body: isWin
        ? `${isJackpot ? "💰 JACKPOT" : "🎉 WIN"}! +${winAmount.toLocaleString()} coins (Solde : ${newBalance.toLocaleString()})`
        : `😔 Perdu -${betAmount.toLocaleString()} coins (Solde : ${newBalance.toLocaleString()})`,
      attachment: fs.createReadStream(tempFilePath)
    });
  } catch (err) {
    console.error("casino2 error:", err);
    if (loadingMsg?.messageID && api?.unsendMessage) {
      try {
        api.unsendMessage(loadingMsg.messageID);
      } catch (_) {}
    }
    await message.reply("❌ Impossible de générer la machine à sous pour le moment.");
  } finally {
    fs.promises.unlink(tempFilePath).catch(() => {});
  }
      }
                
