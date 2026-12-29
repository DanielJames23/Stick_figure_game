import { VIEW_W } from "./constants.js";

function plat(id, x, y, w, h, oneWay, move) {
  return { id, x, y, w, h, oneWay, move: move || null, prevX: x, prevY: y };
}

function spike(x, y, w) {
  return { x, y, w, h: 16 };
}

const ARENAS = {
  rift: {
    id: "rift",
    name: "熔岩裂谷",
    blurb: "中间断开的裂谷，掉下去就会被岩浆吞没。",
    palette: { skyTop: "#173040", skyBot: "#1a1412", hill: "#1b2c28" },
    platforms: [
      plat("r1", 36, 548, 430, 22, false),
      plat("r2", 814, 548, 430, 22, false),
      plat("r3", 500, 548, 280, 18, true),
      plat("r4", 118, 440, 230, 16, true),
      plat("r5", 932, 440, 230, 16, true),
      plat("r6", 470, 338, 340, 16, true),
      plat("r7", 220, 246, 250, 14, true),
      plat("r8", 810, 246, 250, 14, true),
      plat("r9", 555, 168, 170, 14, true),
    ],
    spikes: [],
    spawns: [
      { x: 160, y: 548 },
      { x: 1120, y: 548 },
      { x: 220, y: 440 },
      { x: 1040, y: 440 },
    ],
    weaponSpots: [
      { x: 220, y: 548 },
      { x: 1060, y: 548 },
      { x: 640, y: 548 },
      { x: 230, y: 440 },
      { x: 1040, y: 440 },
      { x: 640, y: 338 },
      { x: 320, y: 246 },
      { x: 950, y: 246 },
    ],
  },
  bridge: {
    id: "bridge",
    name: "浮桥栈道",
    blurb: "两座移动浮桥在岩浆上来回穿行。",
    palette: { skyTop: "#163044", skyBot: "#141820", hill: "#1a3034" },
    platforms: [
      plat("b1", 40, 560, 280, 22, false),
      plat("b2", 960, 560, 280, 22, false),
      plat("b3", 360, 470, 170, 16, true, { axis: "x", min: 300, max: 560, speed: 70, dir: 1 }),
      plat("b4", 750, 400, 170, 16, true, { axis: "x", min: 560, max: 820, speed: 80, dir: -1 }),
      plat("b5", 70, 452, 360, 16, true),
      plat("b6", 850, 452, 360, 16, true),
      plat("b7", 470, 358, 340, 16, true),
      plat("b8", 560, 250, 160, 14, true),
    ],
    spikes: [spike(48, 544, 42), spike(1190, 544, 42)],
    spawns: [
      { x: 176, y: 560 },
      { x: 1104, y: 560 },
      { x: 220, y: 452 },
      { x: 1040, y: 452 },
    ],
    weaponSpots: [
      { x: 140, y: 560 },
      { x: 1140, y: 560 },
      { x: 230, y: 452 },
      { x: 1030, y: 452 },
      { x: 640, y: 358 },
      { x: 640, y: 250 },
    ],
  },
  spikes: {
    id: "spikes",
    name: "尖刺回廊",
    blurb: "下层平台铺着尖刺，尽量走上层通道。",
    palette: { skyTop: "#241c30", skyBot: "#18141c", hill: "#2a2230" },
    platforms: [
      plat("s1", 48, 560, 250, 20, false),
      plat("s2", 982, 560, 250, 20, false),
      plat("s3", 360, 560, 200, 18, true),
      plat("s4", 720, 560, 200, 18, true),
      plat("s5", 160, 452, 250, 16, true),
      plat("s6", 870, 452, 250, 16, true),
      plat("s7", 470, 350, 340, 16, true),
      plat("s8", 280, 252, 210, 14, true),
      plat("s9", 790, 252, 210, 14, true),
      plat("s10", 540, 168, 200, 14, true),
    ],
    spikes: [spike(400, 544, 120), spike(760, 544, 120), spike(560, 334, 70)],
    spawns: [
      { x: 168, y: 560 },
      { x: 1112, y: 560 },
      { x: 250, y: 452 },
      { x: 1020, y: 452 },
    ],
    weaponSpots: [
      { x: 140, y: 560 },
      { x: 1140, y: 560 },
      { x: 260, y: 452 },
      { x: 1010, y: 452 },
      { x: 640, y: 350 },
      { x: 370, y: 252 },
      { x: 900, y: 252 },
    ],
  },
  lift: {
    id: "lift",
    name: "升降井",
    blurb: "左右升降台上下往复，踩空就会坠入井底。",
    palette: { skyTop: "#1c2830", skyBot: "#1a1612", hill: "#243038" },
    platforms: [
      plat("l1", 70, 560, 220, 20, false),
      plat("l2", 990, 560, 220, 20, false),
      plat("l3", 540, 500, 200, 16, true),
      plat("l4", 300, 500, 170, 16, true, { axis: "y", min: 250, max: 500, speed: 62, dir: -1 }),
      plat("l5", 810, 280, 170, 16, true, { axis: "y", min: 250, max: 500, speed: 68, dir: 1 }),
      plat("l6", 140, 452, 190, 14, true),
      plat("l7", 950, 452, 190, 14, true),
      plat("l8", 545, 392, 190, 14, true),
      plat("l9", 575, 284, 130, 14, true),
    ],
    spikes: [spike(78, 544, 40), spike(1162, 544, 40)],
    spawns: [
      { x: 168, y: 560 },
      { x: 1110, y: 560 },
      { x: 220, y: 452 },
      { x: 1040, y: 452 },
    ],
    weaponSpots: [
      { x: 200, y: 560 },
      { x: 1080, y: 560 },
      { x: 640, y: 500 },
      { x: 220, y: 452 },
      { x: 1040, y: 452 },
      { x: 640, y: 392 },
      { x: 640, y: 284 },
    ],
  },
  cliff: {
    id: "cliff",
    name: "断崖风台",
    blurb: "高低断崖之间有一座横移风台，低处还有尖刺。",
    palette: { skyTop: "#1a3040", skyBot: "#161c18", hill: "#1e3430" },
    platforms: [
      plat("c1", 40, 430, 260, 22, false),
      plat("c2", 980, 560, 260, 22, false),
      plat("c3", 360, 500, 180, 16, true, { axis: "x", min: 330, max: 760, speed: 90, dir: 1 }),
      plat("c4", 140, 322, 260, 16, true),
      plat("c5", 880, 452, 240, 16, true),
      plat("c6", 450, 344, 340, 16, true),
      plat("c7", 540, 236, 200, 14, true),
      plat("c8", 700, 560, 180, 18, true),
    ],
    spikes: [spike(1192, 544, 40), spike(740, 544, 70)],
    spawns: [
      { x: 168, y: 430 },
      { x: 1108, y: 560 },
      { x: 240, y: 322 },
      { x: 1000, y: 452 },
    ],
    weaponSpots: [
      { x: 160, y: 430 },
      { x: 1120, y: 560 },
      { x: 240, y: 322 },
      { x: 1000, y: 452 },
      { x: 640, y: 344 },
      { x: 640, y: 236 },
    ],
  },
};

