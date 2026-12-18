const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const path = require("path");
const GIFEncoder = require("gif-encoder-2");

// --- Cache mémoire léger pour les avatars (évite de re-télécharger à chaque commande) ---
const avatarCache = new Map();
const AVATAR_TTL = 5 * 60 * 1000; // 5 minutes

// --- Utility functions ---
function formatMoney(num) {
    if (num === null || num === undefined || num === 0) return "0.00$";
    const absNum = Math.abs(num);
    const sign = num < 0 ? "-" : "";
    if (absNum < 1000) return sign + absNum.toFixed(2) + "$";
    if (absNum >= 1e12) return sign + (absNum / 1e12).toFixed(2) + "T$";
    if (absNum >= 1e9) return sign + (absNum / 1e9).toFixed(2) + "B$";
    if (absNum >= 1e6) return sign + (absNum / 1e6).toFixed(2) + "M$";
    if (absNum >= 1e3) return sign + (absNum / 1e3).toFixed(2) + "K$";
    return sign + absNum.toFixed(2) + "$";
}

function withTimeout(promise, ms = 4000) {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), ms))
    ]);
}

async function getAvatar(api, userID) {
    const cached = avatarCache.get(userID);
    if (cached && Date.now() - cached.time < AVATAR_TTL) {
        return cached.img;
    }

    try {
        const info = await withTimeout(api.getUserInfo(userID), 3500);
        const url = info?.[userID]?.thumbSrc;
        if (!url) throw new Error("No thumbSrc");
        const img = await withTimeout(loadImage(url), 3500);
        avatarCache.set(userID, { img, time: Date.now() });
        return img;
    } catch {
        const fallback = await loadImage("https://i.imgur.com/gK9u5iL.png");
        avatarCache.set(userID, { img: fallback, time: Date.now() });
        return fallback;
    }
}

// Concurrence limitée pour ne pas surcharger l'API
async function mapWithConcurrency(items, limit, fn) {
    const results = new Array(items.length);
    let index = 0;

    async function worker() {
        while (index < items.length) {
            const current = index++;
            results[current] = await fn(items[current], current);
        }
    }

    const workers = Array.from({ length: Math.min(limit, items.length) }, worker);
    await Promise.all(workers);
    return results;
}

// Cède la main à l'event loop entre chaque frame pour garder le bot réactif
const yieldToEventLoop = () => new Promise((resolve) => setImmediate(resolve));

