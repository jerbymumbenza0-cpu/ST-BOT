/**
 * @author 国︱PEDRI ぐ條
 * @title RESULTATS 4HD
 * @name pin
 * @class pinterest
 * @version 5.0.0
 * @description Galerie Pinterest interactive générée sur Canvas bleu & cyan néon via Reply.
 * @usage pin [mot-clé] [-10|-20|-30]
 * @alt pinterest
 */
const { createCanvas, loadImage } = require("canvas");
const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

function roundedPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function getSafeExtension(url) {
    try {
        const clean = new URL(url).pathname.split(".").pop().toLowerCase();
        if (["jpg", "jpeg", "png", "webp", "gif"].includes(clean)) return clean;
    } catch (_) {}
    return "jpg";
}

function parseQueryAndLimit(rawInput) {
    const match = rawInput.match(/^(.*?)\s*-(\d+)\s*$/);
    if (!match) {
        return { keyword: rawInput.trim(), limit: 30 };
    }
    const keyword = match[1].trim();
    const parsed = parseInt(match[2], 10);
    const limit = Number.isNaN(parsed) || parsed <= 0 ? 30 : Math.min(parsed, 100);
    return { keyword: keyword || rawInput.trim(), limit };
}

async function renderPinGrid(pinsSlice, keyword, currentPage, totalPages, startIndex) {
    const canvas = createCanvas(1200, 2400);
    const ctx = canvas.getContext("2d");

    // Thème Bleu Électrique & Cyan Néon
    const THEME = {
        bgStart: "#030B17",
        bgEnd: "#071A33",
        surface: "#0B1E38",
        surfaceAlt: "#112D52",
        border: "#1D4ED8",
        accentA: "#0284C7",
        accentB: "#22D3EE",
        inkMain: "#F0F9FF",
        inkMuted: "#7DD3FC"
    };

    const backdrop = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    backdrop.addColorStop(0, THEME.bgStart);
    backdrop.addColorStop(0.55, THEME.bgEnd);
    backdrop.addColorStop(1, THEME.bgStart);
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const glow = ctx.createRadialGradient(600, 140, 40, 600, 140, 620);
    glow.addColorStop(0, "rgba(34, 211, 238, 0.20)");
    glow.addColorStop(1, "rgba(34, 211, 238, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, 650);

    // Bannière supérieure
    const boxX = 60, boxY = 55, boxW = 1080, boxH = 155;
    ctx.fillStyle = THEME.surface;
    roundedPath(ctx, boxX, boxY, boxW, boxH, 26);
    ctx.fill();
    ctx.strokeStyle = THEME.accentB;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = THEME.inkMain;
    ctx.font = "bold 42px 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("RESULTATS", boxX + 38, boxY + 90);

    ctx.fillStyle = THEME.inkMuted;
    ctx.font = "600 22px 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(`Recherche : ${keyword.toUpperCase()}`, boxX + 38, boxY + 132);

    // Sélecteur dynamique des pages disponibles (ex: 1 | 2 | 3)
    const pages = Array.from({ length: Math.max(1, totalPages) }, (_, i) => i + 1);
    const pillH = 54;
    const pillY = boxY + 50;
    const pillGap = 10;
    const pillW = 56;
    const groupW = pages.length * pillW + (pages.length - 1) * pillGap;
    const groupX = boxX + boxW - groupW - 34;

    ctx.fillStyle = THEME.surfaceAlt;
    roundedPath(ctx, groupX - 14, pillY - 8, groupW + 28, pillH + 16, 32);
    ctx.fill();

    pages.forEach((p, idx) => {
        const px = groupX + idx * (pillW + pillGap);
        const isActive = p === currentPage;

        if (isActive) {
            const activeGrad = ctx.createLinearGradient(px, pillY, px + pillW, pillY + pillH);
            activeGrad.addColorStop(0, THEME.accentA);
            activeGrad.addColorStop(1, THEME.accentB);
            ctx.fillStyle = activeGrad;
            roundedPath(ctx, px, pillY, pillW, pillH, 27);
            ctx.fill();
            ctx.fillStyle = "#031224";
        } else {
            ctx.fillStyle = THEME.inkMuted;
        }

        ctx.font = "bold 24px 'Segoe UI', Roboto, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(p), px + pillW / 2, pillY + pillH / 2 + 1);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
    });

    // Grille 2x5 avec numérotation continue (1..10, 11..20, 21..30...)
    const originX = 60, originY = 250;
    const cardW = 510, cardH = 380;
    const spacingX = 60, spacingY = 40;

    const images = await Promise.all(
        pinsSlice.map(pin => (pin?.image ? loadImage(pin.image).catch(() => null) : Promise.resolve(null)))
    );

    for (let idx = 0; idx < pinsSlice.length; idx++) {
        const row = Math.floor(idx / 2);
        const col = idx % 2;
        const x = originX + col * (cardW + spacingX);
        const y = originY + row * (cardH + spacingY);
        const displayNumber = startIndex + idx + 1;

        ctx.fillStyle = THEME.surface;
        roundedPath(ctx, x, y, cardW, cardH, 22);
        ctx.fill();

        ctx.save();
        roundedPath(ctx, x, y, cardW, cardH, 22);
        ctx.clip();

        const img = images[idx];
        if (img) {
            const scale = Math.max(cardW / img.width, cardH / img.height);
            const drawW = img.width * scale;
            const drawH = img.height * scale;
            const dx = x + (cardW - drawW) / 2;
            const dy = y + (cardH - drawH) / 2;
            ctx.drawImage(img, dx, dy, drawW, drawH);
        } else {
            ctx.fillStyle = THEME.surfaceAlt;
            ctx.fillRect(x, y, cardW, cardH);
            ctx.fillStyle = THEME.inkMuted;
            ctx.font = "600 22px 'Segoe UI', Roboto, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("Aperçu indisponible", x + cardW / 2, y + cardH / 2);
            ctx.textAlign = "left";
        }
        ctx.restore();

        ctx.strokeStyle = THEME.border;
        ctx.lineWidth = 2;
        roundedPath(ctx, x, y, cardW, cardH, 22);
        ctx.stroke();

        const badgeGrad = ctx.createLinearGradient(x + 18, y + 18, x + 82, y + 70);
        badgeGrad.addColorStop(0, THEME.accentA);
        badgeGrad.addColorStop(1, THEME.accentB);

        const label = `#${displayNumber}`;
        ctx.font = "bold 24px 'Segoe UI', Roboto, sans-serif";
        const badgeW = Math.max(58, ctx.measureText(label).width + 28);

        ctx.fillStyle = badgeGrad;
        roundedPath(ctx, x + 18, y + 18, badgeW, 52, 14);
        ctx.fill();

        ctx.fillStyle = "#031224";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x + 18 + badgeW / 2, y + 44);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
    }

    const rangeStart = startIndex + 1;
    const rangeEnd = startIndex + pinsSlice.length;
    ctx.fillStyle = THEME.inkMuted;
    ctx.font = "600 22px 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(
        `✦ Répond [${rangeStart}-${rangeEnd}] pour avoir l'image.  •  Pages : ${pages.join(" | ")}`,
        60,
        canvas.height - 68
    );

    const cacheDir = path.join(__dirname, "cache");
    await fs.ensureDir(cacheDir);
    const outPath = path.join(cacheDir, `resultats_${Date.now()}.png`);
    await fs.writeFile(outPath, canvas.toBuffer("image/png"));
    return outPath;
}

