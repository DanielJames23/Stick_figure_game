import { Game } from "./game.js";
import { Input } from "./input.js";
import { Sfx } from "./audio.js";
import { loadLook, saveLook } from "./constants.js";
import {
  KNOCK_CONTROLS,
  KNOCK_MAX,
  KNOCK_MIN,
  KNOCK_STEP,
  knockbackValues,
  loadKnockback,
  resetKnockback,
  saveKnockback,
} from "./knockback.js";

const canvas = document.getElementById("game");
const menu = document.getElementById("menu");
const pause = document.getElementById("pause");
const knockPanel = document.getElementById("knockPanel");
const knockList = document.getElementById("knockList");
const result = document.getElementById("result");
const resultTitle = document.getElementById("resultTitle");
const resultText = document.getElementById("resultText");
const againBtn = document.getElementById("againBtn");
const topMeta = document.getElementById("topMeta");
const helpbar = document.getElementById("helpbar");

const HELP = {
  menu: "玩家1：A/D 移动 · W/空格 跳跃 · S 落下 · J 攻击（拿枪或火箭筒可按住连射） · K 踢 · L 抓/投 · 按住 W/S 瞄准 · Q 丢弃武器　|　R 重开 · P 暂停 · Esc 菜单",
  solo: "玩家1：A/D 移动 · W/空格 跳跃 · S 落下 · J 攻击（拿枪或火箭筒可按住连射） · K 踢 · L 抓/投 · 按住 W/S 瞄准 · Q 丢弃武器　|　R 重开 · P 暂停 · Esc 菜单",
  duo: "玩家1：A/D · W/空格跳 · S 落下 · J 攻击（拿枪或火箭筒可按住连射） · K 踢 · L 抓/投 · Q 丢弃　|　玩家2：方向键移动/跳跃/落下 · 小键盘或主键盘 1 攻击 · 2 踢 · 3 抓/投 · 0 丢弃　|　R 重开 · P 暂停",
  campaign:
    "闯关：A/D 移动 · W/空格 跳跃 · S 落下 · J 攻击（拿枪或火箭筒可按住连射） · K 踢 · L 抓/投 · 按住 W/S 瞄准 · Q 丢弃武器　|　R 重试本关 · P 暂停 · Esc 菜单",
};

const input = new Input();
const sfx = new Sfx();

const ui = {
  showMenu(show) {
    menu.classList.toggle("hidden", !show);
  },
  showPause(show) {
    pause.classList.toggle("hidden", !show);
  },
  closeKnockSettings() {
    knockPanel.classList.add("hidden");
    if (game) game.settingsOpen = false;
    if (!game) return;
    if (game.phase === "menu") menu.classList.remove("hidden");
    else if (game.paused) pause.classList.remove("hidden");
  },
  showResult(show, title, text, againLabel) {
    result.classList.toggle("hidden", !show);
    if (title) resultTitle.textContent = title;
    if (text) resultText.textContent = text;
    if (againLabel) againBtn.textContent = againLabel;
  },
  setMeta(text) {
    topMeta.textContent = text;
  },
  setHelp(mode) {
    if (mode === "duo") helpbar.textContent = HELP.duo;
    else if (mode === "campaign") helpbar.textContent = HELP.campaign;
    else if (mode === "menu") helpbar.textContent = HELP.menu;
    else helpbar.textContent = HELP.solo;
  },
};

let game = null;

function syncKnockControls(values = knockbackValues()) {
  for (const control of KNOCK_CONTROLS) {
    const inputEl = knockList.querySelector(`[data-knock="${control.id}"]`);
    const outputEl = knockList.querySelector(`[data-knock-value="${control.id}"]`);
    if (inputEl) inputEl.value = String(values[control.id]);
    if (outputEl) outputEl.textContent = String(values[control.id]);
  }
}

function openKnockSettings() {
  syncKnockControls(loadKnockback());
  menu.classList.add("hidden");
  pause.classList.add("hidden");
  knockPanel.classList.remove("hidden");
  game.settingsOpen = true;
}

for (const control of KNOCK_CONTROLS) {
  const row = document.createElement("div");
  row.className = "knock-row";
  row.innerHTML = `
    <label for="knock-${control.id}">${control.name}</label>
    <input id="knock-${control.id}" data-knock="${control.id}" type="range" min="${KNOCK_MIN}" max="${KNOCK_MAX}" step="${KNOCK_STEP}" />
    <output data-knock-value="${control.id}"></output>
  `;
  knockList.appendChild(row);
}

