import {
  AIR_ACCEL,
  AIR_CONTROL,
  COYOTE_TIME,
  FIGHTER_H,
  FIGHTER_W,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_FRICTION,
  JUMP_BUFFER,
  HASTE_MULT,
  HASTE_TIME,
  JETPACK_BOOSTS,
  JETPACK_TIME,
  JUMP_VELOCITY,
  ARMOR_REGEN_DELAY,
  ARMOR_REGEN_RATE,
  FULL_ARMOR_KNOCK_SCALE,
  MAX_ARMOR,
  MAX_FALL,
  MAX_HP,
  MOVE_SPEED,
} from "./constants.js";
import { rectsOverlap } from "./arena.js";
import { blastKnockOf, knockbackOf } from "./knockback.js";
import { createProjectile, weaponDef } from "./weapons.js";

let nextFighterId = 1;
// volley 编号必须全局唯一：各角色各自计数会让不同射手的第一枪编号相同而被误判为同一轮弹丸
let nextVolleySeq = 1;

export function resetFighterIds() {
  nextFighterId = 1;
}

export function createFighter({ name, color, x, y, isHuman, keys, aiIndex, look }) {
  return {
    id: nextFighterId++,
    name,
    color,
    look: look || "band",
    x: x - FIGHTER_W / 2,
    y: y - FIGHTER_H,
    w: FIGHTER_W,
    h: FIGHTER_H,
    vx: 0,
    vy: 0,
    facing: x < 640 ? 1 : -1,
    onGround: false,
    coyote: 0,
    jumpBuf: 0,
    hp: MAX_HP,
    armor: MAX_ARMOR,
    armorDelay: 0,
    hitArmor: 0,
    hitHp: 0,
    hitVolley: 0,
    knockReduced: false,
    alive: true,
    isHuman,
    keys,
    aiIndex: aiIndex ?? -1,
    stun: 0,
    invuln: 0,
    attackCd: 0,
    punchAnim: 0,
    kickAnim: 0,
    swingAnim: 0,
    grabAnim: 0,
    grabbingId: null,
    grabbedById: null,
    weapon: null,
    dropLock: 0,
    tumble: 0,
    rot: 0,
    walkCycle: 0,
    hitFlash: 0,
    kills: 0,
    deathTimer: 0,
    dropTimer: 0,
    dropHold: 0,
    onOneWay: false,
    ridingId: null,
    aim: 0,
    groundSlam: false,
    groundSlamSpeed: 0,
    groundSlamTimer: 0,
    haste: 0,
    shield: 0,
    shieldFlash: 0,
    jetpack: 0,
    jetFuel: 0,
    jetBoost: 0,
    jetCd: 0,
  };
}

export function applyPickup(fighter, typeId) {
  if (!fighter.alive) return;
  if (typeId === "haste") fighter.haste = Math.max(fighter.haste, HASTE_TIME);
  if (typeId === "shield") fighter.shield = 1;
  if (typeId === "jetpack") {
    fighter.jetpack = Math.max(fighter.jetpack, JETPACK_TIME);
    fighter.jetFuel = Math.max(fighter.jetFuel, JETPACK_BOOSTS);
  }
  if (typeId === "armor") fighter.armor = MAX_ARMOR;
}

function knockScale(target) {
  return target.armor >= MAX_ARMOR ? FULL_ARMOR_KNOCK_SCALE : 1;
}

export function tryAbsorbHit(target) {
  if (!target.alive || target.shield <= 0) return false;
  target.shield = 0;
  target.shieldFlash = 0.4;
  target.invuln = Math.max(target.invuln, 0.22);
  target.hitFlash = 0.12;
  return true;
}

export function fighterCenter(f) {
  return { x: f.x + f.w / 2, y: f.y + f.h / 2 };
}

export function fighterFeet(f) {
  return { x: f.x + f.w / 2, y: f.y + f.h };
}

