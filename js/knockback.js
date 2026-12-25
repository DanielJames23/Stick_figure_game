import { WEAPON_TYPES } from "./constants.js";

export const KNOCK_MIN = 0;
export const KNOCK_MAX = 1600;
export const KNOCK_STEP = 10;

export const KNOCK_CONTROLS = [
  { id: "pistol", name: "手枪", weapon: "pistol", field: "knockback" },
  { id: "shotgun", name: "霰弹枪", weapon: "shotgun", field: "knockback" },
  { id: "bat", name: "球棒", weapon: "bat", field: "knockback" },
  { id: "smg", name: "冲锋枪", weapon: "smg", field: "knockback" },
  { id: "sniper", name: "狙击枪", weapon: "sniper", field: "knockback" },
  { id: "rocket", name: "火箭筒直击", weapon: "rocket", field: "knockback" },
  { id: "rocketBlast", name: "火箭筒爆炸", weapon: "rocket", field: "blastKnock" },
  { id: "grenade", name: "手雷直击", weapon: "grenade", field: "knockback" },
  { id: "grenadeBlast", name: "手雷爆炸", weapon: "grenade", field: "blastKnock" },
  { id: "spear", name: "长矛", weapon: "spear", field: "knockback" },
  { id: "sword", name: "剑", weapon: "sword", field: "knockback" },
];

const STORAGE_KEY = "stick-arena-knockback";

export function defaultKnockback() {
  const values = {};
  for (const control of KNOCK_CONTROLS) {
    values[control.id] = WEAPON_TYPES[control.weapon][control.field];
  }
  return values;
}

function clampKnock(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const stepped = Math.round(num / KNOCK_STEP) * KNOCK_STEP;
  return Math.max(KNOCK_MIN, Math.min(KNOCK_MAX, stepped));
}

let current = defaultKnockback();

export function loadKnockback() {
  const defaults = defaultKnockback();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) : {};
    current = {};
    for (const control of KNOCK_CONTROLS) {
      current[control.id] = clampKnock(saved[control.id], defaults[control.id]);
    }
  } catch {
    current = defaults;
  }
  return { ...current };
}

export function saveKnockback(values) {
  const defaults = defaultKnockback();
  current = {};
  for (const control of KNOCK_CONTROLS) {
    current[control.id] = clampKnock(values?.[control.id], defaults[control.id]);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* ignore quota / private mode */
  }
  return { ...current };
}

export function resetKnockback() {
  current = defaultKnockback();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore quota / private mode */
  }
  return { ...current };
}

export function knockbackValues() {
  return { ...current };
}

export function knockbackOf(typeId) {
  return current[typeId] ?? WEAPON_TYPES[typeId]?.knockback ?? 0;
}

export function blastKnockOf(typeId) {
  return current[`${typeId}Blast`] ?? WEAPON_TYPES[typeId]?.blastKnock ?? 0;
}

loadKnockback();
