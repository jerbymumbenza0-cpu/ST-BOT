const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

const FB_TOKEN = "6628568379%7Cc1e620fa708a1d5696fb991c1bde5662";
const WIN_COINS = 6000;
const WIN_EXP = 800;

const ICONIC_SPECIAL_POOL = [
	{ name: "Rasengan Tourbillonnant", mult: 1.55, effectType: "vortex", color: "#38bdf8" },
	{ name: "Kamehameha Solaire", mult: 1.65, effectType: "beam", color: "#60a5fa" },
	{ name: "Gomu Gomu Red Roc", mult: 1.60, effectType: "punch", color: "#fb7185" },
	{ name: "Chidori Foudroyant", mult: 1.58, effectType: "lightning", color: "#22d3ee" },
	{ name: "Getsuga Tensho", mult: 1.62, effectType: "slash", color: "#38bdf8" },
	{ name: "Final Flash", mult: 1.68, effectType: "beam", color: "#facc15" },
	{ name: "Gomu Gomu Gatling", mult: 1.52, effectType: "punch", color: "#f43f5e" },
	{ name: "Amaterasu Noir", mult: 1.64, effectType: "flame", color: "#a855f7" },
	{ name: "Big Bang Attack", mult: 1.66, effectType: "orb", color: "#818cf8" },
	{ name: "Santoryu Oni Giri", mult: 1.57, effectType: "slash", color: "#34d399" }
];

const ICONIC_ULT_POOL = [
	{ name: "Technique X : Poing Sérieux (Saitama)", mult: 2.55, effectType: "shockwave", color: "#facc15" },
	{ name: "Technique X : Genkidama Suprême (Goku)", mult: 2.45, effectType: "orb", color: "#38bdf8" },
	{ name: "Technique X : Bijuu Dama Ultime (Naruto)", mult: 2.42, effectType: "beam", color: "#c084fc" },
	{ name: "Technique X : Bajrang Gun (Luffy)", mult: 2.50, effectType: "punch", color: "#fb923c" },
	{ name: "Technique X : Cero Oscuras", mult: 2.38, effectType: "beam", color: "#f43f5e" },
	{ name: "Technique X : Supernova Cosmique", mult: 2.44, effectType: "shockwave", color: "#fde047" }
];

const ARCHETYPES = [
	{
		role: "Vanguard",
		hpBonus: 20,
		atkMult: 1.05,
		specCost: 35,
		palette: ["#38bdf8", "#0284c7", "#bae6fd"],
		bodyStyle: "armor",
		headGear: "visor",
		weapon: "blade",
		aura: "cyan"
	},
	{
		role: "Striker",
		hpBonus: -10,
		atkMult: 1.18,
		specCost: 30,
		palette: ["#fb7185", "#e11d48", "#fecdd3"],
		bodyStyle: "jacket",
		headGear: "spikes",
		weapon: "claws",
		aura: "crimson"
	},
	{
		role: "Mystic",
		hpBonus: 0,
		atkMult: 1.12,
		specCost: 30,
		palette: ["#c084fc", "#7e22ce", "#e9d5ff"],
		bodyStyle: "robe",
		headGear: "halo",
		weapon: "orb",
		aura: "violet"
	},
	{
		role: "Juggernaut",
		hpBonus: 40,
		atkMult: 1.0,
		specCost: 40,
		palette: ["#f59e0b", "#b45309", "#fde68a"],
		bodyStyle: "heavy",
		headGear: "horns",
		weapon: "hammer",
		aura: "gold"
	},
	{
		role: "Phantom",
		hpBonus: -5,
		atkMult: 1.15,
		specCost: 25,
		palette: ["#34d399", "#059669", "#a7f3d0"],
		bodyStyle: "hood",
		headGear: "mask",
		weapon: "scythe",
		aura: "emerald"
	}
];

const JOKER_CONFIGS = [
	{
		name: "Pedro",
		title: "Joker Suprême",
		specialMove: ICONIC_SPECIAL_POOL[1],
		ultMove: ICONIC_ULT_POOL[0],
		hp: 195,
		atk: 34,
		specCost: 25,
		palette: ["#facc15", "#0284c7", "#fef08a"],
		bodyStyle: "royal",
		headGear: "crown",
		weapon: "katana",
		aura: "solar"
	},
	{
		name: "Vex Cipher",
		title: "Joker du Néant",
		specialMove: ICONIC_SPECIAL_POOL[7],
		ultMove: ICONIC_ULT_POOL[2],
		hp: 180,
		atk: 32,
		specCost: 25,
		palette: ["#a855f7", "#1e1b4b", "#f0abfc"],
		bodyStyle: "robe",
		headGear: "mask",
		weapon: "scythe",
		aura: "violet"
	},
	{
		name: "Kaelen Blaze",
		title: "Joker Solaire",
		specialMove: ICONIC_SPECIAL_POOL[2],
		ultMove: ICONIC_ULT_POOL[3],
		hp: 185,
		atk: 33,
		specCost: 30,
		palette: ["#f97316", "#991b1b", "#fde047"],
		bodyStyle: "jacket",
		headGear: "spikes",
		weapon: "blade",
		aura: "crimson"
	},
	{
		name: "Sora Tempest",
		title: "Joker Astral",
		specialMove: ICONIC_SPECIAL_POOL[3],
		ultMove: ICONIC_ULT_POOL[1],
		hp: 178,
		atk: 31,
		specCost: 25,
		palette: ["#22d3ee", "#0f172a", "#a5f3fc"],
		bodyStyle: "hood",
		headGear: "halo",
		weapon: "orb",
		aura: "cyan"
	},
	{
		name: "Omega Kronos",
		title: "Joker Temporel",
		specialMove: ICONIC_SPECIAL_POOL[5],
		ultMove: ICONIC_ULT_POOL[5],
		hp: 190,
		atk: 32,
		specCost: 30,
		palette: ["#4ade80", "#064e3b", "#bbf7d0"],
		bodyStyle: "heavy",
		headGear: "crown",
		weapon: "hammer",
		aura: "emerald"
	}
];

const REGULAR_NAMES = [
	"Akira", "Bram", "Cyrus", "Dalia", "Eren", "Fiora", "Gideon", "Hana", "Izan", "Juno",
	"Kairo", "Lyra", "Milo", "Nyx", "Orion", "Pax", "Quinn", "Riven", "Sylas", "Talia",
	"Ulrich", "Vesper", "Wren", "Xander", "Yuki", "Zane", "Atlas", "Blaze", "Cinder", "Drake",
	"Echo", "Fenrir", "Gale", "Havoc", "Ignis", "Jet", "Kobra", "Luna", "Maverick", "Nova",
	"Onyx", "Pulse", "Quake", "Raptor", "Valkyrie"
];

const BODY_STYLES = ["armor", "jacket", "robe", "heavy", "hood", "royal"];
const HEAD_GEARS = ["visor", "spikes", "halo", "horns", "mask", "crown"];
const WEAPONS = ["blade", "claws", "orb", "hammer", "scythe", "katana"];

const activeRooms = new Map();

function pickRandom(list) {
	return list[Math.floor(Math.random() * list.length)];
}