module.exports = {
    config: {
        name: "richest",
        version: "2.5.0",
        author: "Zihad Ahmed & Gemini | Updated by ST",
        role: 0,
        category: "group",
        description: "Top 3 Special Cards with Active Dot on Photo and Jil Jil Effect (Fast & Non-blocking)"
    },

    ST: async function ({ api, message, usersData }) {
        let processingMsg;
        let gifPath;

        try {
            processingMsg = await message.reply("⏳ Generating the Rich Leaderboard...");

            const allUsers = await usersData.getAll();
            const topUsers = [...allUsers]
                .sort((a, b) => (b.money || 0) - (a.money || 0))
                .slice(0, 15);

            // Récupération rapide avec limite de concurrence (5 à la fois)
            const avatarMap = new Map();
            await mapWithConcurrency(topUsers, 5, async (user) => {
                const avatar = await getAvatar(api, user.userID);
                avatarMap.set(user.userID, avatar);
            });

            // Résolution réduite (0.75x) pour encodage nettement plus rapide
            const width = 750;
            const height = 860;
            const frames = 8; // 8 frames suffisent pour l'effet Jil Jil fluide et divisent le temps par ~1.5

            gifPath = path.join(__dirname, "cache", `top_rich_${Date.now()}.gif`);
            await fs.ensureDir(path.dirname(gifPath));

            const encoder = new GIFEncoder(width, height, "octree", false);
            const gifStream = fs.createWriteStream(gifPath);
            encoder.createReadStream().pipe(gifStream);
            encoder.start();
            encoder.setRepeat(0);
            encoder.setDelay(100);
            encoder.setQuality(20); // Plus rapide que 10, qualité visuelle très proche

            const canvas = createCanvas(width, height);
            const ctx = canvas.getContext("2d");

            const particles = Array.from({ length: 35 }, () => ({
                x: Math.random() * width,
                y: Math.random() * height,
                size: Math.random() * 2.5 + 1,
                opacity: Math.random()
            }));

            for (let i = 0; i < frames; i++) {
                const rgbColor = `hsl(${(i * 45) % 360}, 100%, 65%)`;

                ctx.fillStyle = "#05050a";
                ctx.fillRect(0, 0, width, height);

                // Sparkle (Jil Jil) Effect
                for (const p of particles) {
                    const alpha = Math.abs(Math.sin(i / 1.5 + p.opacity * 10));
                    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Title (sans shadowBlur coûteux sur chaque frame)
                ctx.fillStyle = "#FFD700";
                ctx.font = "bold 38px Arial";
                ctx.textAlign = "center";
                ctx.fillText("🏆 RICHEST USERS LEADERBOARD 🏆", width / 2, 60);

                // --- Top 3 Visual Cards ---
                const cardWidth = 210, cardHeight = 235, startY = 120;
                const positions = [
                    { idx: 0, x: width / 2 - 105, y: startY - 15, color: "#FFD700", label: "1ST" },
                    { idx: 1, x: 35, y: startY + 15, color: "#C0C0C0", label: "2ND" },
                    { idx: 2, x: width - 245, y: startY + 15, color: "#CD7F32", label: "3RD" }
                ];

                for (const pos of positions) {
                    const user = topUsers[pos.idx];
                    if (!user) continue;

                    ctx.save();
                    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
                    ctx.fillRect(pos.x, pos.y, cardWidth, cardHeight);
                    ctx.strokeStyle = pos.idx === 0 ? rgbColor : pos.color;
                    ctx.lineWidth = 3;
                    ctx.strokeRect(pos.x, pos.y, cardWidth, cardHeight);
                    ctx.restore();

                    // Avatar
                    const av = avatarMap.get(user.userID);
                    const avR = 48, avCX = pos.x + cardWidth / 2, avCY = pos.y + 64;
                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(avCX, avCY, avR, 0, Math.PI * 2);
                    ctx.clip();
                    if (av) ctx.drawImage(av, avCX - avR, avCY - avR, avR * 2, avR * 2);
                    ctx.restore();

                    // Active Dot ON Avatar
                    ctx.beginPath();
                    ctx.arc(avCX + 33, avCY + 33, 9, 0, Math.PI * 2);
                    ctx.fillStyle = "#00FF00";
                    ctx.fill();
                    ctx.strokeStyle = "#05050a";
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    // Name & Money
                    ctx.fillStyle = "#FFF";
                    ctx.font = "bold 19px Arial";
                    ctx.fillText((user.name || "User").slice(0, 15), avCX, pos.y + 145);

                    ctx.fillStyle = "#FFD700";
                    ctx.font = "bold 22px Arial";
                    ctx.fillText(formatMoney(user.money), avCX, pos.y + 182);

                    ctx.fillStyle = pos.color;
                    ctx.font = "bold 17px Arial";
                    ctx.fillText(pos.label, avCX, pos.y + 214);
                }

                // --- Rank 4 - 15 List ---
                let listY = 390;
                for (let j = 3; j < topUsers.length; j++) {
                    const user = topUsers[j];
                    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
                    ctx.fillRect(35, listY, width - 70, 36);

                    ctx.textAlign = "left";
                    ctx.fillStyle = rgbColor;
                    ctx.font = "bold 18px Arial";
                    ctx.fillText(`#${j + 1}`, 50, listY + 24);

                    const av = avatarMap.get(user.userID);
                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(100, listY + 18, 13, 0, Math.PI * 2);
                    ctx.clip();
                    if (av) ctx.drawImage(av, 87, listY + 5, 26, 26);
                    ctx.restore();

                    ctx.fillStyle = "#E5E7EB";
                    ctx.font = "17px Arial";
                    ctx.fillText((user.name || "User").slice(0, 25), 132, listY + 24);

                    ctx.textAlign = "right";
                    ctx.fillStyle = "#FFD700";
                    ctx.font = "bold 19px Arial";
                    ctx.fillText(formatMoney(user.money), width - 50, listY + 24);

                    listY += 39;
                }

                encoder.addFrame(ctx);
                await yieldToEventLoop(); // Libère le bot entre chaque frame
            }

            encoder.finish();
            await new Promise((res, rej) => {
                gifStream.on("finish", res);
                gifStream.on("error", rej);
            });

            if (processingMsg?.messageID) {
                api.unsendMessage(processingMsg.messageID);
            }

            await message.reply({ attachment: fs.createReadStream(gifPath) });
        } catch (err) {
            console.error(err);
            await message.reply("❌ Error occurred!");
        } finally {
            if (gifPath && await fs.pathExists(gifPath)) {
                await fs.remove(gifPath).catch(() => {});
            }
        }
    }
};
