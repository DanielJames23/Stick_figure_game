export const VIEW_W = 1280;
export const VIEW_H = 720;

export const GRAVITY = 1750;
export const MAX_FALL = 980;
export const MOVE_SPEED = 300;
export const AIR_CONTROL = 0.72;
export const GROUND_ACCEL = 2800;
export const AIR_ACCEL = 1600;
export const GROUND_FRICTION = 2200;
export const JUMP_VELOCITY = -720;
export const COYOTE_TIME = 0.09;
export const JUMP_BUFFER = 0.1;

export const FIGHTER_W = 28;
export const FIGHTER_H = 58;
export const MAX_HP = 100;
export const MAX_ARMOR = 40;
export const ARMOR_REGEN_DELAY = 2.4;
export const ARMOR_REGEN_RATE = 8;
export const FULL_ARMOR_KNOCK_SCALE = 0.65;

export const LAVA_Y = 668;
export const KILL_LEFT = -50;
export const KILL_RIGHT = VIEW_W + 50;
export const KILL_BOTTOM = VIEW_H + 40;

export const WEAPON_SPAWN_INTERVAL = 4.2;
export const MAX_WEAPONS_ON_MAP = 4;
export const PICKUP_SPAWN_INTERVAL = 8.2;
export const MAX_PICKUPS_ON_MAP = 1;
export const HASTE_TIME = 5.2;
export const HASTE_MULT = 1.48;
export const JETPACK_TIME = 6.4;
export const JETPACK_BOOSTS = 3;
export const FINISH_SLOW_TIME = 1.05;
export const FINISH_SLOW_SCALE = 0.32;
export const MATCH_WINS = 5;

export const COLORS = {
  p1: "#4fd2ff",
  p2: "#ffb14a",
  ai: ["#ff6d7a", "#9be36a", "#c79bff"],
};

export const WEAPON_TYPES = {
  pistol: {
    id: "pistol",
    name: "手枪",
    kind: "gun",
    ammo: 16,
    cooldown: 0.14,
    damage: 11,
    knockback: 160,
    pellets: 1,
    spread: 0.02,
    speed: 820,
    color: "#d7e6ee",
  },
  shotgun: {
    id: "shotgun",
    name: "霰弹枪",
    kind: "gun",
    ammo: 8,
    cooldown: 0.38,
    damage: 7,
    knockback: 200,
    pellets: 5,
    spread: 0.22,
    speed: 700,
    color: "#f0c27a",
  },
  bat: {
    id: "bat",
    name: "球棒",
    kind: "melee",
    ammo: Infinity,
    cooldown: 0.42,
    damage: 20,
    knockback: 860,
    range: 52,
    color: "#e8d3a2",
  },
  smg: {
    id: "smg",
    name: "冲锋枪",
    kind: "gun",
    ammo: 30,
    cooldown: 0.08,
    damage: 6,
    knockback: 70,
    pellets: 1,
    spread: 0.07,
    speed: 760,
    color: "#9be7c4",
  },
  sniper: {
    id: "sniper",
    name: "狙击枪",
    kind: "gun",
    ammo: 4,
    cooldown: 0.95,
    damage: 42,
    knockback: 1180,
    pellets: 1,
    spread: 0.004,
    speed: 1180,
    life: 1.45,
    color: "#d7c4ff",
  },
  rocket: {
    id: "rocket",
    name: "火箭筒",
    kind: "rocket",
    ammo: 3,
    cooldown: 1.05,
    damage: 18,
    knockback: 400,
    pellets: 1,
    spread: 0,
    speed: 360,
    life: 1.7,
    blastRadius: 96,
    blastDamage: 28,
    blastKnock: 1020,
    color: "#ff8a4a",
  },
  grenade: {
    id: "grenade",
    name: "手雷",
    kind: "throw",
    ammo: 3,
    cooldown: 0.72,
    damage: 16,
    knockback: 280,
    blastRadius: 108,
    blastDamage: 26,
    blastKnock: 1100,
    fuse: 1.15,
    color: "#8fbf6a",
  },
  spear: {
    id: "spear",
    name: "长矛",
    kind: "melee",
    ammo: Infinity,
    cooldown: 0.5,
    damage: 16,
    knockback: 340,
    range: 80,
    color: "#c9d6c0",
  },
  sword: {
    id: "sword",
    name: "剑",
    kind: "melee",
    ammo: Infinity,
    cooldown: 0.26,
    damage: 17,
    knockback: 520,
    range: 48,
    color: "#d5e4f2",
  },
};

export function isHoldFireWeapon(typeId) {
  const def = WEAPON_TYPES[typeId];
  return Boolean(def && (def.kind === "gun" || def.kind === "rocket"));
}

export const PICKUP_TYPES = {
  haste: { id: "haste", name: "加速", color: "#ffe27a" },
  shield: { id: "shield", name: "护盾", color: "#7ad7ff" },
  jetpack: { id: "jetpack", name: "喷气背包", color: "#ff9a62" },
  armor: { id: "armor", name: "护甲", color: "#d5e4f2" },
};

export const LOOKS = {
  band: { id: "band", name: "头带" },
  cap: { id: "cap", name: "鸭舌帽" },
  tall: { id: "tall", name: "高帽" },
  brim: { id: "brim", name: "宽檐帽" },
  scarf: { id: "scarf", name: "围巾" },
  visor: { id: "visor", name: "护目镜" },
  helm: { id: "helm", name: "圆盔" },
  crest: { id: "crest", name: "羽饰" },
};

export const P1_LOOKS = ["band", "cap", "tall"];
export const P2_LOOKS = ["brim", "scarf", "visor"];
export const AI_LOOKS = ["helm", "crest", "scarf"];

const LOOK_KEY = { p1: "stick-arena-look-p1", p2: "stick-arena-look-p2" };

export function loadLook(slot) {
  const allowed = slot === "p2" ? P2_LOOKS : P1_LOOKS;
  const fallback = allowed[0];
  try {
    const saved = localStorage.getItem(LOOK_KEY[slot]);
    return allowed.includes(saved) ? saved : fallback;
  } catch {
    return fallback;
  }
}

export function saveLook(slot, id) {
  const allowed = slot === "p2" ? P2_LOOKS : P1_LOOKS;
  const chosen = allowed.includes(id) ? id : allowed[0];
  try {
    localStorage.setItem(LOOK_KEY[slot], chosen);
  } catch {
    /* ignore quota / private mode */
  }
  return chosen;
}
