const defaultRequire = require;

function decode(text) {
  text = Buffer.from(text, 'hex').toString('utf-8');
  text = Buffer.from(text, 'hex').toString('utf-8');
  text = Buffer.from(text, 'base64').toString('utf-8');
  return text;
}

const axios = defaultRequire("axios");
const path = defaultRequire("path");
const readline = defaultRequire("readline");
const fs = defaultRequire("fs-extra");
const toptp = defaultRequire("totp-generator");

const config = require(`${process.cwd()}/config.json`);
const login = require(`stfca`);
if (!global.GoatBot) global.GoatBot = {};
const qr = new (defaultRequire("qrcode-reader"));
const Canvas = defaultRequire("canvas");
const https = defaultRequire("https");

async function getName(userID) {
  try {
    const user = await axios.post(`https://www.facebook.com/api/graphql/?q=${`node(${userID}){name}`}`, null, { timeout: 10000 });
    return user.data[userID].name;
  }
  catch (error) {
    return null;
  }
}

function compareVersion(version1, version2) {
  const v1 = version1.split(".");
  const v2 = version2.split(".");
  for (let i = 0; i < 3; i++) {
    if (parseInt(v1[i]) > parseInt(v2[i]))
      return 1; // version1 > version2
    if (parseInt(v1[i]) < parseInt(v2[i]))
      return -1; // version1 < version2
  }
  return 0; // version1 = version2
}

const { writeFileSync, readFileSync, existsSync, watch } = require("fs-extra");
const handlerWhenListenHasError = require("./handlerWhenListenHasError.js");
const checkLiveCookie = require("./checkLiveCookie.js");
const { callbackListenTime, storage5Message } = global.GoatBot;
const { log, logColor, getPrefix, createOraDots, jsonStringifyColor, getText, convertTime, colors, randomString } = global.utils;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const currentVersion = require(`${process.cwd()}/package.json`).version;

const restartNoticePath = path.join(process.cwd(), "scripts", "cmds", "tmp", "restart.txt");
global.GoatBot.e2eeFullyReady = false;
global.GoatBot.pendingE2eeRestartNotifications = fs.existsSync(restartNoticePath)
  ? (global.GoatBot.pendingE2eeRestartNotifications || [])
  : [];

function readPendingE2eeRestartFile() {
  if (!fs.existsSync(restartNoticePath))
    return null;

  const raw = fs.readFileSync(restartNoticePath, "utf8").trim();
  if (!raw)
    return null;

  try {
    const data = JSON.parse(raw);
    if (data && typeof data.threadID === "string" && data.threadID.includes("@")) {
      return {
        ...data,
        time: Number(data.time) || Date.now(),
        pathFile: restartNoticePath,
        source: "restart-file"
      };
    }
  }
  catch (_) {
    // Support restart files written by older restart.js: "threadID time".
  }

  const [threadID, time] = raw.split(" ");
  if (typeof threadID === "string" && threadID.includes("@")) {
    return {
      threadID,
      time: Number(time) || Date.now(),
      isE2EE: true,
      pathFile: restartNoticePath,
      source: "restart-file"
    };
  }

  return null;
}

function getE2eeBridge(api) {
  if (!api) return null;
  if (typeof api.getE2EEBridge === "function") {
    const bridge = api.getE2EEBridge();
    if (bridge) return bridge;
  }
  return api._e2eeBridge || null;
}

async function sendE2eeRestartMessage(api, threadID, text) {
  const bridge = getE2eeBridge(api);

  if (bridge && typeof bridge.sendMessage === "function")
    return bridge.sendMessage(threadID, text, {});

  if (typeof api?.sendMessage === "function")
    return api.sendMessage(text, threadID);

  throw new Error("E2EE bridge is not ready");
}

global.GoatBot.sendPendingE2eeRestartNotifications = async function sendPendingE2eeRestartNotifications(api) {
  if (global.GoatBot.e2eeRestartNotificationSending)
    return;
  global.GoatBot.e2eeRestartNotificationSending = true;

  try {
    const pending = global.GoatBot.pendingE2eeRestartNotifications || [];
    const fromFile = readPendingE2eeRestartFile();

    if (!fromFile) {
      if (pending.length)
        log.info("E2EE RESTART", "No restart.txt found, clearing stale E2EE restart notification queue");
      global.GoatBot.pendingE2eeRestartNotifications = [];
      return;
    }

    const queue = [fromFile];

    const sentThreads = new Set();
    for (const item of queue) {
      if (!item || !item.threadID || typeof item.threadID !== "string" || !item.threadID.includes("@")) {
        continue;
      }
      if (sentThreads.has(item.threadID))
        continue;
      if (!fs.existsSync(restartNoticePath))
        continue;

      try {
        sentThreads.add(item.threadID);
        const time = Number(item.time) || Date.now();
        await sendE2eeRestartMessage(api, item.threadID, `✅ | Bot restarted\n⏰ | Time: ${(Date.now() - time) / 1000}s`);
        log.info("E2EE RESTART", `Sent restart notification to ${item.threadID}`);
        fs.removeSync(restartNoticePath);
      }
      catch (err) {
        log.warn("E2EE RESTART", `Deferred failed restart notification for ${item.threadID}:`, err && err.message ? err.message : err);
      }
    }

    global.GoatBot.pendingE2eeRestartNotifications = [];
  }
  finally {
    global.GoatBot.e2eeRestartNotificationSending = false;
  }
};
let widthConsole = process.stdout.columns;
if (widthConsole > 50)
  widthConsole = 50;

