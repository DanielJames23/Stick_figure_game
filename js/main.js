import { Game } from "./game.js";
import { Input } from "./input.js";
import { Sfx } from "./audio.js";
import { CAMPAIGN_STAGES } from "./campaign.js";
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

// 闯关足迹：元素可能尚未由美工交付，全部查询都允许为空，缺失时静默跳过而不是抛错。
const byId = (id) => document.getElementById(id);
const campaignPanel = byId("campaignPanel");
const campaignSummary = byId("campaignSummary");
const campaignContinueBtn = byId("campaignContinueBtn");
const campaignClearBtn = byId("campaignClearBtn");
const campaignNotice = byId("campaignNotice");
const campaignStages = byId("campaignStages");
const campaignResultInfo = byId("campaignResultInfo");
const campaignResultProgress = byId("campaignResultProgress");
const campaignResultNext = byId("campaignResultNext");
const campaignResultWarning = byId("campaignResultWarning");
const campaignClearDialog = byId("campaignClearDialog");
const campaignClearError = byId("campaignClearError");
const campaignClearCancelBtn = byId("campaignClearCancelBtn");
const campaignClearConfirmBtn = byId("campaignClearConfirmBtn");

const CLEAR_ERROR_TEXT = "清零失败：未能修改浏览器本地存储，足迹没有变化。请检查存储权限后重试。";

const input = new Input();
const sfx = new Sfx();

function setShown(el, show) {
  if (!el) return;
  el.classList.toggle("hidden", !show);
  el.hidden = !show;
}

// 独占对话框：暂停、结算各自只在对应阶段可见，避免同时压在同一块画布上。
function showPauseLayer(show) {
  // 只走 setShown：class 与原生 hidden 必须同步，任何一次只设单一状态都会让
  // 下一次“去掉 class 仍被 hidden 属性挡住”，造成暂停/结算框永久不可见。
  setShown(pause, show);
  if (show) setShown(result, false);
}

function showResultLayer(show) {
  setShown(result, show);
  if (show) setShown(pause, false);
}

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
    showPauseLayer(show);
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
    showResultLayer(show);
    if (title) resultTitle.textContent = title;
    if (text) resultText.textContent = text;
    if (againLabel) againBtn.textContent = againLabel;
    // 普通对战（solo/duo）不显示闯关足迹：无论显示还是隐藏结算框都清空，避免残留上一次闯关文案。
    if (!show || !game || game.mode !== "campaign") showFootprintResult(null);
  },
  // 顶部不再显示状态文字；保留空方法让游戏的状态切换代码保持原样。
  setMeta() {},
  setHelp(mode) {
    helpbar.classList.toggle("duo", mode === "duo");
  },
  showFootprint: (info) => showFootprint(info),
  showFootprintResult: (info) => showFootprintResult(info),
};

let game = null;
let clearDialogOpen = false;
// 构造函数里就会回调 showFootprint，那时 main.js 的 game 还没赋值。
// 这里记录“已构造好的实例”，供菜单主按钮在初始化阶段也能拿到正确的文案。
let activeGame = null;

// ---------- 闯关足迹：菜单区 ----------

function stageButton(index) {
  if (!campaignStages) return null;
  return campaignStages.querySelector(`[data-campaign-stage="${index}"]`);
}

function buildStageButtons() {
  if (!campaignStages) return;
  // 八个关卡按钮只在这里生成一次，随后只同步状态；index.html 不写副本。
  campaignStages.replaceChildren();
  CAMPAIGN_STAGES.forEach((stage, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "campaign-stage";
    button.setAttribute("data-campaign-stage", String(index));
    const stageNo = document.createElement("span");
    stageNo.className = "campaign-stage-index";
    stageNo.textContent = `第 ${index + 1} 关`;
    const stageName = document.createElement("span");
    stageName.className = "campaign-stage-name";
    stageName.textContent = stage.name;
    const mark = document.createElement("span");
    mark.className = "campaign-stage-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "";
    button.append(stageNo, stageName, mark);
    campaignStages.appendChild(button);
  });
}

