const { createCanvas } = require("canvas");
const GIFEncoder = require("gif-encoder-2");
const fs = require("fs");
const path = require("path");

const MIN_BET = 1;
const MAX_BET = 1_000_000_000;
const DEFAULT_BET = 100;

function formatMoney(amount) {
  if (isNaN(amount) || amount === null || amount === undefined) return "0$";
  amount = Number(amount);
  if (!isFinite(amount)) return amount > 0 ? "∞$" : "-∞$";

  const scales = [
    { value: 1e18, suffix: "Qi" },
    { value: 1e15, suffix: "Qa" },
    { value: 1e12, suffix: "T" },
    { value: 1e9, suffix: "B" },
    { value: 1e6, suffix: "M" },
    { value: 1e3, suffix: "K" }
  ];

  const scale = scales.find((s) => Math.abs(amount) >= s.value);
  if (scale) {
    const scaled = (amount / scale.value).toFixed(2);
    const clean = scaled.endsWith(".00") ? scaled.slice(0, -3) : scaled;
    return `${amount < 0 ? "-" : ""}${clean}${scale.suffix}$`;
  }

  return `${Math.floor(amount).toLocaleString("en-US")}$`;
}

function parseBet(input, balance) {
  if (!input) return DEFAULT_BET;
  const cleaned = String(input).trim().toLowerCase().replace(/[$€£,\s]/g, "");

  if (["all", "tout", "max"].includes(cleaned)) {
    return Math.min(Math.floor(balance), MAX_BET);
  }
  if (["half", "moitie", "moitié", "demi"].includes(cleaned)) {
    return Math.floor(balance / 2);
  }

  const match = cleaned.match(/^(\d+(?:\.\d+)?)([kmbtq]?)$/);
  if (!match) return NaN;

  let value = parseFloat(match[1]);
  const multipliers = {
    k: 1e3,
    m: 1e6,
    b: 1e9,
    t: 1e12,
    q: 1e15
  };

  if (match[2] && multipliers[match[2]]) {
    value *= multipliers[match[2]];
  }

  return Number.isFinite(value) ? Math.floor(value) : NaN;
}

