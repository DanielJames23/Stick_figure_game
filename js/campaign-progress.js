// 闯关足迹：本地最高通关里程碑。
//
// 行为契约见 docs/campaign-footprint.md 第 2–3 节。本模块只做纯逻辑：
// 不访问 DOM / window，默认存储在构造时惰性解析，任何存储异常都不抛出，
// 以便 Node 单元测试直接导入，也保证异常不会打断游戏主循环。

export const CAMPAIGN_PROGRESS_KEY = "stick-arena-campaign-progress";
export const CAMPAIGN_PROGRESS_VERSION = 1;
export const CAMPAIGN_PROGRESS_MAX = 8;

const STAGE_COUNT = 8;
const NO_STATE = Object.freeze({
  cleared: 0,
  readable: true,
  warning: "none",
  pending: false,
  pendingCleared: 0,
});

function makeSnapshot(state) {
  return {
    cleared: state.cleared,
    readable: state.readable,
    warning: state.warning,
  };
}

// 合并同一条目上的异常标记：读不可用最重要，写失败次之，损坏只作为提示。
const WARNING_RANK = { "read-unavailable": 3, "write-failed": 2, corrupt: 1 };

function mergeWarning(a, b) {
  if (!a) return b;
  if (!b) return a;
  return (WARNING_RANK[b] || 0) > (WARNING_RANK[a] || 0) ? b : a;
}

function withWarning(state, warning) {
  if (state.warning === warning) return state;
  return { ...state, warning };
}

// 解析足迹键原始值：null 为 empty，其余必须恰好是 {"version":1,"cleared":整数 0..8}。
function parseRaw(raw) {
  if (raw === null || raw === undefined) return { kind: "empty", cleared: 0 };
  if (typeof raw !== "string") return { kind: "corrupt" };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: "corrupt" };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return { kind: "corrupt" };
  const keys = Object.keys(parsed).sort();
  // JSON.parse 会把重复字段合并成一个，这里同时校验原文出现次数，挡住 {"version":1,...,"version":1}。
  if (keys.length !== 2 || keys[0] !== "cleared" || keys[1] !== "version") return { kind: "corrupt" };
  if (countKey(raw, "version") !== 1 || countKey(raw, "cleared") !== 1) return { kind: "corrupt" };
  if (parsed.version !== CAMPAIGN_PROGRESS_VERSION) return { kind: "corrupt" };
  const cleared = parsed.cleared;
  if (typeof cleared !== "number" || !Number.isInteger(cleared) || cleared < 0 || cleared > CAMPAIGN_PROGRESS_MAX) {
    return { kind: "corrupt" };
  }
  // -0 归一为 0
  return { kind: "valid", cleared: cleared === 0 ? 0 : cleared };
}

function serialize(cleared) {
  return `{"version":${CAMPAIGN_PROGRESS_VERSION},"cleared":${cleared}}`;
}

function countKey(raw, name) {
  const matches = raw.match(new RegExp(`"${name}"\\s*:`, "g"));
  return matches ? matches.length : 0;
}

// 能力探测也要容错：注入对象可以是 getter，读属性本身就可能抛错（规格 3.1）。
function hasStorageMethods(storage, methods) {
  try {
    if (!storage || typeof storage !== "object") return false;
    return methods.every((name) => typeof storage[name] === "function");
  } catch {
    return false;
  }
}

// 惰性解析默认存储：为此可以定义在每次调用时才读取 globalThis.localStorage。
function resolveDefaultStorage() {
  return globalThis.localStorage;
}

function readState(storage) {
  if (!storage) return { kind: "unavailable" };
  try {
    return parseRaw(storage.getItem(CAMPAIGN_PROGRESS_KEY));
  } catch {
    return { kind: "unavailable" };
  }
}