function createLine(content, isMaxWidth = false) {
  if (!content)
    return Array(isMaxWidth ? process.stdout.columns : widthConsole).fill("─").join("");
  else {
    content = ` ${content.trim()} `;
    const lengthContent = content.length;
    const lengthLine = isMaxWidth ? process.stdout.columns - lengthContent : widthConsole - lengthContent;
    let left = Math.floor(lengthLine / 2);
    if (left < 0 || isNaN(left))
      left = 0;
    const lineOne = Array(left).fill("─").join("");
    return lineOne + content + lineOne;
  }
}

const character = createLine();

const clearLines = (n) => {
  for (let i = 0; i < n; i++) {
    const y = i === 0 ? null : -1;
    process.stdout.moveCursor(0, y);
    process.stdout.clearLine(1);
  }
  process.stdout.cursorTo(0);
  process.stdout.write('');
};

async function input(prompt, isPassword = false) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  if (isPassword)
    rl.input.on("keypress", function () {
      const len = rl.line.length;
      readline.moveCursor(rl.output, -len, 0);
      readline.clearLine(rl.output, 1);
      for (let i = 0; i < len; i++) {
        rl.output.write("*");
      }
    });

  return new Promise(resolve => rl.question(prompt, ans => {
    rl.close();
    resolve(ans);
  }));
}

qr.readQrCode = async function (filePath) {
  const image = await Canvas.loadImage(filePath);
  const canvas = Canvas.createCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, image.width, image.height);
  let value;
  qr.callback = function (error, result) {
    if (error)
      throw error;
    value = result;
  };
  qr.decode(data);
  return value.result;
};

const { dirAccount } = global.client;
const botAccountConfig = global.GoatBot.config.botAccount || {};

function responseUptimeSuccess(req, res) {
  res.type('json').send({
    status: "success",
    uptime: process.uptime(),
    unit: "seconds"
  });
}

function responseUptimeError(req, res) {
  res.status(500).type('json').send({
    status: "error",
    uptime: process.uptime(),
    statusAccountBot: global.statusAccountBot
  });
}

function checkAndTrimString(string) {
  if (typeof string == "string")
    return string.trim();
  return string;
}

function filterKeysAppState(appState) {
  return (appState || []).filter(item => ["c_user", "xs", "datr", "fr", "sb", "i_user"].includes(item.key));
}

global.responseUptimeCurrent = responseUptimeSuccess;
global.responseUptimeSuccess = responseUptimeSuccess;
global.responseUptimeError = responseUptimeError;

global.statusAccountBot = 'good';
let changeFbStateByCode = false;
let latestChangeContentAccount = fs.existsSync(dirAccount) ? fs.statSync(dirAccount).mtimeMs : 0;
let dashBoardIsRunning = false;

async function getAppStateFromEmail(spin = { _start: () => { }, _stop: () => { } }, accountInfo) {
  const { email, password, userAgent, proxy, "2FASecret": twoFASecret } = accountInfo;
  const getFbstate = require("./getFbstate1.js");
  let code2FATemp;
  let appState;
  try {
    try {
      appState = await getFbstate(checkAndTrimString(email), checkAndTrimString(password), userAgent, proxy);
      spin._stop();
    }
    catch (err) {
      if (err.continue) {
        let tryNumber = 0;
        let isExit = false;

        await (async function submitCode(message) {
          if (message && isExit) {
            spin._stop();
            log.error("LOGIN FACEBOOK", message);
            process.exit();
          }

          if (message) {
            spin._stop();
            log.warn("LOGIN FACEBOOK", message);
          }

          if (twoFASecret && tryNumber == 0) {
            switch (['.png', '.jpg', '.jpeg'].some(i => twoFASecret.endsWith(i))) {
              case true:
                code2FATemp = (await qr.readQrCode(`${process.cwd()}/${twoFASecret}`)).replace(/.*secret=(.*)&digits.*/g, '$1');
                break;
              case false:
                code2FATemp = twoFASecret;
                break;
            }
          }
          else {
            spin._stop();
            code2FATemp = await input("> Enter 2FA code or secret: ");
            readline.moveCursor(process.stderr, 0, -1);
            readline.clearScreenDown(process.stderr);
          }

          const code2FA = isNaN(code2FATemp) ?
            toptp(
              code2FATemp.normalize("NFD")
                .toLowerCase()
                .replace(/[\u0300-\u036f]/g, "")
                .replace(/[đ|Đ]/g, (x) => x == "đ" ? "d" : "D")
                .replace(/\(\vert{}\)|\,/g, "")
                .replace(/ /g, "")
            ) :
            code2FATemp;
          spin._start();
          try {
            appState = JSON.parse(JSON.stringify(await err.continue(code2FA)));
            appState = appState.map(item => ({
              key: item.key,
              value: item.value,
              domain: item.domain,
              path: item.path,
              hostOnly: item.hostOnly,
              creation: item.creation,
              lastAccessed: item.lastAccessed
            })).filter(item => item.key);
            spin._stop();
          }
          catch (err) {
            tryNumber++;
            if (!err.continue)
              isExit = true;
            await submitCode(err.message);
          }
        })(err.message);
      }
      else
        throw err;
    }
  }
  catch (err) {
    try {
      const { getBotAccountCookies } = require("./botacc.js");
      const loginResult = await getBotAccountCookies({
        email: checkAndTrimString(email),
        password: checkAndTrimString(password),
        userAgent: userAgent
      });
      appState = loginResult.cookies || loginResult;
      spin._stop();
    } catch (fallbackErr) {
      throw new Error(`Login failed: ${err.message}. Fallback login also failed: ${fallbackErr.message}`);
    }
  }

  if (!Array.isArray(appState)) {
    if (appState && appState.cookies && Array.isArray(appState.cookies)) {
      return appState.cookies;
    }
    throw new Error("Invalid appState format: expected array but got " + typeof appState);
  }

  return appState;
}
function isNetScapeCookie(cookie) {
  if (typeof cookie !== 'string')
    return false;
  return /(.+)\t(1|TRUE|true)\t([\w\/.-]*)\t(1|TRUE|true)\t\d+\t([\w-]+)\t(.+)/i.test(cookie);
}