export const ARENA_IDS = Object.keys(ARENAS);

export function listArenas() {
  return ARENA_IDS.map((id) => ({ id, name: ARENAS[id].name, blurb: ARENAS[id].blurb }));
}

function platformUnder(platforms, x, y) {
  return platforms.find((p) => x >= p.x + 16 && x <= p.x + p.w - 16 && Math.abs(p.y - y) < 2) || null;
}

function recenterPoint(platforms, point) {
  const current = platformUnder(platforms, point.x, point.y);
  if (current) return { x: point.x, y: current.y };
  let best = null;
  let bestDist = Infinity;
  for (const p of platforms) {
    const dist = Math.abs(p.y - point.y) * 3 + Math.abs(p.x + p.w / 2 - point.x);
    if (dist < bestDist) {
      best = p;
      bestDist = dist;
    }
  }
  if (!best) return point;
  return { x: best.x + best.w / 2, y: best.y };
}

function clampPlatform(p) {
  p.x = Math.max(16, p.x);
  if (p.x + p.w > VIEW_W - 16) p.w = Math.max(96, VIEW_W - 16 - p.x);
  if (p.move && p.move.axis === "x") {
    p.x = Math.max(p.move.min, Math.min(p.move.max, p.x));
  }
  p.prevX = p.x;
  p.prevY = p.y;
}

