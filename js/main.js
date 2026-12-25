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
import { paintKnockIcon, paintLegendArt, paintLookPreview, paintModeArt } from "./ui-art.js";

const canvas = document.getElementById("game");
const menu = document.getElementById("menu");
const helpPage = document.getElementById("howTo");
const topbarActions = document.getElementById("topbarActions");
const helpBtn = document.getElementById("helpBtn");
const helpBackBtn = document.getElementById("helpBackBtn");
const pause = document.getElementById("pause");
const knockPanel = document.getElementById("knockPanel");
const knockList = document.getElementById("knockList");
const result = document.getElementById("result");
const resultTitle = document.getElementById("resultTitle");
const resultText = document.getElementById("resultText");
const againBtn = document.getElementById("againBtn");
const helpbar = document.getElementById("helpbar");

const input = new Input();
const sfx = new Sfx();

const ui = {
  showMenu(show) {
    menu.classList.toggle("hidden", !show);
    topbarActions.classList.toggle("hidden", !show);
    if (show) helpPage.classList.add("hidden");
  },
  showHelp(show) {
    helpPage.classList.toggle("hidden", !show);
    if (show) {
      menu.classList.add("hidden");
      topbarActions.classList.add("hidden");
    } else if (game && game.phase === "menu") {
      menu.classList.remove("hidden");
      topbarActions.classList.remove("hidden");
    }
  },
  showPause(show) {
    pause.classList.toggle("hidden", !show);
  },
  closeKnockSettings() {
    knockPanel.classList.add("hidden");
    if (game) game.settingsOpen = false;
    if (!game) return;
    if (game.phase === "menu") {
      menu.classList.remove("hidden");
      topbarActions.classList.remove("hidden");
    } else if (game.paused) pause.classList.remove("hidden");
  },
  showResult(show, title, text, againLabel) {
    result.classList.toggle("hidden", !show);
    if (title) resultTitle.textContent = title;
    if (text) resultText.textContent = text;
    if (againLabel) againBtn.textContent = againLabel;
  },
  // 顶部不再显示状态文字；保留空方法让游戏的状态切换代码保持原样。
  setMeta() {},
  setHelp(mode) {
    helpbar.classList.toggle("duo", mode === "duo");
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
  helpPage.classList.add("hidden");
  pause.classList.add("hidden");
  topbarActions.classList.add("hidden");
  knockPanel.classList.remove("hidden");
  game.settingsOpen = true;
}

for (const control of KNOCK_CONTROLS) {
  const row = document.createElement("div");
  row.className = "knock-row";
  row.innerHTML = `
    <label class="knock-icon" for="knock-${control.id}" title="${control.name}" aria-label="${control.name}">
      <canvas data-knock-icon aria-hidden="true"></canvas>
    </label>
    <input id="knock-${control.id}" data-knock="${control.id}" type="range" min="${KNOCK_MIN}" max="${KNOCK_MAX}" step="${KNOCK_STEP}" />
    <output data-knock-value="${control.id}"></output>
  `;
  knockList.appendChild(row);
  paintKnockIcon(row.querySelector("canvas"), control);
}

game = new Game(canvas, input, sfx, ui);

function paintPreviewArt() {
  const looks = { p1: loadLook("p1"), p2: loadLook("p2") };
  document.querySelectorAll("canvas[data-art]").forEach((el) => {
    const art = el.dataset.art;
    if (art === "campaign" || art === "solo1" || art === "solo2" || art === "solo3" || art === "duo") {
      paintModeArt(el, art, looks);
    } else if (art === "legend-armor") {
      paintLegendArt(el, "armor");
    } else if (art === "legend-swap") {
      paintLegendArt(el, "swap");
    } else if (art === "legend-pickups") {
      paintLegendArt(el, "pickups");
    } else if (art === "legend-full-armor") {
      paintLegendArt(el, "full-armor");
    }
  });
  document.querySelectorAll("canvas[data-look-preview]").forEach((el) => {
    paintLookPreview(el, el.dataset.lookPreview, el.dataset.lookSlot);
  });
}

function syncDifficultyButtons() {
  const current = game.difficulty();
  document.querySelectorAll("[data-diff]").forEach((button) => {
    const on = button.getAttribute("data-diff") === current.id;
    button.classList.toggle("diff-on", on);
    button.setAttribute("aria-pressed", String(on));
  });
}

function syncLookButtons() {
  const p1 = loadLook("p1");
  const p2 = loadLook("p2");
  document.querySelectorAll("[data-look]").forEach((button) => {
    const slot = button.getAttribute("data-look-slot");
    const chosen = slot === "p2" ? p2 : p1;
    const on = button.getAttribute("data-look") === chosen;
    button.classList.toggle("look-on", on);
    button.setAttribute("aria-pressed", String(on));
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
    paintPreviewArt();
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
paintPreviewArt();

againBtn.addEventListener("click", () => {
  unlockAudio();
  game.continueAfterResult();
});

document.getElementById("menuBtn").addEventListener("click", () => {
  game.returnToMenu();
});

helpBtn.addEventListener("click", () => {
  unlockAudio();
  ui.showHelp(true);
});

helpBackBtn.addEventListener("click", () => {
  ui.showHelp(false);
  helpBtn.focus();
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
