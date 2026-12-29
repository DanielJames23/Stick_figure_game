import { groundBelow, spikeAhead } from "./arena.js";
import { fighterFeet } from "./fighter.js";
import { weaponDef } from "./weapons.js";

const PROFILES = {
  1: { delay: 0.58, moveDelay: 0.2, aimError: 0.66, weaponRange: 140, weaponChance: 0.28, pickupChance: 0.22, fireEvery: 11, gunInterval: 0.52, aggression: 0.22, dodge: 0.58, climb: 0.62, hold: 92 },
  2: { delay: 0.28, moveDelay: 0.08, aimError: 0.28, weaponRange: 260, weaponChance: 0.78, pickupChance: 0.62, fireEvery: 7, gunInterval: 0.26, aggression: 0.66, dodge: 0.76, climb: 0.92, hold: 46 },
  3: { delay: 0.1, moveDelay: 0, aimError: 0.08, weaponRange: 420, weaponChance: 1, pickupChance: 0.92, fireEvery: 4, gunInterval: 0.08, aggression: 1, dodge: 0.98, climb: 1, hold: 30 },
  4: { delay: 0.06, moveDelay: 0, aimError: 0.04, weaponRange: 460, weaponChance: 1, pickupChance: 1, fireEvery: 4, gunInterval: 0.08, aggression: 1, dodge: 1, climb: 1, hold: 28 },
  5: { delay: 0.03, moveDelay: 0, aimError: 0.02, weaponRange: 520, weaponChance: 1, pickupChance: 1, fireEvery: 3, gunInterval: 0.07, aggression: 1, dodge: 1, climb: 1, hold: 24 },
};

function profileFor(level) {
  const key = Math.max(1, Math.min(5, Math.round(level) || 1));
  return PROFILES[key];
}

function emptyIntent() {
  return {
    left: false,
    right: false,
    jump: false,
    jumpPressed: false,
    down: false,
    dropThrough: false,
    aimUp: false,
    aimDown: false,
    attack: false,
    kick: false,
    grab: false,
    dropWeapon: false,
  };
}

function nearestLiving(self, fighters) {
  let best = null;
  let bestDist = Infinity;
  for (const other of fighters) {
    if (other.id === self.id || !other.alive) continue;
    const dx = other.x - self.x;
    const dy = other.y - self.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      best = other;
      bestDist = dist;
    }
  }
  return best;
}

function nearestWeapon(self, weapons) {
  let best = null;
  let bestDist = Infinity;
  const feet = fighterFeet(self);
  for (const weapon of weapons) {
    // 不追飞行中的投掷武器、拾取延迟中的、自己刚掉落的、空枪
    if (weapon.thrown || weapon.pickupDelay > 0) continue;
    if (weapon.ignoreFighterId === self.id) continue;
    if (weapon.ammo === 0) continue;
    const dx = weapon.x - feet.x;
    const dy = weapon.y - feet.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      best = weapon;
      bestDist = dist;
    }
  }
  return best;
}

function nearestPickup(self, pickups) {
  return nearestWeapon(self, pickups || []);
}

function edgeDanger(self, platforms, dir) {
  if (!self.onGround || dir === 0) return false;
  const feet = fighterFeet(self);
  const probeX = feet.x + dir * 28;
  return !groundBelow(platforms, probeX, feet.y - 4, 36);
}

function landingAhead(platforms, x, feetY, dir, reach = 78) {
  const probeX = x + dir * reach;
  let best = null;
  for (const p of platforms) {
    if (probeX < p.x - 8 || probeX > p.x + p.w + 8) continue;
    if (p.y < feetY - 128 || p.y > feetY + 96) continue;
    if (!best || Math.abs(p.y - feetY) < Math.abs(best.y - feetY)) best = p;
  }
  return best;
}

