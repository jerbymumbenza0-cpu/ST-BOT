"use strict";

const ECONOMY_CATEGORIES = Object.freeze(
  new Set(["economy", "bank", "vaultx", "game", "games"])
);

const ECONOMY_SUFFIX_MAP = Object.freeze({
  k: 1e3,   m: 1e6,   b: 1e9,   t: 1e12,
  qa: 1e15, qi: 1e18, sx: 1e21, sp: 1e24,
  oc: 1e27, no: 1e30, dc: 1e33, ud: 1e36,
  dd: 1e39, td: 1e42, qad: 1e45, qid: 1e48,
  sxd: 1e51, spd: 1e54, ocd: 1e57, nod: 1e60,
  vg: 1e63, uv: 1e66, dv: 1e69, tv: 1e72,
  qav: 1e75, qiv: 1e78, sxv: 1e81, spv: 1e84,
  ocv: 1e87, nov: 1e90, tg: 1e93
});

function parseAmount(raw) {
  if (typeof global.parseAmount === "function" && global.parseAmount !== parseAmount) {
    return global.parseAmount(raw);
  }
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : NaN;
  }
  const cleaned = String(raw ?? "").trim().replace(/\s+/g, "").replace(",", ".");
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([a-zA-Z]{0,3})$/);
  if (!match) return NaN;

  const val = Number(match[1]);
  const suf = match[2].toLowerCase();
  if (!Number.isFinite(val)) return NaN;
  if (!suf) return val;

  const factor = ECONOMY_SUFFIX_MAP[suf];
  return factor ? val * factor : NaN;
}

function formatMoney(value) {
  if (typeof global.formatMoney === "function" && global.formatMoney !== formatMoney) {
    return global.formatMoney(value);
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value ?? "0");
  return num.toLocaleString("en-US");
}

function isEconomyCommand(command) {
  const cfg = command?.config || {};
  if (cfg.acceptShortMoney === true) return true;
  const cat = String(cfg.category || "").toLowerCase().trim();
  return ECONOMY_CATEGORIES.has(cat);
}

function parseEconomyArgs(args) {
  if (!Array.isArray(args)) return [];
  return args.map((arg) => {
    if (typeof arg !== "string") return arg;
    const trimmed = arg.trim();
    // Préserve les IDs longs (UID / threadID / JID E2EE)
    if (/^\d{10,}$/.test(trimmed) || trimmed.includes("@")) return arg;
    const num = parseAmount(trimmed);
    return Number.isFinite(num) ? String(num) : arg;
  });
}

function buildEconomyContext(command, ctx, { parseArgs = false } = {}) {
  if (!ctx || !Array.isArray(ctx.args) || !isEconomyCommand(command)) {
    return ctx;
  }
  const rawArgs = Array.isArray(ctx.rawArgs) ? [...ctx.rawArgs] : [...ctx.args];
  const args = parseArgs ? parseEconomyArgs(ctx.args) : ctx.args;
  return {
    ...ctx,
    rawArgs,
    args,
    parseAmount,
    formatMoney
  };
}

function wrapEconomyHandler(fn) {
  if (typeof fn !== "function" || fn.__vaultxWrapped) return fn;
  const wrapped = async function (ctx) {
    let nextCtx = ctx;
    if (ctx && Array.isArray(ctx.args)) {
      const rawArgs = Array.isArray(ctx.rawArgs) ? [...ctx.rawArgs] : [...ctx.args];
      nextCtx = {
        ...ctx,
        rawArgs,
        args: parseEconomyArgs(ctx.args),
        parseAmount,
        formatMoney
      };
    }
    return fn.call(this, nextCtx);
  };
  wrapped.__vaultxWrapped = true;
  return wrapped;
}

module.exports = {
  ECONOMY_CATEGORIES,
  ECONOMY_SUFFIX_MAP,
  parseAmount,
  formatMoney,
  isEconomyCommand,
  parseEconomyArgs,
  buildEconomyContext,
  wrapEconomyHandler
};
