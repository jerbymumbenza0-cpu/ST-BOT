process.on('unhandledRejection', error => console.log('⚠️ Erreur ignorée :', error));
process.on('uncaughtException', error => console.log('⚠️ Exception bloquée :', error));

const axios = require("axios");
const fs = require("fs-extra");
const { execSync } = require('child_process');
const log = require('./logger/log.js');
const path = require("path");
global.File = class File {};

// ──────────────── ECONOMY BOOT GLOBALS (K -> Tg) ──────────────── //
const ECONOMY_SUFFIX_MAP = {
  k: 1e3,   m: 1e6,   b: 1e9,   t: 1e12,
  qa: 1e15, qi: 1e18, sx: 1e21, sp: 1e24,
  oc: 1e27, no: 1e30, dc: 1e33, ud: 1e36,
  dd: 1e39, td: 1e42, qad: 1e45, qid: 1e48,
  sxd: 1e51, spd: 1e54, ocd: 1e57, nod: 1e60,
  vg: 1e63, uv: 1e66, dv: 1e69, tv: 1e72,
  qav: 1e75, qiv: 1e78, sxv: 1e81, spv: 1e84,
  ocv: 1e87, nov: 1e90, tg: 1e93
};

const ECONOMY_UNITS = [
  { value: 1e93, symbol: "Tg" },
  { value: 1e90, symbol: "Nov" },
  { value: 1e87, symbol: "Ocv" },
  { value: 1e84, symbol: "Spv" },
  { value: 1e81, symbol: "Sxv" },
  { value: 1e78, symbol: "Qiv" },
  { value: 1e75, symbol: "Qav" },
  { value: 1e72, symbol: "Tv" },
  { value: 1e69, symbol: "Dv" },
  { value: 1e66, symbol: "Uv" },
  { value: 1e63, symbol: "Vg" },
  { value: 1e60, symbol: "Nod" },
  { value: 1e57, symbol: "Ocd" },
  { value: 1e54, symbol: "Spd" },
  { value: 1e51, symbol: "Sxd" },
  { value: 1e48, symbol: "Qid" },
  { value: 1e45, symbol: "Qad" },
  { value: 1e42, symbol: "Td" },
  { value: 1e39, symbol: "Dd" },
  { value: 1e36, symbol: "Ud" },
  { value: 1e33, symbol: "Dc" },
  { value: 1e30, symbol: "No" },
  { value: 1e27, symbol: "Oc" },
  { value: 1e24, symbol: "Sp" },
  { value: 1e21, symbol: "Sx" },
  { value: 1e18, symbol: "Qi" },
  { value: 1e15, symbol: "Qa" },
  { value: 1e12, symbol: "T" },
  { value: 1e9,  symbol: "B" },
  { value: 1e6,  symbol: "M" },
  { value: 1e3,  symbol: "K" }
];

function bootParseAmount(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const cleaned = String(raw || "").trim().replace(/\s+/g, "").replace(",", ".");
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,3})$/);
  if (!match) return NaN;
  const value = Number(match[1]);
  const suffix = match[2].toLowerCase();
  if (!Number.isFinite(value)) return NaN;
  if (!suffix) return value;
  const mult = ECONOMY_SUFFIX_MAP[suffix];
  return mult ? value * mult : NaN;
}

function bootFormatMoney(value, { includeSmall = true } = {}) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const regionCode = global.GoatBot?.config?.language || "fr-FR";

  for (const unit of ECONOMY_UNITS) {
    if (!includeSmall && (unit.symbol === "K" || unit.symbol === "M")) continue;
    if (abs >= unit.value) {
      const short = (abs / unit.value).toFixed(2).replace(/\.?0+$/, "");
      return `${sign}${short}${unit.symbol}`;
    }
  }
  return `${sign}${Math.round(abs).toLocaleString(regionCode)}`;
}

global.ECONOMY_SUFFIX_MAP = Object.freeze({ ...ECONOMY_SUFFIX_MAP });
global.ECONOMY_UNITS = Object.freeze([...ECONOMY_UNITS]);
global.parseAmount = global.parseAmount || bootParseAmount;
global.formatMoney = global.formatMoney || bootFormatMoney;

