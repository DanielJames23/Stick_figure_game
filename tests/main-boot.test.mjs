// 初始化顺序回归：刷新页面后，菜单主按钮必须按“已落盘的足迹”显示正确文案。
// 背景：Game 构造函数里就会回调 ui.showFootprint()，那一刻 main.js 的 `game` 还是 null，
// 若按钮文案依赖 `game`，刷新恢复后会退回兜底值（cleared:8 却显示“开始闯关”）。
// 运行：node --test tests/main-boot.test.mjs
//
// 这里用最小 DOM 桩在 vm 里真正执行 js/main.js，既覆盖真实初始化顺序，也不需要浏览器。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

function readSource(rel) {
  return readFileSync(path.join(root, rel), "utf8");
}

// ---------- 最小 DOM 桩 ----------
function makeClassList(el) {
  const set = new Set();
  return {
    add: (...items) => items.forEach((i) => set.add(i)),
    remove: (...items) => items.forEach((i) => set.delete(i)),
    toggle: (name, force) => {
      const on = force === undefined ? !set.has(name) : Boolean(force);
      if (on) set.add(name);
      else set.delete(name);
      return on;
    },
    contains: (name) => set.has(name),
    get value() {
      return [...set].join(" ");
    },
  };
}

function makeElement(tagName = "div", id = "") {
  const el = {
    tagName: String(tagName).toUpperCase(),
    id,
    textContent: "",
    innerHTML: "",
    hidden: false,
    disabled: false,
    value: "",
    type: "",
    dataset: {},
    style: {},
    children: [],
    attributes: new Map(),
    listeners: new Map(),
    querySelector: () => null,
    querySelectorAll: () => [],
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    append(...items) {
      items.forEach((item) => this.children.push(item));
    },
    replaceChildren(...items) {
      this.children = items;
    },
    setAttribute(name, value) {
      this.attributes.set(name, String(value));
      if (name === "id") this.id = String(value);
      if (name.startsWith("data-")) this.dataset[name.slice(5)] = String(value);
    },
    removeAttribute(name) {
      this.attributes.delete(name);
      if (name.startsWith("data-")) delete this.dataset[name.slice(5)];
    },
    getAttribute(name) {
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    },
    hasAttribute(name) {
      return this.attributes.has(name);
    },
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    },
    removeEventListener() {},
    focus() {},
    blur() {},
    closest: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    getContext: () => makeContext(),
    showModal() {},
    close() {},
  };
  el.classList = makeClassList(el);
  return el;
}

function makeContext() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy(
    {
      canvas: { width: 1280, height: 720 },
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      measureText: () => ({ width: 10 }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return noop;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    },
  );
}

// 记录 main.js 需要读取的 #id；其余按需惰性创建。
const ELEMENT_IDS = [
  "menu", "pause", "result", "resultTitle", "resultText", "againBtn",
  "campaignPanel", "campaignSummary", "campaignContinueBtn", "campaignClearBtn",
  "campaignNotice", "campaignStages", "campaignResultInfo", "campaignResultProgress",
  "campaignResultNext", "campaignResultWarning", "campaignClearDialog",
  "campaignClearError", "topbarActions", "helpbar", "knockList", "settingsPanel",
  "difficultyList", "scoreboard", "canvas",
];

function buildDocument() {
  const elements = new Map(ELEMENT_IDS.map((id) => [id, makeElement("div", id)]));
  const canvas = elements.get("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const document = {
    body: makeElement("body"),
    documentElement: makeElement("html"),
    getElementById: (id) => elements.get(id) || null,
    querySelector: (selector) => {
      if (typeof selector === "string" && selector.startsWith("#")) {
        return elements.get(selector.slice(1)) || null;
      }
      return null;
    },
    querySelectorAll: () => [],
    createElement: (tag) => makeElement(tag),
    createTextNode: (text) => ({ textContent: text }),
    addEventListener() {},
    removeEventListener() {},
    readyState: "complete",
    visibilityState: "visible",
    title: "",
  };
  return { document, elements };
}

// ---------- localStorage 桩 ----------
function makeLocalStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
    key: (index) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
}

// 把仓库里的普通脚本源码拼成一个可注入沙箱的脚本：去掉模块 import/export，只保留声明。
// 依赖链（main → game → render/weapons/...）本身都已在顶层导出，拼接顺序不影响函数提升。
const SCRIPT_ORDER = [
  "js/campaign.js",
  "js/constants.js",
  "js/difficulty.js",
  "js/weapons.js",
  "js/knockback.js",
  "js/campaign-progress.js",
  "js/arena.js",
  "js/pickups.js",
  "js/mutations.js",
  "js/render.js",
  "js/fighter.js",
  "js/ai.js",
  "js/input.js",
  "js/audio.js",
  "js/ui-art.js",
  "js/game.js",
];