module.exports = {
    config: {
        name: "pin",
        aliases: ["pinterest"],
        version: "5.0.0",
        author: "国︱PEDRI ぐ條",
        countDown: 5,
        role: 0,
        category: "image",
        guide: {
            fr: "{p}{n} <mot-clé> [-10|-20|-30]\nExemple : {p}{n} Minato -20"
        }
    },

    onStart: async function ({ api, event, message, args, commandName }) {
        const { threadID, messageID, senderID } = event;
        const rawInput = args.join(" ").trim();

        if (!rawInput) {
            return message.reply("✦ Donne-moi un thème à explorer (ex: `pin Minato -20`).");
        }

        const { keyword, limit } = parseQueryAndLimit(rawInput);
        const apiUrl = `https://zetbot-page.onrender.com/api/pinterest?query=${encodeURIComponent(keyword)}&limit=${limit}`;
        let loadingMsg = null;

        try {
            loadingMsg = await message.reply(`🌐 Préparation de la planche **${rawInput}**...`);
            const { data } = await axios.get(apiUrl, { timeout: 20000 });

            const allPins = Array.isArray(data?.pins) ? data.pins.filter(p => p?.image).slice(0, limit) : [];
            if (!data?.status || allPins.length === 0) {
                if (loadingMsg) try { api.unsendMessage(loadingMsg.messageID); } catch (_) {}
                return message.reply(`∅ Rien trouvé pour « ${keyword} ». Essaie un autre terme.`);
            }

            const totalPages = Math.max(1, Math.ceil(allPins.length / 10));
            const availablePages = Array.from({ length: totalPages }, (_, i) => i + 1).join(" · ");
            const pagePins = allPins.slice(0, 10);
            const imgPath = await renderPinGrid(pagePins, rawInput, 1, totalPages, 0);

            if (loadingMsg) try { api.unsendMessage(loadingMsg.messageID); } catch (_) {}

            const rangeEnd = pagePins.length;
            const sent = await api.sendMessage({
                body:
                    `◈ **𝚁𝙴𝚂𝚄𝙻𝚃𝙰𝚃𝚂**  ·  \`${rawInput}\`\n` +
                    `Pages dispo : **${availablePages}** (page **1**)\n\n` +
                    `• Répond [1-${rangeEnd}] pour avoir l'image.\n` +
                    `• Répond **page [1-${totalPages}]** pour naviguer.`,
                attachment: fs.createReadStream(imgPath)
            }, threadID, messageID);

            global.GoatBot?.onReply?.set(sent.messageID, {
                commandName,
                author: senderID,
                query: rawInput,
                keyword,
                allPins,
                currentPage: 1,
                totalPages,
                messageID: sent.messageID
            });

            await fs.remove(imgPath);
        } catch (err) {
            console.error("[PIN]", err);
            if (loadingMsg) try { api.unsendMessage(loadingMsg.messageID); } catch (_) {}
            return message.reply("⚠ Flux Pinterest momentanément indisponible. Réessaie dans un instant.");
        }
    },

    onReply: async function ({ api, event, Reply, message, commandName }) {
        const { senderID, threadID, messageID, body } = event;
        const { author, query, allPins, totalPages, messageID: replyMsgID } = Reply || {};

        if (senderID !== author || !Array.isArray(allPins)) return;

        const raw = (body || "").trim().toLowerCase();

        // Navigation : page 1, page 2, page 3...
        const pageMatch = raw.match(/^page\s*(\d+)$/);
        if (pageMatch) {
            const targetPage = parseInt(pageMatch[1], 10);
            if (targetPage < 1 || targetPage > totalPages) {
                return message.reply(`✦ Choisis une page valide entre **1** et **${totalPages}**.`);
            }

            const startIdx = (targetPage - 1) * 10;
            const pagePins = allPins.slice(startIdx, startIdx + 10);
            if (!pagePins.length) {
                return message.reply("∅ Aucun visuel sur cette page.");
            }

            try { api.unsendMessage(replyMsgID); } catch (_) {}

            const imgPath = await renderPinGrid(pagePins, query, targetPage, totalPages, startIdx);
            const availablePages = Array.from({ length: totalPages }, (_, i) => i + 1).join(" · ");
            const rangeStart = startIdx + 1;
            const rangeEnd = startIdx + pagePins.length;

            const sent = await api.sendMessage({
                body:
                    `◈ **𝚁𝙴𝚂𝚄𝙻𝚃𝙰𝚃𝚂**  ·  Page **${targetPage}** (${availablePages})\n` +
                    `• Répond [${rangeStart}-${rangeEnd}] pour avoir l'image.\n` +
                    `• Répond **page [1-${totalPages}]** pour changer.`,
                attachment: fs.createReadStream(imgPath)
            }, threadID, messageID);

            global.GoatBot?.onReply?.set(sent.messageID, {
                commandName,
                author: senderID,
                query,
                allPins,
                currentPage: targetPage,
                totalPages,
                messageID: sent.messageID
            });

            await fs.remove(imgPath);
            return;
        }

        // Sélection directe par numéro global (1..allPins.length)
        const pick = parseInt(raw, 10);
        if (!Number.isNaN(pick) && pick >= 1 && pick <= allPins.length) {
            const targetPin = allPins[pick - 1];

            if (!targetPin?.image) {
                return message.reply("∅ Lien introuvable pour ce numéro.");
            }

            const ext = getSafeExtension(targetPin.image);
            const cacheDir = path.join(__dirname, "cache");
            await fs.ensureDir(cacheDir);
            const filePath = path.join(cacheDir, `resultats_hd_${Date.now()}.${ext}`);

            let notice = null;
            try {
                notice = await message.reply(`⚡ Extraction du visuel #${pick} en cours...`);

                const res = await axios({
                    method: "get",
                    url: targetPin.image,
                    responseType: "stream",
                    timeout: 25000
                });

                const writer = fs.createWriteStream(filePath);
                res.data.pipe(writer);
                await new Promise((resolve, reject) => {
                    writer.on("finish", resolve);
                    writer.on("error", reject);
                });

                if (notice) try { api.unsendMessage(notice.messageID); } catch (_) {}

                const title = targetPin.title || "Sans titre";
                const uploader = targetPin.uploader?.username || "Anonyme";

                await api.sendMessage({
                    body:
                        `✦ **𝙴𝚇𝚃𝚁𝙰𝙲𝚃𝙸𝙾𝙽**\n` +
                        `• Titre : ${title}\n` +
                        `• Source : ${uploader}`,
                    attachment: fs.createReadStream(filePath)
                }, threadID, async () => {
                    await fs.remove(filePath).catch(() => {});
                }, messageID);
            } catch (err) {
                console.error("[PIN HD]", err);
                if (notice) try { api.unsendMessage(notice.messageID); } catch (_) {}
                await fs.remove(filePath).catch(() => {});
                return message.reply("⚠ Impossible de télécharger cet original pour le moment.");
            }
        }
    }
};
      
