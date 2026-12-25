const PREVENT = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "Tab",
]);

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this._onDown = (event) => {
      if (PREVENT.has(event.code) || event.key === " ") event.preventDefault();
      if (!this.down.has(event.code)) this.pressed.add(event.code);
      this.down.add(event.code);
    };
    this._onUp = (event) => {
      this.down.delete(event.code);
    };
    this._onBlur = () => {
      this.down.clear();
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
}

export const P1_KEYS = {
  left: ["KeyA"],
  right: ["KeyD"],
  jump: ["KeyW", "Space"],
  aimUp: ["KeyW"],
  down: ["KeyS"],
  attack: ["KeyJ", "KeyF"],
  kick: ["KeyK", "KeyG"],
  grab: ["KeyL", "KeyH"],
  dropWeapon: ["KeyQ"],
};

export const P2_KEYS = {
  left: ["ArrowLeft"],
  right: ["ArrowRight"],
  jump: ["ArrowUp"],
  aimUp: ["ArrowUp"],
  down: ["ArrowDown"],
  attack: ["Numpad1", "Digit1"],
  kick: ["Numpad2", "Digit2"],
  grab: ["Numpad3", "Digit3"],
  dropWeapon: ["Numpad0", "Digit0", "NumpadDecimal"],
};

export function readHuman(input, keys) {
  const attackHeld = input.anyDown(keys.attack);
  const kickHeld = input.anyDown(keys.kick);
  return {
    left: input.anyDown(keys.left),
    right: input.anyDown(keys.right),
    jump: input.anyDown(keys.jump) || input.anyPressed(keys.jump),
    jumpPressed: input.anyPressed(keys.jump),
    down: input.anyDown(keys.down),
    dropThrough: input.anyDown(keys.down) && !attackHeld && !kickHeld,
    aimUp: input.anyDown(keys.aimUp),
    aimDown: input.anyDown(keys.down),
    attack: input.anyPressed(keys.attack),
    attackHeld: input.anyDown(keys.attack),
    kick: input.anyPressed(keys.kick),
    grab: input.anyPressed(keys.grab),
    dropWeapon: input.anyPressed(keys.dropWeapon),
  };
}