function syncStageButtons(info) {
  CAMPAIGN_STAGES.forEach((stage, index) => {
    const button = stageButton(index);
    if (!button) return;
    const state = info.stageStates[index] || "unknown";
    button.classList.remove("is-passed", "is-next", "is-open", "is-unknown");
    button.classList.add(`is-${state}`);
    button.setAttribute("data-campaign-stage-state", state);
    button.setAttribute("aria-label", info.stageButtonLabels[index]);
    if (state === "next") button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    const mark = button.querySelector(".campaign-stage-mark");
    if (mark) mark.textContent = state === "passed" ? "✓" : state === "next" ? "→" : "";
  });
}

function showFootprint(info) {
  if (!info) return;
  if (campaignPanel) {
    campaignPanel.setAttribute("data-footprint-state", info.state);
    campaignPanel.setAttribute("data-footprint-warning", info.warning);
    // 只在真正可读时写 data-cleared；不可用时不拿 "0" 冒充未知。
    if (info.readable) campaignPanel.setAttribute("data-cleared", String(info.cleared));
    else campaignPanel.removeAttribute("data-cleared");
  }
  if (campaignSummary) {
    const N = info.cleared;
    const atEnd = N >= CAMPAIGN_STAGES.length;
    if (!info.readable) {
      campaignSummary.textContent = N > 0
        ? (atEnd ? `本次八关全通过 · ${N}/8（未保存）` : `本次最高通过第 ${N} 关 · ${N}/8（未保存）`)
        : "足迹暂不可用";
    } else if (info.warning === "corrupt") campaignSummary.textContent = "尚未通过关卡 · 0/8";
    else if (info.warning === "write-failed") {
      campaignSummary.textContent = atEnd ? `本次八关全通过 · ${N}/8（未保存）` : `本次最高通过第 ${N} 关 · ${N}/8（未保存）`;
    } else if (atEnd) campaignSummary.textContent = `八关已通关 · ${N}/8`;
    else if (N > 0) campaignSummary.textContent = `最高通过第 ${N} 关 · ${N}/8`;
    else campaignSummary.textContent = "尚未通过关卡 · 0/8";
  }
  if (campaignContinueBtn) {
    const source = game || activeGame;
    const entry = source ? source.footprintEntry(info, info.state) : { label: "开始闯关" };
    campaignContinueBtn.textContent = entry.label;
    setShown(campaignContinueBtn, info.state !== "unavailable");
  }
  // 清零只要“可读且确实有进度”就出现：写失败时进度只在本页有效，也必须能删。
  // 损坏归一（0/8）、首次和读取不可用都不显示。
  const canClear = info.readable && info.cleared > 0;
  setShown(campaignClearBtn, canClear);
  if (campaignNotice) {
    // 规格 5.2：损坏、写失败、读取不可用三种状态都要在 #campaignNotice（role=status）里
    // 单独播报一句；摘要文字不能代替这条状态播报。warning=none 时清空并隐藏。
    const notice = game ? game.footprintWarningText(info, false) : "";
    if (notice) {
      campaignNotice.textContent = notice;
      setShown(campaignNotice, true);
    } else if (campaignNotice.textContent) {
      campaignNotice.textContent = "";
      setShown(campaignNotice, false);
    }
  }
  syncStageButtons(info);
}

// ---------- 闯关足迹：结算区 ----------

function showFootprintResult(info) {
  const show = Boolean(info && info.show);
  if (campaignResultInfo) setShown(campaignResultInfo, show);
  if (campaignResultProgress) campaignResultProgress.textContent = show ? info.progress : "";
  if (campaignResultNext) campaignResultNext.textContent = show ? info.next : "";
  if (campaignResultWarning) {
    campaignResultWarning.textContent = show ? info.warning : "";
    setShown(campaignResultWarning, show && Boolean(info.warning));
  }
}

// ---------- 闯关足迹：清零确认框 ----------

function focusableMenuControls() {
  const targets = [campaignContinueBtn, campaignClearBtn];
  for (const mode of ["campaign", "solo1", "solo2", "solo3", "duo"]) {
    targets.push(menu.querySelector(`[data-mode="${mode}"]`));
  }
  return targets.filter((el) => el && typeof el.focus === "function");
}

function openClearDialog() {
  if (!campaignClearDialog) return false;
  clearDialogOpen = true;
  if (campaignClearError) {
    campaignClearError.textContent = "";
    setShown(campaignClearError, false);
  }
  setShown(campaignClearDialog, true);
  menu.classList.add("hidden");
  topbarActions.classList.add("hidden");
  // 遮罩后的菜单与画布不可聚焦，焦点只能停在确认框的两个按钮上。
  for (const el of focusableMenuControls()) el.tabIndex = -1;
  canvas.tabIndex = -1;
  const safe = campaignClearCancelBtn || campaignClearConfirmBtn;
  if (safe) safe.focus();
  return true;
}

