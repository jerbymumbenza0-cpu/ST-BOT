const axios = require("axios");
const cheerio = require("cheerio");
const Canvas = require("canvas");
const fs = require("fs-extra");
const path = require("path");

const LANGS_SUPPORTED = [
  "sq", "ar", "az", "bn", "bs", "bg", "my", "zh-hans",
  "zh-hant", "hr", "cs", "da", "nl", "en", "et", "fil",
  "fi", "fr", "ka", "de", "el", "he", "hi", "hu", "id",
  "it", "ja", "kk", "ko", "lv", "lt", "ms", "nb", "fa",
  "pl", "pt", "ro", "ru", "sr", "sk", "sl", "es", "sv",
  "th", "tr", "uk", "vi"
];

function safeStr(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function removeFileSafe(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (_) {}
}

function closeStreamSafe(stream) {
  if (!stream) return;
  try {
    if (typeof stream.destroy === "function") {
      stream.destroy();
    }
  } catch (_) {}
}

async function fetchHtml(url, timeout = 20000) {
  const { data } = await axios.get(url, {
    timeout,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7"
    }
  });
  return data;
}

async function getEmojiMeaning(emoji, lang) {
  const encodedEmoji = encodeURIComponent(emoji);
  const url = `https://www.emojiall.com/${lang}/emoji/${encodedEmoji}`;
  const urlImages = `https://www.emojiall.com/${lang}/image/${encodedEmoji}`;

  const [data, dataImages] = await Promise.all([
    fetchHtml(url),
    fetchHtml(urlImages).catch(() => "")
  ]);

  const $ = cheerio.load(data);

  const getElMeaning = $(
    ".emoji_card_list.pages > div.emoji_card_content.px-4.py-3"
  );
  const meaning = safeStr(getElMeaning.eq(0).text());
  const moreMeaning = safeStr(getElMeaning.eq(1).text());

  // Wikipédia
  const getEl1 = $(
    ".emoji_card_list.pages > .emoji_card_list.border_top > .emoji_card_content.pointer"
  );
  const getWikiText = getEl1.text().replace(/\s+/g, " ").trim();
  let wikiText = null;
  if (getWikiText) {
    const found = getWikiText
      .split(":")
      .map((item) => item.trim())
      .find((item) => item.includes(emoji));
    if (found) wikiText = found;
  }

  const getEl2 = $(
    ".emoji_card_list.border_top > div.emoji_card_content.border_top.small > div.category_all_list"
  );
  const meaningOfWikipedia = safeStr(getEl2.text()) || null;

  // Shortcode
  const getEl3 = $("table.table.table-hover.top_no_border").eq(0);
  const getEl4 = getEl3.find("tr").has(`sup > a[href='/${lang}/help-shortcode']`);
  const shortcode = getEl4.text().match(/(:[^:\s]+:)/)?.[1] || null;

  // Images par plateforme
  const arr = [];
  if (dataImages) {
    const $images = cheerio.load(dataImages);
    const getEl5 = $images(".emoji_card_content").find('img[loading="lazy"]');

    getEl5.each((_, el) => {
      const platform = safeStr(
        $images(el)
          .parent()
          .find("p[class='capitalize'] > a[class='text_blue']")
          .eq(1)
          .text()
      );
      const rawSrc = safeStr($images(el).attr("data-src") || $images(el).attr("src"));
      if (rawSrc) {
        const fullUrl = /^https?:\/\//i.test(rawSrc)
          ? rawSrc
          : `https://www.emojiall.com/${rawSrc.replace(/^\/+/, "")}`;
        arr.push({
          url: fullUrl,
          platform: platform || "Platform"
        });
      }
    });
  }

  return {
    meaning,
    moreMeaning,
    wikiText,
    meaningOfWikipedia,
    shortcode,
    images: arr,
    source: url
  };
}

function wrapped(text, max, font, ctx) {
  const words = safeStr(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [""];

  const lines = [];
  let line = "";
  ctx.font = font;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : `${words[i]} `;
    const testWidth = ctx.measureText(testLine).width;
    if (testWidth > max && i > 0) {
      lines.push(line.trim());
      line = words[i];
    } else {
      line = testLine;
    }
  }

  if (line.trim()) {
    lines.push(line.trim());
  }
  return lines;
}

function drawSquareRounded(ctx, x, y, w, h, r, color) {
  ctx.save();
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  if (color) {
    ctx.fillStyle = color;
  }
  ctx.fill();
  ctx.restore();
}