function buildFighters() {
	const fighters = [];

	for (let i = 0; i < REGULAR_NAMES.length; i++) {
		const arch = ARCHETYPES[i % ARCHETYPES.length];
		const hp = 140 + ((i * 7) % 35) + arch.hpBonus;
		const atk = Math.round((20 + ((i * 3) % 11)) * arch.atkMult);
		const specialMove = ICONIC_SPECIAL_POOL[i % ICONIC_SPECIAL_POOL.length];
		const ultMove = ICONIC_ULT_POOL[i % ICONIC_ULT_POOL.length];

		fighters.push({
			id: i + 1,
			name: REGULAR_NAMES[i],
			isJoker: false,
			title: `${arch.role} #${i + 1}`,
			specialMove,
			ultMove,
			specialName: specialMove.name,
			ultName: ultMove.name,
			maxHp: hp,
			atk,
			specCost: arch.specCost,
			palette: arch.palette,
			bodyStyle: BODY_STYLES[i % BODY_STYLES.length],
			headGear: HEAD_GEARS[(i + 2) % HEAD_GEARS.length],
			weapon: WEAPONS[(i + 1) % WEAPONS.length],
			aura: arch.aura
		});
	}

	JOKER_CONFIGS.forEach((j, idx) => {
		fighters.push({
			id: REGULAR_NAMES.length + idx + 1,
			name: j.name,
			isJoker: true,
			title: j.title,
			specialMove: j.specialMove,
			ultMove: j.ultMove,
			specialName: j.specialMove.name,
			ultName: j.ultMove.name,
			maxHp: j.hp,
			atk: j.atk,
			specCost: j.specCost,
			palette: j.palette,
			bodyStyle: j.bodyStyle,
			headGear: j.headGear,
			weapon: j.weapon,
			aura: j.aura
		});
	});

	return fighters;
}

const FIGHTERS = buildFighters();
		function normalizeCmd(text) {
	return String(text || "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim();
}

function findFighterByQuery(query) {
	if (!query) return null;
	const clean = normalizeCmd(query);
	const asNum = Number(clean);
	if (Number.isInteger(asNum) && asNum >= 1 && asNum <= FIGHTERS.length) {
		return FIGHTERS[asNum - 1];
	}
	return (
		FIGHTERS.find((f) => normalizeCmd(f.name) === clean) ||
		FIGHTERS.find((f) => normalizeCmd(f.name).includes(clean)) ||
		null
	);
}

function createCombatantState(fighter, userID, label, avatarImg) {
	return {
		fighter,
		userID: userID ? String(userID) : null,
		label,
		avatarImg,
		hp: fighter.maxHp,
		maxHp: fighter.maxHp,
		sp: 40,
		maxSp: 100,
		defending: false
	};
}

async function fetchAvatarSafe(uid, usersData) {
	if (!uid) return null;
	try {
		let url = null;
		if (typeof usersData?.getAvatarUrl === "function") {
			url = await usersData.getAvatarUrl(String(uid)).catch(() => null);
		}
		if (!url) {
			url = `https://graph.facebook.com/${String(uid)}/picture?width=256&height=256&access_token=${FB_TOKEN}`;
		}
		const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
		if (!res.ok) return null;
		const buf = Buffer.from(await res.arrayBuffer());
		return await loadImage(buf);
	} catch (_) {
		return null;
	}
}

async function resolveUserNameSafe(api, usersData, uid, fallback = "Combattant") {
	if (!uid) return fallback;
	try {
		if (typeof usersData?.getName === "function") {
			const n = await usersData.getName(String(uid)).catch(() => null);
			if (n) return n;
		}
		if (typeof api?.getUserInfo === "function") {
			const info = await api.getUserInfo(String(uid));
			if (info?.[String(uid)]?.name) return info[String(uid)].name;
		}
	} catch (_) {}
	return fallback;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.lineTo(x + w - r, y);
	ctx.quadraticCurveTo(x + w, y, x + w, y + r);
	ctx.lineTo(x + w, y + h - r);
	ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
	ctx.lineTo(x + r, y + h);
	ctx.quadraticCurveTo(x, y + h, x, y + h - r);
	ctx.lineTo(x, y + r);
	ctx.quadraticCurveTo(x, y, x + r, y);
	ctx.closePath();
}

function drawFighterCharacter(ctx, fighter, x, y, facing = 1, avatarImg = null) {
	const [primary, secondary, highlight] = fighter.palette;

	ctx.save();
	ctx.translate(x, y);

	const auraGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 92);
	auraGrad.addColorStop(0, `${primary}44`);
	auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = auraGrad;
	ctx.beginPath();
	ctx.arc(0, 0, 92, 0, Math.PI * 2);
	ctx.fill();

	ctx.scale(facing, 1);

	ctx.strokeStyle = "#0f172a";
	ctx.lineWidth = fighter.bodyStyle === "heavy" ? 14 : 10;
	ctx.lineCap = "round";
	ctx.beginPath();
	ctx.moveTo(-14, 38);
	ctx.lineTo(-24, 82);
	ctx.moveTo(14, 38);
	ctx.lineTo(24, 82);
	ctx.stroke();

	ctx.fillStyle = primary;
	ctx.strokeStyle = highlight;
	ctx.lineWidth = 2.5;
	if (fighter.bodyStyle === "heavy") {
		drawRoundedRect(ctx, -36, -15, 72, 56, 12);
	} else if (fighter.bodyStyle === "robe") {
		ctx.beginPath();
		ctx.moveTo(-24, -14);
		ctx.lineTo(24, -14);
		ctx.lineTo(38, 66);
		ctx.lineTo(-38, 66);
		ctx.closePath();
	} else if (fighter.bodyStyle === "royal") {
		drawRoundedRect(ctx, -30, -16, 60, 56, 10);
	} else {
		drawRoundedRect(ctx, -26, -15, 52, 54, 10);
	}
	ctx.fill();
	ctx.stroke();

	ctx.fillStyle = secondary;
	ctx.fillRect(-14, -4, 28, 12);

	const headY = -44;
	const headR = 25;
	if (avatarImg) {
		ctx.save();
		ctx.beginPath();
		ctx.arc(0, headY, headR, 0, Math.PI * 2);
		ctx.closePath();
		ctx.clip();
		ctx.drawImage(avatarImg, -headR, headY - headR, headR * 2, headR * 2);
		ctx.restore();
		ctx.strokeStyle = highlight;
		ctx.lineWidth = 2.5;
		ctx.beginPath();
		ctx.arc(0, headY, headR, 0, Math.PI * 2);
		ctx.stroke();
	} else {
		ctx.fillStyle = highlight;
		ctx.beginPath();
		ctx.arc(0, headY, headR, 0, Math.PI * 2);
		ctx.fill();
	}

	ctx.strokeStyle = highlight;
	ctx.fillStyle = secondary;
	if (fighter.headGear === "crown") {
		ctx.fillStyle = "#facc15";
		ctx.beginPath();
		ctx.moveTo(-20, headY - 20);
		ctx.lineTo(-14, headY - 38);
		ctx.lineTo(-4, headY - 26);
		ctx.lineTo(0, headY - 42);
		ctx.lineTo(4, headY - 26);
		ctx.lineTo(14, headY - 38);
		ctx.lineTo(20, headY - 20);
		ctx.closePath();
		ctx.fill();
		ctx.stroke();
	} else if (fighter.headGear === "horns") {
		ctx.fillStyle = "#f59e0b";
		ctx.beginPath();
		ctx.moveTo(-18, headY - 16);
		ctx.quadraticCurveTo(-36, headY - 40, -14, headY - 34);
		ctx.closePath();
		ctx.fill();
		ctx.beginPath();
		ctx.moveTo(18, headY - 16);
		ctx.quadraticCurveTo(36, headY - 40, 14, headY - 34);
		ctx.closePath();
		ctx.fill();
	} else if (fighter.headGear === "halo") {
		ctx.strokeStyle = "#fde047";
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.ellipse(0, headY - 34, 22, 6, 0, 0, Math.PI * 2);
		ctx.stroke();
	} else if (fighter.headGear === "visor") {
		ctx.fillStyle = "#38bdf8";
		ctx.fillRect(-18, headY - 6, 36, 8);
	} else if (fighter.headGear === "mask") {
		ctx.fillStyle = "#1e1b4b";
		ctx.fillRect(-16, headY + 2, 32, 12);
	} else if (fighter.headGear === "spikes") {
		ctx.fillStyle = highlight;
		ctx.beginPath();
		ctx.moveTo(-18, headY - 18);
		ctx.lineTo(-10, headY - 36);
		ctx.lineTo(0, headY - 22);
		ctx.lineTo(10, headY - 38);
		ctx.lineTo(18, headY - 18);
		ctx.closePath();
		ctx.fill();
	}

	ctx.save();
	ctx.translate(32, 6);
	ctx.strokeStyle = highlight;
	ctx.fillStyle = highlight;
	if (fighter.weapon === "blade" || fighter.weapon === "katana") {
		ctx.lineWidth = fighter.weapon === "katana" ? 3 : 5;
		ctx.beginPath();
		ctx.moveTo(0, 16);
		ctx.lineTo(28, -36);
		ctx.stroke();
	} else if (fighter.weapon === "hammer") {
		ctx.lineWidth = 5;
		ctx.beginPath();
		ctx.moveTo(0, 24);
		ctx.lineTo(14, -22);
		ctx.stroke();
		ctx.fillStyle = secondary;
		drawRoundedRect(ctx, 2, -34, 26, 16, 4);
		ctx.fill();
		ctx.stroke();
	} else if (fighter.weapon === "scythe") {
		ctx.lineWidth = 4;
		ctx.beginPath();
		ctx.moveTo(-4, 28);
		ctx.lineTo(14, -34);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(24, -28, 22, Math.PI * 0.85, Math.PI * 1.65);
		ctx.stroke();
	} else if (fighter.weapon === "orb") {
		ctx.shadowColor = primary;
		ctx.shadowBlur = 14;
		ctx.beginPath();
		ctx.arc(12, -10, 13, 0, Math.PI * 2);
		ctx.fill();
	} else if (fighter.weapon === "claws") {
		ctx.lineWidth = 3;
		for (let c = -1; c <= 1; c++) {
			ctx.beginPath();
			ctx.moveTo(4, c * 6);
			ctx.lineTo(24, c * 10 - 6);
			ctx.stroke();
		}
	}
	ctx.restore();

	ctx.restore();
	}
		function drawActionEffect(ctx, w, effect) {
	if (!effect) return;
	const fromX = effect.attackerSide === "p1" ? 295 : w - 295;
	const toX = effect.attackerSide === "p1" ? w - 235 : 235;
	const y = 250;
	const col = effect.color || "#38bdf8";

	ctx.save();
	ctx.strokeStyle = col;
	ctx.fillStyle = col;
	ctx.shadowColor = col;
	ctx.shadowBlur = 20;

	if (effect.kind === "guard") {
		ctx.strokeStyle = "#38bdf8";
		ctx.lineWidth = 4;
		ctx.beginPath();
		ctx.arc(fromX, y, 64, -Math.PI * 0.45, Math.PI * 0.45);
		ctx.stroke();
	} else if (effect.kind === "charge") {
		ctx.lineWidth = 3;
		for (let i = -2; i <= 2; i++) {
			ctx.beginPath();
			ctx.moveTo(fromX + i * 16, y + 55);
			ctx.lineTo(fromX + i * 12, y - 65);
			ctx.stroke();
		}
	} else if (effect.effectType === "beam") {
		ctx.lineWidth = 14;
		ctx.beginPath();
		ctx.moveTo(fromX, y);
		ctx.lineTo(toX, y);
		ctx.stroke();
	} else if (effect.effectType === "shockwave" || effect.effectType === "punch") {
		ctx.lineWidth = 5;
		ctx.beginPath();
		ctx.arc(toX, y, 42, 0, Math.PI * 2);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(toX, y, 20, 0, Math.PI * 2);
		ctx.fill();
	} else {
		ctx.lineWidth = 4;
		ctx.beginPath();
		ctx.moveTo(fromX, y - 24);
		ctx.lineTo(toX, y + 18);
		ctx.moveTo(fromX, y + 20);
		ctx.lineTo(toX, y - 22);
		ctx.stroke();
	}

	if (effect.damage > 0) {
		ctx.font = "bold 20px Sans";
		ctx.fillStyle = "#fde047";
		ctx.textAlign = "center";
		ctx.fillText(`-${effect.damage} HP`, toX, y - 58);
	}

	ctx.restore();
}

