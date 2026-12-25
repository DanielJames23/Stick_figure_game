const PREVENT = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "Tab",
]);

// 攻击键和踢击键在这个时间窗内先后按下，算作同时按下（抓取），不会先出拳或先踢
export const GRAB_CHORD_WINDOW = 0.08;

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.clock = 0;
    this.pressSeq = 0;
    this.pressOrder = new Map();
    this.pending = new Map();
    this.actions = new Map();
    this._onDown = (event) => {
      if (PREVENT.has(event.code) || event.key === " ") event.preventDefault();
      if (!this.down.has(event.code)) {
        this.pressed.add(event.code);
        this.pressSeq += 1;
        this.pressOrder.set(event.code, this.pressSeq);
      }
      this.down.add(event.code);
    };
    this._onUp = (event) => {
      this.down.delete(event.code);
    };
    this._onBlur = () => {
      this.down.clear();
      this.resetFight();
    };
    window.addEventListener("keydown", this._onDown);
    window.addEventListener("keyup", this._onUp);
    window.addEventListener("blur", this._onBlur);
  }

  isDown(code) {
    return this.down.has(code);
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  anyDown(codes) {
    return codes.some((code) => this.down.has(code));
  }

  anyPressed(codes) {
    return codes.some((code) => this.pressed.has(code));
  }

  endFrame() {
    this.pressed.clear();
  }

  _state(keys) {
    let state = this.pending.get(keys);
    if (!state) {
      state = {
        keys,
        attackAt: null,
        kickAt: null,
        kickDrop: false,
        attackCommitted: false,
        attackHoldBlocked: false,
        downLast: false,
      };
      this.pending.set(keys, state);
    }
    return state;
  }

  _actions(keys) {
    let actions = this.actions.get(keys);
    if (!actions) {
      actions = { attack: false, kick: false, grab: false, dropWeapon: false };
      this.actions.set(keys, actions);
    }
    return actions;
  }

  // 每个游戏帧开始时推进输入时钟并清空上一帧动作；单键在 readHuman 里到时间窗后结算
  frame(dt) {
    this.clock += Math.max(0, dt);
    this.actions.clear();
  }

  // 新回合/失焦时清掉还没结算的按键
  resetFight() {
    this.pending.clear();
    this.actions.clear();
  }
}

export const P1_KEYS = {
  left: ["KeyA"],
  right: ["KeyD"],
  jump: ["KeyW", "Space"],
  aimUp: ["KeyW"],
  down: ["KeyS"],
  attack: ["KeyJ", "KeyF"],
  kick: ["KeyK", "KeyG"],
};

export const P2_KEYS = {
  left: ["ArrowLeft"],
  right: ["ArrowRight"],
  jump: ["ArrowUp"],
  aimUp: ["ArrowUp"],
  down: ["ArrowDown"],
  attack: ["Numpad1", "Digit1"],
  kick: ["Numpad2", "Digit2"],
};

function firstPressOrder(input, codes) {
  let best = Infinity;
  for (const code of codes) {
    if (input.wasPressed(code)) best = Math.min(best, input.pressOrder.get(code) ?? Infinity);
  }
  return best;
}

export function readHuman(input, keys, fighter = null) {
  const state = input._state(keys);
  const attackNow = input.anyDown(keys.attack);
  const kickNow = input.anyDown(keys.kick);
  const downNow = input.anyDown(keys.down);
  if (!attackNow) {
    state.attackCommitted = false;
    state.attackHoldBlocked = false;
  }

  const attackPressed = input.anyPressed(keys.attack);
  const kickPressed = input.anyPressed(keys.kick);
  if (attackPressed && state.attackAt === null) state.attackAt = input.clock;
  if (kickPressed && state.kickAt === null) {
    state.kickAt = input.clock;
    // 必须先按住下、再按踢击才算扔武器；先按踢击再按下仍然是普通踢击
    const downOrder = firstPressOrder(input, keys.down);
    const downFirst =
      state.downLast || (downOrder !== Infinity && downOrder < firstPressOrder(input, keys.kick));
    state.kickDrop = downNow && downFirst;
  }

  const actions = input._actions(keys);
  if (state.attackAt !== null && state.kickAt !== null) {
    // 同时按攻击和踢击：抓取。即使这时按着下也优先算抓取
    state.attackAt = null;
    state.kickAt = null;
    state.kickDrop = false;
    state.attackCommitted = false;
    actions.grab = true;
  }

  // 单键要等到时间窗结束才出招：短按即使已经松开也照样结算；期间另一键按下则改为抓取
  if (state.attackAt !== null && input.clock - state.attackAt >= GRAB_CHORD_WINDOW - 1e-9) {
    state.attackAt = null;
    state.attackCommitted = true;
    actions.attack = true;
  }
  if (state.kickAt !== null && input.clock - state.kickAt >= GRAB_CHORD_WINDOW - 1e-9) {
    const drop = state.kickDrop;
    state.kickAt = null;
    state.kickDrop = false;
    if (drop) actions.dropWeapon = true;
    else actions.kick = true;
  }

  // 抓着人时按攻击键是扔人，按住不放不应在扔完后自动接着连射
  if (fighter && actions.attack && fighter.grabbingId) state.attackHoldBlocked = true;

  const intent = {
    left: input.anyDown(keys.left),
    right: input.anyDown(keys.right),
    jump: input.anyDown(keys.jump) || input.anyPressed(keys.jump),
    jumpPressed: input.anyPressed(keys.jump),
    down: downNow,
    dropThrough: downNow && !attackNow && !kickNow,
    aimUp: input.anyDown(keys.aimUp),
    aimDown: downNow,
    attack: Boolean(actions.attack),
    attackHeld: attackNow && state.attackCommitted && !state.attackHoldBlocked,
    kick: Boolean(actions.kick),
    grab: Boolean(actions.grab),
    dropWeapon: Boolean(actions.dropWeapon),
  };
  state.downLast = downNow;
  return intent;
}