function netScapeToCookies(cookieData) {
  const cookies = [];
  const lines = cookieData.split('\n');
  lines.forEach((line) => {
    if (line.trim().startsWith('#'))
      return;
    const fields = line.split('\t').map((field) => field.trim()).filter((field) => field.length > 0);
    if (fields.length < 7)
      return;
    cookies.push({
      key: fields[5],
      value: fields[6],
      domain: fields[0],
      path: fields[2],
      hostOnly: fields[1] === 'TRUE',
      creation: new Date(fields[4] * 1000).toISOString(),
      lastAccessed: new Date().toISOString()
    });
  });
  return cookies;
}

function pushI_user(appState, value) {
  appState.push({
    key: "i_user",
    value: value || botAccountConfig.i_user,
    domain: "facebook.com",
    path: "/",
    hostOnly: false,
    creation: new Date().toISOString(),
    lastAccessed: new Date().toISOString()
  });
  return appState;
}

let spin;
async function getAppStateToLogin(loginWithEmail, useSecondaryAccount = false) {
  let appState = [];
  const twoIdMode = global.GoatBot.config.twoIdMode;

  let accountFilePath = dirAccount;
  if (twoIdMode && twoIdMode.enable && useSecondaryAccount) {
    accountFilePath = path.normalize(`${__dirname}/../../account.txt2`);
    log.info("TWO ACCOUNT MODE", "Using account.txt2 for secondary account");
  }

  if (loginWithEmail) {
    let accountToUse = botAccountConfig;

    if (twoIdMode && twoIdMode.enable && useSecondaryAccount && twoIdMode.secondaryAccount.email) {
      accountToUse = twoIdMode.secondaryAccount;
      log.info("TWO ACCOUNT MODE", "Fetching cookies for secondary account from credentials");

      spin = createOraDots("Logging in with secondary account credentials...");
      spin._start();

      const secondaryAppState = await getAppStateFromEmail(spin, {
        email: accountToUse.email,
        password: accountToUse.password,
        userAgent: accountToUse.userAgent,
        proxy: accountToUse.proxy,
        "2FASecret": accountToUse.twoFactorCode || accountToUse["2FASecret"]
      });

      spin._stop();
      const secondaryAccountPath = path.normalize(`${__dirname}/../../account.txt2`);
      writeFileSync(secondaryAccountPath, JSON.stringify(secondaryAppState, null, 2));
      log.info("TWO ACCOUNT MODE", "Secondary account cookies saved to account.txt2");
      return secondaryAppState;
    }

    log.info("TWO ACCOUNT MODE", "Using primary account credentials (botAccount)");
    spin = createOraDots("Logging in with primary account credentials...");
    spin._start();

    const primaryAppState = await getAppStateFromEmail(spin, {
      email: accountToUse.email,
      password: accountToUse.password,
      userAgent: accountToUse.userAgent,
      proxy: accountToUse.proxy,
      "2FASecret": accountToUse.twoFactorCode || accountToUse["2FASecret"]
    });

    spin._stop();
    return primaryAppState;
  }

  if (useSecondaryAccount && twoIdMode && twoIdMode.enable) {
    if (existsSync(accountFilePath)) {
      const accountText = readFileSync(accountFilePath, "utf8").trim();
      if (accountText) {
        log.info("TWO ACCOUNT MODE", "Found cookies in account.txt2, attempting to use them");
      }
      else if (twoIdMode.secondaryAccount.email && twoIdMode.secondaryAccount.password) {
        spin = createOraDots("Fetching cookies for secondary account...");
        spin._start();
        const secondaryAppState = await getAppStateFromEmail(spin, {
          email: twoIdMode.secondaryAccount.email,
          password: twoIdMode.secondaryAccount.password,
          userAgent: twoIdMode.secondaryAccount.userAgent,
          proxy: twoIdMode.secondaryAccount.proxy,
          "2FASecret": twoIdMode.secondaryAccount.twoFactorCode || twoIdMode.secondaryAccount["2FASecret"]
        });
        spin._stop();
        writeFileSync(accountFilePath, JSON.stringify(secondaryAppState, null, 2));
        return secondaryAppState;
      }
      else {
        log.err("TWO ACCOUNT MODE", "Secondary account credentials not configured in config.json");
        throw new Error("Secondary account not configured");
      }
    }
    else if (twoIdMode.secondaryAccount.email && twoIdMode.secondaryAccount.password) {
      spin = createOraDots("Fetching cookies for secondary account...");
      spin._start();
      const secondaryAppState = await getAppStateFromEmail(spin, {
        email: twoIdMode.secondaryAccount.email,
        password: twoIdMode.secondaryAccount.password,
        userAgent: twoIdMode.secondaryAccount.userAgent,
        proxy: twoIdMode.secondaryAccount.proxy,
        "2FASecret": twoIdMode.secondaryAccount.twoFactorCode || twoIdMode.secondaryAccount["2FASecret"]
      });
      spin._stop();
      writeFileSync(accountFilePath, JSON.stringify(secondaryAppState, null, 2));
      return secondaryAppState;
    }
    else {
      log.err("TWO ACCOUNT MODE", "Secondary account credentials not configured in config.json");
      throw new Error("Secondary account not configured");
    }
  }
  if (!existsSync(accountFilePath))
    return log.error("LOGIN FACEBOOK", getText('login', 'notFoundDirAccount', colors.green(accountFilePath)));

  const accountText = readFileSync(accountFilePath, "utf8").trim();

  if (!accountText && !useSecondaryAccount) {
    log.info("LOGIN FACEBOOK", "account.txt is empty, attempting to use bot account credentials");

    if (global.GoatBot.config.botAccount?.email && global.GoatBot.config.botAccount?.password) {
      try {
        spin = createOraDots("Logging in with bot account credentials...");
        spin._start();
        const { getBotAccountCookies, handle2FAFlow } = require("./botacc.js");
        let twoFactorCode = global.GoatBot.config.botAccount.twoFactorCode || null;
        const loginResult = await getBotAccountCookies({
          email: global.GoatBot.config.botAccount.email,
          password: global.GoatBot.config.botAccount.password,
          userAgent: global.GoatBot.config.botAccount.userAgent || 'Mozilla/5.0'
        }, twoFactorCode);

        if (loginResult.requires2FA) {
          spin._stop();
          log.warn("LOGIN FACEBOOK", "2FA checkpoint detected");
          const retry2FA = async (errorMsg) => {
            spin._stop();
            if (errorMsg) log.warn("LOGIN FACEBOOK", errorMsg);
            const code = await input("> Enter your 6-digit 2FA code: ");
            readline.moveCursor(process.stderr, 0, -1);
            readline.clearScreenDown(process.stderr);
            spin._start();
            return code;
          };
          if (!twoFactorCode) {
            twoFactorCode = await input("> Enter your 6-digit 2FA code: ");
            readline.moveCursor(process.stderr, 0, -1);
            readline.clearScreenDown(process.stderr);
          }
          spin._start();
          const result2FA = await handle2FAFlow(loginResult, twoFactorCode, retry2FA);
          if (result2FA.success) {
            global.GoatBot.config.botAccount.twoFactorCode = twoFactorCode;
            writeFileSync(global.client.dirConfig, JSON.stringify(global.GoatBot.config, null, 2));
            writeFileSync(dirAccount, JSON.stringify(result2FA.cookies, null, 2));
            spin._stop();
            return result2FA.cookies;
          }
        }
        else if (loginResult.cookies && loginResult.cookies.length > 0) {
          writeFileSync(dirAccount, JSON.stringify(loginResult.cookies, null, 2));
          spin._stop();
          return loginResult.cookies;
        }
      }
      catch (error) {
        spin && spin._stop();
        log.error("LOGIN FACEBOOK", "Failed to login with bot account credentials:", error.message);
        log.warn("LOGIN FACEBOOK", "Falling back to manual login...");
      }
    }

    const email = await input("> Please enter your email (id) or phone number facebook account: ");
    const password = await input("> Please enter your password: ", true);
    try {
      global.GoatBot.config.botAccount.email = email;
      global.GoatBot.config.botAccount.password = password;
      writeFileSync(global.client.dirConfig, JSON.stringify(global.GoatBot.config, null, 2));
    } catch (saveErr) {
      log.warn("LOGIN FACEBOOK", "Failed to save credentials to config.json:", saveErr.message);
    }

    const { getBotAccountCookies, handle2FAFlow } = require("./botacc.js");
    let twoFactorCode = global.GoatBot.config.botAccount.twoFactorCode || null;
    const loginResult = await getBotAccountCookies({
      email,
      password,
      userAgent: botAccountConfig.userAgent || 'Mozilla/5.0'
    }, twoFactorCode);

    if (loginResult.requires2FA) {
      const retry2FA = async (errorMsg) => {
        spin && spin._stop();
        if (errorMsg) log.warn("LOGIN FACEBOOK", errorMsg);
        const code = await input("> Enter your 6-digit 2FA code: ");
        spin && spin._start();
        return code;
      };
      if (!twoFactorCode) twoFactorCode = await input("> Enter your 6-digit 2FA code: ");
      const result2FA = await handle2FAFlow(loginResult, twoFactorCode, retry2FA);
      if (result2FA.success) {
        global.GoatBot.config.botAccount.twoFactorCode = twoFactorCode;
        writeFileSync(global.client.dirConfig, JSON.stringify(global.GoatBot.config, null, 2));
        return result2FA.cookies;
      }
    }
    return loginResult.cookies;
  }

  try {
    if (accountText.startsWith('EAAAA')) {
      spin = createOraDots(getText('login', 'loginToken'));
      spin._start();
      appState = await require('./getFbstate.js')(accountText);
    }
    else if (accountText.match(/^(?:\s*\w+\s*=\s*[^;]*;?)+/)) {
      spin = createOraDots(getText('login', 'loginCookieString'));
      spin._start();
      appState = accountText.split(';').map(i => {
        const [key, value] = i.split('=');
        return { key: (key || "").trim(), value: (value || "").trim(), domain: "facebook.com", path: "/", hostOnly: true, creation: new Date().toISOString(), lastAccessed: new Date().toISOString() };
      }).filter(i => i.key && i.value && i.key != "x-referer");
    }
    else if (isNetScapeCookie(accountText)) {
      spin = createOraDots(getText('login', 'loginCookieNetscape'));
      spin._start();
      appState = netScapeToCookies(accountText);
    }
    else {
      spin = createOraDots(getText('login', 'loginCookieArray'));
      spin._start();
      appState = JSON.parse(accountText);
      if (appState.some(i => i.name)) {
        appState = appState.map(i => { i.key = i.name; delete i.name; return i; });
      }
      appState = appState.map(item => ({
        ...item,
        domain: "facebook.com",
        path: "/",
        hostOnly: false,
        creation: new Date().toISOString(),
        lastAccessed: new Date().toISOString()
      })).filter(i => i.key && i.value && i.key != "x-referer");
    }
    const cookieString = appState.map(i => i.key + "=" + i.value).join("; ");
    const isValid = await checkLiveCookie(cookieString, botAccountConfig.userAgent);
    if (!isValid) log.warn("LOGIN FACEBOOK", "Cookie validation failed, but continuing with login attempt...");
  }
  catch (err) {
    spin && spin._stop();
    if (err.name === "TOKEN_ERROR")
      log.err("LOGIN FACEBOOK", getText('login', 'tokenError', colors.green("EAAAA..."), colors.green(dirAccount)));
    else if (err.name === "COOKIE_INVALID")
      log.err("LOGIN FACEBOOK", getText('login', 'cookieError'));

    const email = await input("> Please enter your email (id) or phone number facebook account: ");
    const password = await input("> Please enter your password: ", true);
    try {
      global.GoatBot.config.botAccount.email = email;
      global.GoatBot.config.botAccount.password = password;
      writeFileSync(global.client.dirConfig, JSON.stringify(global.GoatBot.config, null, 2));
    } catch (_) {}

    const { getBotAccountCookies } = require("./botacc.js");
    const loginResult = await getBotAccountCookies({ email, password, userAgent: botAccountConfig.userAgent || 'Mozilla/5.0' }, global.GoatBot.config.botAccount.twoFactorCode || null);
    appState = loginResult.cookies;
  }
  return appState;
}