function drawStatusPanel(ctx, combatant, x, y, w, alignRight = false) {
	const hpRatio = Math.max(0, Math.min(1, combatant.hp / combatant.maxHp));
	const spRatio = Math.max(0, Math.min(1, combatant.sp / combatant.maxSp));

	ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
	drawRoundedRect(ctx, x, y, w, 92, 10);
	ctx.fill();
	ctx.strokeStyle = combatant.fighter.isJoker ? "#facc15" : "#475569";
	ctx.lineWidth = 2;
	ctx.stroke();

	ctx.font = "bold 15px Sans";
	ctx.fillStyle = combatant.fighter.isJoker ? "#fde047" : "#ffffff";
	ctx.textAlign = alignRight ? "right" : "left";
	const tx = alignRight ? x + w - 14 : x + 14;
	const jokerTag = combatant.fighter.isJoker ? " [JOKER]" : "";
	ctx.fillText(`${combatant.fighter.name}${jokerTag} (${combatant.label})`, tx, y + 22);

	const barX = x + 14;
	const barW = w - 28;
	ctx.fillStyle = "#1e293b";
	drawRoundedRect(ctx, barX, y + 32, barW, 16, 6);
	ctx.fill();

	ctx.fillStyle = hpRatio > 0.35 ? "#22c55e" : "#ef4444";
	drawRoundedRect(ctx, barX, y + 32, Math.max(4, barW * hpRatio), 16, 6);
	ctx.fill();

	ctx.font = "bold 11px Sans";
	ctx.fillStyle = "#ffffff";
	ctx.textAlign = "center";
	ctx.fillText(`ÉNERGIE : ${combatant.hp}/${combatant.maxHp}`, x + w / 2, y + 44);

	ctx.fillStyle = "#1e293b";
	drawRoundedRect(ctx, barX, y + 56, barW, 14, 6);
	ctx.fill();

	ctx.fillStyle = spRatio >= 1 ? "#facc15" : "#38bdf8";
	drawRoundedRect(ctx, barX, y + 56, Math.max(4, barW * spRatio), 14, 6);
	ctx.fill();

	ctx.fillStyle = "#e2e8f0";
	ctx.fillText(
		`CAPACITÉ (TECH X) : ${combatant.sp}/${combatant.maxSp}${combatant.defending ? " • GARDE" : ""}`,
		x + w / 2,
		y + 67
	);

	ctx.font = "11px Sans";
	ctx.fillStyle = "#cbd5e1";
	ctx.textAlign = alignRight ? "right" : "left";
	ctx.fillText(`Spéciale : ${combatant.fighter.specialName}`, tx, y + 84);
}

