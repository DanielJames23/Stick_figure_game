import {
  COLORS,
  KILL_BOTTOM,
  KILL_LEFT,
  KILL_RIGHT,
  AI_LOOKS,
  FINISH_SLOW_SCALE,
  FINISH_SLOW_TIME,
  LAVA_Y,
  MATCH_WINS,
  MAX_PICKUPS_ON_MAP,
  MAX_WEAPONS_ON_MAP,
  PICKUP_SPAWN_INTERVAL,
  VIEW_H,
  VIEW_W,
  WEAPON_SPAWN_INTERVAL,
  loadLook,
} from "./constants.js";
import {
  createArena,
  pickArenaId,
  rectsOverlap,
  updateArenaMotion,
} from "./arena.js";
import { CAMPAIGN_STAGES } from "./campaign.js";
import { createCampaignProgressStore } from "./campaign-progress.js";
import { thinkAi } from "./ai.js";
import {
  campaignAiLevel,
  difficultyById,
  freeMapTier,
  loadDifficulty,
  saveDifficulty,
} from "./difficulty.js";
import {
  applyBlastHit,
  applyHitFromProjectile,
  applyHitFromThrownWeapon,
  thrownHitDamage,
  applyIntent,
  applyPickup,
  attachGrabbed,
  createFighter,
  dropWeapon,
  integrateFighter,
  killFighter,
  releaseGrab,
  resetFighterIds,
  separateFighters,
  tryGrab,
  tryKick,
  tryUseWeapon,
} from "./fighter.js";
import { P1_KEYS, P2_KEYS, readHuman } from "./input.js";
import { renderGame, renderMenuBackdrop } from "./render.js";
import { createWeaponDrop, randomWeaponType, resetWeaponIds } from "./weapons.js";
import { knockbackValues } from "./knockback.js";
import { createPickupDrop, randomPickupType, resetPickupIds } from "./pickups.js";
import { isHoldFireWeapon } from "./constants.js";
import {
  applyWindToFighters,
  applyWindToGroundWalk,
  applyWindToProjectiles,
  createMutationState,
  drawMutations,
  lavaLevel,
  mutationSnapshot,
  resetMutations,
  updateMutations,
} from "./mutations.js";

const MODE_INFO = {
  solo1: { label: "单人 · 1 名电脑", humans: 1, ais: 1 },
  solo2: { label: "单人 · 2 名电脑", humans: 1, ais: 2 },
  solo3: { label: "单人 · 3 名电脑", humans: 1, ais: 3 },
  duo: { label: "本地双人", humans: 2, ais: 0 },
  campaign: { label: "闯关模式", humans: 1, ais: 1 },
};

const MODE_ORDER = ["campaign", "solo1", "solo2", "solo3", "duo"];