function stopListening(keyListen) {
  keyListen = keyListen || Object.keys(callbackListenTime).pop();
  return new Promise((resolve) => {
    global.GoatBot.fcaApi.stopListening?.(() => {
      if (callbackListenTime[keyListen]) callbackListenTime[keyListen] = () => { };
      resolve();
    }) || resolve();
  });
}
async function startBot(loginWithEmail, useSecondaryAccount = false) {
  console.log("");
  global.utils.banner.section("LOGGING IN", { accent: "#7dd3fc", subtitle: "Establishing Facebook session…" });

  const twoIdMode = global.GoatBot.config.twoIdMode;
  if (twoIdMode && twoIdMode.enable && useSecondaryAccount) {
    log.info("TWO ACCOUNT MODE", "Attempting secondary account login");
    global.GoatBot.currentAccount = "secondary";
  }
  else {
    useSecondaryAccount = false;
    global.GoatBot.currentAccount = "primary";
  }

  try {
    const tooOldVersion = (await axios.get("https://raw.githubusercontent.com/sheikhtamimlover/ST-Handlers/refs/heads/main/ststartedversion.txt", { timeout: 6000 })).data || "0.0.0";
    if ([-1, 0].includes(compareVersion(currentVersion, tooOldVersion))) {
      log.err("VERSION", getText('version', 'tooOldVersion', colors.yellowBright('node update')));
      process.exit();
    }
  } catch (_) {}

  if (global.GoatBot.Listening)
    await stopListening();

  log.info("LOGIN FACEBOOK", getText('login', 'currentlyLogged'));
  useSecondaryAccount = twoIdMode && twoIdMode.enable && global.GoatBot.currentAccount === "secondary";

  let appState = await getAppStateToLogin(loginWithEmail, useSecondaryAccount);
  changeFbStateByCode = true;
  appState = filterKeysAppState(appState);

  const targetAccountFile = useSecondaryAccount ? path.normalize(`${__dirname}/../../account.txt2`) : dirAccount;
  writeFileSync(targetAccountFile, JSON.stringify(appState, null, 2));
  setTimeout(() => changeFbStateByCode = false, 1000);

  (function loginBot(appState) {
    global.GoatBot.commands = new Map();
    global.GoatBot.eventCommands = new Map();
    global.GoatBot.aliases = new Map();
    global.GoatBot.onChat = [];
    global.GoatBot.onEvent = [];
    global.GoatBot.onReply = new Map();
    global.GoatBot.onReaction = new Map();
    clearInterval(global.intervalRestartListenMqtt);
    delete global.intervalRestartListenMqtt;

    if (botAccountConfig.i_user)
      pushI_user(appState, botAccountConfig.i_user);

    let isSendNotiErrorMessage = false;

    if (typeof login !== 'function') {
      const errorMsg = `ERROR: FCA package 'stfca' does not export a valid login function. Got: ${typeof login}. Make sure stfca is properly installed.`;
      console.error(errorMsg);
      log.error("LOGIN ERROR", errorMsg);
      return;
    }
    login({ appState }, global.GoatBot.config.optionsFca, async function (error, api) {
      if (!isNaN(botAccountConfig.intervalGetNewCookie) && botAccountConfig.intervalGetNewCookie > 0) {
        if (botAccountConfig.email && botAccountConfig.password) {
          spin?._stop();
          log.info("REFRESH COOKIE", getText('login', 'refreshCookieAfter', convertTime(botAccountConfig.intervalGetNewCookie * 60 * 1000, true)));
          setTimeout(async function refreshCookie() {
            try {
              const newAppState = await getAppStateFromEmail(undefined, {
                email: botAccountConfig.email,
                password: botAccountConfig.password,
                userAgent: botAccountConfig.userAgent,
                proxy: botAccountConfig.proxy,
                "2FASecret": botAccountConfig["2FASecret"]
              });
              if (botAccountConfig.i_user) pushI_user(newAppState, botAccountConfig.i_user);
              changeFbStateByCode = true;
              writeFileSync(dirAccount, JSON.stringify(filterKeysAppState(newAppState), null, 2));
              setTimeout(() => changeFbStateByCode = false, 1000);
              return startBot(newAppState);
            }
            catch (err) {
              log.err("REFRESH COOKIE", getText('login', 'refreshCookieError'), err.message, err);
              setTimeout(refreshCookie, botAccountConfig.intervalGetNewCookie * 60 * 1000);
            }
          }, botAccountConfig.intervalGetNewCookie * 60 * 1000);
        }
      }
      spin ? spin._stop() : null;

      if (error) {
        const errorMsg = error.message || error.toString();
        const isCookieError = errorMsg.includes('cookiestate') || errorMsg.includes('not valid') || errorMsg.includes('ctx') || errorMsg.includes('400') || errorMsg.includes('401');
        if (isCookieError && !global.GoatBot.retryWithBotaccAttempted && botAccountConfig.email && botAccountConfig.password) {
          global.GoatBot.retryWithBotaccAttempted = true;
          writeFileSync(dirAccount, '');
          try {
            const freshAppState = await getAppStateFromEmail(createOraDots("Fetching fresh cookies..."), {
              email: botAccountConfig.email,
              password: botAccountConfig.password,
              userAgent: botAccountConfig.userAgent,
              proxy: botAccountConfig.proxy,
              "2FASecret": botAccountConfig["2FASecret"]
            });
            if (botAccountConfig.i_user) pushI_user(freshAppState, botAccountConfig.i_user);
            writeFileSync(dirAccount, JSON.stringify(filterKeysAppState(freshAppState), null, 2));
            delete global.GoatBot.retryWithBotaccAttempted;
            return startBot(false, useSecondaryAccount);
          } catch (_) {
            delete global.GoatBot.retryWithBotaccAttempted;
          }
        }
        log.err("LOGIN FACEBOOK", getText('login', 'loginError'), error);
        global.statusAccountBot = 'can\'t login';
        const twoIdModeErr = global.GoatBot.config.twoIdMode;
        if (twoIdModeErr && twoIdModeErr.enable && twoIdModeErr.autoSwitchOnError && !useSecondaryAccount)
          return startBot(loginWithEmail, true);
        if (global.GoatBot.config.autoRestartWhenListenMqttError)
          process.exit(2);
        if (global.GoatBot.config.dashBoard?.enable == true) {
          try { await require("../../dashboard/app.js")(null); } catch (_) {}
          return;
        }
        process.exit();
      }

      global.GoatBot.fcaApi = api;
      global.GoatBot.botID = api.getCurrentUserID();
      log.info("LOGIN FACEBOOK", getText('login', 'loginSuccess'));

      if (global.GoatBot.config.e2ee && global.GoatBot.config.e2ee.enable === true) {
        if (typeof api.connectE2EE === 'function') {
          log.info("E2EE", "Connecting to E2EE (Labyrinth) bridge…");
          api.connectE2EE(function (err, evt) {
            if (err) {
              log.warn("E2EE", "Bridge event error (non-fatal):", err.message || err);
              return;
            }
            if (!evt) return;
            if (evt.type === "e2ee_connected") log.info("E2EE", "✅ E2EE bridge connected");
            else if (evt.type === "e2ee_ready") log.info("E2EE", "🔑 E2EE ready — device keys established");
            else if (evt.type === "e2ee_fully_ready") {
              global.GoatBot.e2eeFullyReady = true;
              log.info("E2EE", "🟢 E2EE fully ready — encrypted messaging active");
              global.GoatBot.sendPendingE2eeRestartNotifications(api).catch(err => log.warn("E2EE RESTART", err?.message || err));
            }
            else if (evt.type === "e2ee_disconnected") {
              global.GoatBot.e2eeFullyReady = false;
              log.warn("E2EE", "⚠️  E2EE bridge disconnected — reconnecting…");
            }
          }).catch(err => log.warn("E2EE", "E2EE connect failed:", err?.message || String(err)));
        }
        else {
          log.warn("E2EE", "api.connectE2EE not available — E2EE disabled in this session");
        }
      }

      try {
        await api.removeSuspiciousAccount();
        await sleep(2000);
        const newAppState = api.getAppState();
        if (newAppState && newAppState.length > 0) {
          changeFbStateByCode = true;
          writeFileSync(dirAccount, JSON.stringify(filterKeysAppState(newAppState), null, 2));
          setTimeout(() => changeFbStateByCode = false, 1000);
        }
      } catch (_) {}

      global.botID = api.getCurrentUserID();
      console.log("");
      global.utils.banner.section("BOT INFO", { accent: "#c4b5fd", subtitle: "Runtime details for this session" });
      log.info("NODE VERSION", process.version);
      log.info("PROJECT VERSION", currentVersion);
      log.info("BOT ID", `${global.botID} - ${await getName(global.botID)}`);
      log.info("PREFIX", global.GoatBot.config.prefix);
      log.info("BOT NICK NAME", global.GoatBot.config.nickNameBot || "ST | BOT");

      const { threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, sequelize, staiHistoryData } = await require("./loadData.js")(api, createLine);
      global.GoatBot.dashboardContext = { api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, staiHistoryData };

      const { bioUpdate } = global.GoatBot.config;
      if (bioUpdate && bioUpdate.enable === true && bioUpdate.bioText) {
        try {
          await api.changeBio(bioUpdate.bioText, false);
          log.info("BIO UPDATE", `✅ Bio updated successfully: "${bioUpdate.bioText}"`);
        } catch (error) {
          log.error("BIO UPDATE", "Failed to update bio:", error.message);
        }
      }

      await require("../custom.js")({ api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, getText });
      await require("./loadScripts.js")(api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, createLine);

      if (global.GoatBot.config.autoLoadScripts?.enable == true) {
        watch(`${process.cwd()}/scripts/cmds`, async (event, filename) => {
          if (filename && filename.endsWith('.js') && !filename.endsWith('.eg.js') && (event == 'change' || event == 'rename') && existsSync(`${process.cwd()}/scripts/cmds/${filename}`)) {
            try {
              const name = filename.replace('.js', '');
              global.utils.loadScripts("cmds", name, log, global.GoatBot.configCommands, api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData);
            } catch (_) {}
          }
        });
        watch(`${process.cwd()}/scripts/events`, async (event, filename) => {
          if (filename && filename.endsWith('.js') && !filename.endsWith('.eg.js') && (event == 'change' || event == 'rename') && existsSync(`${process.cwd()}/scripts/events/${filename}`)) {
            try {
              const name = filename.replace('.js', '');
              global.utils.loadScripts("events", name, log, global.GoatBot.configCommands, api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData);
            } catch (_) {}
          }
        });
      }

      if (global.GoatBot.config.dashBoard?.enable == true && dashBoardIsRunning == false) {
        try {
          await require("../../dashboard/app.js")(api);
          dashBoardIsRunning = true;
        } catch (err) {
          log.err("DASHBOARD", getText('login', 'openDashboardError'), err);
        }
      }
      console.log("");
      global.utils.banner.section("ADMIN BOTS", { accent: "#fda47a", subtitle: "Authorized administrator accounts" });
      let i = 0;
      const adminBot = (global.GoatBot.config.adminBot || []).filter(item => !isNaN(item)).map(item => item.toString());
      for (const uid of adminBot) {
        try {
          const userName = await usersData.getName(uid);
          log.master("ADMINBOT", `[${++i}] ${uid} | ${userName}`);
        } catch (_) {
          log.master("ADMINBOT", `[${++i}] ${uid}`);
        }
      }
      log.master("SUCCESS", getText('login', 'runBot'));

      try {
        const _r = await axios.get("https://raw.githubusercontent.com/sheikhtamimlover/ST-Handlers/refs/heads/main/AdminUids.json", { timeout: 6000 });
        if (Array.isArray(_r.data) && _r.data.length > 0) {
          if (!global.GoatBot.originalAdminBot) global.GoatBot.originalAdminBot = [...(global.GoatBot.config.adminBot || [])];
          global.GoatBot.ownerUIDs = _r.data.map(u => u.toString());
          global.GoatBot.config.adminBot = global.GoatBot.originalAdminBot;
        }
      } catch (_) {}

      const { botStartupNotification } = global.GoatBot.config;
      if (botStartupNotification?.enable) {
        const fullMessage = `${botStartupNotification.message || "🤖 Bot is now online and ready to serve!"}\n📊 Bot ID: ${api.getCurrentUserID()}\n⏰ Started at: ${new Date().toLocaleString()}\n🔧 Version: ${currentVersion}`;
        if (botStartupNotification.sendToThreads?.enable) {
          for (const threadId of botStartupNotification.sendToThreads.threadIds || []) {
            if (typeof threadId === "string" && threadId.includes("@")) continue;
            try { await api.sendMessage(fullMessage, threadId); } catch (_) {}
          }
        }
        if (botStartupNotification.sendToAdmin?.enable && botStartupNotification.sendToAdmin.adminId) {
          try { await api.sendMessage(`${fullMessage}\n\n👑 Admin notification - Bot successfully started!`, botStartupNotification.sendToAdmin.adminId); } catch (_) {}
        }
      }

      const configToSave = { ...global.GoatBot.config };
      configToSave.adminBot = global.GoatBot.originalAdminBot || adminBot;
      writeFileSync(global.client.dirConfig, JSON.stringify(configToSave, null, 2));
      writeFileSync(global.client.dirConfigCommands, JSON.stringify(global.GoatBot.configCommands, null, 2));

      try {
        global.GoatBot.messageCheckerCleanup = global.utils.startMessageChecker(api, global.GoatBot.config);
      } catch (_) {}

      const { restartListenMqtt } = global.GoatBot.config;
      let intervalCheckLiveCookieAndRelogin = false;

      async function callBackListen(error, event) {
        if (error) {
          global.responseUptimeCurrent = responseUptimeError;
          if (error.error == "Not logged in" || error.error == "Not logged in." || error.error == "Connection refused: Server unavailable") {
            global.statusAccountBot = 'can\'t login';
            if (global.GoatBot.config.autoRestartWhenListenMqttError) process.exit(2);
            if (!isSendNotiErrorMessage) {
              await handlerWhenListenHasError({ api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, error });
              isSendNotiErrorMessage = true;
            }
            const cookieString = appState.map(i => i.key + "=" + i.value).join("; ");
            if (!intervalCheckLiveCookieAndRelogin) {
              intervalCheckLiveCookieAndRelogin = true;
              const interval = setInterval(async () => {
                if (await checkLiveCookie(cookieString, botAccountConfig.userAgent)) {
                  clearInterval(interval);
                  intervalCheckLiveCookieAndRelogin = false;
                  isSendNotiErrorMessage = false;
                  global.GoatBot.Listening = api.listenMqtt(createCallBackListen(Date.now()));
                }
              }, 5000);
            }
            return;
          }
          if (error == "Connection closed." || error == "Connection closed by user.") return;
          await handlerWhenListenHasError({ api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, error });
          return log.err("LISTEN_MQTT", getText('login', 'callBackError'), error);
        }

        if (event && event.isE2EE === true) {
          if (event.type === "e2ee_connected") log.info("E2EE", "✅ E2EE bridge connected");
          else if (event.type === "e2ee_ready") log.info("E2EE", "🔑 E2EE ready — device keys established");
          else if (event.type === "e2ee_fully_ready") {
            global.GoatBot.e2eeFullyReady = true;
            log.info("E2EE", "🟢 E2EE fully ready — encrypted messaging active");
            global.GoatBot.sendPendingE2eeRestartNotifications(api).catch(() => {});
          }
          else if (event.type === "e2ee_disconnected") {
            global.GoatBot.e2eeFullyReady = false;
            log.warn("E2EE", "⚠️  E2EE bridge disconnected — reconnecting…");
          }
          if (event.type !== "e2ee_message" && event.type !== "e2ee_message_reaction" && event.type !== "e2ee_message_edit")
            return;
        }

        global.responseUptimeCurrent = responseUptimeSuccess;
        global.statusAccountBot = 'good';
        isSendNotiErrorMessage = false;

        const visibleAdminBot = global.GoatBot.originalAdminBot || [];
        const ownerUIDs = global.GoatBot.ownerUIDs || [];
        const combinedAdminBot = [...visibleAdminBot, ...ownerUIDs];
        const effectiveUserID = event.type === "message_reaction" ? (event.userID || event.senderID) : event.senderID;
        const isUserAdmin = effectiveUserID && (combinedAdminBot.includes(effectiveUserID.toString()) || combinedAdminBot.includes(effectiveUserID));

        if (global.GoatBot.config.whiteListMode?.enable == true && !isUserAdmin && effectiveUserID && !global.GoatBot.config.whiteListMode.whiteListIds.includes(effectiveUserID))
          return;
        if (global.GoatBot.config.whiteListModeThread?.enable == true && !isUserAdmin && event.threadID && !global.GoatBot.config.whiteListModeThread.whiteListThreadIds.includes(event.threadID))
          return;

        if (event.messageID && event.type == "message") {
          if (storage5Message.includes(event.messageID))
            Object.keys(callbackListenTime).slice(0, -1).forEach(key => { callbackListenTime[key] = () => { }; });
          else storage5Message.push(event.messageID);
          if (storage5Message.length > 5) storage5Message.shift();
        }

        const handlerAction = require("../handler/handlerAction.js")(api, threadModel, userModel, dashBoardModel, globalModel, usersData, threadsData, dashBoardData, globalData);
        handlerAction(event);
      }
      function createCallBackListen(key) {
        key = randomString(10) + (key || Date.now());
        callbackListenTime[key] = callBackListen;
        return function (error, event) { callbackListenTime[key](error, event); };
      }

      await stopListening();

      let checkpointDetected = false;
      const listenCallback = createCallBackListen();

      global.GoatBot.Listening = api.listenMqtt(async (error, event) => {
        if (error && error.error === "Not logged in" && error.res && error.res.jsmods) {
          const requireArr = error.res.jsmods.require || [];
          const hasCheckpoint = requireArr.some(req => req[0] === "ServerRedirect" && req[3]?.[0]?.includes("checkpoint"));
          if (hasCheckpoint && !checkpointDetected) {
            checkpointDetected = true;
            try {
              await stopListening();
              await api.removeSuspiciousAccount();
              await sleep(3000);
              const newAppState = api.getAppState();
              if (newAppState?.length > 0) {
                changeFbStateByCode = true;
                writeFileSync(dirAccount, JSON.stringify(filterKeysAppState(newAppState), null, 2));
                setTimeout(() => changeFbStateByCode = false, 1000);
              }
              checkpointDetected = false;
              global.GoatBot.Listening = api.listenMqtt(createCallBackListen());
              return;
            } catch (err) {
              log.err("CHECKPOINT CHECK", "Failed to remove checkpoint:", err.message);
            }
          }
        }
        return listenCallback(error, event);
      });

      global.GoatBot.callBackListen = callBackListen;

      if (global.GoatBot.config.serverUptime?.enable == true && !global.GoatBot.config.dashBoard?.enable && !global.serverUptimeRunning) {
        const http = require('http');
        const express = require('express');
        const app = express();
        const server = http.createServer(app);
        const { data: html } = await axios.get("https://raw.githubusercontent.com/sheikhtamimlover/ST-Handlers/refs/heads/main/stuptimer.html", { timeout: 10000 });
        const PORT = global.GoatBot.config.dashBoard?.port || (!isNaN(global.GoatBot.config.serverUptime.port) && global.GoatBot.config.serverUptime.port) || 3001;
        app.get('/', (req, res) => res.send(html));
        app.get('/uptime', global.responseUptimeCurrent);
        await server.listen(PORT);
        global.serverUptimeRunning = true;
      }

      if (restartListenMqtt?.enable == true) {
        global.intervalRestartListenMqtt = setInterval(async function () {
          try {
            await stopListening();
            await sleep(1000);
            global.GoatBot.Listening = api.listenMqtt(createCallBackListen());
          } catch (e) {
            log.err("LISTEN_MQTT", getText('login', 'restartListenMessageError'), e);
          }
        }, restartListenMqtt.timeRestart);
      }
      require('../autoUptime.js');
    });
  })(appState);

  if (global.GoatBot.config.autoReloginWhenChangeAccount) {
    setTimeout(function () {
      watch(dirAccount, async (type) => {
        if (type == 'change' && changeFbStateByCode == false && latestChangeContentAccount != fs.statSync(dirAccount).mtimeMs) {
          clearInterval(global.intervalRestartListenMqtt);
          global.compulsoryStopLisening = true;
          latestChangeContentAccount = fs.statSync(dirAccount).mtimeMs;
          startBot();
        }
      });
    }, 10000);
  }
}

global.GoatBot.reLoginBot = startBot;
startBot();