async function renderBattleCanvas({ p1, p2, turn, bannerText, effect = null }) {
	const w = 860;
	const h = 440;
	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	const bg = ctx.createLinearGradient(0, 0, 0, h);
	bg.addColorStop(0, "#050816");
	bg.addColorStop(0.55, "#111827");
	bg.addColorStop(1, "#090d16");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	ctx.fillStyle = "#1e293b";
	ctx.fillRect(0, 325, w, h - 325);
	ctx.strokeStyle = "#38bdf8";
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(0, 325);
	ctx.lineTo(w, 325);
	ctx.stroke();

	drawStatusPanel(ctx, p1, 20, 16, 380, false);
	drawStatusPanel(ctx, p2, w - 400, 16, 380, true);

	ctx.font = "bold 22px Sans";
	ctx.fillStyle = "#f43f5e";
	ctx.textAlign = "center";
	ctx.fillText(`VS • T${turn}`, w / 2, 56);

	drawFighterCharacter(ctx, p1.fighter, 235, 255, 1, p1.avatarImg);
	drawFighterCharacter(ctx, p2.fighter, w - 235, 255, -1, p2.avatarImg);
	drawActionEffect(ctx, w, effect);

	ctx.fillStyle = "rgba(2, 6, 23, 0.9)";
	drawRoundedRect(ctx, 30, 368, w - 60, 54, 10);
	ctx.fill();
	ctx.strokeStyle = effect ? "#facc15" : "#38bdf8";
	ctx.lineWidth = 2;
	ctx.stroke();

	ctx.font = "bold 14px Sans";
	ctx.fillStyle = "#f8fafc";
	ctx.textAlign = "center";
	ctx.fillText(
		String(bannerText || "Choisis A, B, C, D ou E — Tape FIN pour arrêter.").slice(0, 102),
		w / 2,
		401
	);

	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	const filePath = path.join(
		cacheDir,
		`combat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`
	);
	await fs.promises.writeFile(filePath, canvas.toBuffer("image/png"));
	return filePath;
}

async function renderRosterBannerImage() {
	const w = 1000;
	const h = 620;
	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	const bg = ctx.createLinearGradient(0, 0, w, h);
	bg.addColorStop(0, "#090d1a");
	bg.addColorStop(0.5, "#171936");
	bg.addColorStop(1, "#070b14");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	ctx.font = "bold 24px Sans";
	ctx.fillStyle = "#38bdf8";
	ctx.textAlign = "center";
	ctx.fillText("FICHE DES 50 COMBATTANTS (INCLUANT 5 JOKERS)", w / 2, 38);

	const cols = 10;
	const cellW = 92;
	const cellH = 98;
	const startX = 40;
	const startY = 62;

	FIGHTERS.forEach((f, idx) => {
		const col = idx % cols;
		const row = Math.floor(idx / cols);
		const cx = startX + col * (cellW + 4);
		const cy = startY + row * (cellH + 8);

		ctx.fillStyle = f.isJoker ? "rgba(250, 204, 21, 0.14)" : "rgba(15, 23, 42, 0.85)";
		drawRoundedRect(ctx, cx, cy, cellW, cellH, 8);
		ctx.fill();
		ctx.strokeStyle = f.isJoker ? "#facc15" : "#334155";
		ctx.lineWidth = f.isJoker ? 2 : 1;
		ctx.stroke();

		drawFighterCharacter(ctx, f, cx + cellW / 2, cy + 54, 1, null);

		ctx.font = "bold 10px Sans";
		ctx.fillStyle = f.isJoker ? "#fde047" : "#f1f5f9";
		ctx.textAlign = "center";
		ctx.fillText(`#${f.id} ${f.name.slice(0, 9)}`, cx + cellW / 2, cy + cellH - 8);
	});

	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	const filePath = path.join(
		cacheDir,
		`roster50_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`
	);
	await fs.promises.writeFile(filePath, canvas.toBuffer("image/png"));
	return filePath;
}

async function renderFighterDetailCard(fighter) {
	const w = 780;
	const h = 360;
	const canvas = createCanvas(w, h);
	const ctx = canvas.getContext("2d");

	const bg = ctx.createLinearGradient(0, 0, w, h);
	bg.addColorStop(0, "#060b19");
	bg.addColorStop(0.55, fighter.isJoker ? "#1f1908" : "#0f172a");
	bg.addColorStop(1, "#050811");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, w, h);

	ctx.strokeStyle = fighter.isJoker ? "#facc15" : "#38bdf8";
	ctx.lineWidth = 3;
	drawRoundedRect(ctx, 14, 14, w - 28, h - 28, 14);
	ctx.stroke();

	ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
	drawRoundedRect(ctx, 32, 34, 210, h - 68, 12);
	ctx.fill();
	drawFighterCharacter(ctx, fighter, 137, 195, 1, null);

	const rx = 270;
	ctx.textAlign = "left";
	ctx.fillStyle = fighter.isJoker ? "#fde047" : "#38bdf8";
	ctx.font = "bold 24px Sans";
	ctx.fillText(`#${fighter.id} • ${fighter.name.toUpperCase()}${fighter.isJoker ? " [JOKER]" : ""}`, rx, 68);

	ctx.fillStyle = "#94a3b8";
	ctx.font = "bold 15px Sans";
	ctx.fillText(`Titre : ${fighter.title} • Style : ${fighter.weapon.toUpperCase()}`, rx, 96);

	ctx.fillStyle = "#f8fafc";
	ctx.font = "bold 16px Sans";
	ctx.fillText(
		`❤️ Énergie : ${fighter.maxHp}   |   ⚔️ Attaque : ${fighter.atk}   |   ⚡ Coût Spéciale : ${fighter.specCost}`,
		rx,
		136
	);

	ctx.fillStyle = "#38bdf8";
	ctx.font = "bold 15px Sans";
	ctx.fillText(`• A — Coup de base : ${fighter.atk} dégâts (+22 cap)`, rx, 178);

	ctx.fillStyle = "#c084fc";
	ctx.fillText(
		`• B — Spéciale (${fighter.specialName}) : ~${Math.round(fighter.atk * fighter.specialMove.mult)} dmg (-${fighter.specCost} cap)`,
		rx,
		212
	);

	ctx.fillStyle = "#34d399";
	ctx.fillText(`• C — Recharge jauge : +40 capacité & +12 énergie`, rx, 246);

	ctx.fillStyle = "#facc15";
	ctx.fillText(
		`• D — ${fighter.ultName} : ~${Math.round(fighter.atk * fighter.ultMove.mult)} dmg (100 cap)`,
		rx,
		280
	);

	ctx.fillStyle = "#fb7185";
	ctx.fillText(`• E — Protection : réduit fortement les dégâts subis (+18 cap)`, rx, 314);

	const cacheDir = path.join(__dirname, "cache");
	if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

	const filePath = path.join(
		cacheDir,
		`fighter_${fighter.id}_${Date.now()}.png`
	);
	await fs.promises.writeFile(filePath, canvas.toBuffer("image/png"));
	return filePath;
}
	function executeAction(attacker, defender, choice, attackerSide) {
	attacker.defending = false;
	let log = "";
	let rawDamage = 0;
	let effect = {
		attackerSide,
		kind: "hit",
		effectType: "punch",
		color: "#38bdf8",
		damage: 0
	};

	if (choice === "A") {
		rawDamage = attacker.fighter.atk;
		attacker.sp = Math.min(attacker.maxSp, attacker.sp + 22);
		effect = { attackerSide, kind: "hit", effectType: "punch", color: "#38bdf8", damage: 0 };
		log = `${attacker.fighter.name} utilise Coup de Base (A)`;
	} else if (choice === "B") {
		const cost = attacker.fighter.specCost;
		const activeSpec =
			Math.random() < 0.35 ? pickRandom(ICONIC_SPECIAL_POOL) : attacker.fighter.specialMove;
		if (attacker.sp < cost) {
			rawDamage = Math.round(attacker.fighter.atk * 0.7);
			attacker.sp = Math.min(attacker.maxSp, attacker.sp + 12);
			log = `${attacker.fighter.name} (capacité insuffisante) -> frappe légère`;
		} else {
			attacker.sp -= cost;
			rawDamage = Math.round(attacker.fighter.atk * activeSpec.mult);
			effect = {
				attackerSide,
				kind: "special",
				effectType: activeSpec.effectType,
				color: activeSpec.color,
				damage: 0
			};
			log = `${attacker.fighter.name} lance ${activeSpec.name} (B)`;
		}
	} else if (choice === "C") {
		attacker.sp = Math.min(attacker.maxSp, attacker.sp + 40);
		attacker.hp = Math.min(attacker.maxHp, attacker.hp + 12);
		effect = { attackerSide, kind: "charge", effectType: "charge", color: "#34d399", damage: 0 };
		log = `${attacker.fighter.name} recharge sa jauge (+40 capacité, +12 énergie)`;
	} else if (choice === "D") {
		const activeUlt =
			Math.random() < 0.35 ? pickRandom(ICONIC_ULT_POOL) : attacker.fighter.ultMove;
		if (attacker.sp < 100) {
			rawDamage = Math.round(attacker.fighter.atk * 0.8);
			attacker.sp = Math.min(attacker.maxSp, attacker.sp + 15);
			log = `${attacker.fighter.name} (capacité < 100 pour Technique X) -> frappe rapide`;
		} else {
			attacker.sp = 0;
			rawDamage = Math.round(attacker.fighter.atk * activeUlt.mult);
			effect = {
				attackerSide,
				kind: "ult",
				effectType: activeUlt.effectType,
				color: activeUlt.color,
				damage: 0
			};
			log = `${attacker.fighter.name} déclenche ${activeUlt.name} (D)`;
		}
	} else if (choice === "E") {
		attacker.defending = true;
		attacker.sp = Math.min(attacker.maxSp, attacker.sp + 18);
		effect = { attackerSide, kind: "guard", effectType: "guard", color: "#38bdf8", damage: 0 };
		log = `${attacker.fighter.name} active sa Protection (E)`;
	}

	let finalDamage = 0;
	if (rawDamage > 0) {
		finalDamage = defender.defending
			? Math.max(3, Math.round(rawDamage * 0.35))
			: rawDamage;
		defender.hp = Math.max(0, defender.hp - finalDamage);
		effect.damage = finalDamage;
		log += ` -> -${finalDamage} énergie sur ${defender.fighter.name}${defender.defending ? " (paré)" : ""}`;
	}

	return { log, finalDamage, effect };
}