function approach(current, target, delta) {
  if (current < target) return Math.min(current + delta, target);
  return Math.max(current - delta, target);
}

export function applyIntent(fighter, intent, dt) {
  if (!fighter.alive) return;

  if (intent.jump || intent.jumpPressed) fighter.jumpBuf = JUMP_BUFFER;
  else fighter.jumpBuf = Math.max(0, fighter.jumpBuf - dt);

  fighter.aim = intent.aimUp ? -1 : intent.aimDown ? 1 : 0;

  if (fighter.stun > 0 || fighter.grabbedById) {
    fighter.vx = approach(fighter.vx, 0, 400 * dt);
    return;
  }

  if (intent.dropThrough && fighter.onGround && fighter.onOneWay && !fighter.grabbingId) {
    fighter.dropHold += dt;
    if (fighter.dropHold >= 0.08) {
      fighter.dropTimer = 0.18;
      fighter.onGround = false;
      fighter.onOneWay = false;
      fighter.ridingId = null;
      fighter.y += 8;
      fighter.vy = Math.max(fighter.vy, 120);
      fighter.dropHold = 0;
      fighter.jumpBuf = 0;
    }
  } else {
    fighter.dropHold = 0;
  }

  const grabbing = Boolean(fighter.grabbingId);
  const haste = fighter.haste > 0 ? HASTE_MULT : 1;
  const speed = MOVE_SPEED * haste * (grabbing ? 0.55 : 1) * (fighter.onGround ? 1 : AIR_CONTROL);
  let wish = 0;
  if (intent.left) wish -= 1;
  if (intent.right) wish += 1;
  if (wish !== 0) fighter.facing = wish;

  const accel = (fighter.onGround ? GROUND_ACCEL : AIR_ACCEL) * dt;
  if (wish !== 0) fighter.vx = approach(fighter.vx, wish * speed, accel);
  else if (fighter.onGround) fighter.vx = approach(fighter.vx, 0, GROUND_FRICTION * dt);
  else fighter.vx = approach(fighter.vx, 0, 280 * dt);

  if (fighter.jumpBuf > 0 && (fighter.onGround || fighter.coyote > 0) && !grabbing) {
    fighter.vy = JUMP_VELOCITY;
    fighter.onGround = false;
    fighter.coyote = 0;
    fighter.jumpBuf = 0;
  } else if (
    intent.jumpPressed &&
    !fighter.onGround &&
    fighter.jetpack > 0 &&
    fighter.jetFuel > 0 &&
    fighter.jetCd <= 0 &&
    !grabbing
  ) {
    fighter.vy = Math.min(fighter.vy, -460);
    fighter.jetFuel -= 1;
    fighter.jetBoost = 0.2;
    fighter.jetCd = 0.26;
    fighter.jumpBuf = 0;
  }
}