function closeClearDialog(focusTarget) {
  if (!campaignClearDialog) return;
  clearDialogOpen = false;
  setShown(campaignClearDialog, false);
  for (const el of focusableMenuControls()) el.removeAttribute("tabindex");
  canvas.tabIndex = 0;
  menu.classList.remove("hidden");
  topbarActions.classList.remove("hidden");
  if (focusTarget && typeof focusTarget.focus === "function") focusTarget.focus();
}

function clearDialogKeydown(event) {
  if (!clearDialogOpen) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeClearDialog(campaignClearBtn);
    return;
  }
  if (event.key !== "Tab") return;
  const order = [campaignClearCancelBtn, campaignClearConfirmBtn].filter(Boolean);
  if (!order.length) return;
  const index = order.indexOf(document.activeElement);
  const nextIndex = event.shiftKey
    ? (index <= 0 ? order.length - 1 : index - 1)
    : (index === -1 || index === order.length - 1 ? 0 : index + 1);
  event.preventDefault();
  event.stopPropagation();
  order[nextIndex].focus();
}

if (campaignClearDialog) {
  // 焦点循环只在这一层做，覆盖 Game.handleGlobalKeys 里 Escape=返回菜单的旧行为。
  campaignClearDialog.addEventListener("keydown", clearDialogKeydown, true);
  // 框外点击不关闭，避免误触清零。
  campaignClearDialog.addEventListener("pointerdown", (event) => event.stopPropagation());
}

// ---------- 既有：设置面板 ----------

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

buildStageButtons();
const instance = new Game(canvas, input, sfx, ui);
game = instance;
activeGame = instance;
// 构造期的第一次足迹同步发生在 game 赋值之前，这里在实例就绪后按真实状态再刷一次菜单，
// 避免刷新恢复后按钮仍停在初始化的兜底文案（例如 cleared:8 应显示“重玩第 1 关”）。
game.syncFootprint();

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

// 主按钮按当前最高里程碑进入对应关卡；点按钮本身从不写足迹。
if (campaignContinueBtn) {
  campaignContinueBtn.addEventListener("click", () => {
    unlockAudio();
    game.startFromFootprint();
  });
}

if (campaignClearBtn) {
  campaignClearBtn.addEventListener("click", () => {
    unlockAudio();
    openClearDialog();
  });
}

if (campaignClearCancelBtn) {
  campaignClearCancelBtn.addEventListener("click", () => {
    closeClearDialog(campaignClearBtn);
  });
}

if (campaignClearConfirmBtn) {
  campaignClearConfirmBtn.addEventListener("click", () => {
    const cleared = game.clearFootprint();
    if (cleared.ok) {
      closeClearDialog(campaignContinueBtn);
      return;
    }
    // 删除失败：确认框保持打开，焦点留在确认按钮上，可以重试或取消。
    if (campaignClearError) {
      campaignClearError.textContent = CLEAR_ERROR_TEXT;
      setShown(campaignClearError, true);
    }
    campaignClearConfirmBtn.focus();
  });
}

if (campaignStages) {
  campaignStages.addEventListener("click", (event) => {
    const button = event.target.closest("[data-campaign-stage]");
    if (!button) return;
    unlockAudio();
    game.startCampaignStage(Number(button.getAttribute("data-campaign-stage")));
  });
}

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
  // 先调度下一帧：一帧抛错也不会让游戏永久冻结
  requestAnimationFrame(loop);
  game.frame(ts);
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
  // 仅测试定位：设置实际关卡后开打，不写足迹。保留基线 setCampaignStage 的钳制语义（越界取最近端点，
  // 8 关即 0..7），并返回实际进入的关卡索引；UI 用的 startCampaignStage 仍严格校验、越界返回 false。
  setCampaignStage: (stage) => {
    const index = Math.max(0, Math.min(7, Math.trunc(Number(stage)) || 0));
    return game.startCampaignStage(index) ? index : false;
  },
  startCampaignStage: (stage) => game.startCampaignStage(Number(stage)),
  continueResult: () => game.continueAfterResult(),
  footprint: () => game.footprintSnapshot(),
  clearCampaignProgress: () => game.clearFootprint(),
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