function validJSON(pathDir) {
  if (!fs.existsSync(pathDir))
    throw new Error(`File "${pathDir}" not found`);
  try {
    JSON.parse(fs.readFileSync(pathDir, "utf8"));
    return true;
  }
  catch (err) {
    throw new Error(err.message);
  }
}

const dirConfig = path.normalize(`${__dirname}/config.json`);
const dirConfigCommands = path.normalize(`${__dirname}/configCommands.json`);
const dirAccount = path.normalize(`${__dirname}/account.txt`);

for (const pathDir of [dirConfig, dirConfigCommands]) {
  try {
    validJSON(pathDir);
  }
  catch (err) {
    log.error("CONFIG", `Invalid JSON file "${pathDir.replace(__dirname, "")}":\n${err.message.split("\n").map(line => `  ${line}`).join("\n")}\nPlease fix it and restart bot`);
    process.exit(0);
  }
}

const config = require(dirConfig);
if (config.whiteListMode?.whiteListIds && Array.isArray(config.whiteListMode.whiteListIds))
  config.whiteListMode.whiteListIds = config.whiteListMode.whiteListIds.map(id => id.toString());
const configCommands = require(dirConfigCommands);

global.GoatBot = {
  startTime: Date.now() - process.uptime() * 1000,
  commands: new Map(),
  eventCommands: new Map(),
  commandFilesPath: [],
  eventCommandsFilesPath: [],
  aliases: new Map(),
  onFirstChat: [],
  onChat: [],
  onEvent: [],
  onReply: new Map(),
  onReaction: new Map(),
  onAnyEvent: [],
  config,
  configCommands,
  envCommands: {},
  envEvents: {},
  envGlobal: {},
  reLoginBot: function () { },
  Listening: null,
  oldListening: [],
  callbackListenTime: {},
  storage5Message: [],
  fcaApi: null,
  botID: null,
};

global.GoatBot.updateAvailable = { hasUpdate: false, newVersion: null };
global.GoatBot.updateRefuseUntil = null;
global.updateAvailable = global.GoatBot.updateAvailable;
global.updateRefuseUntil = global.GoatBot.updateRefuseUntil;

global.db = {
  allThreadData: [],
  allUserData: [],
  allDashBoardData: [],
  allGlobalData: [],
  threadModel: null,
  userModel: null,
  dashboardModel: null,
  globalModel: null,
  threadsData: null,
  usersData: null,
  dashBoardData: null,
  globalData: null,
  receivedTheFirstMessage: {}
};

global.client = {
  dirConfig,
  dirConfigCommands,
  dirAccount,
  countDown: {},
  cache: {},
  database: {
    creatingThreadData: [],
    creatingUserData: [],
    creatingDashBoardData: [],
    creatingGlobalData: []
  },
  commandBanned: configCommands.commandBanned,
  premiumRequests: []
};

const utils = require("./utils.js");
global.utils = Object.assign(utils, {
  ECONOMY_SUFFIX_MAP: global.ECONOMY_SUFFIX_MAP,
  ECONOMY_UNITS: global.ECONOMY_UNITS,
  parseAmount: global.parseAmount,
  formatMoney: global.formatMoney
});
const { colors } = utils;
global.GoatBot.stagent = require("./bot/stagent.js");
global.stagent = global.GoatBot.stagent;

global.temp = {
  createThreadData: [],
  createUserData: [],
  createThreadDataError: [],
  filesOfGoogleDrive: {
    arraybuffer: {},
    stream: {},
    fileNames: {}
  },
  contentScripts: {
    cmds: {},
    events: {}
  }
};

const watchAndReloadConfig = (dir, type, prop, logName) => {
  let lastModified = fs.statSync(dir).mtimeMs;
  let isFirstModified = true;

  fs.watch(dir, (eventType) => {
    if (eventType === type) {
      const oldConfig = global.GoatBot[prop];
      setTimeout(() => {
        try {
          if (isFirstModified) {
            isFirstModified = false;
            return;
          }
          if (lastModified === fs.statSync(dir).mtimeMs) {
            return;
          }
          global.GoatBot[prop] = JSON.parse(fs.readFileSync(dir, 'utf-8'));
          log.success(logName, `Reloaded ${dir.replace(process.cwd(), "")}`);
        }
        catch (err) {
          log.warn(logName, `Can't reload ${dir.replace(process.cwd(), "")}`);
          global.GoatBot[prop] = oldConfig;
        }
        finally {
          lastModified = fs.statSync(dir).mtimeMs;
        }
      }, 200);
    }
  });
};