export function integrateFighter(fighter, platforms, dt) {
  if (!fighter.alive) return;

  fighter.stun = Math.max(0, fighter.stun - dt);
  fighter.invuln = Math.max(0, fighter.invuln - dt);
  fighter.attackCd = Math.max(0, fighter.attackCd - dt);
  fighter.punchAnim = Math.max(0, fighter.punchAnim - dt);
  fighter.kickAnim = Math.max(0, fighter.kickAnim - dt);
  fighter.swingAnim = Math.max(0, fighter.swingAnim - dt);
  fighter.grabAnim = Math.max(0, fighter.grabAnim - dt);
  fighter.dropLock = Math.max(0, fighter.dropLock - dt);
  fighter.hitFlash = Math.max(0, fighter.hitFlash - dt);
  fighter.coyote = fighter.onGround ? COYOTE_TIME : Math.max(0, fighter.coyote - dt);
  fighter.tumble = Math.max(0, fighter.tumble - dt);
  fighter.dropTimer = Math.max(0, fighter.dropTimer - dt);
  fighter.haste = Math.max(0, fighter.haste - dt);
  fighter.shieldFlash = Math.max(0, fighter.shieldFlash - dt);
  fighter.jetpack = Math.max(0, fighter.jetpack - dt);
  fighter.jetBoost = Math.max(0, fighter.jetBoost - dt);
  fighter.jetCd = Math.max(0, fighter.jetCd - dt);
  if (fighter.jetpack <= 0) fighter.jetFuel = 0;
  // 向下投掷的地面反弹只在短时间内有效：中途被击飞/被抓/速度反向后不再残留，
  // 避免之后任意一次落地都莫名弹起
  if (fighter.groundSlam) {
    fighter.groundSlamTimer -= dt;
    if (fighter.groundSlamTimer <= 0 || fighter.vy < 0 || fighter.grabbedById) {
      fighter.groundSlam = false;
      fighter.groundSlamSpeed = 0;
      fighter.groundSlamTimer = 0;
    }
  }
  fighter.armorDelay = Math.max(0, fighter.armorDelay - dt);
  if (fighter.armorDelay <= 0 && fighter.armor < MAX_ARMOR) {
    fighter.armor = Math.min(MAX_ARMOR, fighter.armor + ARMOR_REGEN_RATE * dt);
  }

  if (fighter.grabbedById) {
    fighter.vy = 0;
    fighter.vx = 0;
    return;
  }

  fighter.vy = Math.min(MAX_FALL, fighter.vy + GRAVITY * dt);
  const prevBottom = fighter.y + fighter.h;
  fighter.x += fighter.vx * dt;
  fighter.y += fighter.vy * dt;

  fighter.onGround = false;
  fighter.onOneWay = false;
  fighter.ridingId = null;
  for (const p of platforms) {
    const body = { x: fighter.x, y: fighter.y, w: fighter.w, h: fighter.h };
    if (!rectsOverlap(body, p)) continue;

    if (p.oneWay) {
      if (fighter.dropTimer > 0) continue;
      const falling = fighter.vy >= 0;
      // 跳跃顶点脚底略低于台面时也允许落上（低速下落才放宽，避免从侧面高速穿台被吸上去）
      const wasAbove = prevBottom <= p.y + 8 || (prevBottom <= p.y + 16 && fighter.vy < 260);
      if (falling && wasAbove) {
        fighter.y = p.y - fighter.h;
        if (fighter.groundSlam && fighter.vy > 0) {
          fighter.vy = -fighter.groundSlamSpeed;
          fighter.groundSlam = false;
          fighter.groundSlamSpeed = 0;
          fighter.groundSlamTimer = 0;
          fighter.onGround = false;
          fighter.onOneWay = false;
          fighter.ridingId = null;
        } else {
          fighter.vy = 0;
          fighter.onGround = true;
          fighter.onOneWay = true;
          fighter.ridingId = p.id;
        }
      }
      continue;
    }

    const overlapX = Math.min(body.x + body.w, p.x + p.w) - Math.max(body.x, p.x);
    const overlapY = Math.min(body.y + body.h, p.y + p.h) - Math.max(body.y, p.y);
    if (overlapX < overlapY) {
      if (body.x + body.w / 2 < p.x + p.w / 2) fighter.x = p.x - fighter.w;
      else fighter.x = p.x + p.w;
      fighter.vx = 0;
    } else if (fighter.vy >= 0 && prevBottom <= p.y + 10) {
      fighter.y = p.y - fighter.h;
      if (fighter.groundSlam && fighter.vy > 0) {
        fighter.vy = -fighter.groundSlamSpeed;
        fighter.groundSlam = false;
        fighter.groundSlamSpeed = 0;
        fighter.groundSlamTimer = 0;
        fighter.onGround = false;
        fighter.onOneWay = false;
        fighter.ridingId = null;
      } else {
        fighter.vy = 0;
        fighter.onGround = true;
        fighter.onOneWay = false;
        fighter.ridingId = p.id;
      }
    } else if (fighter.vy < 0 && fighter.y < p.y + p.h && prevBottom > p.y + p.h) {
      fighter.y = p.y + p.h;
      fighter.vy = 0;
    } else {
      // 深嵌入实心平台（被抓投/推挤进来）：兜底横向推出到最近的侧面，
      // 否则三个分支都不命中，角色会穿过平台内部下落
      if (body.x + body.w / 2 < p.x + p.w / 2) fighter.x = p.x - fighter.w;
      else fighter.x = p.x + p.w;
      fighter.vx = 0;
    }
  }

  if (fighter.onGround) {
    fighter.walkCycle += Math.abs(fighter.vx) * dt * 0.045;
    if (fighter.tumble > 0 && Math.abs(fighter.vx) < 80) fighter.tumble = 0;
  } else {
    fighter.walkCycle += dt * 4;
  }

  if (fighter.tumble > 0) fighter.rot += fighter.vx * dt * 0.012 + (fighter.facing * dt * 6);
  else fighter.rot *= Math.max(0, 1 - dt * 10);

  if (fighter.y < 22) {
    fighter.y = 22;
    if (fighter.vy < 0) fighter.vy = 0;
  }
}