function normalizeSource(rel) {
  const src = readSource(rel);
  if (rel === "js/ui-art.js") {
    // 只做预览绘制，初始化路径不依赖它；用空实现替代避免拖入 render 的几何细节。
    return [
      "function paintModeArt() {}",
      "function paintLookPreview() {}",
      "function paintKnockIcon() {}",
      "function paintLegendArt() {}",
    ].join("\n");
  }
  return src
    .replace(/^\s*import\s[\s\S]*?from\s*["'][^"']+["'];?$/gm, "")
    .replace(/^\s*export\s+default\s+/gm, "")
    .replace(/^\s*export\s+/gm, "");
}

// ESM 各文件有独立作用域，拼成脚本后同名顶层常量会冲突（当前只有 knockback.js 与
// difficulty.js 的 STORAGE_KEY）。给后出现的那个文件里的同名标识符加文件后缀，
// 既解决冲突，又不会把前一个文件的引用改坏。
function hoistSafeDeclarations(rel, declaredBefore) {
  let src = normalizeSource(rel);
  const names = new Set();
  for (const match of src.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    names.add(match[1]);
  }
  const suffix = `__${rel.replace(/[^\w]/g, "_")}`;
  for (const name of names) {
    if (!declaredBefore.has(name)) {
      declaredBefore.add(name);
      continue;
    }
    src = src.replace(new RegExp(`\\b${name}\\b`, "g"), `${name}${suffix}`);
    declaredBefore.add(`${name}${suffix}`);
  }
  return src;
}

// 跑一遍 js/main.js 的初始化；返回最终按钮文案等可断言点。
function bootMain({ progress }) {
  const { document, elements } = buildDocument();
  const localStorage = makeLocalStorage(progress === null ? {} : { "stick-arena-campaign-progress": progress });
  const sandbox = {
    document,
    localStorage,
    location: { href: "http://127.0.0.1:8080/", protocol: "http:", search: "" },
    navigator: { userAgent: "node-test" },
    devicePixelRatio: 1,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    addEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    alert: () => {},
    confirm: () => true,
    prompt: () => null,
    performance: { now: () => 0 },
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    AudioContext: function AudioContext() {
      return {
        state: "running",
        currentTime: 0,
        destination: {},
        resume: () => Promise.resolve(),
        createOscillator: () => ({ connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, type: "" }),
        createGain: () => ({ connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 1 } }),
        createBuffer: () => ({ getChannelData: () => new Float32Array(8) }),
        createBufferSource: () => ({ connect() {}, start() {}, buffer: null }),
        createBiquadFilter: () => ({ connect() {}, frequency: { setValueAtTime() {} } }),
      };
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  const context = vm.createContext(sandbox);

  // 按依赖顺序拼成一份脚本：去掉 import/export 后所有声明仍在同一作用域，
  // 与浏览器里 index.html 只加载 js/main.js（其余靠 ESM 图）得到的初始化顺序一致：
  // 依赖模块先声明，main.js 最后执行，从而真实重现“构造函数早于 main.js 赋值”这一时序。
  // 每个文件单独包一层 IIFE 会破坏跨文件引用，所以直接顺序拼接并保留原声明。
  const sources = SCRIPT_ORDER.map((rel) => `// ---- ${rel} ----\n${normalizeSource(rel)}`);
  sources.push(`// ---- js/main.js ----\n${normalizeSource("js/main.js")}`);
  vm.runInContext(sources.join("\n;\n"), context, { filename: "bundle.js" });

  return { context, elements, localStorage };
}

test("刷新恢复：cleared=8 时菜单主按钮是“重玩第1关”，不是兜底“开始闯关”", () => {
  const { context, elements } = bootMain({ progress: '{"version":1,"cleared":8}' });
  const api = context.__stickArena || context.window.__stickArena;
  assert.ok(api && api.game, "main.js 应暴露 __stickArena.game");
  const info = api.footprint();
  assert.equal(info.state, "complete");
  assert.equal(info.cleared, 8);
  assert.equal(elements.get("campaignContinueBtn").textContent, "重玩第1关");
  assert.equal(elements.get("campaignSummary").textContent, "八关已通关 · 8/8");
});
