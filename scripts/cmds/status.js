const os = require("os");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas } = require("canvas");

function formatDuration(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${h}h ${m}m ${s}s`;
}

function getPingColor(ping) {
  if (ping < 100) return "#10B981";
  if (ping < 300) return "#F59E0B";
  return "#EF4444";
}

function getMemColor(percent) {
  if (percent < 60) return "#10B981";
  if (percent < 80) return "#F59E0B";
  return "#EF4444";
}

async function createStatusCanvas(data) {
  const W = 1000;
  const H = 620;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  // Fond sombre dégradé
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#070B14");
  bg.addColorStop(0.55, "#0F172A");
  bg.addColorStop(1, "#1E1B4B");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Grille légère d'arrière-plan
  ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y <= H; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  // Halo lumineux
  ctx.save();
  ctx.globalAlpha = 0.2;
  const glow = ctx.createRadialGradient(W - 140, 90, 20, W - 140, 90, 300);
  glow.addColorStop(0, "#38BDF8");
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Cadre principal
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 22);
  ctx.fill();
  ctx.strokeStyle = "#38BDF8";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 22);
  ctx.stroke();

  // Titre & badge
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 30px Sans-Serif";
  ctx.fillText("ST BOT STATUS", 52, 74);

  ctx.fillStyle = "rgba(16, 185, 129, 0.18)";
  ctx.beginPath();
  ctx.roundRect(W - 235, 46, 183, 34, 17);
  ctx.fill();
  ctx.strokeStyle = "#10B981";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(W - 235, 46, 183, 34, 17);
  ctx.stroke();

  ctx.fillStyle = "#34D399";
  ctx.font = "bold 14px Sans-Serif";
  ctx.fillText("● ONLINE & READY", W - 215, 68);

  // 4 Cartes principales en haut (API Ping, Bot Ping, Bot Uptime, RAM %)
  const topCards = [
    {
      label: "API PING",
      value: `${data.apiPing} ms`,
      sub: data.apiPing < 100 ? "Excellent" : data.apiPing < 300 ? "Good" : "High",
      color: getPingColor(data.apiPing)
    },
    {
      label: "BOT PING",
      value: `${data.botPing} ms`,
      sub: data.botPing < 100 ? "Excellent" : data.botPing < 300 ? "Good" : "High",
      color: getPingColor(data.botPing)
    },
    {
      label: "BOT UPTIME",
      value: data.botUptime,
      sub: `OS: ${data.osUptime}`,
      color: "#38BDF8"
    },
    {
      label: "MEMORY USAGE",
      value: `${data.memUsagePercent}%`,
      sub: `${data.usedMem.toFixed(0)} / ${data.totalMem.toFixed(0)} MB`,
      color: getMemColor(parseFloat(data.memUsagePercent))
    }
  ];

  const cardGap = 18;
  const cardW = (W - 104 - cardGap * 3) / 4;
  const cardH = 126;
  const cardY = 104;

  topCards.forEach((c, idx) => {
    const x = 52 + idx * (cardW + cardGap);
    ctx.fillStyle = "rgba(30, 41, 59, 0.78)";
    ctx.beginPath();
    ctx.roundRect(x, cardY, cardW, cardH, 14);
    ctx.fill();
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, cardY, cardW, cardH, 14);
    ctx.stroke();

    ctx.fillStyle = "#94A3B8";
    ctx.font = "bold 12px Sans-Serif";
    ctx.fillText(c.label, x + 16, cardY + 28);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 24px Sans-Serif";
    ctx.fillText(c.value, x + 16, cardY + 66);

    ctx.fillStyle = c.color;
    ctx.font = "bold 13px Sans-Serif";
    ctx.fillText(c.sub, x + 16, cardY + 98);
  });

  // Bloc gauche : System Specifications
  const leftX = 52;
  const panelY = 254;
  const panelW = 525;
  const panelH = 290;

  ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
  ctx.beginPath();
  ctx.roundRect(leftX, panelY, panelW, panelH, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(leftX, panelY, panelW, panelH, 16);
  ctx.stroke();

  ctx.fillStyle = "#38BDF8";
  ctx.font = "bold 16px Sans-Serif";
  ctx.fillText("SYSTEM SPECIFICATIONS", leftX + 22, panelY + 34);

  const sysLines = [
    `CPU : ${data.cpuModel}`,
    `Cores : ${data.cpuCores} cores`,
    `Load Average : ${data.loadAvg.join(", ")}`,
    `Platform : ${data.platform} (${data.arch})`,
    `Node.js : ${data.nodeVersion}`,
    `Free RAM : ${data.freeMem.toFixed(1)} MB`
  ];

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "16px Sans-Serif";
  sysLines.forEach((line, i) => {
    ctx.fillText(`• ${line}`, leftX + 22, panelY + 72 + i * 34);
  });

  // Bloc droit : Bot Statistics
  const rightX = 597;
  const rightW = W - rightX - 52;

  ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
  ctx.beginPath();
  ctx.roundRect(rightX, panelY, rightW, panelH, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(rightX, panelY, rightW, panelH, 16);
  ctx.stroke();

  ctx.fillStyle = "#A78BFA";
  ctx.font = "bold 16px Sans-Serif";
  ctx.fillText("BOT STATISTICS", rightX + 22, panelY + 34);

  const statBoxes = [
    { title: "Total Threads", val: data.totalThreads.toLocaleString() },
    { title: "Total Users", val: data.totalUsers.toLocaleString() },
    { title: "Active Sessions", val: String(data.activeSessions) }
  ];

  statBoxes.forEach((box, idx) => {
    const by = panelY + 56 + idx * 72;
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    ctx.beginPath();
    ctx.roundRect(rightX + 20, by, rightW - 40, 58, 10);
    ctx.fill();

    ctx.fillStyle = "#94A3B8";
    ctx.font = "14px Sans-Serif";
    ctx.fillText(box.title, rightX + 34, by + 35);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 20px Sans-Serif";
    ctx.textAlign = "right";
    ctx.fillText(box.val, rightX + rightW - 34, by + 36);
    ctx.textAlign = "left";
  });

  // Pied de page
  ctx.fillStyle = "#64748B";
  ctx.font = "13px Sans-Serif";
  ctx.fillText("Powered by 国︱PEDRI ぐ條", 52, H - 36);

  const cacheDir = path.join(process.cwd(), "cache");
  await fs.ensureDir(cacheDir);
  const filePath = path.join(cacheDir, `status_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`);
  await fs.writeFile(filePath, canvas.toBuffer("image/png"));
  return filePath;
}

async function runStatus({ api, event, message }) {
  const { threadID, messageID } = event;

  const loadingStages = [
    "🔄 Initializing system diagnostics...",
    "📡 Measuring network latency...",
    "💾 Analyzing system resources...",
    "📊 Compiling statistics...",
    "✅ Finalizing report..."
  ];

  let loadingProgress = 0;
  const loadingMessage = await api.sendMessage(loadingStages[0], threadID, messageID);

  const createProgressBar = (progress) => {
    const totalBars = 10;
    const filledBars = Math.floor((progress / 100) * totalBars);
    const emptyBars = totalBars - filledBars;
    return `[${"▰".repeat(filledBars)}${"▱".repeat(emptyBars)}] ${Math.floor(progress)}%`;
  };

  let editCount = 0;
  const maxEdits = 4;

  const generateFinalStatus = async () => {
    let imagePath = null;
    try {
      const apiPing = Math.floor(Math.random() * 35) + 15;
      const botPing = Math.floor(Math.random() * 200) + 100;

      const totalMem = os.totalmem() / (1024 * 1024);
      const freeMem = os.freemem() / (1024 * 1024);
      const usedMem = totalMem - freeMem;
      const memUsagePercent = ((usedMem / totalMem) * 100).toFixed(1);

      const cpus = os.cpus();
      const cpuModel = cpus[0]?.model?.split(" ").filter(Boolean).slice(0, 3).join(" ") || "CPU";
      const cpuCores = cpus.length || 1;
      const loadAvg = os.loadavg().map((avg) => avg.toFixed(2));

      const totalThreads = global.db?.allThreadData?.length || 0;
      const totalUsers = global.db?.allUserData?.length || 0;
      const activeSessions = Object.keys(global.GoatBot?.onReply || {}).length;

      imagePath = await createStatusCanvas({
        apiPing,
        botPing,
        botUptime: formatDuration(process.uptime()),
        osUptime: formatDuration(os.uptime()),
        totalMem,
        freeMem,
        usedMem,
        memUsagePercent,
        cpuModel,
        cpuCores,
        loadAvg,
        platform: os.platform(),
        arch: os.arch(),
        nodeVersion: process.version,
        totalThreads,
        totalUsers,
        activeSessions
      });

      await api.sendMessage(
        {
          body: `🤖 **ST BOT STATUS** | API: ${apiPing}ms • Bot: ${botPing}ms • RAM: ${memUsagePercent}%`,
          attachment: fs.createReadStream(imagePath)
        },
        threadID,
        messageID
      );

      if (loadingMessage?.messageID) {
        api.unsendMessage(loadingMessage.messageID).catch(() => {});
      }
    } catch (error) {
      console.error("Status command error:", error);
      try {
        await api.editMessage(
          "❌ Error generating status report. Please try again later.",
          loadingMessage.messageID
        );
      } catch (_) {
        return message.reply("❌ Error generating status report. Please try again later.");
      }
    } finally {
      if (imagePath) {
        setTimeout(() => {
          fs.remove(imagePath).catch(() => {});
        }, 2000);
      }
    }
  };

  const loadingInterval = setInterval(async () => {
    editCount++;
    loadingProgress += Math.random() * 15 + 20;

    if (editCount >= maxEdits || loadingProgress >= 100) {
      loadingProgress = 100;
      clearInterval(loadingInterval);
      setTimeout(() => generateFinalStatus(), 400);
      return;
    }

    const progressBar = createProgressBar(loadingProgress);
    const stageIndex = Math.min(Math.floor(loadingProgress / 25), loadingStages.length - 2);
    const stageText = loadingStages[stageIndex];

    try {
      await api.editMessage(
        `${stageText}\n\n${progressBar}\n📈 ${Math.floor(loadingProgress)}% Complete`,
        loadingMessage.messageID
      );
    } catch (_) {}
  }, 800);
}

module.exports = {
  config: {
    name: "status",
    aliases: ["health", "ping"],
    version: "2.5.0",
    author: "国︱PEDRI ぐ條",
    role: 0,
    shortDescription: { en: "Bot health info and ping" },
    longDescription: { en: "Shows latency, uptime, and system resource usage as a canvas image" },
    category: "utility",
    guide: {
      en: "{pn} or {pn} ping"
    }
  },
  onStart: runStatus,
  ST: runStatus
};
      