export function separateFighters(fighters) {
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i];
      const b = fighters[j];
      if (!a.alive || !b.alive) continue;
      if (a.grabbingId === b.id || b.grabbingId === a.id) continue;
      if (!rectsOverlap(a, b)) continue;
      const push = (a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1) * 1.6;
      if (!a.grabbedById) a.x += push;
      if (!b.grabbedById) b.x -= push;
    }
  }
}

export function attachGrabbed(fighters) {
  const byId = new Map(fighters.map((f) => [f.id, f]));
  for (const holder of fighters) {
    if (!holder.grabbingId) continue;
    const victim = byId.get(holder.grabbingId);
    if (!victim || !victim.alive || !holder.alive) {
      holder.grabbingId = null;
      if (victim) victim.grabbedById = null;
      continue;
    }
    victim.x = holder.x + (holder.facing > 0 ? holder.w - 4 : -victim.w + 4);
    victim.y = holder.y + 4;
    victim.facing = -holder.facing;
    victim.vx = 0;
    victim.vy = 0;
    victim.onGround = holder.onGround;
  }
}

function breakGrabs(target, fighters) {
  if (target.grabbingId) {
    const held = fighters.find((f) => f.id === target.grabbingId);
    target.grabbingId = null;
    if (held) held.grabbedById = null;
  }
  if (target.grabbedById) {
    const holder = fighters.find((f) => f.id === target.grabbedById);
    target.grabbedById = null;
    if (holder) holder.grabbingId = null;
  }
}

function applyArmorDamage(target, damage) {
  const absorbed = Math.min(target.armor, damage);
  target.armor -= absorbed;
  const hpLost = damage - absorbed;
  target.hp -= hpLost;
  target.hitArmor = absorbed;
  target.hitHp = hpLost;
  target.armorDelay = ARMOR_REGEN_DELAY;
  return hpLost;
}

function hitFighter(target, attacker, damage, knockX, knockY, stun, fighters, volley = 0) {
  if (!target.alive) return false;
  if (target.invuln > 0) {
    if (volley && target.hitVolley === volley) {
      // 同一轮后续弹丸的追加击退同样受满甲减震影响
      const scale = knockScale(target);
      target.vx += knockX * 0.42 * scale;
      target.vy += knockY * 0.22 * scale;
      return false;
    }
    return false;
  }
  if (tryAbsorbHit(target)) return false;
  // 受击打断向下投掷的地面反弹标记
  target.groundSlam = false;
  target.groundSlamSpeed = 0;
  target.groundSlamTimer = 0;
  const scale = knockScale(target);
  target.knockReduced = scale < 1;
  applyArmorDamage(target, damage);
  target.vx += knockX * scale;
  target.vy += knockY * scale;
  target.stun = Math.max(target.stun, stun);
  target.invuln = 0.12;
  target.hitFlash = 0.16;
  target.hitVolley = volley || 0;
  target.onGround = false;
  if (Math.abs(knockX * scale) > 420 || Math.abs(knockY * scale) > 300) target.tumble = 0.45;
  breakGrabs(target, fighters);
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    target.vy = -180;
    if (attacker) attacker.kills += 1;
  }
  return true;
}