function chooseBotAction(botState) {
	if (botState.sp >= 100) return "D";
	if (botState.hp < botState.maxHp * 0.3 && Math.random() < 0.35) return "E";
	if (botState.sp >= botState.fighter.specCost && Math.random() < 0.55) return "B";
	if (botState.sp < 30 && Math.random() < 0.35) return "C";
	return "A";
}

async function sendPreviewImage({ api, threadID, replyToMessageID, p1, p2, turn, bannerText, effect }) {
	const imgPath = await renderBattleCanvas({
		p1,
		p2,
		turn,
		bannerText,
		effect
	});

	await api.sendMessage(
		{
			body: `🎬 **APERÇU ACTION (TOUR ${turn})**\n${bannerText}`,
			attachment: fs.createReadStream(imgPath)
		},
		threadID,
		() => {
			if (fs.existsSync(imgPath)) fs.unlink(imgPath, () => {});
		},
		replyToMessageID
	);
}

async function saveCombatStats(usersData, userID, won, coinsEarned) {
	const u = await usersData.get(userID).catch(() => null);
	const data = { ...(u?.data || {}) };
	data.combatWins = Number(data.combatWins || 0) + (won ? 1 : 0);
	data.combatPoints = Number(data.combatPoints || 0) + (won ? 100 : 20);
	data.combatCoins = Number(data.combatCoins || 0) + coinsEarned;
	await usersData.set(userID, { data });
}

async function handleCombatTop({ api, event, usersData }) {
	try {
		const all = typeof usersData.getAll === "function" ? await usersData.getAll() : [];
		const list = Array.isArray(all) ? all : Object.values(all || {});
		const ranked = list
			.map((u) => ({
				name: u.name || "Combattant",
				wins: Number(u?.data?.combatWins || 0),
				points: Number(u?.data?.combatPoints || 0),
				coins: Number(u?.data?.combatCoins || 0)
			}))
			.filter((p) => p.wins > 0 || p.points > 0 || p.coins > 0)
			.sort((a, b) => b.wins - a.wins || b.points - a.points || b.coins - a.coins)
			.slice(0, 10);

		if (ranked.length === 0) {
			return api.sendMessage(
				"🏆 **COMBAT TOP**\nAucun classement enregistré pour l'instant. Lance `!combat` !",
				event.threadID,
				event.messageID
			);
		}

		const medals = ["🥇", "🥈", "🥉"];
		const lines = ranked.map((p, i) => {
			const badge = medals[i] || `#${i + 1}`;
			return `${badge} **${p.name}** — ${p.wins} victoires | ${p.points} pts | ${p.coins.toLocaleString("fr-FR")} coins`;
		});

		return api.sendMessage(
			`🏆 **CLASSEMENT COMBAT TOP**\n\n${lines.join("\n")}`,
			event.threadID,
			event.messageID
		);
	} catch (err) {
		console.error("COMBAT TOP ERROR:", err);
		return api.sendMessage(
			"❌ Impossible de charger le top combat.",
			event.threadID,
			event.messageID
		);
	}
}

async function handleCombatMenu({ api, event, pageArg }) {
	const perPage = 10;
	const totalPages = Math.ceil(FIGHTERS.length / perPage);
	const page = Math.max(1, Math.min(totalPages, Number(pageArg) || 1));
	const start = (page - 1) * perPage;
	const slice = FIGHTERS.slice(start, start + perPage);

	const lines = slice.map((f) => {
		const tag = f.isJoker ? "🃏 JOKER" : "⚔️";
		return `${tag} **#${f.id} ${f.name}** — HP ${f.maxHp} | ATK ${f.atk} | Spé: *${f.specialName}* | X: *${f.ultName}*`;
	});

	const howToPlay =
		`🎮 **COMMENT JOUER**\n` +
		`• Envoie **A** : Attaque basique (frappe normale + charge la jauge)\n` +
		`• Envoie **B** : Attaque spéciale (gros dégâts, consomme de la capacité)\n` +
		`• Envoie **C** : Charger la jauge (+capacité et +énergie)\n` +
		`• Envoie **D** : Technique X / Ultime (dégâts massifs à 100 de capacité)\n` +
		`• Envoie **E** : Défense / Protection (réduit les dégâts reçus)\n` +
		`• **Salle PvP** : tape \`start\`, puis \`p1\`, puis l'ami tape \`p2\`, choisissez vos persos, et tape \`fin\` pour arrêter\n` +
		`• **Contre le robot** : tape \`!combat bot\`, puis choisis ton personnage`;

	return api.sendMessage(
		`📜 **MENU DES COMBATTANTS (Page ${page}/${totalPages})**\n\n` +
			`${lines.join("\n")}\n\n` +
			`${howToPlay}\n\n` +
			`💡 Détails d'un combattant : \`combat info <nom ou n°>\` (ex: \`combat info Pedro\`)\n` +
			`📄 Autre page : \`combat menu ${page < totalPages ? page + 1 : 1}\``,
		event.threadID,
		event.messageID
	);
}