function spawnHitsSpike(spawn, spikes) {
  const body = { x: spawn.x - 16, y: spawn.y - 58, w: 32, h: 58 };
  return spikes.some((s) => body.x < s.x + s.w && body.x + body.w > s.x && body.y < s.y + s.h && body.y + body.h > s.y);
}

function safeSpawn(platforms, spikes, spawn) {
  const placed = recenterPoint(platforms, spawn);
  if (!spawnHitsSpike(placed, spikes)) return placed;
  const host = platformUnder(platforms, placed.x, placed.y) || platforms.find((p) => Math.abs(p.y - placed.y) < 2);
  if (!host) return placed;
  for (let x = host.x + 24; x <= host.x + host.w - 24; x += 8) {
    const candidate = { x, y: host.y };
    if (!spawnHitsSpike(candidate, spikes)) return candidate;
  }
  return { x: host.x + host.w / 2, y: host.y };
}

function clampSpikes(arena) {
  for (const spike of arena.spikes) {
    const host = arena.platforms.find(
      (p) => spike.x < p.x + p.w && spike.x + spike.w > p.x && Math.abs(spike.y + spike.h - p.y) < 8,
    );
    if (!host) continue;
    const maxW = Math.max(28, host.w - 84);
    spike.w = Math.min(spike.w, maxW);
    const center = host.x + host.w / 2;
    const safeL = center - 30;
    const safeR = center + 30;
    if (spike.x < safeR && spike.x + spike.w > safeL) {
      spike.x = host.x + 8;
      if (spike.x + spike.w > safeL) spike.w = Math.max(24, safeL - spike.x);
    }
    spike.x = Math.max(host.x + 6, Math.min(spike.x, host.x + host.w - spike.w - 6));
  }
}

function applyMapTier(arena, tier) {
  const level = Math.max(0, Math.min(3, tier));
  arena.tier = level;
  arena.tierName = level <= 0 ? "轻松" : level === 1 ? "普通" : level === 2 ? "险恶" : "极险";

  if (level === 1) {
    if (arena.id === "rift") {
      const host = arena.platforms.find((p) => p.id === "r3");
      arena.spikes = [{ x: host.x + 12, y: host.y - 16, w: 48, h: 16 }];
    }
    arena.weaponSpots = arena.weaponSpots.map((spot) => nudgeOffSpikes(arena.platforms, arena.spikes, spot));
    return arena;
  }

  const easy = level === 0;
  const extreme = level === 3;
  for (const p of arena.platforms) {
    if (p.move) {
      p.move.speed *= easy ? 0.58 : extreme ? 1.9 : 1.48;
      if (easy) {
        p.w += 40;
        p.x -= 20;
      } else {
        const nextW = extreme ? Math.max(104, p.w - 64) : Math.max(118, p.w - 40);
        p.x += (p.w - nextW) / 2;
        p.w = nextW;
      }
    } else if (easy) {
      p.w += 36;
      p.x -= 18;
    } else {
      const shrink = extreme ? Math.min(64, Math.floor(p.w * 0.24)) : Math.min(42, Math.floor(p.w * 0.16));
      p.x += shrink / 2;
      p.w -= shrink;
    }
    clampPlatform(p);
  }

  if (easy) {
    if (arena.id === "spikes") {
      arena.spikes = arena.spikes.map((s) => ({ ...s, w: Math.max(48, s.w - 28), x: s.x + 14 }));
    } else {
      arena.spikes = [];
    }
  } else {
    arena.spikes = arena.spikes.map((s) =>
      extreme ? { ...s, w: s.w + 28, x: s.x - 14 } : { ...s, w: s.w + 16, x: s.x - 8 },
    );
    const addEdgeSpike = (platformId, width) => {
      const host = arena.platforms.find((p) => p.id === platformId);
      if (!host) return;
      const w = Math.min(extreme ? Math.round(width * 1.3) : width, Math.max(36, host.w - 78));
      arena.spikes.push({ x: host.x + 10, y: host.y - 16, w, h: 16 });
    };
    if (arena.id === "rift") {
      addEdgeSpike("r3", 72);
      addEdgeSpike("r7", 48);
    } else if (arena.id === "bridge") {
      addEdgeSpike("b5", 48);
      addEdgeSpike("b6", 48);
      addEdgeSpike("b7", 56);
    } else if (arena.id === "spikes") {
      addEdgeSpike("s8", 56);
      addEdgeSpike("s9", 56);
    } else if (arena.id === "lift") {
      addEdgeSpike("l8", 52);
      addEdgeSpike("l9", 40);
    } else if (arena.id === "cliff") {
      addEdgeSpike("c6", 64);
      addEdgeSpike("c7", 48);
    }
    clampSpikes(arena);
  }

  arena.spawns = arena.spawns.map((spawn) => safeSpawn(arena.platforms, arena.spikes, spawn));
  arena.weaponSpots = arena.weaponSpots.map((spot) =>
    nudgeOffSpikes(arena.platforms, arena.spikes, recenterPoint(arena.platforms, spot)),
  );
  return arena;
}