export function releaseGrab(holder, fighters, thrown) {
  if (!holder.grabbingId) return;
  const victim = fighters.find((f) => f.id === holder.grabbingId);
  holder.grabbingId = null;
  holder.grabAnim = 0.18;
  if (!victim) return;
  victim.grabbedById = null;
  if (thrown && victim.alive) {
    if (tryAbsorbHit(victim)) return;
    const scale = knockScale(victim);
    victim.knockReduced = scale < 1;
    const forwardVx = holder.facing * 720 + holder.vx * 0.3;
    const forwardVy = -380;
    const aim = holder.aim || 0;
    if (aim < 0) {
      const magnitude = Math.hypot(forwardVx, forwardVy);
      victim.vx = 0;
      victim.vy = -magnitude * scale;
    } else if (aim > 0) {
      const magnitude = Math.hypot(forwardVx, forwardVy);
      victim.vx = 0;
      victim.vy = magnitude * scale;
    } else {
      victim.vx = forwardVx * scale;
      victim.vy = forwardVy * scale;
    }
    victim.groundSlam = aim > 0 && Boolean(victim.onGround);
    victim.groundSlamSpeed = victim.groundSlam ? victim.vy : 0;
    victim.groundSlamTimer = victim.groundSlam ? 0.3 : 0;
    victim.stun = 0.4;
    victim.tumble = 0.55;
    applyArmorDamage(victim, 6);
    victim.hitFlash = 0.16;
    if (victim.hp <= 0) {
      victim.hp = 0;
      victim.alive = false;
      holder.kills += 1;
    }
  }
}

export function tryGrab(holder, fighters) {
  // 抓取和拳/踢/武器共用 attackCd：出招后不能立刻抓，抓空也有惩罚，不能每帧重试
  if (!holder.alive || holder.stun > 0 || holder.attackCd > 0 || holder.grabbingId || holder.grabbedById) return false;
  holder.grabAnim = 0.16;
  const reach = {
    x: holder.facing > 0 ? holder.x + holder.w - 4 : holder.x - 30,
    y: holder.y + 8,
    w: 34,
    h: 40,
  };
  let best = null;
  let bestDist = Infinity;
  for (const other of fighters) {
    if (other.id === holder.id || !other.alive || other.grabbedById) continue;
    if (!rectsOverlap(reach, other)) continue;
    const dist = Math.abs(other.x - holder.x);
    if (dist < bestDist) {
      best = other;
      bestDist = dist;
    }
  }
  if (!best) {
    holder.attackCd = 0.25;
    return false;
  }
  if (best.grabbingId) releaseGrab(best, fighters, false);
  holder.attackCd = 0.2;
  holder.grabbingId = best.id;
  best.grabbedById = holder.id;
  best.stun = 0.05;
  return true;
}

function meleeHit(attacker, fighters, range, damage, knock, stun, up) {
  const box = {
    x: attacker.facing > 0 ? attacker.x + attacker.w - 2 : attacker.x - range,
    y: attacker.y + 8,
    w: range,
    h: attacker.h - 12,
  };
  let hit = false;
  for (const other of fighters) {
    if (other.id === attacker.id || !other.alive) continue;
    if (other.id === attacker.grabbingId) continue;
    if (rectsOverlap(box, other)) {
      const dir = other.x + other.w / 2 >= attacker.x + attacker.w / 2 ? 1 : -1;
      hit = hitFighter(other, attacker, damage, dir * knock, -up, stun, fighters) || hit;
    }
  }
  return hit;
}