function drawLineSquareRounded(ctx, x, y, w, h, r, color, lineWidth) {
  ctx.save();
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

async function buildEmojiGridImage(rawImages, tmpDir, timestamp) {
  if (!Array.isArray(rawImages) || rawImages.length === 0) {
    return null;
  }

  const sizeImage = 190;
  const imageInRow = 5;
  const paddingOfTable = 20;
  const marginImageAndText = 10;
  const marginImage = 20;
  const marginText = 2;
  const fontSize = 30;
  const addWidthImage = 150;
  const font = `${fontSize}px Arial`;

  const measureCanvas = Canvas.createCanvas(10, 10);
  const measureCtx = measureCanvas.getContext("2d");

  const widthOfOneImage = sizeImage + marginImage * 2 + addWidthImage;

  const prepared = rawImages.map((item) => ({
    ...item,
    text: wrapped(item.platform, widthOfOneImage, font, measureCtx)
  }));

  const maxRowText = Math.max(
    1,
    ...prepared.map((item) => item.text.length || 1)
  );
  const heightForText =
    maxRowText * fontSize + marginText * 2 + fontSize;
  const heightOfOneImage =
    sizeImage + marginImageAndText + heightForText + marginImage + marginText;

  let loadedImages = await Promise.all(
    prepared.map(async (el) => {
      let imageLoaded = null;
      try {
        imageLoaded = await Canvas.loadImage(el.url);
      } catch (_) {
        try {
          const splitUrl = el.url.split("/");
          const folder = splitUrl[splitUrl.length - 2];
          const file = splitUrl[splitUrl.length - 1]?.replace(/\.png$/i, ".svg");
          if (folder && file) {
            const svgUrl = `https://www.emojiall.com/images/svg/${folder}/${file}`;
            imageLoaded = await Canvas.loadImage(svgUrl);
          }
        } catch (_) {
          imageLoaded = null;
        }
      }

      return imageLoaded ? { ...el, imageLoaded } : null;
    })
  );

  loadedImages = loadedImages.filter(Boolean);
  if (loadedImages.length === 0) {
    return null;
  }

  const rowsCount = Math.ceil(loadedImages.length / imageInRow);
  const widthTable =
    paddingOfTable + imageInRow * widthOfOneImage + paddingOfTable;
  const heightTable =
    paddingOfTable + rowsCount * heightOfOneImage + paddingOfTable;

  const canvas = Canvas.createCanvas(widthTable, heightTable);
  const ctx = canvas.getContext("2d");

  ctx.font = font;
  ctx.fillStyle = "#303342";
  ctx.fillRect(0, 0, widthTable, heightTable);
  ctx.textAlign = "center";

  for (let i = 0; i < loadedImages.length; i++) {
    const el = loadedImages[i];
    const col = i % imageInRow;
    const row = Math.floor(i / imageInRow);

    const xStart =
      paddingOfTable +
      marginImage +
      col * (sizeImage + marginImage * 2 + addWidthImage);
    const yStart = paddingOfTable + marginImage + row * heightOfOneImage;

    const cardX = xStart - marginImage + marginImage / 2;
    const cardY = yStart - marginImage + marginImage / 2;
    const cardW = widthOfOneImage - marginImage;
    const cardH = heightOfOneImage - marginImage;

    drawSquareRounded(ctx, cardX, cardY, cardW, cardH, 30, "#2c2f3b");
    drawLineSquareRounded(ctx, cardX, cardY, cardW, cardH, 30, "#3f4257", 5);

    ctx.drawImage(
      el.imageLoaded,
      xStart + addWidthImage / 2,
      yStart,
      sizeImage,
      sizeImage
    );

    ctx.fillStyle = "white";
    const texts = wrapped(el.platform, widthOfOneImage, ctx.font, ctx);
    for (let lineIdx = 0; lineIdx < texts.length; lineIdx++) {
      ctx.fillText(
        texts[lineIdx],
        xStart + sizeImage / 2 + addWidthImage / 2,
        yStart + sizeImage + marginImageAndText + 2 + fontSize * (lineIdx + 1)
      );
    }
  }

  await fs.ensureDir(tmpDir);
  const savePath = path.join(tmpDir, `${timestamp}.png`);
  await fs.writeFile(savePath, canvas.toBuffer("image/png"));
  return savePath;
}

module.exports = {
  config: {
    name: "emojimean",
    alias: ["em", "emojimeaning", "emojimean"],
    version: "1.6",
    author: "NTKhang",
    countDown: 5,
    role: 0,
    description: {
      fr: "Trouver la signification d'un émoji",
      vi: "Tìm nghĩa của emoji",
      en: "Find the meaning of emoji"
    },
    category: "wiki",
    guide: {
      fr: "   {pn} <émoji> : Trouver la signification d'un émoji",
      vi: "   {pn} <emoji>: Tìm nghĩa của emoji",
      en: "   {pn} <emoji>: Find the meaning of emoji"
    }
  },

  langs: {
    fr: {
      missingEmoji: "⚠️ Tu n'as pas saisi d'émoji.",
      meaningOfEmoji:
        "📌 Signification de l'émoji %1 :\n\n📄 Première signification : %2\n\n📑 Autres significations : %3%4\n\n📄 Shortcode : %5\n\n©️ Source : %6\n\n📺 Voici des images de l'émoji affichées sur différentes plateformes :",
      meaningOfWikipedia:
        '\n\n📝 Réagis à ce message pour voir la signification « %1 » depuis Wikipédia',
      meanOfWikipedia: '📑 Signification de « %1 » sur Wikipédia :\n%2',
      manyRequest:
        "⚠️ Le bot a envoyé trop de requêtes, merci de réessayer plus tard.",
      notHave: "Aucune",
      renderError:
        "⚠️ Une erreur est survenue lors de l'affichage de l'émoji."
    },
    vi: {
      missingEmoji: "⚠️ Bạn chưa nhập emoji",
      meaningOfEmoji:
        "📌 Ý nghĩa của emoji %1:\n\n📄 Nghĩa đầu tiên: %2\n\n📑 Nghĩa khác: %3%4\n\n📄 Shortcode: %5\n\n©️ Nguồn: %6\n\n📺 Dưới đây là hình ảnh hiện thị của emoji trên một số nền tảng:",
      meaningOfWikipedia: '\n\n📝 Reaction tin nhắn này để xem nghĩa "%1" từ Wikipedia',
      meanOfWikipedia: '📑 Nghĩa của "%1" trên Wikipedia:\n%2',
      manyRequest: "⚠️ Hiện tại bot đã gửi quá nhiều yêu cầu, vui lòng thử lại sau",
      notHave: "Không có",
      renderError: "⚠️ Đã xảy ra lỗi khi hiển thị emoji."
    },
    en: {
      missingEmoji: "⚠️ You have not entered an emoji",
      meaningOfEmoji:
        "📌 Meaning of emoji %1:\n\n📄 First meaning: %2\n\n📑 More meaning: %3%4\n\n📄 Shortcode: %5\n\n©️ Source: %6\n\n📺 Below are images of the emoji displayed on some platforms:",
      meaningOfWikipedia: '\n\n📝 React to this message to see the meaning "%1" from Wikipedia',
      meanOfWikipedia: '📑 Meaning of "%1" on Wikipedia:\n%2',
      manyRequest: "⚠️ The bot has sent too many requests, please try again later",
      notHave: "Not have",
      renderError: "⚠️ An error occurred while rendering the emoji."
    }
  },

  onStart: async function ({
    args,
    message,
    event,
    threadsData,
    getLang,
    commandName
  }) {
    const emoji = safeStr(args?.[0]);
    if (!emoji) {
      return message.reply(getLang("missingEmoji"));
    }

    let myLang = global?.GoatBot?.config?.language || "fr";
    try {
      const threadData = await threadsData?.get?.(event?.threadID);
      if (threadData?.data?.lang) {
        myLang = threadData.data.lang;
      }
    } catch (_) {}
    myLang = LANGS_SUPPORTED.includes(myLang) ? myLang : "en";

    let getMeaning = null;
    for (let attempt = 0; attempt <= 3; attempt++) {
      try {
        getMeaning = await getEmojiMeaning(emoji, myLang);
        break;
      } catch (e) {
        const status = e?.response?.status;
        if (status === 429 && attempt < 3) {
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          continue;
        }
        if (status === 429) {
          return message.reply(getLang("manyRequest"));
        }
        console.error("EMOJIMEAN FETCH ERROR:", e?.message || e);
        return message.reply(getLang("missingEmoji"));
      }
    }

    if (!getMeaning) {
      return message.reply(getLang("missingEmoji"));
    }

    const {
      meaning,
      moreMeaning,
      wikiText,
      meaningOfWikipedia,
      shortcode,
      source,
      images
    } = getMeaning;

    const tmpDir = path.join(__dirname, "tmp");
    const timestamp = Date.now();
    let savePath = null;
    let stream = null;

    try {
      savePath = await buildEmojiGridImage(images, tmpDir, timestamp);

      const bodyText = getLang(
        "meaningOfEmoji",
        emoji,
        meaning || getLang("notHave"),
        moreMeaning || getLang("notHave"),
        wikiText ? getLang("meaningOfWikipedia", wikiText) : "",
        shortcode || getLang("notHave"),
        source
      );

      if (savePath && fs.existsSync(savePath)) {
        stream = fs.createReadStream(savePath);
        return await message.reply(
          {
            body: bodyText,
            attachment: stream
          },
          (err, info) => {
            closeStreamSafe(stream);
            removeFileSafe(savePath);
            if (!err && wikiText && info?.messageID && global?.GoatBot?.onReaction) {
              global.GoatBot.onReaction.set(info.messageID, {
                commandName,
                author: event?.senderID,
                messageID: info.messageID,
                emoji,
                meaningOfWikipedia
              });
            }
          }
        );
      }

      return await message.reply(bodyText);
    } catch (err) {
      closeStreamSafe(stream);
      removeFileSafe(savePath);
      console.error("EMOJIMEAN RENDER ERROR:", err?.message || err);
      return message.reply(getLang("renderError"));
    }
  },

  onReaction: async ({ event, Reaction, message, getLang }) => {
    if (!Reaction || String(Reaction.author) !== String(event?.userID)) {
      return;
    }
    if (!Reaction.meaningOfWikipedia) {
      return;
    }
    return message.reply(
      getLang("meanOfWikipedia", Reaction.emoji, Reaction.meaningOfWikipedia)
    );
  }
};
	  
