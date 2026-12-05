const { recognizeSong } = require("st-shazam");
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const ffmpeg = require("fluent-ffmpeg");

function safeStr(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function unsendSafe(message, messageID) {
  if (!messageID || typeof message?.unsend !== "function") return;
  try {
    message.unsend(messageID);
  } catch (_) {}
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

function extractAudioFromVideo(videoPath, audioPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .noVideo()
      .audioCodec("libmp3lame")
      .audioFrequency(44100)
      .audioChannels(2)
      .audioBitrate("192k")
      .format("mp3")
      .save(audioPath)
      .on("end", () => {
        if (!fs.existsSync(audioPath)) {
          reject(new Error("Audio file was not created after conversion"));
        } else {
          resolve();
        }
      })
      .on("error", (err) => {
        reject(new Error("Failed to extract audio from video: " + err.message));
      });
  });
}

async function downloadBuffer(url, timeout = 30000) {
  const response = await axios.get(url, {
    responseType: "arraybuffer",
    timeout,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
    headers: { "User-Agent": "Mozilla/5.0" }
  });
  return Buffer.from(response.data);
}

module.exports = {
  config: {
    name: "shazam",
    aliases: [],
    version: "2.4.78",
    author: "ST | Sheikh Tamim",
    countDown: 5,
    role: 0,
    shortDescription: { en: "Identify songs from audio/video" },
    longDescription: {
      en: "Reply to an audio or video message with shazam to identify the song"
    },
    category: "music",
    guide: {
      en: "Reply to an audio/video with: shazam or shazam info for detailed information"
    }
  },

  onStart: async function ({ message, args, event, usersData }) {
    const userName =
      usersData && typeof usersData.getName === "function"
        ? await usersData.getName(event.senderID)
        : "Utilisateur";

    if (!event?.messageReply) {
      return message.reply(
        "⚠️ Please reply to an audio or video message with `shazam`."
      );
    }

    const attachments = Array.isArray(event.messageReply.attachments)
      ? event.messageReply.attachments
      : [];

    if (attachments.length === 0) {
      return message.reply(
        "⚠️ The message you replied to doesn't contain any audio or video."
      );
    }

    const mediaAttachment = attachments.find(
      (att) =>
        att &&
        (att.type === "audio" || att.type === "video") &&
        safeStr(att.url)
    );

    if (!mediaAttachment) {
      return message.reply(
        "⚠️ Please reply to a message containing a valid audio or video."
      );
    }

    const showDetailedInfo =
      Array.isArray(args) &&
      args[0] &&
      safeStr(args[0]).toLowerCase() === "info";

    const processingMsg = await message.reply(
      `🎵 ${userName}, identifying song... Please wait.`
    );

    const cacheDir = path.join(__dirname, "cache");
    fs.mkdirSync(cacheDir, { recursive: true });

    const timestamp = Date.now();
    const videoPath = path.join(cacheDir, `video_${timestamp}.mp4`);
    const audioPath = path.join(cacheDir, `audio_${timestamp}.mp3`);
    const createdFiles = [videoPath, audioPath];
    const openStreams = [];

    try {
      const mediaBuffer = await downloadBuffer(mediaAttachment.url, 45000);

      if (mediaAttachment.type === "video") {
        fs.writeFileSync(videoPath, mediaBuffer);
        await extractAudioFromVideo(videoPath, audioPath);
        removeFileSafe(videoPath);
      } else {
        fs.writeFileSync(audioPath, mediaBuffer);
      }

      const result = await recognizeSong(audioPath);
      removeFileSafe(audioPath);
      unsendSafe(message, processingMsg?.messageID);

      const matches = result?.results?.matches;
      const songsMap = result?.resources?.["shazam-songs"];

      if (!Array.isArray(matches) || matches.length === 0 || !songsMap) {
        return message.reply(
          "❌ No matches found. The song might not be in Shazam's database."
        );
      }

      const matchId = matches[0].id;
      const songData = songsMap[matchId];
      const attributes = songData?.attributes;

      if (!attributes) {
        return message.reply("❌ Song details could not be read.");
      }

      const previewUrl = safeStr(attributes?.streaming?.preview);

      if (showDetailedInfo) {
        const albums = result?.resources?.albums
          ? Object.values(result.resources.albums)
          : [];
        const genres = result?.resources?.genres
          ? Object.values(result.resources.genres)
          : [];

        const albumData = albums[0] || null;
        const genreData = genres[0] || null;

        const durationSec = Number(songData?.meta?.duration) || 0;
        const minutes = Math.floor(durationSec / 60);
        const seconds = Math.floor(durationSec % 60);

        let infoMessage = "✅ Song Information\n\n";
        infoMessage += `🎵 ${attributes.title || "Unknown Title"}\n`;
        infoMessage += `👤 ${attributes.artist || "Unknown Artist"}\n`;

        if (albumData?.attributes?.name) {
          infoMessage += `💿 ${albumData.attributes.name}\n`;
        }
        if (albumData?.attributes?.releaseDate) {
          infoMessage += `📅 ${albumData.attributes.releaseDate}\n`;
        }
        if (attributes.label) {
          infoMessage += `🏷️ ${attributes.label}\n`;
        }
        if (genreData?.attributes?.name) {
          infoMessage += `🎸 ${genreData.attributes.name}\n`;
        }

        infoMessage += `⏱️ ${minutes}:${seconds.toString().padStart(2, "0")}`;

        const replyAttachments = [];

        if (safeStr(attributes?.images?.coverArtHq)) {
          try {
            const artBuf = await downloadBuffer(attributes.images.coverArtHq);
            const artPath = path.join(cacheDir, `cover_${timestamp}.jpg`);
            fs.writeFileSync(artPath, artBuf);
            createdFiles.push(artPath);

            const artStream = fs.createReadStream(artPath);
            openStreams.push(artStream);
            replyAttachments.push(artStream);
          } catch (err) {
            console.error("Cover art error:", err?.message || err);
          }
        }

        if (previewUrl) {
          try {
            const previewBuf = await downloadBuffer(previewUrl);
            const previewPath = path.join(cacheDir, `preview_${timestamp}.m4a`);
            fs.writeFileSync(previewPath, previewBuf);
            createdFiles.push(previewPath);

            const previewStream = fs.createReadStream(previewPath);
            openStreams.push(previewStream);
            replyAttachments.push(previewStream);
          } catch (err) {
            console.error("Audio preview error:", err?.message || err);
            infoMessage += "\n\n⚠️ Audio preview unavailable";
          }
        }

        if (replyAttachments.length > 0) {
          await message.reply({
            body: infoMessage,
            attachment: replyAttachments
          });
        } else {
          await message.reply(infoMessage);
        }
      } else {
        let basicMessage = "✅ Song Found!\n\n";
        basicMessage += `🎵 ${attributes.title || "Unknown Title"}\n`;
        basicMessage += `👤 ${attributes.artist || "Unknown Artist"}`;

        if (previewUrl) {
          try {
            const previewBuf = await downloadBuffer(previewUrl);
            const previewPath = path.join(cacheDir, `preview_${timestamp}.mp3`);
            fs.writeFileSync(previewPath, previewBuf);
            createdFiles.push(previewPath);

            const previewStream = fs.createReadStream(previewPath);
            openStreams.push(previewStream);

            await message.reply({
              body: basicMessage,
              attachment: previewStream
            });
          } catch (err) {
            console.error("Audio preview error:", err?.message || err);
            basicMessage += "\n\n⚠️ Audio preview unavailable";
            await message.reply(basicMessage);
          }
        } else {
          basicMessage += "\n\n⚠️ No audio preview available";
          await message.reply(basicMessage);
        }
      }
    } catch (err) {
      console.error("SHAZAM ERROR:", err?.response?.data || err?.message || err);
      unsendSafe(message, processingMsg?.messageID);
      return message.reply(
        "⚠️ Error during recognition: " + (err?.message || "Unknown error")
      );
    } finally {
      openStreams.forEach(closeStreamSafe);
      setTimeout(() => {
        createdFiles.forEach(removeFileSafe);
      }, 3000);
    }
  }
};
  