export function tryPunch(fighter, fighters) {
  if (!fighter.alive || fighter.stun > 0 || fighter.attackCd > 0 || fighter.grabbedById) return;
  if (fighter.grabbingId) {
    releaseGrab(fighter, fighters, true);
    fighter.attackCd = 0.28;
    return;
  }
  fighter.attackCd = 0.28;
  fighter.punchAnim = 0.16;
  meleeHit(fighter, fighters, 36, 8, 340, 0.18, 140);
}

export function tryKick(fighter, fighters) {
  if (!fighter.alive || fighter.stun > 0 || fighter.attackCd > 0 || fighter.grabbedById) return;
  if (fighter.grabbingId) {
    releaseGrab(fighter, fighters, true);
    fighter.attackCd = 0.34;
    return;
  }
  fighter.attackCd = 0.4;
  fighter.kickAnim = 0.2;
  meleeHit(fighter, fighters, 46, 12, 500, 0.26, 200);
}

export function tryUseWeapon(fighter, fighters, projectiles) {
  if (!fighter.alive || fighter.stun > 0 || fighter.attackCd > 0 || fighter.grabbedById) return [];
  if (fighter.grabbingId) {
    // 正抓着人时按攻击键只把人扔出去，不挥武器也不开火
    releaseGrab(fighter, fighters, true);
    fighter.attackCd = 0.28;
    return [];
  }
  if (!fighter.weapon) {
    tryPunch(fighter, fighters);
    return [];
  }
  const def = weaponDef(fighter.weapon.typeId);

  if (def.kind === "melee") {
    fighter.attackCd = def.cooldown;
    fighter.swingAnim = 0.2;
    const lift = def.id === "bat" ? 340 : def.id === "sword" ? 280 : 220;
    meleeHit(fighter, fighters, def.range, def.damage, knockbackOf(def.id), 0.32, lift);
    return [];
  }

  if (fighter.weapon.ammo <= 0) {
    fighter.weapon = null;
    return [];
  }

  fighter.attackCd = def.cooldown;
  fighter.weapon.ammo -= 1;
  fighter.punchAnim = 0.12;
  const volley = nextVolleySeq++;
  const aim = fighter.aim || 0;
  const muzzleX = fighter.x + fighter.w / 2 + fighter.facing * 22;
  const muzzleY = fighter.y + (aim < 0 ? 8 : aim > 0 ? 36 : 22);
  const shots = [];

  if (def.kind === "throw") {
    const lift = aim < 0 ? -460 : aim > 0 ? -120 : -280;
    shots.push(
      createProjectile(
        fighter.id,
        muzzleX,
        muzzleY,
        fighter.facing * 300 + fighter.vx * 0.35,
        lift,
        def.damage,
        knockbackOf(def.id),
        def.color,
        {
          kind: "grenade",
          r: 5,
          life: def.fuse,
          gravity: 980,
          blastRadius: def.blastRadius,
          blastDamage: def.blastDamage,
          blastKnock: blastKnockOf(def.id),
          armed: 0.18,
          volley,
          weaponId: def.id,
        },
      ),
    );
  } else {
    const baseAngle = aim < 0 ? -1.15 : aim > 0 ? 1.15 : 0;
    const rocket = def.kind === "rocket";
    for (let i = 0; i < def.pellets; i++) {
      const t = def.pellets === 1 ? 0 : (i / (def.pellets - 1) - 0.5) * 2;
      const angle = baseAngle + t * def.spread + (Math.random() - 0.5) * 0.03;
      shots.push(
        createProjectile(
          fighter.id,
          muzzleX,
          muzzleY,
          Math.cos(angle) * def.speed * fighter.facing,
          Math.sin(angle) * def.speed,
          def.damage,
          knockbackOf(def.id),
          def.color,
          rocket
            ? {
                kind: "rocket",
                r: 5,
                life: def.life || 1.7,
                blastRadius: def.blastRadius,
                blastDamage: def.blastDamage,
                blastKnock: blastKnockOf(def.id),
                armed: 0.08,
                volley,
                weaponId: def.id,
              }
            : { life: def.life || 1.15, r: def.id === "sniper" ? 2.6 : 3.2, volley, weaponId: def.id },
        ),
      );
    }
  }
  if (fighter.weapon.ammo <= 0) fighter.pendingDrop = true;
  return shots;
}

