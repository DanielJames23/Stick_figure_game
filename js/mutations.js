// 地图突变：回合开始（进入 fight 阶段）18 秒后触发一次。
// 规则来自 Daniel 确认的方案：
// - 16 秒开始在画面上方显示突变名称，18 秒触发；18 秒时若只剩一人则不触发。
// - 熔岩裂谷：岩浆上涨 / 平台塌落；其余地图：突然刮风 / 平台塌落。
// - 闯关第 1、2 关（stage index 0、1）不触发；自由模式与本地双人都生效。

import { LAVA_Y, VIEW_H, VIEW_W } from "./constants.js";

export const MUTATION_WARN_AT = 16;
export const MUTATION_TRIGGER_AT = 18;
export const LAVA_RISE_TIME = 3;
export const LAVA_RISE_HEIGHT = 108; // 668 -> 560，约一层平台高度；最低平台顶面 548，仍高出岩浆 12
export const COLLAPSE_BLINK_TIME = 2;
export const COLLAPSE_FALL_TIME = 0.9;
export const WIND_TIME = 6;
// 地面摩擦 2200、地面加速度 2800，站立不动时摩擦足以抵消风力；空中阻力 280，空中会被明显推动。
export const WIND_FIGHTER_ACCEL = 1000;
export const WIND_BULLET_ACCEL = 420;

export const MUTATION_NAMES = {
  lava: "岩浆上涨",
  collapse: "平台塌落",
  wind: "突然刮风",
};

const POOLS = {
  rift: ["lava", "collapse"],
  bridge: ["wind", "collapse"],
  spikes: ["wind", "collapse"],
  lift: ["wind", "collapse"],
  cliff: ["wind", "collapse"],
};

export function createMutationState() {
  return {
    enabled: false,
    clock: 0,
    planned: null,
    planChecked: false,
    started: false,
    skipped: null,
    type: null,
    t: 0,
    lavaY: LAVA_Y,
    spawnPlatformIds: [],
    collapseId: null,
    collapsePhase: null, // "blink" | "falling" | "gone"
    collapseTimer: 0,
    falling: null,
    windDir: 0,
    windLeft: 0,
    bannerLeft: 0,
  };
}

export function mutationsEnabledFor(mode, campaignStage) {
  if (mode === "campaign") return campaignStage >= 2;
  return true;
}

function platformUnderFeet(platforms, fighter) {
  const feet = fighter.y + fighter.h;
  const cx = fighter.x + fighter.w / 2;
  return (
    platforms.find((p) => cx >= p.x - 2 && cx <= p.x + p.w + 2 && Math.abs(p.y - feet) < 3) || null
  );
}

function hasSpikes(platform, spikes) {
  return spikes.some(
    (s) => s.x < platform.x + platform.w && s.x + s.w > platform.x && Math.abs(s.y + s.h - platform.y) < 8,
  );
}

export function collapseCandidates(game) {
  const arena = game.arena;
  const m = game.mutation;
  const spawnIds = new Set(m.spawnPlatformIds);
  const layers = new Map();
  for (const p of arena.platforms) {
    const key = Math.round(p.y);
    layers.set(key, (layers.get(key) || 0) + 1);
  }
  return arena.platforms.filter((p) => {
    if (p.move) return false; // 移动浮桥、升降台、风台
    if (hasSpikes(p, arena.spikes || [])) return false; // 带尖刺的平台
    if (spawnIds.has(p.id)) return false; // 开局出生时所站的平台
    if ((layers.get(Math.round(p.y)) || 0) < 2) return false; // 不把某一层全部塌掉
    return true;
  });
}

// 每回合开始时调用：记录出生平台并重置状态。
export function resetMutations(game) {
  const m = createMutationState();
  m.enabled = mutationsEnabledFor(game.mode, game.campaignStage);
  m.spawnPlatformIds = game.fighters
    .map((f) => platformUnderFeet(game.arena.platforms, f))
    .filter(Boolean)
    .map((p) => p.id);
  game.mutation = m;
}

function aliveCount(game) {
  return game.fighters.filter((f) => f.alive).length;
}

function planMutation(game) {
  const m = game.mutation;
  m.planChecked = true;
  if (aliveCount(game) <= 1) {
    m.skipped = "already-one-left";
    return;
  }
  const pool = (POOLS[game.arena.id] || ["wind", "collapse"]).filter(
    (type) => type !== "collapse" || collapseCandidates(game).length > 0,
  );
  m.planned = pool[Math.floor(Math.random() * pool.length)];
  if (m.planned === "collapse") {
    // 预警时就选定要塌的平台，避免预警到触发之间升降台移动导致没有可选平台。
    const candidates = collapseCandidates(game);
    m.collapseId = candidates[Math.floor(Math.random() * candidates.length)].id;
  }
}