async function handleFighterInfo({ api, event, query }) {
	const fighter = findFighterByQuery(query);
	if (!fighter) {
		return api.sendMessage(
			"❌ Combattant introuvable. Utilise `combat menu` ou `combat info Pedro` (ou un numéro de 1 à 50).",
			event.threadID,
			event.messageID
		);
	}

	let cardPath = null;
	try {
		cardPath = await renderFighterDetailCard(fighter);
		const body =
			`${fighter.isJoker ? "🃏" : "⚔️"} **FICHE COMBATTANT — #${fighter.id} ${fighter.name}** (${fighter.title})\n` +
			`• ❤️ Énergie : ${fighter.maxHp} | ⚔️ Attaque : ${fighter.atk} | ⚡ Coût Spéciale : ${fighter.specCost}\n` +
			`• **A (Coup de base)** : ${fighter.atk} dégâts (+22 capacité)\n` +
			`• **B (Attaque spéciale — ${fighter.specialName})** : ~${Math.round(fighter.atk * fighter.specialMove.mult)} dégâts (-${fighter.specCost} capacité)\n` +
			`• **C (Recharge jauge)** : +40 capacité & +12 énergie\n` +
			`• **D (${fighter.ultName})** : ~${Math.round(fighter.atk * fighter.ultMove.mult)} dégâts (coûte 100 capacité)\n` +
			`• **E (Protection)** : réduit les dégâts reçus (+18 capacité)`;

		await api.sendMessage(
			{ body, attachment: fs.createReadStream(cardPath) },
			event.threadID,
			() => {
				if (cardPath && fs.existsSync(cardPath)) fs.unlink(cardPath, () => {});
			},
			event.messageID
		);
	} catch (err) {
		if (cardPath && fs.existsSync(cardPath)) fs.unlink(cardPath, () => {});
		console.error("FIGHTER INFO ERROR:", err);
		return api.sendMessage(
			"❌ Impossible d'afficher la fiche du combattant.",
			event.threadID,
			event.messageID
		);
	}
	}
				function formatCharacterSelectionSheet(targetLabel, targetName) {
	const jokers = FIGHTERS.filter((f) => f.isJoker)
		.map((f) => `🃏 **#${f.id} ${f.name}** (HP ${f.maxHp} | ATK ${f.atk} | Spé: *${f.specialName}*)`)
		.join("\n");

	const previewList = FIGHTERS.slice(0, 20)
		.map((f) => `• **#${f.id} ${f.name}** (${f.maxHp} HP / ${f.atk} ATK)`)
		.join("\n");

	return (
		`🎭 **FICHE DE SÉLECTION — ${targetLabel} (${targetName})**\n\n` +
		`🃏 **5 JOKERS**\n${jokers}\n\n` +
		`⚔️ **COMBATTANTS (#1 à #20 sur 50)**\n${previewList}\n` +
		`*(Tu peux choisir n'importe quel combattant de **1 à 50** ou son **nom**)*\n\n` +
		`👉 Réponds avec le **numéro (1-50)** ou le **nom** du personnage !`
	);
}

async function sendCharacterSelection({ api, threadID, replyToMessageID, room }) {
	const isP1Turn = room.stage === "pick_p1";
	const slotKey = isP1Turn ? "p1" : "p2";
	const name = room[slotKey].name || (isP1Turn ? "Joueur 1" : "Joueur 2");
	const label = isP1Turn ? "P1" : "P2";

	let bannerPath = null;
	try {
		bannerPath = await renderRosterBannerImage();
		await api.sendMessage(
			{
				body: formatCharacterSelectionSheet(label, name),
				attachment: fs.createReadStream(bannerPath)
			},
			threadID,
			(err, info) => {
				setTimeout(() => {
					if (bannerPath && fs.existsSync(bannerPath)) {
						fs.unlink(bannerPath, () => {});
					}
				}, 8000);
				if (!err && info) {
					room.lastPromptMessageID = info.messageID;
				}
			},
			replyToMessageID
		);
	} catch (err) {
		if (bannerPath && fs.existsSync(bannerPath)) fs.unlink(bannerPath, () => {});
		console.error("SELECTION SHEET ERROR:", err);
		await api.sendMessage(
			formatCharacterSelectionSheet(label, name),
			threadID,
			(err, info) => {
				if (!err && info) room.lastPromptMessageID = info.messageID;
			},
			replyToMessageID
		);
	}
}

async function launchBattleFromRoom({ api, event, usersData, room }) {
	const [av1, av2] = await Promise.all([
		fetchAvatarSafe(room.p1.userID, usersData),
		room.mode === "pvp" ? fetchAvatarSafe(room.p2.userID, usersData) : Promise.resolve(null)
	]);

	const session = {
		threadID: String(event.threadID),
		mode: room.mode,
		ownerID: String(room.p1.userID),
		p1: createCombatantState(room.p1.fighter, room.p1.userID, `P1 • ${room.p1.name}`, av1),
		p2: createCombatantState(
			room.p2.fighter,
			room.mode === "pvp" ? room.p2.userID : null,
			room.mode === "pvp" ? `P2 • ${room.p2.name}` : "BOT",
			av2
		),
		turn: 1,
		currentTurnPlayer: "p1",
		lastLog: `Début du combat : ${room.p1.fighter.name} (P1) vs ${room.p2.fighter.name} (${room.mode === "pvp" ? "P2" : "BOT"}) !`
	};

	room.stage = "battle";
	room.session = session;

	await sendBattleTurn({
		api,
		threadID: event.threadID,
		replyToMessageID: event.messageID,
		room
	});
}

async function sendBattleTurn({ api, threadID, replyToMessageID, room }) {
	const session = room.session;
	const imgPath = await renderBattleCanvas({
		p1: session.p1,
		p2: session.p2,
		turn: session.turn,
		bannerText: session.lastLog,
		effect: null
	});

	const active = session.currentTurnPlayer === "p1" ? session.p1 : session.p2;
	const actionGuide =
		`⚔️ **TOUR ${session.turn}** — Au tour de **${active.fighter.name}** (${active.label})\n` +
		`• **A** : Coup de base\n` +
		`• **B** : Attaque spéciale (*${active.fighter.specialName}* — ${active.fighter.specCost} cap)\n` +
		`• **C** : Recharger jauge des techniques\n` +
		`• **D** : Technique X (*${active.fighter.ultName}* — 100 cap)\n` +
		`• **E** : Protection\n` +
		`🛑 Tape **fin** pour arrêter | 🔄 Tape **start** pour relancer.`;

	api.sendMessage(
		{ body: actionGuide, attachment: fs.createReadStream(imgPath) },
		threadID,
		(err, info) => {
			setTimeout(() => {
				if (imgPath && fs.existsSync(imgPath)) {
					fs.unlink(imgPath, () => {});
				}
			}, 8000);

			if (err || !info) return;
			room.lastPromptMessageID = info.messageID;

			global.GoatBot.onReply.set(info.messageID, {
				commandName: module.exports.config.name,
				type: "room_action",
				messageID: info.messageID,
				threadID: String(threadID)
			});
		},
		replyToMessageID
	);
}