game = new Game(canvas, input, sfx, ui);
const diffHint = document.getElementById("diffHint");

function syncDifficultyButtons() {
  const current = game.difficulty();
  document.querySelectorAll("[data-diff]").forEach((button) => {
    button.classList.toggle("diff-on", button.getAttribute("data-diff") === current.id);
  });
  if (diffHint) diffHint.textContent = `${current.name}：${current.hint}本地双人不受电脑难度影响。`;
}

function syncLookButtons() {
  const p1 = loadLook("p1");
  const p2 = loadLook("p2");
  document.querySelectorAll("[data-look]").forEach((button) => {
    const slot = button.getAttribute("data-look-slot");
    const chosen = slot === "p2" ? p2 : p1;
    button.classList.toggle("look-on", button.getAttribute("data-look") === chosen);
  });
}

function unlockAudio() {
  sfx.ensure();
}

document.querySelectorAll("[data-diff]").forEach((button) => {
  button.addEventListener("click", () => {
    unlockAudio();
    game.setDifficulty(button.getAttribute("data-diff"));
    syncDifficultyButtons();
  });
});

document.querySelectorAll("[data-look]").forEach((button) => {
  button.addEventListener("click", () => {
    const slot = button.getAttribute("data-look-slot");
    const chosen = saveLook(slot, button.getAttribute("data-look"));
    game.setLook(slot, chosen);
    syncLookButtons();
  });
});

document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    unlockAudio();
    game.startMode(button.getAttribute("data-mode"));
  });
});

syncDifficultyButtons();
syncLookButtons();
game.setLook("p1", loadLook("p1"));
game.setLook("p2", loadLook("p2"));

againBtn.addEventListener("click", () => {
  unlockAudio();
  game.continueAfterResult();
});

document.getElementById("menuBtn").addEventListener("click", () => {
  game.returnToMenu();
});

document.getElementById("menuKnockBtn").addEventListener("click", () => {
  unlockAudio();
  openKnockSettings();
});

document.getElementById("pauseKnockBtn").addEventListener("click", () => {
  unlockAudio();
  openKnockSettings();
});

document.getElementById("pauseResumeBtn").addEventListener("click", () => {
  game.paused = false;
  ui.showPause(false);
  canvas.focus();
});

document.getElementById("pauseMenuBtn").addEventListener("click", () => {
  game.returnToMenu();
});

document.getElementById("knockCloseBtn").addEventListener("click", () => {
  ui.closeKnockSettings();
  canvas.focus();
});

document.getElementById("knockResetBtn").addEventListener("click", () => {
  syncKnockControls(resetKnockback());
});

knockList.addEventListener("input", (event) => {
  const inputEl = event.target.closest("[data-knock]");
  if (!inputEl) return;
  const values = knockbackValues();
  values[inputEl.getAttribute("data-knock")] = Number(inputEl.value);
  syncKnockControls(saveKnockback(values));
});

syncKnockControls(loadKnockback());

canvas.addEventListener("pointerdown", () => {
  unlockAudio();
  canvas.focus();
});

window.addEventListener("keydown", unlockAudio, { once: true });

function loop(ts) {
  game.frame(ts);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

window.__stickArena = {
  game,
  snapshot: () => game.snapshot(),
  start: (mode = "solo2") => game.startMode(mode),
  restart: () => game.beginRound(),
  setArena: (id, tier = 1) => {
    game.forcedArenaId = id;
    game.forcedArenaTier = tier;
    game.keepArena = false;
    if (game.phase === "menu") game.startMode(game.mode === "menu" ? "solo1" : game.mode);
    else game.beginRound();
  },
  setDifficulty: (id) => {
    const chosen = game.setDifficulty(id);
    syncDifficultyButtons();
    return chosen;
  },
  setCampaignStage: (stage) => {
    game.campaignStage = Math.max(0, Math.min(7, stage));
    game.mode = "campaign";
    game.beginRound();
  },
  continueResult: () => game.continueAfterResult(),
  knockback: () => knockbackValues(),
  setKnockback: (values) => {
    const saved = saveKnockback({ ...knockbackValues(), ...values });
    syncKnockControls(saved);
    return saved;
  },
  resetKnockback: () => {
    const saved = resetKnockback();
    syncKnockControls(saved);
    return saved;
  },
};