function startMutation(game) {
  const m = game.mutation;
  m.started = true;
  if (!m.planned) return;
  if (aliveCount(game) <= 1) {
    m.skipped = "one-left-at-trigger";
    return;
  }
  m.type = m.planned;
  m.t = 0;
  m.bannerLeft = 1.6;
  if (m.type === "wind") {
    m.windDir = Math.random() < 0.5 ? -1 : 1;
    m.windLeft = WIND_TIME;
  } else if (m.type === "collapse") {
    if (!m.collapseId || !game.arena.platforms.some((p) => p.id === m.collapseId)) {
      m.type = null;
      m.skipped = "no-collapse-candidate";
      return;
    }
    m.collapsePhase = "blink";
    m.collapseTimer = 0;
  }
}

function updateCollapse(game, dt) {
  const m = game.mutation;
  if (!m.collapsePhase) return;
  m.collapseTimer += dt;
  if (m.collapsePhase === "blink" && m.collapseTimer >= COLLAPSE_BLINK_TIME) {
    const idx = game.arena.platforms.findIndex((p) => p.id === m.collapseId);
    if (idx >= 0) {
      const [p] = game.arena.platforms.splice(idx, 1);
      m.falling = { ...p, fallY: 0, vy: 60 };
    }
    m.collapsePhase = "falling";
    m.collapseTimer = 0;
  } else if (m.collapsePhase === "falling") {
    if (m.falling) {
      m.falling.vy += 1500 * dt;
      m.falling.fallY += m.falling.vy * dt;
    }
    if (m.collapseTimer >= COLLAPSE_FALL_TIME) {
      m.falling = null;
      m.collapsePhase = "gone";
    }
  }
}

// 每个 fight 步调用一次（在角色行动之前）。
export function updateMutations(game, dt) {
  const m = game.mutation;
  if (!m || !m.enabled) return;
  m.clock += dt;
  if (!m.planChecked && m.clock >= MUTATION_WARN_AT) planMutation(game);
  if (!m.started && m.clock >= MUTATION_TRIGGER_AT) startMutation(game);
  if (!m.type) return;
  m.t += dt;
  m.bannerLeft = Math.max(0, m.bannerLeft - dt);
  if (m.type === "lava") {
    const k = Math.min(1, m.t / LAVA_RISE_TIME);
    m.lavaY = LAVA_Y - LAVA_RISE_HEIGHT * k;
  } else if (m.type === "collapse") {
    updateCollapse(game, dt);
  } else if (m.type === "wind") {
    m.windLeft = Math.max(0, m.windLeft - dt);
  }
}

export function lavaLevel(game) {
  return game.mutation ? game.mutation.lavaY : LAVA_Y;
}

export function windActive(game) {
  const m = game.mutation;
  return Boolean(m && m.type === "wind" && m.windLeft > 0 && game.phase === "fight");
}

// 在角色意图处理之前调用。站在地上不动的角色，地面摩擦（2200）大于风力，
// 每帧都会把风速抵消掉，所以不会被吹动；空中阻力只有 280，会被明显推动。
// 在地上走动的角色会被风加速或减速（见 applyWindToGroundWalk）。
export function applyWindToFighters(game, dt) {
  if (!windActive(game)) return;
  const push = game.mutation.windDir * WIND_FIGHTER_ACCEL * dt;
  for (const f of game.fighters) {
    if (!f.alive || f.grabbedById) continue;
    f.vx += push;
  }
}

export const WIND_WALK_PUSH = 70; // px/s，仅作用于在地上走动的角色

// 在物理积分之后调用。
export function applyWindToGroundWalk(game, dt) {
  if (!windActive(game)) return;
  const dir = game.mutation.windDir;
  for (const f of game.fighters) {
    if (!f.alive || f.grabbedById || !f.onGround) continue;
    if (Math.abs(f.vx) < 40) continue; // 站稳不动：不受影响
    f.x += dir * WIND_WALK_PUSH * dt;
  }
}

// 在子弹更新之前调用。
export function applyWindToProjectiles(game, dt) {
  if (!windActive(game)) return;
  const push = game.mutation.windDir * WIND_BULLET_ACCEL * dt;
  for (const shot of game.projectiles) shot.vx += push;
}