function climbPlatform(self, platforms, targetY) {
  const feet = fighterFeet(self);
  if (targetY >= feet.y - 28) return null;
  let best = null;
  let bestScore = Infinity;
  for (const p of platforms) {
    const rise = feet.y - p.y;
    if (rise < 24 || rise > 128) continue;
    const landX = Math.max(p.x + 12, Math.min(p.x + p.w - 12, feet.x));
    const dx = Math.abs(landX - feet.x);
    const reach = p.move ? 210 : 150;
    if (dx > reach) continue;
    const score = rise * 1.4 + dx + (p.move ? 12 : 0);
    if (score < bestScore) {
      best = p;
      bestScore = score;
    }
  }
  if (best) return best;
  for (const p of platforms) {
    if (!p.move) continue;
    const landX = Math.max(p.x + 12, Math.min(p.x + p.w - 12, feet.x));
    const dx = Math.abs(landX - feet.x);
    if (dx > 240) continue;
    const score = dx + Math.abs(feet.y - p.y) * 0.2;
    if (score < bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}

function withFreshMove(brain, fresh) {
  return {
    ...fresh,
    attack: false,
    kick: false,
    grab: false,
    aimUp: brain.intent.aimUp,
    aimDown: brain.intent.aimDown,
  };
}

function decideAi(self, fighters, weapons, arena, time, level, rolls, pickups, env = {}) {
  const profile = profileFor(level);
  const platforms = arena.platforms;
  const spikes = arena.spikes || [];
  const intent = emptyIntent();
  if (!self.alive || self.stun > 0 || self.grabbedById) return intent;

  const enemy = nearestLiving(self, fighters);
  if (!enemy) return intent;

  const feet = fighterFeet(self);
  const enemyFeet = fighterFeet(enemy);
  const dx = enemyFeet.x - feet.x;
  const dy = enemyFeet.y - feet.y;
  const absDx = Math.abs(dx);
  const dir = dx >= 0 ? 1 : -1;

  // 正抓着人时不追武器/道具，先把人扔出去
  const wantWeapon = !self.weapon && !self.grabbingId ? nearestWeapon(self, weapons) : null;
  const wantPickup = !self.grabbingId ? nearestPickup(self, pickups) : null;
  let targetX = enemyFeet.x;
  let targetY = enemyFeet.y;
  let chasingWeapon = false;
  const weaponDist = wantWeapon ? Math.hypot(wantWeapon.x - feet.x, wantWeapon.y - feet.y) : Infinity;
  const pickupDist = wantPickup ? Math.hypot(wantPickup.x - feet.x, wantPickup.y - feet.y) : Infinity;
  if (
    wantWeapon &&
    weaponDist < profile.weaponRange &&
    rolls.weapon < profile.weaponChance
  ) {
    targetX = wantWeapon.x;
    targetY = wantWeapon.y;
    chasingWeapon = true;
  }
  let chaseTarget = chasingWeapon ? wantWeapon : null;
  let chaseDist = weaponDist;
  if (
    wantPickup &&
    pickupDist < profile.weaponRange &&
    rolls.pickup < profile.pickupChance &&
    (!chasingWeapon || pickupDist + 36 < weaponDist)
  ) {
    targetX = wantPickup.x;
    targetY = wantPickup.y;
    chasingWeapon = true;
    chaseTarget = wantPickup;
    chaseDist = pickupDist;
  }

  // 追逐超时与贴脸优先：追同一个目标超过 2.5 秒还没接近就放弃一轮（防隔裂谷僵持）；
  // 敌人已贴脸时先打人，不追道具
  if (chasingWeapon && self.aiBrain) {
    const brain = self.aiBrain;
    const chaseKey = chaseTarget ? `${chaseTarget.ammo === undefined ? "pickup" : "weapon"}:${chaseTarget.id}` : null;
    if (brain.chaseKey !== chaseKey || chaseDist <= 60) {
      brain.chaseKey = chaseKey;
      brain.chaseSince = time;
    }
    const enemyClose = absDx < 64 && Math.abs(dy) < 50;
    if (enemyClose || time < (brain.chaseCooldownUntil || 0) ||
        (time - brain.chaseSince > 2.5 && chaseDist > 60)) {
      if (!enemyClose) {
        brain.chaseCooldownUntil = time + 2;
        brain.chaseSince = time;
      }
      chasingWeapon = false;
      targetX = enemyFeet.x;
      targetY = enemyFeet.y;
    }
  }

  // 突变感知（与躲尖刺同一 dodge 概率门，低等级反应慢）：
  // 站在闪烁待塌平台上立刻往最近边缘撤；岩浆上涨时往高处平台走
  const mutation = env.mutation || null;
  let hazardFleeDir = 0;
  let hazardPlatform = null;
  if (mutation && rolls.dodge < profile.dodge) {
    if (mutation.type === "collapse" && mutation.collapsePhase === "blink" && mutation.collapseId) {
      hazardPlatform = platforms.find((p) => p.id === mutation.collapseId) || null;
      if (hazardPlatform && self.ridingId === hazardPlatform.id) {
        hazardFleeDir = feet.x < hazardPlatform.x + hazardPlatform.w / 2 ? -1 : 1;
        targetX = feet.x + hazardFleeDir * 240;
        targetY = feet.y;
        chasingWeapon = false;
      } else {
        hazardPlatform = null;
      }
    } else if (mutation.type === "lava" && mutation.started && feet.y > 500) {
      const higher = platforms
        .filter((p) => p.y < feet.y - 70)
        .sort((a, b) => Math.abs(a.x + a.w / 2 - feet.x) - Math.abs(b.x + b.w / 2 - feet.x))[0];
      if (higher) {
        targetX = higher.x + higher.w / 2;
        targetY = higher.y;
        chasingWeapon = false;
        hazardFleeDir = targetX >= feet.x ? 1 : -1;
      }
    }
  }

  const moveDir = targetX >= feet.x ? 1 : -1;
  const held = self.weapon ? weaponDef(self.weapon.typeId) : null;
  // 空手/近战的保持距离不能超过攻击距离，否则低等级 AI 会停在打不到人的位置僵持
  // （L1 hold=92，而空手攻击需 <42、球棒/剑需 <60/56）
  const meleeReach = !held ? 42 : held.kind === "melee" ? held.range + 8 : null;
  const holdDistance = meleeReach !== null
    ? Math.min(profile.hold, Math.max(24, meleeReach - 8))
    : held.id === "sniper" || held.kind === "rocket" || held.kind === "throw"
      ? 190
      : held.id === "smg"
        ? 110
        : 150;
  const cautious = rolls.aggression > profile.aggression;
  const shouldAdvance = chasingWeapon || absDx > holdDistance || Math.abs(dy) > 50;
  // 谨慎后退只适用于远程武器；空手/近战后退会永远进不了攻击距离
  const shouldRetreat =
    !chasingWeapon && cautious && meleeReach === null && absDx < holdDistance + 18 && self.onGround;

  if (shouldRetreat) {
    if (dir < 0) intent.right = true;
    else intent.left = true;
  } else if (shouldAdvance) {
    if (moveDir < 0) intent.left = true;
    else intent.right = true;
  } else if (!chasingWeapon && held && held.kind !== "melee" && absDx < 70) {
    if (dir < 0) intent.right = true;
    else intent.left = true;
  }

  if (hazardFleeDir) {
    intent.left = hazardFleeDir < 0;
    intent.right = hazardFleeDir > 0;
    // 撤到待塌平台边缘时跳出去，而不是走下去
    if (hazardPlatform && self.onGround) {
      const edgeDist = hazardFleeDir < 0 ? feet.x - hazardPlatform.x : hazardPlatform.x + hazardPlatform.w - feet.x;
      if (edgeDist < 40) {
        intent.jump = true;
        intent.jumpPressed = true;
      }
    }
  }

  const goingDir = intent.left ? -1 : intent.right ? 1 : 0;
  const spikeLook = profile.dodge >= 0.9 ? 34 : 22;
  if (goingDir && spikeAhead(spikes, feet.x + goingDir * (spikeLook - 26), feet.y, goingDir)) {
    // 躲尖刺带难度概率：低等级经常犹豫停在尖刺前，而不是和最高难度一样必跳；
    // 空中过尖刺不清水平方向，避免落点被拉回尖刺
    if (self.onGround && rolls.dodge < profile.dodge) {
      intent.jump = true;
      intent.jumpPressed = true;
    } else if (self.onGround) {
      intent.left = false;
      intent.right = false;
    }
  }

  // 撤离待塌平台时不被边缘安全逻辑拦住
  if (!hazardFleeDir && edgeDanger(self, platforms, goingDir)) {
    const landing = landingAhead(platforms, feet.x, feet.y, goingDir);
    if (landing && self.onGround) {
      intent.jump = true;
      intent.jumpPressed = true;
    } else {
      intent.left = false;
      intent.right = false;
      intent.jump = false;
      intent.jumpPressed = false;
    }
  }

  const climb = rolls.climb < profile.climb ? climbPlatform(self, platforms, targetY) : null;
  if (climb) {
    let landX = Math.max(climb.x + 16, Math.min(climb.x + climb.w - 16, feet.x));
    const spikeOnLand = spikes.some(
      (s) => landX > s.x - 10 && landX < s.x + s.w + 10 && climb.y >= s.y - 4 && climb.y <= s.y + s.h + 6,
    );
    if (spikeOnLand) {
      const left = climb.x + 22;
      const right = climb.x + climb.w - 22;
      landX = Math.abs(feet.x - left) <= Math.abs(feet.x - right) ? left : right;
    }
    intent.left = feet.x > landX + 6;
    intent.right = feet.x < landX - 6;
    const under = feet.x > climb.x - 4 && feet.x < climb.x + climb.w + 4;
    const climbDir = intent.right ? 1 : intent.left ? -1 : 0;
    const rise = feet.y - climb.y;
    const canMount = rise >= 24 && rise <= 128;
    if (self.onGround && canMount && (under || (climbDir && edgeDanger(self, platforms, climbDir)))) {
      intent.jump = true;
      intent.jumpPressed = true;
    } else if (self.onGround && climb.move && !canMount) {
      intent.jump = false;
      intent.jumpPressed = false;
      if (climbDir && edgeDanger(self, platforms, climbDir)) {
        intent.left = false;
        intent.right = false;
      }
    }
  } else if (self.onGround && targetY < feet.y - 36 && Math.abs(targetX - feet.x) < 160 && rolls.climb < profile.climb) {
    intent.jump = true;
    intent.jumpPressed = true;
  }

  if (self.onGround && self.onOneWay && targetY > feet.y + 50 && Math.abs(targetX - feet.x) < 70) {
    intent.dropThrough = true;
    intent.down = true;
  }

  if (!self.onGround) {
    const pad = groundBelow(platforms, feet.x, feet.y, 150);
    if (!pad) {
      let best = null;
      let bestDist = Infinity;
      for (const p of platforms) {
        if (p.y < feet.y - 8 || p.y > feet.y + 150) continue;
        const landX = Math.max(p.x + 18, Math.min(p.x + p.w - 18, feet.x));
        const dist = Math.abs(landX - feet.x);
        if (dist < bestDist && dist < 120) {
          best = landX;
          bestDist = dist;
        }
      }
      if (best != null) {
        intent.left = feet.x > best + 4;
        intent.right = feet.x < best - 4;
      }
    }
  }

  if (!self.onGround && self.vy > 80 && !groundBelow(platforms, feet.x, feet.y, 80)) {
    const recover = groundBelow(platforms, feet.x + self.facing * 40, feet.y, 160);
    if (recover) {
      intent.left = self.facing < 0;
      intent.right = self.facing > 0;
    }
  }

  if (self.jetpack > 0 && self.jetFuel > 0 && !self.onGround) {
    const fallingOff = self.vy > 60 && !groundBelow(platforms, feet.x, feet.y, 90);
    // 正在高速上升时不喷，避免 3 次燃料在上升阶段烧完
    const needClimb = targetY < feet.y - 46 && self.vy > -120;
    if (fallingOff || needClimb) {
      intent.jump = true;
      intent.jumpPressed = true;
    }
  }

  // 追道具时持远程武器仍保留射击判定，不完全停火
  const heldRanged = held && (held.kind === "gun" || held.kind === "rocket" || held.kind === "throw");
  if (chasingWeapon && !heldRanged) return intent;

  const aligned = Math.abs(dy) < 46;
  const pulse = Math.floor(time * 6 + self.id) % profile.fireEvery;

  if (self.grabbingId) {
    if (pulse === 0) intent.grab = true;
    return intent;
  }

  if (held && (held.kind === "gun" || held.kind === "rocket" || held.kind === "throw")) {
    const facingEnemy = Math.sign(dx || self.facing) === self.facing;
    if (!facingEnemy && absDx > 36 && rolls.aim >= profile.aimError * 0.45) {
      intent.left = dir < 0;
      intent.right = dir > 0;
    }
    const minRange = held.kind === "rocket" || held.kind === "throw" ? 120 : 36;
    const maxRange = held.id === "sniper" ? 520 : held.kind === "throw" ? 300 : 380;
    const tooCloseBlast = (held.kind === "rocket" || held.kind === "throw") && absDx < minRange;
    if (tooCloseBlast) {
      if (dir < 0) intent.right = true;
      else intent.left = true;
    }
    const canShoot = absDx < maxRange && absDx > minRange && facingEnemy && rolls.aim >= profile.aimError * 0.55;
    if (canShoot) {
      intent.attack = true;
      if (held.kind === "throw") intent.aimUp = dy < 20;
      else if (rolls.aim < profile.aimError) {
        if (rolls.aimSide < 0.5) intent.aimUp = true;
        else intent.aimDown = true;
      } else if (dy < -50) intent.aimUp = true;
      else if (dy > 50) intent.aimDown = true;
    } else if (absDx < 40 && aligned && pulse === 2) {
      intent.kick = true;
    }
    return intent;
  }

  // 空手/近战先转身面向敌人再出手，避免背对敌人空挥
  if (meleeReach !== null && aligned && absDx < meleeReach + 12 && Math.sign(dx || self.facing) !== self.facing) {
    intent.left = dir < 0;
    intent.right = dir > 0;
    return intent;
  }

  if (held && held.kind === "melee" && absDx < held.range + 8 && aligned && pulse <= 1) {
    intent.attack = true;
    return intent;
  }

  if (absDx < 42 && aligned) {
    if (pulse === 1 && rolls.aggression < profile.aggression) intent.grab = true;
    else if (pulse === 3 && rolls.aggression < profile.aggression + 0.15) intent.kick = true;
    else if ((pulse === 5 || (level >= 3 && pulse === 2)) && rolls.aggression < profile.aggression + 0.2) intent.attack = true;
  } else if (absDx < 60 && aligned && pulse === 0 && rolls.aggression < profile.aggression) {
    intent.kick = true;
  }

  return intent;
}

// 预判来袭投射物：0.5 秒内将命中身体范围的敌方弹丸/火箭/手雷
function projectileThreat(self, projectiles) {
  const cx = self.x + self.w / 2;
  const cy = self.y + self.h / 2;
  let best = null;
  let bestT = Infinity;
  for (const shot of projectiles || []) {
    if (shot.ownerId === self.id) continue;
    if (!shot.vx) continue;
    const relX = cx - shot.x;
    if (relX * shot.vx <= 0) continue;
    const t = relX / shot.vx;
    if (t < 0.04 || t > 0.5) continue;
    const predY = shot.y + (shot.vy || 0) * t + 0.5 * (shot.gravity || 0) * t * t;
    const explosive = shot.kind === "rocket" || shot.kind === "grenade";
    if (Math.abs(predY - cy) > (explosive ? 72 : 50)) continue;
    if (t < bestT) {
      bestT = t;
      best = shot;
    }
  }
  return best;
}

export function thinkAi(self, fighters, weapons, arena, time, level = 1, pickups = [], env = {}) {
  const profile = profileFor(level);
  if (!self.aiBrain) self.aiBrain = { nextThink: 0, nextMove: 0, nextShot: 0, intent: emptyIntent(), rolls: null };
  const fresh = time >= self.aiBrain.nextThink || !self.aiBrain.rolls;
  const freshMove = fresh || time >= self.aiBrain.nextMove || profile.moveDelay <= 0;
  if (fresh) {
    self.aiBrain.rolls = {
      weapon: Math.random(),
      pickup: Math.random(),
      dodge: Math.random(),
      climb: Math.random(),
      aggression: Math.random(),
      aim: Math.random(),
      aimSide: Math.random(),
    };
  }
  const intent = decideAi(self, fighters, weapons, arena, time, level, self.aiBrain.rolls, pickups, env);
  if (!freshMove) {
    intent.left = self.aiBrain.intent.left;
    intent.right = self.aiBrain.intent.right;
    const feet = fighterFeet(self);
    const goingDir = intent.left ? -1 : intent.right ? 1 : 0;
    if (goingDir && edgeDanger(self, arena.platforms, goingDir)) {
      intent.left = false;
      intent.right = false;
    }
    if (goingDir && spikeAhead(arena.spikes || [], feet.x, feet.y, goingDir)) {
      // 与 decideAi 同一概率门：非完整思考帧也不能无条件跳，
      // 否则低等级躲尖刺概率被架空；跳跃保留水平方向，不是原地直跳
      if (self.onGround && self.aiBrain.rolls.dodge < profile.dodge) {
        intent.jump = true;
        intent.jumpPressed = true;
      } else if (self.onGround) {
        intent.left = false;
        intent.right = false;
      }
    }
  } else {
    self.aiBrain.nextMove = time + profile.moveDelay;
    // 移动节拍算出的新方向必须写回 brain，否则下一帧起会被旧方向覆盖，
    // 新方向只生效 1 帧，moveDelay 名存实亡
    if (!fresh) {
      self.aiBrain.intent.left = intent.left;
      self.aiBrain.intent.right = intent.right;
    }
  }
  const heldDef = self.weapon ? weaponDef(self.weapon.typeId) : null;
  const gun = Boolean(heldDef && heldDef.kind !== "melee");
  const shotGap = heldDef ? Math.max(profile.gunInterval, heldDef.cooldown) : profile.gunInterval;
  let result;
  if (!fresh) {
    const held = withFreshMove(self.aiBrain, intent);
    if (gun && intent.attack && time >= self.aiBrain.nextShot) {
      held.attack = true;
      held.aimUp = intent.aimUp;
      held.aimDown = intent.aimDown;
      self.aiBrain.nextShot = time + shotGap;
    }
    if (self.jetpack > 0 && self.jetFuel > 0 && !self.onGround && intent.jumpPressed) {
      held.jump = true;
      held.jumpPressed = true;
    }
    result = held;
  } else {
    if (gun && intent.attack) {
      if (time < self.aiBrain.nextShot) intent.attack = false;
      else self.aiBrain.nextShot = time + shotGap;
    }
    self.aiBrain.intent = intent;
    self.aiBrain.nextThink = time + profile.delay;
    result = intent;
  }

  // 躲投射物与逆风修正不受思考节拍丢弃（与躲尖刺同一 dodge 概率门分难度）
  if (self.alive && !self.grabbedById && self.stun <= 0 && self.aiBrain.rolls.dodge < profile.dodge) {
    const threat = projectileThreat(self, env.projectiles);
    if (threat) {
      if (self.onGround) {
        result.jump = true;
        result.jumpPressed = true;
      }
      // 爆炸物额外横向远离弹道；普通子弹靠跳跃躲
      if (threat.kind === "rocket" || threat.kind === "grenade") {
        const away = threat.vx > 0 ? 1 : -1;
        result.left = away < 0;
        result.right = away > 0;
      }
    } else if (
      env.mutation && env.mutation.type === "wind" && env.mutation.windLeft > 0 && !self.onGround
    ) {
      const feet = fighterFeet(self);
      if (!groundBelow(arena.platforms, feet.x, feet.y, 90)) {
        result.left = env.mutation.windDir > 0;
        result.right = env.mutation.windDir < 0;
      }
    }
  }
  return result;
}

export function aiProfile(level) {
  return { ...profileFor(level) };
}