module.exports = {
  config: {
    name: "megaspin",
    aliases: [],
    version: "2.5.0",
    author: "ST | Sheikh Tamim",
    description: "Professional 5-reel slot machine with casino-style design (1$ to 1B)",
    usage: "megaspin [bet|all|half]",
    category: "game",
    role: 0,
    countDown: 5
  },

  ST: async function ({ api, event, message, args, usersData }) {
    const { threadID, senderID } = event;

    const userData = await usersData.get(senderID);
    const userMoney = userData?.money || 0;
    const betAmount = parseBet(args[0], userMoney);

    if (isNaN(betAmount)) {
      return message.reply("❌ Montant invalide ! Exemples : `megaspin 500`, `megaspin 50k`, `megaspin 10m`, `megaspin all`");
    }

    if (betAmount < MIN_BET) {
      return message.reply(`❌ Mise minimum : **${formatMoney(MIN_BET)}** !`);
    }

    if (betAmount > MAX_BET) {
      return message.reply(`❌ Mise maximum : **${formatMoney(MAX_BET)}** !`);
    }

    if (userMoney < betAmount) {
      return message.reply(
        `❌ Solde insuffisant !\n` +
        `💰 Solde : **${formatMoney(userMoney)}**\n` +
        `🎰 Mise : **${formatMoney(betAmount)}**`
      );
    }

    const userName = userData?.name || "Player";
    const loadingMsg = await message.reply("🎰 MEGA SPIN LOADING...\n✨ Préparation des rouleaux...");

    const width = 1400;
    const height = 900;
    const fileName = `megaspin_${Date.now()}.gif`;
    const filePath = path.join(__dirname, fileName);

    const cleanupFile = () => {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (_) {}
    };

    try {
      const encoder = new GIFEncoder(width, height);
      const stream = fs.createWriteStream(filePath);
      encoder.createReadStream().pipe(stream);

      encoder.start();
      encoder.setRepeat(0);
      encoder.setDelay(75);
      encoder.setQuality(10);

      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext("2d");

      const symbols = [
        { emoji: "🍒", name: "Cherry", value: 2, color: "#ff3366", rarity: 0.25 },
        { emoji: "🍋", name: "Lemon", value: 3, color: "#ffeb3b", rarity: 0.20 },
        { emoji: "🍊", name: "Orange", value: 4, color: "#ff9800", rarity: 0.18 },
        { emoji: "🍇", name: "Grape", value: 5, color: "#9c27b0", rarity: 0.15 },
        { emoji: "🔔", name: "Bell", value: 10, color: "#ffd700", rarity: 0.10 },
        { emoji: "💎", name: "Diamond", value: 20, color: "#00bcd4", rarity: 0.07 },
        { emoji: "⭐", name: "Star", value: 50, color: "#ffeb3b", rarity: 0.04 },
        { emoji: "7️⃣", name: "Lucky 7", value: 100, color: "#f44336", rarity: 0.01 }
      ];

      const getRandomSymbol = () => {
        const rand = Math.random();
        let cumulative = 0;
        for (const symbol of symbols) {
          cumulative += symbol.rarity;
          if (rand <= cumulative) return symbol;
        }
        return symbols[0];
      };

      const isWin = Math.random() < 0.28;
      let finalReels = [];
      let winType = "";
      let multiplier = 0;

      if (isWin) {
        const winChance = Math.random();
        if (winChance < 0.6) {
          const winSymbol = getRandomSymbol();
          finalReels = [
            getRandomSymbol(),
            winSymbol,
            winSymbol,
            winSymbol,
            getRandomSymbol()
          ];
          multiplier = winSymbol.value;
          winType = `${winSymbol.name} x3`;
        } else if (winChance < 0.9) {
          const winSymbol = getRandomSymbol();
          finalReels = [
            winSymbol,
            winSymbol,
            winSymbol,
            winSymbol,
            getRandomSymbol()
          ];
          multiplier = winSymbol.value * 3;
          winType = `${winSymbol.name} x4`;
        } else {
          const winSymbol = symbols[Math.floor(Math.random() * 5) + 3];
          finalReels = [winSymbol, winSymbol, winSymbol, winSymbol, winSymbol];
          multiplier = winSymbol.value * 10;
          winType = `MEGA ${winSymbol.name} x5`;
        }
      } else {
        finalReels = [
          getRandomSymbol(),
          getRandomSymbol(),
          getRandomSymbol(),
          getRandomSymbol(),
          getRandomSymbol()
        ];
        for (let i = 0; i < 3; i++) {
          if (
            finalReels[i].emoji === finalReels[i + 1].emoji &&
            finalReels[i + 1].emoji === finalReels[i + 2].emoji
          ) {
            finalReels[i + 2] = getRandomSymbol();
          }
        }
      }

      const payout = isWin ? betAmount * multiplier : 0;
      const netDelta = isWin ? payout - betAmount : -betAmount;
      const newBalance = userMoney + netDelta;

      class Particle {
        constructor(x, y, color, type = "confetti") {
          this.x = x;
          this.y = y;
          this.vx = (Math.random() - 0.5) * 14;
          this.vy = Math.random() * -16 - 5;
          this.life = 1;
          this.color = color;
          this.size = Math.random() * 7 + 3;
          this.rotation = Math.random() * Math.PI * 2;
          this.rotationSpeed = (Math.random() - 0.5) * 0.35;
          this.type = type;
        }

        update() {
          this.x += this.vx;
          this.y += this.vy;
          this.vy += 0.55;
          this.rotation += this.rotationSpeed;
          this.life -= 0.016;
        }

        draw(ctx) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, this.life);
          ctx.translate(this.x, this.y);
          ctx.rotate(this.rotation);

          if (this.type === "coin") {
            ctx.fillStyle = "#ffd700";
            ctx.beginPath();
            ctx.arc(0, 0, this.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ff8c00";
            ctx.lineWidth = 2;
            ctx.stroke();
          } else {
            ctx.fillStyle = this.color;
            ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
          }

          ctx.restore();
        }
      }

      let particles = [];
      const colors = ["#ff3366", "#ffeb3b", "#00bcd4", "#9c27b0", "#4caf50"];

      const drawNeonText = (text, x, y, size, color, glow = 30) => {
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = glow;
        ctx.fillStyle = color;
        ctx.font = `bold ${size}px Arial`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, x, y);
        ctx.restore();
      };

      const drawLEDDisplay = (text, x, y, w, h, frame) => {
        ctx.save();
        ctx.fillStyle = "#121226";
        ctx.fillRect(x, y, w, h);

        const blinkColor = frame % 10 < 5 ? "#00f0ff" : "#ff00aa";
        ctx.strokeStyle = blinkColor;
        ctx.lineWidth = 4;
        ctx.shadowColor = blinkColor;
        ctx.shadowBlur = 20;
        ctx.strokeRect(x, y, w, h);
        ctx.shadowBlur = 0;

        ctx.fillStyle = "#00ff88";
        ctx.font = "bold 46px 'Courier New'";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "#00ff88";
        ctx.shadowBlur = 15;
        ctx.fillText(text, x + w / 2, y + h / 2 + 2);
        ctx.restore();
      };

      const drawReel = (x, y, w, h, reelSymbols, offset, frame, reelIndex, stopped, finalSymbol) => {
        ctx.save();

        ctx.shadowColor = "#000000";
        ctx.shadowBlur = 20;
        ctx.shadowOffsetY = 10;

        const gradient = ctx.createLinearGradient(x, y, x, y + h);
        gradient.addColorStop(0, "#242442");
        gradient.addColorStop(0.5, "#14142b");
        gradient.addColorStop(1, "#242442");
        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, w, h);
        ctx.shadowBlur = 0;

        ctx.strokeStyle = stopped ? "#ffd700" : "#8899aa";
        ctx.lineWidth = 6;
        ctx.strokeRect(x, y, w, h);

        ctx.strokeStyle = stopped ? "#00ff88" : "#0088ff";
        ctx.lineWidth = 3;
        ctx.shadowColor = stopped ? "#00ff88" : "#0088ff";
        ctx.shadowBlur = 15;
        ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 10, y + 10, w - 20, h - 20);
        ctx.clip();

        const symbolHeight = (h - 20) / 3;

        for (let i = -1; i <= 3; i++) {
          const symbolY = y + 10 + symbolHeight * 1.5 + i * symbolHeight + offset;
          const symbolIndex =
            (Math.floor((frame * 3 + reelIndex * 100 + i) / 3) + reelSymbols.length * 100) %
            reelSymbols.length;
          const symbol = stopped && i === 0 ? finalSymbol : reelSymbols[symbolIndex];

          if (!stopped || i === 0) {
            ctx.shadowColor = symbol.color;
            ctx.shadowBlur = stopped ? 25 : 10;
          }

          ctx.font = `${stopped && i === 0 ? 92 : 78}px Arial`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(symbol.emoji, x + w / 2, symbolY);
        }

        ctx.restore();
      };

      const totalFrames = 52;
      const reelStopFrames = [24, 29, 34, 39, 44];

      for (let frame = 0; frame < totalFrames; frame++) {
        ctx.clearRect(0, 0, width, height);

        const bgGradient = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width);
        bgGradient.addColorStop(0, "#1f003d");
        bgGradient.addColorStop(0.55, "#0d001c");
        bgGradient.addColorStop(1, "#000000");
        ctx.fillStyle = bgGradient;
        ctx.fillRect(0, 0, width, height);

        ctx.save();
        ctx.globalAlpha = 0.12;
        for (let i = 0; i < 5; i++) {
          const angle = frame * 0.025 + (i * Math.PI * 2) / 5;
          ctx.strokeStyle = colors[i];
          ctx.lineWidth = 100;
          ctx.beginPath();
          ctx.moveTo(width / 2, height / 2);
          ctx.lineTo(width / 2 + Math.cos(angle) * width, height / 2 + Math.sin(angle) * height);
          ctx.stroke();
        }
        ctx.restore();

        drawLEDDisplay("MEGA SPIN ROYAL", width / 2 - 360, 45, 720, 78, frame);

        const sideIcons = ["💰", "🍀", "💎", "⭐"];
        for (let i = 0; i < 4; i++) {
          const yPos = 210 + i * 145;
          ctx.font = "58px Arial";
          ctx.textAlign = "center";
          ctx.fillText(sideIcons[i], 75, yPos);
          ctx.fillText(sideIcons[i], width - 75, yPos);
        }

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 28px Arial";
        ctx.textAlign = "center";
        ctx.fillText(`@${userName}`, width / 2, 155);

        ctx.font = "bold 25px Arial";
        ctx.fillStyle = "#ffd700";
        ctx.fillText(`BET: ${formatMoney(betAmount)}`, width / 2, 192);

        const reelWidth = 180;
        const reelHeight = 450;
        const reelY = 240;
        const spacing = 20;
        const totalReelWidth = reelWidth * 5 + spacing * 4;
        const startX = (width - totalReelWidth) / 2;

        for (let i = 0; i < 5; i++) {
          const reelX = startX + i * (reelWidth + spacing);
          const stopped = frame >= reelStopFrames[i];
          const offset = stopped ? 0 : ((frame * 30) % 100) - 50;
          const currentSymbols = stopped ? [finalReels[i], finalReels[i], finalReels[i]] : symbols;

          drawReel(reelX, reelY, reelWidth, reelHeight, currentSymbols, offset, frame, i, stopped, finalReels[i]);
        }

        // Ligne centrale de paiement
        const paylineY = reelY + reelHeight / 2;
        ctx.save();
        ctx.strokeStyle = isWin && frame >= 45 ? "#00ff88" : "#ff336688";
        ctx.lineWidth = isWin && frame >= 45 ? 6 : 3;
        ctx.setLineDash([16, 10]);
        ctx.beginPath();
        ctx.moveTo(startX - 25, paylineY);
        ctx.lineTo(startX + totalReelWidth + 25, paylineY);
        ctx.stroke();
        ctx.restore();

        if (frame >= 46) {
          if (isWin) {
            if (frame === 46) {
              for (let i = 0; i < 160; i++) {
                particles.push(
                  new Particle(
                    width / 2 + (Math.random() - 0.5) * 650,
                    height - 140,
                    colors[Math.floor(Math.random() * colors.length)],
                    Math.random() < 0.5 ? "coin" : "confetti"
                  )
                );
              }
            }

            particles = particles.filter((p) => p.life > 0);
            particles.forEach((p) => {
              p.update();
              p.draw(ctx);
            });

            const bannerY = height - 165;
            ctx.fillStyle = "#000000dd";
            ctx.fillRect(0, bannerY - 55, width, 125);

            const pulse = Math.sin(frame * 0.5) * 0.15 + 1;
            drawNeonText("🎉 JACKPOT / WIN ! 🎉", width / 2, bannerY - 22, 38 * pulse, "#00ff88", 35);
            drawNeonText(`${winType.toUpperCase()} — +${formatMoney(payout)}`, width / 2, bannerY + 26, 36, "#ffd700", 28);
          } else {
            const bannerY = height - 150;
            ctx.fillStyle = "#000000cc";
            ctx.fillRect(0, bannerY - 40, width, 90);
            drawNeonText(`NO MATCH — -${formatMoney(betAmount)}`, width / 2, bannerY + 5, 36, "#ff5577", 20);
          }
        }

        ctx.fillStyle = "#ffffff88";
        ctx.font = "20px Arial";
        ctx.textAlign = "center";
        ctx.fillText("🎰 Powered by ST | Sheikh Tamim — Bet: 1$ to 1B 🎰", width / 2, height - 25);

        encoder.addFrame(ctx);
      }

      encoder.finish();

      stream.on("finish", async () => {
        try {
          await usersData.set(senderID, {
            money: newBalance,
            data: userData?.data || {}
          });

          await api.unsendMessage(loadingMsg.messageID);

          const bodyText =
            `🎰 **MEGA SPIN CASINO** 🎰\n` +
            `${"═".repeat(34)}\n\n` +
            `👤 **Joueur :** @${userName}\n` +
            `💰 **Mise :** ${formatMoney(betAmount)}\n\n` +
            `🎲 **Résultat :** ${finalReels.map((r) => r.emoji).join(" | ")}\n\n` +
            (isWin
              ? `🎉 **${winType}** (${multiplier}x)\n💵 **Gain brut :** +${formatMoney(payout)}\n📈 **Bilan net :** +${formatMoney(netDelta)}`
              : `😔 **Aucune combinaison gagnante**\n💸 **Perte :** -${formatMoney(betAmount)}`) +
            `\n\n💳 **Nouveau solde :** ${formatMoney(newBalance)}\n` +
            `${"═".repeat(34)}\n` +
            `✨ Rejouez : \`megaspin [montant|all|half]\``;

          await api.sendMessage(
            {
              body: bodyText,
              attachment: fs.createReadStream(filePath)
            },
            threadID,
            () => cleanupFile()
          );
        } catch (sendErr) {
          cleanupFile();
          console.error("megaspin send error:", sendErr);
          await message.reply("❌ Erreur lors de l'envoi du résultat.");
        }
      });

      stream.on("error", async (streamErr) => {
        cleanupFile();
        console.error("megaspin stream error:", streamErr);
        try {
          await api.unsendMessage(loadingMsg.messageID);
        } catch (_) {}
        await message.reply("❌ Erreur d'écriture de l'animation.");
      });
    } catch (err) {
      cleanupFile();
      console.error("megaspin error:", err);
      try {
        await api.unsendMessage(loadingMsg.messageID);
      } catch (_) {}
      message.reply("❌ Erreur lors de la génération de la machine à sous.");
    }
  }
};
                            