function stateFromRead(current, prev, stageIndex, storage) {
  if (current.kind === "unavailable") {
    // 读取不可用：本次不写。只有真正没确认落盘的本次会话里程碑（已 pending 的值与新赢下的
    // 这一关）才留作恢复后的重试上界；已经成功持久化的 prev.cleared 不能被当成待保存，
    // 否则别处清零后这里会把陈旧高水位“复活”回去。
    const visible = Math.max(prev.cleared, prev.pendingCleared, stageIndex + 1);
    const pendingCleared = Math.max(prev.pending ? prev.pendingCleared : 0, stageIndex + 1);
    return {
      state: {
        cleared: visible,
        readable: false,
        warning: mergeWarning(prev.warning, "read-unavailable"),
        pending: true,
        pendingCleared,
      },
      result: { ok: false, persisted: false, reason: "read-unavailable" },
    };
  }

  const corrupt = current.kind === "corrupt";
  // pendingCleared 只在“本次会话有未确认持久化的进度”时才参与，不把已经在别处落盘的旧显示值写回。
  const base = corrupt ? 0 : current.cleared;
  const target = Math.max(base, prev.pending ? prev.pendingCleared : 0, stageIndex + 1);
  const settled = { pending: false, pendingCleared: 0 };
  // 损坏标记会一直保留到某次真实写入成功，避免刚赢下一关就谎称记录已经正常。
  const corruptNow = corrupt || prev.warning === "corrupt" || prev.warning === "write-failed";

  if (!corrupt && current.cleared >= target) {
    // 已由持久层覆盖，无需写入。
    return {
      state: { cleared: current.cleared, readable: true, warning: "none", ...settled },
      result: { ok: true, persisted: true, reason: null },
    };
  }

  try {
    storage.setItem(CAMPAIGN_PROGRESS_KEY, serialize(target));
  } catch {
    return {
      state: {
        cleared: Math.max(prev.cleared, target),
        readable: true,
        warning: corruptNow ? mergeWarning(prev.warning, "write-failed") : "write-failed",
        pending: true,
        pendingCleared: target,
      },
      result: { ok: false, persisted: false, reason: "write-failed" },
    };
  }
  return {
    state: { cleared: target, readable: true, warning: "none", ...settled },
    result: { ok: true, persisted: true, reason: null },
  };
}

export function createCampaignProgressStore(storage) {
  const explicit = arguments.length > 0;
  const store = { state: { ...NO_STATE } };

  function resolveStorage(methods) {
    let candidate;
    // 访问器本身可能抛错：显式传入的存储对象与默认 globalThis.localStorage 都要在 try 内取值。
    try {
      if (explicit) {
        candidate = storage;
      } else {
        candidate = resolveDefaultStorage();
      }
    } catch {
      return null;
    }
    if (!hasStorageMethods(candidate, methods)) return null;
    return candidate;
  }

  // 显式传入 null 或缺少所需方法的对象按不可用处理，不回退到其他存储。
  const initial = readState(resolveStorage(["getItem"]));
  if (initial.kind === "unavailable") {
    store.state = { cleared: 0, readable: false, warning: "read-unavailable", pending: false, pendingCleared: 0 };
  } else if (initial.kind === "corrupt") {
    store.state = { cleared: 0, readable: true, warning: "corrupt", pending: false, pendingCleared: 0 };
  } else {
    store.state = { cleared: initial.cleared, readable: true, warning: "none", pending: false, pendingCleared: 0 };
  }

  return {
    snapshot() {
      return makeSnapshot(store.state);
    },

    recordClear(stageIndex) {
      const before = makeSnapshot(store.state);
      if (typeof stageIndex !== "number" || !Number.isInteger(stageIndex) ||
          stageIndex < 0 || stageIndex >= STAGE_COUNT) {
        return { ok: false, persisted: false, reason: "invalid-stage", snapshot: before };
      }
      // 每次真实清关都在写前重读取，避免覆盖其他标签页已经落盘的更高合法值。
      const current = readState(resolveStorage(["getItem"]));
      const { state, result } = stateFromRead(current, store.state, stageIndex, resolveStorage(["setItem"]));
      store.state = state;
      return { ...result, snapshot: makeSnapshot(state) };
    },

    clear() {
      const before = makeSnapshot(store.state);
      if (!store.state.readable) {
        return { ok: false, reason: "read-unavailable", snapshot: before };
      }
      const candidate = resolveStorage(["removeItem"]);
      if (!candidate) {
        return { ok: false, reason: "storage-error", snapshot: before };
      }
      try {
        candidate.removeItem(CAMPAIGN_PROGRESS_KEY);
      } catch {
        return { ok: false, reason: "storage-error", snapshot: before };
      }
      store.state = { ...NO_STATE };
      return { ok: true, reason: null, snapshot: makeSnapshot(store.state) };
    },
  };
}