watchAndReloadConfig(dirConfigCommands, 'change', 'configCommands', 'CONFIG COMMANDS');
watchAndReloadConfig(dirConfig, 'change', 'config', 'CONFIG');

global.GoatBot.envGlobal = global.GoatBot.configCommands.envGlobal;
global.GoatBot.envCommands = global.GoatBot.configCommands.envCommands;
global.GoatBot.envEvents = global.GoatBot.configCommands.envEvents;

const getText = global.utils.getText;

// ———————————————— AUTO RESTART DÉSACTIVÉ ———————————————— //
// La section de redémarrage programmé a été supprimée selon ta demande.

// ———————————————— CHECK UPDATE REFUSE EXPIRY ———————————————— //
setInterval(() => {
  if (global.updateRefuseUntil && Date.now() > global.updateRefuseUntil) {
    if ((global.updateAvailable && global.updateAvailable.newVersion) || (global.GoatBot.updateAvailable && global.GoatBot.updateAvailable.newVersion)) {
      if (global.updateAvailable) global.updateAvailable.hasUpdate = true;
      if (global.GoatBot.updateAvailable) global.GoatBot.updateAvailable.hasUpdate = true;
      global.updateRefuseUntil = null;
      global.GoatBot.updateRefuseUntil = null;
      global.updateNotificationSent = {
        users: new Set(),
        admins: new Set()
      };
      utils.log.warn("UPDATE", "Update refuse period expired. Update requirement re-enabled.");
    }
  }
}, 60000);

(async () => {
  global.utils.sendMail = () => Promise.reject(new Error("Gmail not configured"));
  global.utils.transporter = null;

  // ———————————————— INITIALIZE GITHUB SYNC ———————————————— //
  if (config.githubIntegration?.enable) {
    try {
      const githubSync = await utils.initGitHubSync(config);
      if (githubSync && githubSync.initialized) {
        const testResult = await githubSync.testConnection();
        if (testResult.success) {
          log.info("GITHUB", "GitHub integration ready");
        } else {
          log.warn("GITHUB", "GitHub connection failed:", testResult.message);
        }
      }
    } catch (error) {
      log.error("GITHUB", "Failed to initialize GitHub sync:", error.message);
    }
  }

  // ———————————————— CHECK VERSION (SÉCURISÉ) ———————————————— //
  try {
    const { data: { version } } = await axios.get("https://raw.githubusercontent.com/sheikhtamimlover/ST-BOT/main/package.json", { timeout: 5000 });
    const currentVersion = require("./package.json").version;
    if (compareVersion(version, currentVersion) === 1) {
      global.updateAvailable.hasUpdate = true;
      global.updateAvailable.newVersion = version;
      global.GoatBot.updateAvailable.hasUpdate = true;
      global.GoatBot.updateAvailable.newVersion = version;

      global.updateNotificationSent = {
        users: new Set(),
        admins: new Set()
      };

      utils.log.master("NEW VERSION", getText(
        "Goat",
        "newVersionDetected",
        colors.gray(currentVersion),
        colors.hex("#eb6a07", version),
        colors.hex("#eb6a07", "node update")
      ));
    } else {
      global.updateAvailable.hasUpdate = false;
      global.updateAvailable.newVersion = null;
      global.GoatBot.updateAvailable.hasUpdate = false;
      global.GoatBot.updateAvailable.newVersion = null;
    }
  } catch (err) {
    log.warn("VERSION", "Impossible de vérifier la mise à jour (ignoré pour éviter le crash).");
  }

  // ———————————————————— LOGIN ———————————————————— //
  require(`./bot/login/login.js`);
})();

function compareVersion(version1, version2) {
  const v1 = version1.split(".");
  const v2 = version2.split(".");
  for (let i = 0; i < 3; i++) {
    if (parseInt(v1[i]) > parseInt(v2[i]))
      return 1;
    if (parseInt(v1[i]) < parseInt(v2[i]))
      return -1;
  }
  return 0;
}