async function openNarutoStyleRoom({ api, event, usersData, initialMode = "pvp", presetBotFighter = null }) {
	const threadID = String(event.threadID);
	const senderID = String(event.senderID);
	const senderName = await resolveUserNameSafe(api, usersData, senderID, "Joueur 1");

	const room = {
		threadID,
		mode: initialMode,
		stage: initialMode === "bot" ? "pick_p1" : "waiting_start",
		p1: {
			userID: initialMode === "bot" ? senderID : null,
			name: initialMode === "bot" ? senderName : null,
			fighter: null
		},
		p2: {
			userID: null,
			name: initialMode === "bot" ? "BOT" : null,
			fighter: presetBotFighter || null
		},
		session: null,
		lastPromptMessageID: null
	};

	activeRooms.set(threadID, room);

	if (initialMode === "bot") {
		await api.sendMessage(
			`🤖 **MODE BOT ACTIVÉ !**\n` +
				`Combattant : **${senderName}** vs **BOT**\n` +
				`🛑 Tape **fin** pour annuler à tout moment.`,
			threadID,
			(err, info) => {
				if (!err && info) {
					room.lastPromptMessageID = info.messageID;
					global.GoatBot.onReply.set(info.messageID, {
						commandName: module.exports.config.name,
						type: "room_action",
						messageID: info.messageID,
						threadID
					});
				}
			},
			event.messageID
		);
		return sendCharacterSelection({
			api,
			threadID,
			replyToMessageID: event.messageID,
			room
		});
	}

	return api.sendMessage(
		`🌀 **ARÈNE DE COMBAT (MODE NARUTO / PVP)**\n` +
			`━━━━━━━━━━━━━━\n` +
			`1️⃣ Tape **start** pour ouvrir la salle\n` +
			`2️⃣ Tape **p1** pour prendre la place Joueur 1\n` +
			`3️⃣ Un ami tape **p2** pour prendre la place Joueur 2\n` +
			`4️⃣ Chacun choisit ensuite son personnage sur la fiche !\n\n` +
			`💡 Astuce : tape **!combat bot** pour jouer seul contre le bot, ou **fin** pour arrêter.`,
		threadID,
		(err, info) => {
			if (!err && info) {
				room.lastPromptMessageID = info.messageID;
				global.GoatBot.onReply.set(info.messageID, {
					commandName: module.exports.config.name,
					type: "room_action",
					messageID: info.messageID,
					threadID
				});
			}
		},
		event.messageID
	);
			}
			async function processRoomMessage({ api, event, usersData, rawText }) {
	const threadID = String(event.threadID);
	const senderID = String(event.senderID);
	const room = activeRooms.get(threadID);
	if (!room) return false;

	const cmd = normalizeCmd(rawText);
	if (!cmd) return false;

	if (cmd === "fin" || cmd === "stop" || cmd === "end" || cmd === "quit") {
		if (room.lastPromptMessageID) {
			global.GoatBot.onReply.delete(room.lastPromptMessageID);
		}
		activeRooms.delete(threadID);
		await api.sendMessage(
			"🛑 **Partie terminée (FIN).** Tape `!combat` ou `!combat bot` pour relancer !",
			threadID,
			event.messageID
		);
		return true;
	}

	if (room.stage === "waiting_start" && cmd === "start") {
		room.stage = "waiting_p1";
		await api.sendMessage(
			"🟢 **Salle ouverte !** Tape **p1** pour t'inscrire en tant que **Joueur 1** (ou **fin** pour arrêter).",
			threadID,
			(err, info) => {
				if (!err && info) {
					room.lastPromptMessageID = info.messageID;
					global.GoatBot.onReply.set(info.messageID, {
						commandName: module.exports.config.name,
						type: "room_action",
						messageID: info.messageID,
						threadID
					});
				}
			},
			event.messageID
		);
		return true;
	}

	if (room.stage === "waiting_p1" && cmd === "p1") {
		const p1Name = await resolveUserNameSafe(api, usersData, senderID, "Joueur 1");
		room.p1.userID = senderID;
		room.p1.name = p1Name;
		room.stage = "waiting_p2";
		await api.sendMessage(
			`🧙 **${p1Name}** est inscrit en **P1** !\n` +
				`🧝 Maintenant, un autre joueur doit taper **p2** pour s'inscrire en **Joueur 2** !`,
			threadID,
			(err, info) => {
				if (!err && info) {
					room.lastPromptMessageID = info.messageID;
					global.GoatBot.onReply.set(info.messageID, {
						commandName: module.exports.config.name,
						type: "room_action",
						messageID: info.messageID,
						threadID
					});
				}
			},
			event.messageID
		);
		return true;
	}

	if (room.stage === "waiting_p2" && cmd === "p2") {
		if (senderID === room.p1.userID) {
			await api.sendMessage(
				"❌ Tu es déjà **P1** ! Un autre joueur doit taper **p2**.",
				threadID,
				event.messageID
			);
			return true;
		}

		const p2Name = await resolveUserNameSafe(api, usersData, senderID, "Joueur 2");
		room.p2.userID = senderID;
		room.p2.name = p2Name;
		room.stage = "pick_p1";

		await api.sendMessage(
			`🧝 **${p2Name}** est inscrit en **P2** !\n` +
				`⚔️ **${room.p1.name} (P1) VS ${room.p2.name} (P2)** — Place au choix des personnages !`,
			threadID,
			event.messageID
		);
		await sendCharacterSelection({
			api,
			threadID,
			replyToMessageID: event.messageID,
			room
		});
		return true;
	}

	if (room.stage === "pick_p1" || room.stage === "pick_p2") {
		const isP1 = room.stage === "pick_p1";
		const expectedUid = isP1 ? room.p1.userID : room.p2.userID;

		if (senderID !== expectedUid) {
			return false;
		}

		const chosen = findFighterByQuery(rawText);
		if (!chosen) {
			await api.sendMessage(
				"❌ Personnage introuvable. Réponds avec un **numéro (1 à 50)** ou le **nom** exact d'un combattant.",
				threadID,
				event.messageID
			);
			return true;
		}

		if (isP1) {
			room.p1.fighter = chosen;
			if (room.mode === "bot") {
				if (!room.p2.fighter) {
					const pool = FIGHTERS.filter((f) => f.id !== chosen.id);
					room.p2.fighter = pickRandom(pool);
				}
				await api.sendMessage(
					`✅ **P1 (${room.p1.name})** a choisi **#${chosen.id} ${chosen.name}** !\n` +
						`🤖 Le **BOT** choisit **#${room.p2.fighter.id} ${room.p2.fighter.name}** !`,
					threadID,
					event.messageID
				);
				await launchBattleFromRoom({ api, event, usersData, room });
			} else {
				room.stage = "pick_p2";
				await api.sendMessage(
					`✅ **P1 (${room.p1.name})** a choisi **#${chosen.id} ${chosen.name}** !`,
					threadID,
					event.messageID
				);
				await sendCharacterSelection({
					api,
					threadID,
					replyToMessageID: event.messageID,
					room
				});
			}
			return true;
		}

		room.p2.fighter = chosen;
		await api.sendMessage(
			`✅ **P2 (${room.p2.name})** a choisi **#${chosen.id} ${chosen.name}** !`,
			threadID,
			event.messageID
		);
		await launchBattleFromRoom({ api, event, usersData, room });
		return true;
	}

	if (room.stage === "battle" && room.session) {
		const session = room.session;
		const activeSide = session.currentTurnPlayer;
		const active = activeSide === "p1" ? session.p1 : session.p2;
		const opponent = activeSide === "p1" ? session.p2 : session.p1;
		const opponentSide = activeSide === "p1" ? "p2" : "p1";

		const expectedSender =
			session.mode === "pvp" ? String(active.userID) : String(session.ownerID);

		if (senderID !== expectedSender) {
			return false;
		}

		const letter = cmd.charAt(0).toUpperCase();
		if (!["A", "B", "C", "D", "E"].includes(letter)) {
			await api.sendMessage(
				"⚔️ Choisis une action valide : **A** (Base), **B** (Spéciale), **C** (Recharge), **D** (Technique X), **E** (Protection) — ou **fin**.",
				threadID,
				event.messageID
			);
			return true;
		}

		if (room.lastPromptMessageID) {
			global.GoatBot.onReply.delete(room.lastPromptMessageID);
		}

		const pResult = executeAction(active, opponent, letter, activeSide);
		session.lastLog = pResult.log;

		await sendPreviewImage({
			api,
			threadID,
			replyToMessageID: event.messageID,
			p1: session.p1,
			p2: session.p2,
			turn: session.turn,
			bannerText: pResult.log,
			effect: pResult.effect
		});

		if (opponent.hp <= 0) {
			const endImg = await renderBattleCanvas({
				p1: session.p1,
				p2: session.p2,
				turn: session.turn,
				bannerText: `KO ! Victoire de ${active.fighter.name} (${active.label}) !`,
				effect: pResult.effect
			});

			const earnedCoins = session.mode === "bot" && activeSide === "p1" ? WIN_COINS : 0;
			const earnedExp = session.mode === "bot" && activeSide === "p1" ? WIN_EXP : 0;

			if (earnedCoins > 0) {
				if (typeof usersData.addMoney === "function") {
					await usersData.addMoney(session.ownerID, earnedCoins).catch(() => {});
				}
				if (typeof usersData.addExp === "function") {
					await usersData.addExp(session.ownerID, earnedExp).catch(() => {});
				}
			}

			await saveCombatStats(
				usersData,
				session.mode === "pvp" && active.userID ? active.userID : session.ownerID,
				true,
				earnedCoins
			);

			activeRooms.delete(threadID);

			await api.sendMessage(
				{
					body:
						`🏆 **VICTOIRE DE ${active.fighter.name.toUpperCase()} (${active.label}) !**\n` +
						`📜 ${pResult.log}\n` +
						(earnedCoins > 0
							? `💰 +${earnedCoins.toLocaleString("fr-FR")} coins | ⭐ +${earnedExp} exp\n`
							: "") +
						`🔄 Tape **!combat** ou **!combat bot** pour rejouer !`,
					attachment: fs.createReadStream(endImg)
				},
				threadID,
				() => {
					if (fs.existsSync(endImg)) fs.unlink(endImg, () => {});
				},
				event.messageID
			);
			return true;
		}

		if (session.mode === "bot") {
			const botChoice = chooseBotAction(session.p2);
			const bResult = executeAction(session.p2, session.p1, botChoice, opponentSide);
			session.lastLog = `${pResult.log} | ${bResult.log}`;

			await sendPreviewImage({
				api,
				threadID,
				replyToMessageID: event.messageID,
				p1: session.p1,
				p2: session.p2,
				turn: session.turn,
				bannerText: bResult.log,
				effect: bResult.effect
			});

			if (session.p1.hp <= 0) {
				const loseImg = await renderBattleCanvas({
					p1: session.p1,
					p2: session.p2,
					turn: session.turn,
					bannerText: `KO ! ${session.p2.fighter.name} (BOT) remporte le combat !`,
					effect: bResult.effect
				});

				await saveCombatStats(usersData, session.ownerID, false, 0);
				activeRooms.delete(threadID);

				await api.sendMessage(
					{
						body:
							`💀 **DÉFAITE ! ${session.p2.fighter.name} (BOT) a remporté le combat.**\n` +
							`📜 ${session.lastLog}\n` +
							`🔄 Tape **!combat bot** pour rejouer !`,
						attachment: fs.createReadStream(loseImg)
					},
					threadID,
					() => {
						if (fs.existsSync(loseImg)) fs.unlink(loseImg, () => {});
					},
					event.messageID
				);
				return true;
			}

			session.turn += 1;
			session.currentTurnPlayer = "p1";
		} else {
			session.currentTurnPlayer = session.currentTurnPlayer === "p1" ? "p2" : "p1";
			if (session.currentTurnPlayer === "p1") {
				session.turn += 1;
			}
		}

		await sendBattleTurn({
			api,
			threadID,
			replyToMessageID: event.messageID,
			room
		});
		return true;
	}

	return false;
}