export function dropWeapon(fighter, tossed = true) {
  if (!fighter.weapon) return null;
  const drop = {
    typeId: fighter.weapon.typeId,
    ammo: fighter.weapon.ammo,
    x: fighter.x + fighter.w / 2,
    y: fighter.y + 18,
    vx: tossed ? fighter.facing * 180 + fighter.vx * 0.3 : fighter.vx * 0.2,
    vy: tossed ? -160 : -40,
    // 只有主动扔出（按住下再按踢击）的武器才算“扔出的武器”，可以在落地前砸人
    thrown: Boolean(tossed),
    ownerId: fighter.id,
    // 掉落者站在原地时不自动捡回这把武器（防换武器乒乓/空枪捡回），离开判定框后解除
    ignoreFighterId: fighter.id,
  };
  fighter.weapon = null;
  fighter.dropLock = 0.45;
  fighter.pendingDrop = false;
  return drop;
}

export function applyHitFromProjectile(target, shot, attacker, fighters) {
  const len = Math.hypot(shot.vx, shot.vy) || 1;
  const knockX = (shot.vx / len) * shot.knockback;
  const lift = weaponLiftOf(shot.weaponId, shot.knockback);
  const knockY = (shot.vy / len) * shot.knockback * 0.55 - lift;
  return hitFighter(target, attacker, shot.damage, knockX, knockY, 0.16, fighters, shot.volley || 0);
}

// 扔出的武器砸中对手：伤害为该武器原伤害的一半（四舍五入，至少 1），击退为该武器当前击退设置的一半
export function thrownHitDamage(typeId) {
  const def = weaponDef(typeId);
  return Math.max(1, Math.round((def ? def.damage : 0) * 0.5));
}

// 向上挑起按武器固定分档，不随默认击退或本地滑条变化：狙击枪高挑；球棒、剑、火箭筒、长矛中挑；其余低挑
export function weaponLiftOf(typeId, fallbackKnockback = 0) {
  if (typeId) {
    if (typeId === "sniper") return 150;
    if (typeId === "bat" || typeId === "sword" || typeId === "rocket" || typeId === "spear") return 78;
    return 18;
  }
  return fallbackKnockback >= 900 ? 150 : fallbackKnockback >= 320 ? 78 : 18;
}

export function applyHitFromThrownWeapon(target, weapon, attacker, fighters) {
  const knock = knockbackOf(weapon.typeId) * 0.5;
  const dir = weapon.vx < 0 ? -1 : weapon.vx > 0 ? 1 : weapon.throwDir || 1;
  const lift = weaponLiftOf(weapon.typeId, knock);
  return hitFighter(target, attacker, thrownHitDamage(weapon.typeId), dir * knock, -lift, 0.16, fighters);
}

export function applyBlastHit(target, attacker, damage, knockX, knockY, fighters) {
  return hitFighter(target, attacker, damage, knockX, knockY, 0.22, fighters);
}

export function killFighter(fighter, fighters) {
  // 即使调用方已把 alive 设为 false（受击/环境伤害），也要立即解除抓取关系，
  // 否则被抓者会被拖着陪葬、抓人者抱着尸体到下一帧
  const wasAlive = fighter.alive;
  fighter.alive = false;
  fighter.hp = 0;
  if (fighter.grabbingId) releaseGrab(fighter, fighters, false);
  if (fighter.grabbedById) {
    const holder = fighters.find((f) => f.id === fighter.grabbedById);
    if (holder) holder.grabbingId = null;
    fighter.grabbedById = null;
  }
  return wasAlive ? dropWeapon(fighter, false) : null;
}
