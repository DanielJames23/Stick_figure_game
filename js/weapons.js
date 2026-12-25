import { WEAPON_TYPES } from "./constants.js";

let nextWeaponId = 1;
let nextShotId = 1;

export function resetWeaponIds() {
  nextWeaponId = 1;
  nextShotId = 1;
}

export function createWeaponDrop(typeId, x, y) {
  const def = WEAPON_TYPES[typeId];
  return {
    id: nextWeaponId++,
    typeId,
    name: def.name,
    x,
    y: y - 10,
    w: 28,
    h: 14,
    vx: 0,
    vy: 0,
    ammo: def.ammo,
    grounded: false,
    ridingId: null,
    pickupDelay: 0.35,
  };
}

export function randomWeaponType() {
  const ids = Object.keys(WEAPON_TYPES);
  return ids[Math.floor(Math.random() * ids.length)];
}

export function createProjectile(ownerId, x, y, vx, vy, damage, knockback, color, extra = {}) {
  return {
    id: nextShotId++,
    ownerId,
    x,
    y,
    vx,
    vy,
    r: extra.r || 3.2,
    damage,
    knockback,
    color,
    weaponId: extra.weaponId || null,
    life: extra.life || 1.15,
    kind: extra.kind || "bullet",
    gravity: extra.gravity || 0,
    blastRadius: extra.blastRadius || 0,
    blastDamage: extra.blastDamage || 0,
    blastKnock: extra.blastKnock || 0,
    armed: extra.armed ?? 0,
    volley: extra.volley || 0,
  };
}

export function weaponDef(typeId) {
  return WEAPON_TYPES[typeId];
}