function nudgeOffSpikes(platforms, spikes, point) {
  const probe = { x: point.x - 10, y: point.y - 18, w: 20, h: 18 };
  const hit = spikes.some((s) => probe.x < s.x + s.w && probe.x + probe.w > s.x && probe.y < s.y + s.h && probe.y + probe.h > s.y);
  if (!hit) return point;
  const host = platforms.find((p) => point.x >= p.x && point.x <= p.x + p.w && Math.abs(p.y - point.y) < 2);
  if (!host) return point;
  for (let x = host.x + 22; x <= host.x + host.w - 22; x += 10) {
    const candidate = { x, y: host.y };
    const box = { x: x - 10, y: host.y - 18, w: 20, h: 18 };
    const blocked = spikes.some((s) => box.x < s.x + s.w && box.x + box.w > s.x && box.y < s.y + s.h && box.y + box.h > s.y);
    if (!blocked) return candidate;
  }
  return point;
}

export function createArena(id, tier = 1) {
  const src = ARENAS[id] || ARENAS.rift;
  const arena = {
    id: src.id,
    name: src.name,
    blurb: src.blurb,
    palette: { ...src.palette },
    platforms: src.platforms.map((p) => ({
      ...p,
      move: p.move ? { ...p.move } : null,
      prevX: p.x,
      prevY: p.y,
    })),
    spikes: src.spikes.map((s) => ({ ...s })),
    spawns: src.spawns.map((s) => ({ ...s })),
    weaponSpots: src.weaponSpots.map((s) => ({ ...s })),
    width: VIEW_W,
    tier: 1,
    tierName: "普通",
  };
  return applyMapTier(arena, tier);
}

export function pickArenaId(previousId) {
  const pool = ARENA_IDS.filter((id) => id !== previousId);
  const list = pool.length ? pool : ARENA_IDS;
  return list[Math.floor(Math.random() * list.length)];
}

export function updateArenaMotion(arena, dt) {
  for (const p of arena.platforms) {
    p.prevX = p.x;
    p.prevY = p.y;
    if (!p.move) continue;
    const m = p.move;
    if (m.axis === "x") {
      p.x += m.dir * m.speed * dt;
      if (p.x < m.min) {
        p.x = m.min;
        m.dir = 1;
      } else if (p.x > m.max) {
        p.x = m.max;
        m.dir = -1;
      }
    } else {
      p.y += m.dir * m.speed * dt;
      if (p.y < m.min) {
        p.y = m.min;
        m.dir = 1;
      } else if (p.y > m.max) {
        p.y = m.max;
        m.dir = -1;
      }
    }
  }
}

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function groundBelow(platforms, x, fromY, maxDrop = 220) {
  let best = null;
  for (const p of platforms) {
    if (x < p.x + 4 || x > p.x + p.w - 4) continue;
    if (p.y >= fromY - 2 && p.y <= fromY + maxDrop) {
      if (!best || p.y < best.y) best = p;
    }
  }
  return best;
}

export function spikeAhead(spikes, x, y, dir) {
  const probe = { x: x + dir * 26 - 8, y: y - 18, w: 16, h: 22 };
  return spikes.some((s) => rectsOverlap(probe, s));
}