module.exports = {
	config: {
		name: "combat",
		aliases: ["fight", "arene", "vs"],
		version: "1.4.0",
		author: "Pedro",
		countDown: 3,
		role: 0,
		category: "game",
		guide: {
			fr:
				"{pn} : Ouvre la salle PvP (start -> p1 -> p2 -> choix persos -> fin)\n" +
				"{pn} bot : Choisis ton perso et affronte le bot\n" +
				"{pn} menu [page] : Menu des 50 combattants + comment jouer\n" +
				"{pn} info <nom ou n°> : Fiche détaillée d'un combattant\n" +
				"{pn} top : Classement des meilleurs joueurs"
		}
	},

	onChat: async function ({ api, event, usersData }) {
		if (!activeRooms.has(String(event.threadID))) return;
		const body = String(event.body || "").trim();
		if (!body) return;
		await processRoomMessage({ api, event, usersData, rawText: body });
	},

	onReply: async function ({ api, event, usersData }) {
		const body = String(event.body || "").trim();
		if (!body) return;
		await processRoomMessage({ api, event, usersData, rawText: body });
	},

	onStart: async function ({ api, event, args, usersData }) {
		const firstArg = normalizeCmd(args[0] || "");
		const threadID = String(event.threadID);

		if (firstArg === "top" || firstArg === "lb" || firstArg === "leaderboard") {
			return handleCombatTop({ api, event, usersData });
		}

		if (firstArg === "info" || firstArg === "fiche" || firstArg === "stat" || firstArg === "stats") {
			return handleFighterInfo({
				api,
				event,
				query: args.slice(1).join(" ")
			});
		}

		if (firstArg === "menu" || firstArg === "liste" || firstArg === "list" || firstArg === "50") {
			if (firstArg === "50") {
				let bannerPath = null;
				try {
					bannerPath = await renderRosterBannerImage();
					await api.sendMessage(
						{
							body:
								`📜 **FICHE DES 50 COMBATTANTS (DONT 5 JOKERS)**\n` +
								`Tape \`combat menu\` pour parcourir les stats, techniques et règles du jeu, ou \`combat info Pedro\` pour voir un combattant en détail.`,
							attachment: fs.createReadStream(bannerPath)
						},
						event.threadID,
						() => {
							if (bannerPath && fs.existsSync(bannerPath)) fs.unlink(bannerPath, () => {});
						},
						event.messageID
					);
					return;
				} catch (err) {
					if (bannerPath && fs.existsSync(bannerPath)) fs.unlink(bannerPath, () => {});
					console.error("ROSTER BANNER ERROR:", err);
				}
			}
			return handleCombatMenu({ api, event, pageArg: args[1] });
		}

		if (firstArg === "fin" || firstArg === "stop") {
			if (activeRooms.has(threadID)) {
				activeRooms.delete(threadID);
			}
			return api.sendMessage(
				"🛑 **Partie arrêtée (FIN).** Tape `!combat` ou `!combat bot` pour relancer.",
				event.threadID,
				event.messageID
			);
		}

		if (activeRooms.has(threadID)) {
			return api.sendMessage(
				"⚠️ Une partie est déjà ouverte dans ce groupe ! Tape **fin** pour l'arrêter avant d'en lancer une nouvelle.",
				event.threadID,
				event.messageID
			);
		}

		if (firstArg === "bot" || firstArg === "robot") {
			const presetBot = args[1] ? findFighterByQuery(args.slice(1).join(" ")) : null;
			return openNarutoStyleRoom({
				api,
				event,
				usersData,
				initialMode: "bot",
				presetBotFighter: presetBot
			});
		}

		return openNarutoStyleRoom({
			api,
			event,
			usersData,
			initialMode: "pvp"
		});
	}
};
			
