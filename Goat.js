process.on('unhandledRejection', error => console.log('⚠️ Erreur ignorée :', error));
process.on('uncaughtException', error => console.log('⚠️ Exception bloquée :', error));

const axios = require("axios");
const fs = require("fs-extra");
const { execSync } = require('child_process');
const log = require('./logger/log.js');
const path = require("path");
global.File = class File {};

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
global.utils = utils;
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
                              