export class Game {
  constructor(canvas, input, sfx, ui, progressStore = createCampaignProgressStore()) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.input = input;
    this.sfx = sfx;
    this.ui = ui;
    this.arena = createArena("rift");
    this.phase = "menu";
    this.mode = "solo2";
    this.round = 1;
    this.scores = {};
    this.matchOver = false;
    this.fighters = [];
    this.weapons = [];
    this.pickups = [];
    this.projectiles = [];
    this.explosions = [];
    this.particles = [];
    this.floaters = [];
    this.time = 0;
    this.countdown = 3;
    this.countdownLeft = 0;
    this.spawnTimer = 2.2;
    this.pickupTimer = 5.5;
    this.finishSlow = false;
    this.slowmoLeft = 0;
    this.paused = false;
    this.result = null;
    this.lastTs = 0;
    this.campaignStage = 0;
    this.forcedArenaId = null;
    this.forcedArenaTier = null;
    this.keepArena = false;
    this.difficultyId = loadDifficulty();
    this.lookP1 = loadLook("p1");
    this.lookP2 = loadLook("p2");
    this.settingsOpen = false;
    this.mutation = createMutationState();
    this.progress = progressStore || createCampaignProgressStore();
    // 进入普通模式对局后，菜单足迹区不再算“当前显示”，直到返回菜单。
    this.footprintIdle = true;
    this.syncFootprint();
  }

  setLook(slot, id) {
    if (slot === "p2") this.lookP2 = id;
    else this.lookP1 = id;
  }

  difficulty() {
    return difficultyById(this.difficultyId);
  }

  setDifficulty(id) {
    this.difficultyId = saveDifficulty(id);
    return this.difficulty();
  }

  aiLevel() {
    const base = this.difficulty().level;
    if (this.mode === "campaign") return campaignAiLevel(base, this.campaignStage);
    return base;
  }

  currentStage() {
    return CAMPAIGN_STAGES[this.campaignStage] || CAMPAIGN_STAGES[0];
  }

  modeInfo() {
    if (this.mode !== "campaign") return MODE_INFO[this.mode];
    const stage = this.currentStage();
    return {
      label: `闯关 ${this.campaignStage + 1}/${CAMPAIGN_STAGES.length}`,
      humans: 1,
      ais: stage.ais,
    };
  }

  startMode(mode) {
    if (!MODE_ORDER.includes(mode)) return false;
    this.mode = mode;
    this.round = 1;
    this.scores = {};
    this.matchOver = false;
    this.campaignStage = 0;
    this.forcedArenaId = null;
    this.keepArena = false;
    this.beginRound();
    return true;
  }

  // 从菜单按最高里程碑继续：只决定进入哪一关，本身从不写足迹。
  startFromFootprint() {
    const entry = this.footprintEntry();
    return this.startCampaignStage(entry.stageIndex);
  }

  // 从选关进入指定关卡（原始索引 0..7）；只定位，不写足迹。
  startCampaignStage(index) {
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= CAMPAIGN_STAGES.length) {
      return false;
    }
    this.mode = "campaign";
    this.round = 1;
    this.scores = {};
    this.matchOver = false;
    this.campaignStage = index;
    this.forcedArenaId = null;
    this.keepArena = false;
    this.beginRound();
    return true;
  }

  footprintSnapshot() {
    const snapshot = this.progress.snapshot();
    const state = this.footprintState(snapshot);
    const stageStates = this.footprintStageStates(snapshot, state);
    return {
      ...snapshot,
      state,
      stageIndex: this.footprintEntry(snapshot, state).stageIndex,
      stageStates,
      stageButtonLabels: CAMPAIGN_STAGES.map((stage, index) =>
        this.footprintStageLabel(index, stageStates[index], stage.name),
      ),
    };
  }

  footprintState(snapshot, mode = this.mode) {
    // 普通模式对局中菜单足迹区整体隐藏，显示状态无关紧要。
    if (mode !== "campaign" && !this.footprintIdle) return "hidden";
    if (!snapshot.readable) return "unavailable";
    if (snapshot.warning === "write-failed") return "unsaved";
    if (snapshot.warning === "corrupt") return "fresh";
    if (snapshot.cleared >= CAMPAIGN_STAGES.length) return "complete";
    if (snapshot.cleared > 0) return "active";
    return "fresh";
  }

  footprintEntry(snapshot = this.progress.snapshot(), state = this.footprintState(snapshot)) {
    const total = CAMPAIGN_STAGES.length;
    const cleared = snapshot.cleared;
    if (state === "complete") {
      return { stageIndex: 0, label: "重玩第1关" };
    }
    // 可用足迹（正常或仅会话）都从“下一个未通过关”继续；没有可读足迹只能从头开始。
    const stageIndex = Math.max(0, Math.min(total - 1, cleared));
    return { stageIndex, label: cleared > 0 ? "继续闯关" : "开始闯关" };
  }

  footprintStageStates(snapshot, state = this.footprintState(snapshot)) {
    const total = CAMPAIGN_STAGES.length;
    if (state === "unavailable") return CAMPAIGN_STAGES.map(() => "unknown");
    const cleared = snapshot.cleared;
    return CAMPAIGN_STAGES.map((stage, index) => {
      if (index < cleared) return "passed";
      if (cleared < total && index === cleared) return "next";
      return "open";
    });
  }

  footprintStageLabel(index, stageState, name = CAMPAIGN_STAGES[index].name) {
    const stageNo = index + 1;
    if (stageState === "passed") return `重玩第 ${stageNo} 关「${name}」，已通过`;
    if (stageState === "next") return `继续第 ${stageNo} 关「${name}」`;
    if (stageState === "open") return `提前挑战第 ${stageNo} 关「${name}」`;
    return `选择第 ${stageNo} 关「${name}」`;
  }

  // 报告当前足迹视图给界面；UI 未实现这些钩子时静默跳过。
  syncFootprint() {
    if (!this.ui) return;
    if (typeof this.ui.showFootprint === "function") this.ui.showFootprint(this.footprintSnapshot());
    if (
      this.mode === "campaign" &&
      this.result &&
      typeof this.ui.showFootprintResult === "function"
    ) {
      this.ui.showFootprintResult(this.footprintResultInfo());
    }
  }

  clearFootprint() {
    const result = this.progress.clear();
    this.syncFootprint();
    return result;
  }

  // 真实结算后的足迹提示：普通模式或菜单一律清空隐藏。
  footprintResultInfo() {
    const hidden = { show: false, progress: "", next: "", warning: "" };
    if (this.mode !== "campaign" || !this.result || this.result.kind === "round") return hidden;
    const total = CAMPAIGN_STAGES.length;
    const stageIndex = Math.max(0, Math.min(total - 1, this.campaignStage));
    const snapshot = this.progress.snapshot();
    const won = this.result.kind === "won" && this.result.stageIndex === stageIndex;
    const finalStage = won && stageIndex >= total - 1;
    // 下一步与 againBtn 本次实际动作一致：胜利前进一关，终关重玩第 1 关，失败留在本关。
    const nextIndex = won ? (stageIndex >= total - 1 ? 0 : stageIndex + 1) : stageIndex;
    return {
      ...hidden,
      show: true,
      progress: this.footprintProgressText(won, snapshot),
      next: finalStage
        ? `下一步：重玩第 ${nextIndex + 1} 关「${CAMPAIGN_STAGES[nextIndex].name}」`
        : won
          ? `下一步：进入第 ${nextIndex + 1} 关「${CAMPAIGN_STAGES[nextIndex].name}」`
          : `下一步：重试第 ${stageIndex + 1} 关「${CAMPAIGN_STAGES[stageIndex].name}」`,
      warning: this.footprintWarningText(snapshot, true),
    };
  }

  footprintProgressText(session, snapshot) {
    const cleared = snapshot.cleared;
    if (snapshot.readable && snapshot.warning === "none") {
      if (session) return `足迹已保存：${this.footprintSummaryText(cleared)}`;
      // 未通关（含刚失败/平局的 0/8）也走同一句「足迹未变」，不能落成“无可保存进度”。
      return `足迹未变：${this.footprintSummaryText(cleared)}`;
    }
    if (cleared > 0) return `本次进度：${this.footprintSessionText(cleared)}`;
    if (snapshot.readable && snapshot.warning === "corrupt") return "足迹未变：尚未通过关卡 · 0/8";
    return "本次进度：无可保存进度";
  }

  footprintSummaryText(cleared) {
    if (cleared >= CAMPAIGN_STAGES.length) return `八关已通关 · ${cleared}/${CAMPAIGN_STAGES.length}`;
    // 0/8 没有“最高通过第 0 关”这种说法。
    if (cleared <= 0) return `尚未通过关卡 · 0/${CAMPAIGN_STAGES.length}`;
    return `最高通过第 ${cleared} 关 · ${cleared}/${CAMPAIGN_STAGES.length}`;
  }

  footprintSessionText(cleared) {
    if (cleared >= CAMPAIGN_STAGES.length) return `八关全通过 · ${cleared}/${CAMPAIGN_STAGES.length}（未保存）`;
    return `最高通过第 ${cleared} 关 · ${cleared}/${CAMPAIGN_STAGES.length}（未保存）`;
  }

  footprintWarningText(snapshot, inResult) {
    if (snapshot.warning === "corrupt") {
      return "足迹记录异常，已按未通关显示；通过任意一关后将重新保存。";
    }
    if (snapshot.warning === "write-failed") {
      return "进度未能保存：仅本次打开页面有效，刷新后可能丢失。";
    }
    if (!snapshot.readable) {
      return inResult
        ? "足迹暂不可用：无法读取或保存本机进度，本次进度刷新后可能丢失。"
        : "足迹暂不可用：无法读取或保存本机进度，仍可自由选择关卡。";
    }
    return "";
  }

  chooseArena() {
    if (this.forcedArenaId) {
      const id = this.forcedArenaId;
      const tier = this.forcedArenaTier ?? 1;
      this.forcedArenaId = null;
      this.forcedArenaTier = null;
      return createArena(id, tier);
    }
    if (this.mode === "campaign") {
      const stage = this.currentStage();
      return createArena(stage.arenaId, stage.tier);
    }
    if (this.keepArena && this.arena) {
      this.keepArena = false;
      return createArena(this.arena.id, this.arena.tier ?? 1);
    }
    return createArena(pickArenaId(this.arena?.id), freeMapTier(this.round));
  }

  beginRound() {
    resetFighterIds();
    resetWeaponIds();
    resetPickupIds();
    this.input.resetFight();
    this.arena = this.chooseArena();
    const info = this.modeInfo();
    const fighters = [];
    const spawnOrder = [...this.arena.spawns];

    fighters.push(
      createFighter({
        name: "玩家1",
        color: COLORS.p1,
        x: spawnOrder[0].x,
        y: spawnOrder[0].y,
        isHuman: true,
        keys: P1_KEYS,
        look: this.lookP1,
      }),
    );

    if (info.humans === 2) {
      fighters.push(
        createFighter({
          name: "玩家2",
          color: COLORS.p2,
          x: spawnOrder[1].x,
          y: spawnOrder[1].y,
          isHuman: true,
          keys: P2_KEYS,
          look: this.lookP2,
        }),
      );
    }

    for (let i = 0; i < info.ais; i++) {
      const spawn = spawnOrder[info.humans + i] || spawnOrder[(i + 1) % spawnOrder.length];
      fighters.push(
        createFighter({
          name: `电脑${i + 1}`,
          color: COLORS.ai[i],
          x: spawn.x,
          y: spawn.y,
          isHuman: false,
          aiIndex: i,
          look: AI_LOOKS[i] || "helm",
        }),
      );
    }

    for (const fighter of fighters) {
      if (!(fighter.name in this.scores)) this.scores[fighter.name] = 0;
    }

    this.fighters = fighters;
    this.weapons = [];
    this.pickups = [];
    this.projectiles = [];
    this.explosions = [];
    this.particles = [];
    this.floaters = [];
    this.spawnTimer = 1.4;
    this.pickupTimer = 5.6;
    this.finishSlow = false;
    this.slowmoLeft = 0;
    this.phase = "countdown";
    this.countdown = 3;
    this.countdownLeft = 3;
    this.paused = false;
    this.result = null;
    this.ui.showMenu(false);
    this.ui.showPause(false);
    this.ui.showResult(false);
    this.ui.closeKnockSettings();
    const stageBit =
      this.mode === "campaign"
        ? ` · ${this.currentStage().name}`
        : ` · 第 ${this.round} 回合 · 先赢 ${MATCH_WINS} 回合`;
    const diffBit = this.mode === "duo" ? "" : ` · 难度 ${this.difficulty().name}`;
    this.ui.setMeta(`${info.label}${stageBit} · ${this.arena.name} · 地图${this.arena.tierName}${diffBit}`);
    this.ui.setHelp(this.mode);
    this.spawnWeapon();
    resetMutations(this);
    this.footprintIdle = false;
    this.syncFootprint();
    this.canvas.focus();
  }

  spawnPickup() {
    if (this.pickups.length >= MAX_PICKUPS_ON_MAP) return;
    const taken = [...this.weapons, ...this.pickups];
    const spots = this.arena.weaponSpots.filter(
      (spot) => !taken.some((item) => Math.hypot(item.x - spot.x, item.y - spot.y) < 40),
    );
    if (!spots.length) return;
    const spot = spots[Math.floor(Math.random() * spots.length)];
    this.pickups.push(createPickupDrop(randomPickupType(), spot.x, spot.y));
  }

  spawnWeapon() {
    if (this.weapons.length >= MAX_WEAPONS_ON_MAP) return;
    const spots = this.arena.weaponSpots.filter(
      (spot) => !this.weapons.some((w) => Math.hypot(w.x - spot.x, w.y - spot.y) < 40),
    );
    const spot = spots[Math.floor(Math.random() * spots.length)] || this.arena.weaponSpots[0];
    this.weapons.push(createWeaponDrop(randomWeaponType(), spot.x, spot.y));
  }

  // 武器超上限时只回收已落地、无拾取延迟、离所有人最远的闲置武器；
  // 飞行中/投掷中的武器不回收（宁可暂时超上限），避免凭空消失
  trimWeapons() {
    while (this.weapons.length > MAX_WEAPONS_ON_MAP) {
      const candidates = this.weapons.filter((w) => w.grounded && !w.thrown && w.pickupDelay <= 0);
      if (!candidates.length) return;
      let victim = null;
      let bestDist = -Infinity;
      for (const w of candidates) {
        const nearest = Math.min(
          ...this.fighters.filter((f) => f.alive).map((f) => Math.hypot(f.x + f.w / 2 - w.x, f.y + f.h / 2 - w.y)),
          Infinity,
        );
        if (nearest > bestDist) {
          bestDist = nearest;
          victim = w;
        }
      }
      this.weapons = this.weapons.filter((w) => w !== victim);
    }
  }

  addDrop(partial) {
    if (!partial) return;
    const drop = createWeaponDrop(partial.typeId, partial.x, partial.y);
    drop.ammo = partial.ammo;
    drop.vx = partial.vx || 0;
    drop.vy = partial.vy || 0;
    drop.pickupDelay = 0.5;
    drop.thrown = Boolean(partial.thrown);
    drop.ownerId = partial.ownerId ?? null;
    drop.ignoreFighterId = partial.ignoreFighterId ?? null;
    drop.throwDir = Math.sign(drop.vx) || 1;
    this.weapons.push(drop);
  }

  // 扔出的武器在落地前碰到对手：造成一次伤害和击退，然后落在附近，仍可捡起
  tryThrownWeaponHit(weapon) {
    if (!weapon.thrown || weapon.grounded) return false;
    const box = { x: weapon.x - 14, y: weapon.y - 10, w: 28, h: 22 };
    const victim = this.fighters.find(
      (f) => f.alive && f.id !== weapon.ownerId && rectsOverlap(box, { x: f.x, y: f.y, w: f.w, h: f.h }),
    );
    if (!victim) return false;
    weapon.thrown = false;
    const attacker = this.fighters.find((f) => f.id === weapon.ownerId) || null;
    const dir = weapon.vx < 0 ? -1 : weapon.vx > 0 ? 1 : weapon.throwDir || 1;
    const hit = applyHitFromThrownWeapon(victim, weapon, attacker, this.fighters);
    // 砸中后水平速度大幅减弱，略微向上弹起，落在被砸处附近
    weapon.vx = dir * Math.min(60, Math.abs(weapon.vx) * 0.25);
    weapon.vy = -150;
    weapon.grounded = false;
    weapon.ridingId = null;
    weapon.pickupDelay = Math.max(weapon.pickupDelay, 0.45);
    const cx = victim.x + victim.w / 2;
    if (hit) {
      this.sfx.hit();
      this.burst(weapon.x, weapon.y, victim.color, 7);
      this.floatText(cx, victim.y, this.hitLabel(victim, thrownHitDamage(weapon.typeId)), "#ffd0c8");
      if (victim.knockReduced) this.floatText(cx, victim.y - 16, "减震", "#d5e4f2");
      if (!victim.alive) this.onDeath(victim);
    } else {
      this.burst(weapon.x, weapon.y, "#7ad7ff", 5);
      if (victim.shieldFlash > 0.32) this.noteShields();
    }
    return true;
  }

  burst(x, y, color, n = 8) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 220,
        vy: (Math.random() - 0.8) * 180,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.5,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  floatText(x, y, text, color) {
    this.floaters.push({ x, y, text, color, life: 0.7 });
  }

  handleGlobalKeys() {
    if (this.settingsOpen) {
      if (this.input.wasPressed("Escape") || this.input.wasPressed("KeyP")) {
        this.ui.closeKnockSettings();
      }
      return;
    }
    if (this.input.wasPressed("Escape")) {
      this.returnToMenu();
      return;
    }
    if (this.phase === "menu") return;
    if (this.input.wasPressed("KeyP") && (this.phase === "fight" || this.phase === "countdown")) {
      this.paused = !this.paused;
      // 暂停切换时清掉未结算按键：恢复后不结算暂停前的攻击，
      // 暂停前 J + 恢复后 K 也不误判为同时按下抓取
      this.input.resetFight();
      this.ui.showPause(this.paused);
    }
    if (this.input.wasPressed("KeyR") && this.phase !== "menu") {
      if (this.matchOver) this.resetMatch();
      this.keepArena = this.mode !== "campaign";
      this.beginRound();
    }
  }

  returnToMenu() {
    this.phase = "menu";
    this.paused = false;
    this.finishSlow = false;
    this.slowmoLeft = 0;
    this.result = null;
    this.footprintIdle = true;
    this.ui.showMenu(true);
    this.ui.showPause(false);
    this.ui.showResult(false);
    if (typeof this.ui.showFootprintResult === "function") {
      this.ui.showFootprintResult(this.footprintResultInfo());
    }
    this.syncFootprint();
    this.ui.closeKnockSettings();
    this.ui.setMeta("准备开战");
    this.ui.setHelp("menu");
  }

  intentFor(fighter) {
    if (fighter.isHuman) return readHuman(this.input, fighter.keys, fighter);
    return thinkAi(
      fighter,
      this.fighters,
      this.weapons,
      this.arena,
      this.time,
      this.aiLevel(),
      this.pickups,
    );
  }

  carryRiders() {
    const byId = new Map(this.arena.platforms.map((p) => [p.id, p]));
    for (const fighter of this.fighters) {
      if (!fighter.alive || !fighter.ridingId) continue;
      const p = byId.get(fighter.ridingId);
      if (!p) continue;
      fighter.x += p.x - p.prevX;
      fighter.y += p.y - p.prevY;
    }
    for (const weapon of this.weapons) {
      if (!weapon.ridingId) continue;
      const p = byId.get(weapon.ridingId);
      if (!p) continue;
      weapon.x += p.x - p.prevX;
      weapon.y += p.y - p.prevY;
    }
    for (const pickup of this.pickups) {
      if (!pickup.ridingId) continue;
      const p = byId.get(pickup.ridingId);
      if (!p) continue;
      pickup.x += p.x - p.prevX;
      pickup.y += p.y - p.prevY;
    }
  }

  updateWeapons(dt) {
    const byId = new Map(this.arena.platforms.map((p) => [p.id, p]));
    for (const weapon of this.weapons) {
      weapon.pickupDelay = Math.max(0, weapon.pickupDelay - dt);

      const support = weapon.grounded && weapon.ridingId ? byId.get(weapon.ridingId) : null;
      const resting =
        support && weapon.x >= support.x && weapon.x <= support.x + support.w && Math.abs(weapon.vx) < 12;
      if (resting) {
        weapon.y = support.y - 8;
        weapon.vx = 0;
        weapon.vy = 0;
        continue;
      }

      if (support && weapon.x >= support.x && weapon.x <= support.x + support.w) {
        weapon.vx *= Math.max(0, 1 - 8 * dt);
        weapon.x += weapon.vx * dt;
        weapon.y = support.y - 8;
        weapon.vy = 0;
        if (weapon.x >= support.x && weapon.x <= support.x + support.w) {
          if (Math.abs(weapon.vx) < 12) weapon.vx = 0;
          continue;
        }
      }

      weapon.grounded = false;
      weapon.ridingId = null;
      const prevY = weapon.y;
      weapon.vy += 1500 * dt;
      weapon.x += weapon.vx * dt;
      weapon.y += weapon.vy * dt;
      weapon.vx *= Math.pow(0.98, dt * 60);

      if (this.tryThrownWeaponHit(weapon)) continue;

      if (weapon.vy < 0) continue;
      let landed = null;
      for (const p of this.arena.platforms) {
        if (weapon.x < p.x || weapon.x > p.x + p.w) continue;
        const rest = p.y - 8;
        const crossed = prevY <= rest + 4 && weapon.y >= rest;
        const settled = weapon.y >= rest && weapon.y <= p.y + 10;
        if ((crossed || settled) && (!landed || p.y < landed.y)) landed = p;
      }
      if (!landed) continue;
      weapon.y = landed.y - 8;
      weapon.vy = 0;
      weapon.vx *= 0.7;
      if (Math.abs(weapon.vx) < 18) weapon.vx = 0;
      weapon.grounded = true;
      weapon.ridingId = landed.id;
      // 落地后不再能砸人
      weapon.thrown = false;
    }
    this.weapons = this.weapons.filter(
      (w) =>
        w.y < lavaLevel(this) + 6 &&
        w.x > -40 &&
        w.x < VIEW_W + 40 &&
        !this.arena.spikes.some((s) => w.x > s.x && w.x < s.x + s.w && w.y > s.y && w.y < s.y + s.h + 8),
    );

    for (const fighter of this.fighters) {
      if (!fighter.alive || fighter.grabbedById) continue;
      const box = { x: fighter.x - 6, y: fighter.y, w: fighter.w + 12, h: fighter.h + 6 };
      // 刚换下/扔下/打空的武器：掉落者离开其判定框后才解除忽略，
      // 否则站在原地会在拾取延迟结束后自动换回去，形成乒乓
      for (const w of this.weapons) {
        if (w.ignoreFighterId === fighter.id && !rectsOverlap(box, { x: w.x - 14, y: w.y - 10, w: 28, h: 22 })) {
          w.ignoreFighterId = null;
        }
      }
      if (fighter.dropLock > 0) continue;
      const found = this.weapons.find(
        (w) =>
          w.pickupDelay <= 0 &&
          w.ignoreFighterId !== fighter.id &&
          rectsOverlap(box, { x: w.x - 14, y: w.y - 10, w: 28, h: 22 }),
      );
      if (found) {
        if (fighter.weapon) {
          // 持械走过另一把武器：自动换成地上那把，旧武器不算扔出，掉在原地并有短暂的拾取延迟
          this.addDrop(dropWeapon(fighter, false));
        }
        fighter.weapon = { typeId: found.typeId, ammo: found.ammo };
        this.weapons = this.weapons.filter((w) => w.id !== found.id);
        this.sfx.pickup();
        this.floatText(fighter.x + fighter.w / 2, fighter.y - 8, found.name, "#f0b35a");
      }
    }
  }

  updatePickups(dt) {
    const byId = new Map(this.arena.platforms.map((p) => [p.id, p]));
    for (const pickup of this.pickups) {
      pickup.pickupDelay = Math.max(0, pickup.pickupDelay - dt);

      const support = pickup.grounded && pickup.ridingId ? byId.get(pickup.ridingId) : null;
      const resting =
        support && pickup.x >= support.x && pickup.x <= support.x + support.w && Math.abs(pickup.vx) < 12;
      if (resting) {
        pickup.y = support.y - 8;
        pickup.vx = 0;
        pickup.vy = 0;
        continue;
      }

      if (support && pickup.x >= support.x && pickup.x <= support.x + support.w) {
        pickup.vx *= Math.max(0, 1 - 8 * dt);
        pickup.x += pickup.vx * dt;
        pickup.y = support.y - 8;
        pickup.vy = 0;
        if (pickup.x >= support.x && pickup.x <= support.x + support.w) {
          if (Math.abs(pickup.vx) < 12) pickup.vx = 0;
          continue;
        }
      }

      pickup.grounded = false;
      pickup.ridingId = null;
      const prevY = pickup.y;
      pickup.vy += 1500 * dt;
      pickup.x += pickup.vx * dt;
      pickup.y += pickup.vy * dt;
      pickup.vx *= Math.pow(0.98, dt * 60);

      if (pickup.vy < 0) continue;
      let landed = null;
      for (const p of this.arena.platforms) {
        if (pickup.x < p.x || pickup.x > p.x + p.w) continue;
        const rest = p.y - 8;
        const crossed = prevY <= rest + 4 && pickup.y >= rest;
        const settled = pickup.y >= rest && pickup.y <= p.y + 10;
        if ((crossed || settled) && (!landed || p.y < landed.y)) landed = p;
      }
      if (!landed) continue;
      pickup.y = landed.y - 8;
      pickup.vy = 0;
      pickup.vx *= 0.7;
      if (Math.abs(pickup.vx) < 18) pickup.vx = 0;
      pickup.grounded = true;
      pickup.ridingId = landed.id;
    }
    this.pickups = this.pickups.filter(
      (item) =>
        item.y < lavaLevel(this) + 6 &&
        item.x > -40 &&
        item.x < VIEW_W + 40 &&
        !this.arena.spikes.some((s) => item.x > s.x && item.x < s.x + s.w && item.y > s.y && item.y < s.y + s.h + 8),
    );

    for (const fighter of this.fighters) {
      if (!fighter.alive || fighter.grabbedById) continue;
      const box = { x: fighter.x - 6, y: fighter.y, w: fighter.w + 12, h: fighter.h + 6 };
      const found = this.pickups.find(
        (item) => item.pickupDelay <= 0 && rectsOverlap(box, { x: item.x - 12, y: item.y - 12, w: 24, h: 24 }),
      );
      if (!found) continue;
      const armorBefore = fighter.armor;
      applyPickup(fighter, found.typeId);
      this.pickups = this.pickups.filter((item) => item.id !== found.id);
      this.sfx.pickup();
      if (found.typeId === "armor") {
        const gained = Math.round(fighter.armor - armorBefore);
        this.floatText(
          fighter.x + fighter.w / 2,
          fighter.y - 8,
          gained > 0 ? `护甲 +${gained}` : "护甲已满",
          "#d5e4f2",
        );
      } else {
        this.floatText(fighter.x + fighter.w / 2, fighter.y - 8, found.name, "#9be7c4");
      }
    }
  }

  noteShields() {
    for (const fighter of this.fighters) {
      if (fighter.shieldFlash > 0.32) {
        this.floatText(fighter.x + fighter.w / 2, fighter.y - 4, "挡下", "#9fe7ff");
        this.burst(fighter.x + fighter.w / 2, fighter.y + 18, "#7ad7ff", 8);
        fighter.shieldFlash = 0.32;
      }
    }
  }

  explode(shot) {
    const radius = shot.blastRadius || 96;
    this.explosions.push({ x: shot.x, y: shot.y, radius, life: 0.28, maxLife: 0.28 });
    this.burst(shot.x, shot.y, "#ffb15a", 16);
    this.sfx.hit();
    const attacker = this.fighters.find((f) => f.id === shot.ownerId) || null;
    for (const fighter of this.fighters) {
      if (!fighter.alive) continue;
      const cx = fighter.x + fighter.w / 2;
      const cy = fighter.y + fighter.h / 2;
      const dx = cx - shot.x;
      const dy = cy - shot.y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) continue;
      const falloff = 1 - dist / radius;
      const damage = Math.max(6, Math.round(shot.blastDamage * (0.45 + falloff * 0.55)));
      const knock = shot.blastKnock * (0.4 + falloff * 0.6);
      let dirX = dx;
      let dirY = dy;
      if (dist < 10) {
        dirX = shot.vx || (fighter.facing || 1);
        dirY = -0.35;
      }
      const len = Math.hypot(dirX, dirY) || 1;
      const knockX = (dirX / len) * knock;
      const knockY = (dirY / len) * knock * 0.55 - 180 * falloff;
      const credit = fighter.id === shot.ownerId ? null : attacker;
      if (applyBlastHit(fighter, credit, damage, knockX, knockY, this.fighters)) {
        this.floatText(cx, fighter.y, this.hitLabel(fighter, damage), "#ffd0c8");
        if (fighter.knockReduced) this.floatText(cx, fighter.y - 16, "减震", "#d5e4f2");
        if (!fighter.alive) this.onDeath(fighter);
      } else if (fighter.shieldFlash > 0.32) {
        this.noteShields();
      }
    }
    // 爆炸把范围内地上的武器炸飞：武器不消失，落到别处后还能捡
    for (const weapon of this.weapons) {
      if (!weapon.grounded) continue;
      const dx = weapon.x - shot.x;
      const dy = weapon.y - shot.y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) continue;
      const falloff = 1 - dist / radius;
      const dir = Math.abs(dx) < 1 ? 0 : Math.sign(dx);
      weapon.vx = dir * (40 + 100 * falloff);
      weapon.vy = -(300 + 200 * falloff) * (dir === 0 ? 1.1 : 1);
      weapon.grounded = false;
      weapon.ridingId = null;
      weapon.thrown = false;
      weapon.pickupDelay = Math.max(weapon.pickupDelay, 0.3);
    }
  }

  updateProjectiles(dt) {
    const next = [];
    for (const shot of this.projectiles) {
      const speed = Math.hypot(shot.vx, shot.vy);
      const steps = Math.max(1, Math.min(10, Math.ceil((speed * dt) / 8)));
      const stepDt = dt / steps;
      let gone = false;
      for (let step = 0; step < steps && !gone; step++) {
        shot.life -= stepDt;
        shot.armed = Math.max(0, (shot.armed || 0) - stepDt);
        if (shot.gravity) shot.vy += shot.gravity * stepDt;
        const prevX = shot.x;
        const prevY = shot.y;
        shot.x += shot.vx * stepDt;
        shot.y += shot.vy * stepDt;
        const explosive = shot.kind === "grenade" || shot.kind === "rocket";
        if (shot.life <= 0) {
          if (explosive) this.explode(shot);
          gone = true;
          break;
        }
        if (shot.x < -20 || shot.x > VIEW_W + 20 || shot.y < -20 || shot.y > VIEW_H + 20) {
          gone = true;
          break;
        }

        const ignoreWorld = explosive && shot.armed > 0;
        let blockedBy = null;
        if (!ignoreWorld) {
          for (const p of this.arena.platforms) {
            if (shot.x >= p.x && shot.x <= p.x + p.w && shot.y >= p.y && shot.y <= p.y + p.h) {
              blockedBy = p;
              break;
            }
          }
        }
        if (blockedBy) {
          if (shot.kind === "grenade") {
            // 按进入方向处理：顶面弹跳、底面反弹向下、侧面反转水平速度。
            // 旧实现一律上移+反转 vy，横撞侧面会沿平台内部爬墙穿过去
            const p = blockedBy;
            if (prevY <= p.y && shot.vy >= 0) {
              shot.y = p.y - 1;
              shot.vy = -Math.abs(shot.vy) * 0.42;
              shot.vx *= 0.7;
              if (Math.abs(shot.vy) < 50) shot.vy = 0;
            } else if (prevY >= p.y + p.h && shot.vy <= 0) {
              shot.y = p.y + p.h + 1;
              shot.vy = Math.abs(shot.vy) * 0.42;
              shot.vx *= 0.85;
            } else if (prevX <= p.x || prevX >= p.x + p.w) {
              shot.x = prevX <= p.x ? p.x - 1 : p.x + p.w + 1;
              shot.vx = -shot.vx * 0.55;
              shot.vy *= 0.85;
            } else {
              // 已深在平台内部（保险期结束时正好在里面）：推出到最近的表面
              const dists = [
                { d: shot.y - p.y, apply: () => { shot.y = p.y - 1; shot.vy = -Math.abs(shot.vy) * 0.42; } },
                { d: p.y + p.h - shot.y, apply: () => { shot.y = p.y + p.h + 1; shot.vy = Math.abs(shot.vy) * 0.42; } },
                { d: shot.x - p.x, apply: () => { shot.x = p.x - 1; shot.vx = -Math.abs(shot.vx) * 0.55; } },
                { d: p.x + p.w - shot.x, apply: () => { shot.x = p.x + p.w + 1; shot.vx = Math.abs(shot.vx) * 0.55; } },
              ];
              dists.sort((a, b) => a.d - b.d)[0].apply();
            }
            break;
          }
          if (shot.kind === "rocket") {
            this.explode(shot);
            gone = true;
            break;
          }
          this.burst(shot.x, shot.y, "#d7c4a0", 4);
          gone = true;
          break;
        }

        // armed 保险期只跳过平台碰撞（防刚发射就撞墙），敌人判定照常，
        // 否则贴脸发射的火箭/手雷会整个穿过相邻敌人；保险期内只排除发射者本人
        let hit = false;
        for (const fighter of this.fighters) {
          if (!fighter.alive) continue;
          if (fighter.id === shot.ownerId && (!explosive || shot.armed > 0)) continue;
          if (
            shot.x >= fighter.x &&
            shot.x <= fighter.x + fighter.w &&
            shot.y >= fighter.y &&
            shot.y <= fighter.y + fighter.h
          ) {
            if (explosive) {
              this.explode(shot);
            } else {
              const attacker = this.fighters.find((f) => f.id === shot.ownerId);
              if (applyHitFromProjectile(fighter, shot, attacker, this.fighters)) {
                this.sfx.hit();
                this.burst(shot.x, shot.y, fighter.color, 7);
                this.floatText(fighter.x + fighter.w / 2, fighter.y, this.hitLabel(fighter, shot.damage), "#ffd0c8");
        if (fighter.knockReduced) this.floatText(fighter.x + fighter.w / 2, fighter.y - 16, "减震", "#d5e4f2");
                if (!fighter.alive) this.onDeath(fighter);
              } else if (fighter.shieldFlash > 0.32) {
                this.noteShields();
              }
            }
            hit = true;
            break;
          }
        }
        if (hit) {
          gone = true;
          break;
        }
      }
      if (!gone) next.push(shot);
    }
    this.projectiles = next;
    for (const blast of this.explosions) blast.life -= dt;
    this.explosions = this.explosions.filter((blast) => blast.life > 0);
  }

  onDeath(fighter) {
    this.sfx.die();
    this.burst(fighter.x + fighter.w / 2, fighter.y + fighter.h / 2, fighter.color, 14);
    this.floatText(fighter.x + fighter.w / 2, fighter.y, "淘汰", "#ff6b57");
    const drop = killFighter(fighter, this.fighters) || dropWeapon(fighter, false);
    this.addDrop(drop);
  }

  updateCorpses(dt) {
    for (const fighter of this.fighters) {
      if (fighter.alive) continue;
      fighter.deathTimer += dt;
      fighter.vy = Math.min(980, fighter.vy + 1750 * dt);
      fighter.x += fighter.vx * dt;
      fighter.y += fighter.vy * dt;
      fighter.vx *= 0.985;
      fighter.rot += dt * 8 * (fighter.facing || 1);
    }
  }

  checkHazards() {
    for (const fighter of this.fighters) {
      if (!fighter.alive) continue;
      const feet = fighter.y + fighter.h;
      const cx = fighter.x + fighter.w / 2;
      const body = { x: fighter.x, y: fighter.y, w: fighter.w, h: fighter.h };
      const hitSpike = this.arena.spikes.some((s) => rectsOverlap(body, s));
      if (feet >= lavaLevel(this) || fighter.y > KILL_BOTTOM || cx < KILL_LEFT || cx > KILL_RIGHT || hitSpike) {
        fighter.alive = false;
        fighter.hp = 0;
        this.onDeath(fighter);
      }
    }
  }

  showEnd(title, text, againLabel) {
    this.result = { title, text, againLabel, kind: "round", stageIndex: this.campaignStage };
    this.phase = "result";
    this.ui.showResult(true, title, text, againLabel);
    this.ui.setMeta(`${this.modeInfo().label} · ${title}`);
  }

  checkRoundEnd() {
    const living = this.fighters.filter((f) => f.alive);
    if (living.length > 1) return;
    if (!this.finishSlow) {
      this.finishSlow = true;
      this.slowmoLeft = FINISH_SLOW_TIME;
      return;
    }
    if (this.slowmoLeft > 0) return;
    const winner = living[0] || null;
    if (winner) this.scores[winner.name] = (this.scores[winner.name] || 0) + 1;
    const humanWon = Boolean(winner && winner.isHuman);

    if (this.mode === "campaign") {
      const stageNo = this.campaignStage + 1;
      const total = CAMPAIGN_STAGES.length;
      // 唯一写足迹的时机：真实闯关结算里玩家取胜。失败、同归于尽、普通模式都不写。
      if (humanWon) this.progress.recordClear(this.campaignStage);
      if (humanWon && this.campaignStage >= total - 1) {
        this.showEnd("闯关完成", `你通过了全部 ${total} 关。`, "再闯一次");
        this.result.kind = "won";
        this.sfx.win();
        this.phase = "complete";
        this.syncFootprint();
        return;
      }
      if (humanWon) {
        this.showEnd(
          "本关通过",
          `第 ${stageNo}/${total} 关「${this.currentStage().name}」完成。`,
          "下一关",
        );
        this.result.kind = "won";
        this.sfx.win();
        this.syncFootprint();
        return;
      }
      this.showEnd(
        "本关失败",
        winner ? `${winner.name} 赢下了这一关。可以重试本关。` : "同归于尽。可以重试本关。",
        "重试本关",
      );
      this.result.kind = "lost";
      this.syncFootprint();
      return;
    }

    const scoreLine = this.fighters.map((f) => `${f.name} ${this.scores[f.name] || 0}`).join("  ·  ");
    const matchWinner = this.fighters.find((f) => (this.scores[f.name] || 0) >= MATCH_WINS) || null;
    if (matchWinner) {
      this.matchOver = true;
      this.showEnd(
        `${matchWinner.name} 赢得本场`,
        `先赢满 ${MATCH_WINS} 回合。最终比分：${scoreLine}`,
        "再开一场",
      );
      this.sfx.win();
      return;
    }

    let title = "回合结束";
    let text = "";
    if (!winner) {
      title = "同归于尽";
      text = "所有人都掉下去了。按再来一回合继续。";
    } else if (this.mode === "duo") {
      title = `${winner.name} 获胜`;
      text = `${winner.name} 成为最后站着的人。`;
    } else if (humanWon) {
      title = "胜利";
      text = "你是最后站着的火柴人。";
    } else {
      title = "失败";
      text = `${winner.name} 赢下了这一回合。`;
    }
    this.showEnd(title, `${text}  比分：${scoreLine}`, "再来一回合");
    if (humanWon || (this.mode === "duo" && winner)) this.sfx.win();
    this.round += 1;
  }

  resetMatch() {
    this.round = 1;
    this.scores = {};
    this.matchOver = false;
  }

  continueAfterResult() {
    if (this.mode === "campaign") {
      if (this.phase === "complete") {
        this.campaignStage = 0;
        this.beginRound();
        return;
      }
      const humanWon = this.fighters.some((f) => f.isHuman && f.alive);
      if (humanWon) this.campaignStage += 1;
      this.beginRound();
      return;
    }
    if (this.matchOver) this.resetMatch();
    this.beginRound();
  }

  stepFight(dt) {
    updateMutations(this, dt);
    updateArenaMotion(this.arena, dt);
    this.carryRiders();

    applyWindToFighters(this, dt);
    for (const fighter of this.fighters) {
      if (!fighter.alive) continue;
      const intent = this.intentFor(fighter);
      applyIntent(fighter, intent, dt);

      if (fighter.pendingDrop) this.addDrop(dropWeapon(fighter, false));

      if (intent.dropWeapon) {
        const canAct = fighter.alive && fighter.stun <= 0 && fighter.attackCd <= 0 && !fighter.grabbedById;
        if (canAct) {
          if (fighter.grabbingId) {
            // 正抓着人并按住下时按踢击：向下投掷这个人，不扔武器
            const before = this.fighters.map((f) => ({ hp: f.hp, armor: f.armor }));
            releaseGrab(fighter, this.fighters, true);
            fighter.attackCd = Math.max(fighter.attackCd, 0.34);
            this.noteHits(before, fighter);
            this.noteShields();
          } else if (fighter.weapon) {
            // 先按住下再按踢击：扔出当前武器；空手时什么也不做
            this.addDrop(dropWeapon(fighter, true));
          }
        }
      }
      if (intent.grab) {
        if (fighter.grabbingId) {
          const before = this.fighters.map((f) => ({ hp: f.hp, armor: f.armor }));
          releaseGrab(fighter, this.fighters, true);
          // 抓取键投掷和拳/踢投掷一样设冷却，防连抓连投
          fighter.attackCd = Math.max(fighter.attackCd, 0.3);
          this.noteHits(before, fighter);
          this.noteShields();
        } else tryGrab(fighter, this.fighters);
      }
      if (intent.kick) {
        const before = this.fighters.map((f) => ({ hp: f.hp, armor: f.armor }));
        tryKick(fighter, this.fighters);
        this.noteHits(before, fighter);
        this.noteShields();
      }
      const holdingGun =
        intent.attackHeld && fighter.weapon && isHoldFireWeapon(fighter.weapon.typeId) && fighter.weapon.ammo > 0;
      if (intent.attack || holdingGun) {
        const before = this.fighters.map((f) => ({ hp: f.hp, armor: f.armor }));
        const shots = tryUseWeapon(fighter, this.fighters, this.projectiles);
        if (shots.length) {
          this.projectiles.push(...shots);
          this.sfx.shoot();
        } else if (intent.attack && (fighter.weapon || fighter.punchAnim > 0 || fighter.swingAnim > 0)) {
          this.sfx.punch();
        }
        this.noteHits(before, fighter);
        this.noteShields();
        if (fighter.pendingDrop) this.addDrop(dropWeapon(fighter, false));
      }
    }

    attachGrabbed(this.fighters);
    for (const fighter of this.fighters) integrateFighter(fighter, this.arena.platforms, dt);
    separateFighters(this.fighters);
    attachGrabbed(this.fighters);
    applyWindToGroundWalk(this, dt);
    this.updateWeapons(dt);
    this.updatePickups(dt);
    applyWindToProjectiles(this, dt);
    this.updateProjectiles(dt);
    this.checkHazards();
    this.updateCorpses(dt);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWeapon();
      this.spawnTimer = WEAPON_SPAWN_INTERVAL;
    }
    this.trimWeapons();

    this.pickupTimer -= dt;
    if (this.pickupTimer <= 0) {
      this.spawnPickup();
      this.pickupTimer = PICKUP_SPAWN_INTERVAL;
    }

    this.checkRoundEnd();
  }

  hitLabel(fighter, fallback) {
    const armorLost = Math.round(fighter.hitArmor || 0);
    const hpLost = Math.round(fighter.hitHp || 0);
    if (armorLost > 0 && hpLost > 0) return `甲-${armorLost} -${hpLost}`;
    if (armorLost > 0) return `甲-${armorLost}`;
    if (hpLost > 0) return `-${hpLost}`;
    return `-${fallback}`;
  }

  noteHits(before, attacker) {
    this.fighters.forEach((fighter, i) => {
      const hpLost = before[i].hp - fighter.hp;
      const armorLost = before[i].armor - fighter.armor;
      if (hpLost > 0 || armorLost > 0.05) {
        this.sfx.hit();
        this.burst(fighter.x + fighter.w / 2, fighter.y + 20, fighter.color, 6);
        this.floatText(fighter.x + fighter.w / 2, fighter.y, this.hitLabel(fighter, hpLost || armorLost), "#ffd0c8");
        if (fighter.knockReduced) this.floatText(fighter.x + fighter.w / 2, fighter.y - 16, "减震", "#d5e4f2");
        if (!fighter.alive) this.onDeath(fighter);
      }
    });
    if (attacker.punchAnim > 0 || attacker.kickAnim > 0) this.sfx.punch();
  }

  updateFx(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 400 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= 28 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  update(dt) {
    this.input.frame(dt);
    this.time += dt;
    this.handleGlobalKeys();
    if (this.phase === "menu" || this.paused) return;

    if (this.phase === "countdown") {
      this.countdownLeft -= dt;
      this.countdown = Math.max(0, Math.ceil(this.countdownLeft));
      updateArenaMotion(this.arena, dt);
      this.carryRiders();
      for (const fighter of this.fighters) integrateFighter(fighter, this.arena.platforms, dt);
      if (this.countdownLeft <= -0.45) this.phase = "fight";
      this.updateFx(dt);
      return;
    }

    if (this.phase === "fight") this.stepFight(dt);
    if (this.phase === "result" || this.phase === "complete") this.updateCorpses(dt);
    this.updateFx(dt);
  }

  draw() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.phase === "menu") {
      renderMenuBackdrop(ctx, this.time);
      return;
    }
    const info = this.modeInfo();
    renderGame(ctx, {
      time: this.time,
      arena: this.arena,
      fighters: this.fighters,
      weapons: this.weapons,
      pickups: this.pickups,
      slowmo: this.slowmoLeft > 0,
      projectiles: this.projectiles,
      explosions: this.explosions,
      particles: this.particles,
      floaters: this.floaters,
      phase: this.phase === "complete" ? "result" : this.phase,
      countdown: this.countdown,
      paused: this.paused,
      scores: this.scores,
      round: Math.max(1, this.phase === "result" && !this.matchOver ? this.round - 1 : this.round),
      modeLabel: info.label,
      weaponsLeft: this.weapons.length,
      arenaName: this.arena.name,
      arenaTierName: this.arena.tierName,
      difficultyName: this.mode === "duo" ? "" : this.difficulty().name,
      campaign:
        this.mode === "campaign"
          ? {
              stage: this.campaignStage + 1,
              total: CAMPAIGN_STAGES.length,
              name: this.currentStage().name,
              hint: this.currentStage().hint,
            }
          : null,
    });
    drawMutations(ctx, this);
  }

  frame(ts) {
    if (!this.lastTs) this.lastTs = ts;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    let step = Math.min(dt, 1 / 30);
    if (this.phase === "fight" && this.slowmoLeft > 0 && !this.paused) {
      this.slowmoLeft = Math.max(0, this.slowmoLeft - step);
      step *= FINISH_SLOW_SCALE;
    }
    this.update(step);
    this.input.endFrame();
    this.draw();
  }

  snapshot() {
    return {
      phase: this.phase,
      mode: this.mode,
      mutation: mutationSnapshot(this),
      round: this.round,
      paused: this.paused,
      arena: this.arena.name,
      arenaId: this.arena.id,
      arenaTier: this.arena.tier,
      arenaTierName: this.arena.tierName,
      difficulty: this.difficultyId,
      difficultyName: this.difficulty().name,
      aiLevel: this.mode === "duo" ? 0 : this.aiLevel(),
      campaignStage: this.mode === "campaign" ? this.campaignStage + 1 : null,
      platformWidth: this.arena.platforms.reduce((sum, p) => sum + p.w, 0),
      moverSpeed: this.arena.platforms.filter((p) => p.move).reduce((sum, p) => sum + p.move.speed, 0),
      spikeWidth: this.arena.spikes.reduce((sum, s) => sum + s.w, 0),
      fighters: this.fighters.map((f) => ({
        name: f.name,
        alive: f.alive,
        hp: f.hp,
        armor: +f.armor.toFixed(2),
        x: Math.round(f.x),
        y: Math.round(f.y),
        weapon: f.weapon ? f.weapon.typeId : null,
        ammo: f.weapon && Number.isFinite(f.weapon.ammo) ? f.weapon.ammo : null,
        grabbing: Boolean(f.grabbingId),
        aim: f.aim,
        onOneWay: f.onOneWay,
        look: f.look,
        haste: +f.haste.toFixed(2),
        shield: f.shield,
        jetpack: +f.jetpack.toFixed(2),
        jetFuel: f.jetFuel,
        vx: Math.round(f.vx),
      })),
      weapons: this.weapons.map((w) => w.typeId),
      pickups: this.pickups.map((p) => p.typeId),
      knockback: knockbackValues(),
      slowmoLeft: +this.slowmoLeft.toFixed(2),
      finishSlow: this.finishSlow,
      projectiles: this.projectiles.map((p) => ({
        x: Math.round(p.x),
        y: Math.round(p.y),
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        kind: p.kind,
      })),
      explosions: this.explosions.length,
      spikes: this.arena.spikes.length,
      moving: this.arena.platforms.filter((p) => p.move).length,
      scores: { ...this.scores },
      matchOver: this.matchOver,
      matchWins: MATCH_WINS,
      result: this.result,
    };
  }
}

export { MODE_INFO, CAMPAIGN_STAGES };