function drawRaisedLava(ctx, time, lavaY) {
  if (lavaY >= LAVA_Y - 0.5) return;
  const lava = ctx.createLinearGradient(0, lavaY - 10, 0, VIEW_H);
  lava.addColorStop(0, "#ff8a3a");
  lava.addColorStop(0.35, "#e23b22");
  lava.addColorStop(1, "#6d140c");
  ctx.fillStyle = lava;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  ctx.lineTo(0, lavaY);
  for (let x = 0; x <= VIEW_W; x += 16) {
    const y = lavaY + Math.sin(time * 3 + x * 0.04) * 4 + Math.sin(time * 1.7 + x * 0.02) * 2;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();
}

function drawPlatformGhost(ctx, p, alpha, tint) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const moving = Boolean(p.move);
  ctx.fillStyle = moving ? "#35586a" : p.oneWay ? "#3d5a4c" : "#4a3b2c";
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = moving ? "#8fd0ea" : p.oneWay ? "#7dba8e" : "#c4a574";
  ctx.fillRect(p.x, p.y, p.w, 4);
  if (tint) {
    ctx.fillStyle = tint;
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }
  ctx.restore();
}

function drawWind(ctx, time, dir) {
  ctx.save();
  ctx.strokeStyle = "rgba(230, 244, 255, 0.38)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const speed = 520 + (i % 4) * 90;
    const span = VIEW_W + 240;
    let x = (i * 173 + time * speed) % span;
    if (dir < 0) x = span - x;
    x -= 120;
    const y = 110 + ((i * 97) % 470);
    const len = 46 + (i % 3) * 22;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - dir * len, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBanner(ctx, text) {
  ctx.save();
  ctx.font = "bold 30px 'WenQuanYi Micro Hei', sans-serif";
  ctx.textAlign = "center";
  const w = ctx.measureText(text).width + 48;
  const x = VIEW_W / 2;
  const y = 92;
  ctx.fillStyle = "rgba(8,14,20,0.62)";
  ctx.fillRect(x - w / 2, y - 30, w, 44);
  ctx.strokeStyle = "rgba(255, 214, 120, 0.9)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x - w / 2, y - 30, w, 44);
  ctx.fillStyle = "#ffe2a0";
  ctx.fillText(text, x, y + 2);
  ctx.restore();
}

// 在 renderGame 之后调用，只叠加突变相关的显示，不改原有美术。
export function drawMutations(ctx, game) {
  const m = game.mutation;
  if (!m || !m.enabled) return;
  if (game.phase === "menu") return;

  if (m.type === "lava") drawRaisedLava(ctx, game.time, m.lavaY);

  if (m.type === "collapse") {
    if (m.collapsePhase === "blink") {
      const p = game.arena.platforms.find((q) => q.id === m.collapseId);
      if (p) {
        const on = Math.floor(m.collapseTimer * 8) % 2 === 0;
        drawPlatformGhost(ctx, p, 1, on ? "rgba(255, 90, 60, 0.75)" : "rgba(255, 230, 160, 0.35)");
      }
    } else if (m.collapsePhase === "falling" && m.falling) {
      const f = m.falling;
      const alpha = Math.max(0, 1 - m.collapseTimer / COLLAPSE_FALL_TIME);
      drawPlatformGhost(ctx, { ...f, y: f.y + f.fallY }, alpha, null);
    }
  }

  if (m.type === "wind" && m.windLeft > 0 && game.phase === "fight") drawWind(ctx, game.time, m.windDir);

  let text = null;
  const roundOver = game.phase !== "fight" || aliveCount(game) <= 1;
  if (!m.started && m.planned && m.clock >= MUTATION_WARN_AT && !roundOver) {
    text = "突变预警：" + MUTATION_NAMES[m.planned];
  } else if (m.type && m.bannerLeft > 0 && game.phase === "fight") {
    text = MUTATION_NAMES[m.type] + (m.type === "wind" ? (m.windDir < 0 ? " ←" : " →") : "");
  }
  if (text) drawBanner(ctx, text);
}

export function mutationSnapshot(game) {
  const m = game.mutation;
  if (!m) return null;
  return {
    enabled: m.enabled,
    clock: +m.clock.toFixed(2),
    planned: m.planned,
    started: m.started,
    skipped: m.skipped,
    type: m.type,
    lavaY: +m.lavaY.toFixed(1),
    collapseId: m.collapseId,
    collapsePhase: m.collapsePhase,
    windDir: m.windDir,
    windLeft: +m.windLeft.toFixed(2),
    spawnPlatformIds: [...m.spawnPlatformIds],
    platformIds: game.arena.platforms.map((p) => p.id),
  };
}
