import { PICKUP_TYPES } from "./constants.js";

let nextPickupId = 1;

export function resetPickupIds() {
  nextPickupId = 1;
}

export function createPickupDrop(typeId, x, y) {
  const def = PICKUP_TYPES[typeId];
  return {
    id: nextPickupId++,
    typeId,
    name: def.name,
    x,
    y: y - 10,
    w: 22,
    h: 18,
    vx: 0,
    vy: 0,
    grounded: false,
    ridingId: null,
    pickupDelay: 0.35,
  };
}

export function randomPickupType() {
  const ids = Object.keys(PICKUP_TYPES);
  return ids[Math.floor(Math.random() * ids.length)];
}

export function pickupDef(typeId) {
  return PICKUP_TYPES[typeId];
}
