// 闯关足迹模块的单元测试，对应 docs/campaign-footprint.md 第 7.1–7.2 节的自动子例。
// 运行：node --test tests/campaign-progress.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

import {
  CAMPAIGN_PROGRESS_KEY,
  CAMPAIGN_PROGRESS_MAX,
  CAMPAIGN_PROGRESS_VERSION,
  createCampaignProgressStore,
} from "../js/campaign-progress.js";

function canonical(cleared) {
  return `{"version":${CAMPAIGN_PROGRESS_VERSION},"cleared":${cleared}}`;
}

// 内存假存储：同时记录每次读/写/删的调用，便于断言“不写”“只动足迹键”。
function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const calls = { get: [], set: [], remove: [], other: [] };
  const storage = {
    map,
    calls,
    getItem(key) {
      calls.get.push(key);
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      calls.set.push([key, value]);
      map.set(key, String(value));
    },
    removeItem(key) {
      calls.remove.push(key);
      map.delete(key);
    },
  };
  return storage;
}

// 在假存储之上加故障注入。
// getter:* 让对应方法变成“读属性就抛错”的访问器，用于覆盖存储能力探测本身抛错的情况（规格 3.1）。
function withFailures(storage, { read = false, write = false, remove = false, after = false, getter = null } = {}) {
  if (getter) {
    Object.defineProperty(storage, getter, {
      configurable: true,
      enumerable: true,
      get() {
        throw new Error(`getter ${getter}`);
      },
    });
  }
  if (read) {
    storage.getItem = () => {
      throw new Error("SecurityError: read denied");
    };
  }
  if (write) {
    storage.setItem = (key, value) => {
      if (!after) throw new Error("QuotaExceededError");
      storage.map.set(key, String(value));
      throw new Error("QuotaExceededError: after write");
    };
  }
  if (remove) {
    storage.removeItem = () => {
      throw new Error("SecurityError: remove denied");
    };
  }
  return storage;
}

test("导出契约：键名、版本与上限固定", () => {
  assert.equal(CAMPAIGN_PROGRESS_KEY, "stick-arena-campaign-progress");
  assert.equal(CAMPAIGN_PROGRESS_VERSION, 1);
  assert.equal(CAMPAIGN_PROGRESS_MAX, 8);
});

test("A01 缺失键读取为 fresh，且读取不写存储", () => {
  const storage = makeStorage();
  const store = createCampaignProgressStore(storage);
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: true, warning: "none" });
  assert.equal(storage.calls.set.length, 0);
  assert.equal(storage.map.has(CAMPAIGN_PROGRESS_KEY), false);
});

test("A01b 合法 cleared:0 与缺失等价", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(0) });
  const store = createCampaignProgressStore(storage);
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: true, warning: "none" });
  assert.equal(storage.calls.set.length, 0);
});

test("A02 仅选择关卡/推进索引不会写进度", () => {
  const storage = makeStorage();
  const store = createCampaignProgressStore(storage);
  // 选择关卡、刷新页面都不接触存储写入。
  store.snapshot();
  createCampaignProgressStore(storage);
  assert.equal(storage.calls.set.length, 0);
  assert.equal(storage.map.size, 0);
});

test("A03 首次真实通关第 1 关：恰一次规范写入", () => {
  const storage = makeStorage();
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(0);
  assert.deepEqual(result, {
    ok: true,
    persisted: true,
    reason: null,
    snapshot: { cleared: 1, readable: true, warning: "none" },
  });
  assert.deepEqual(storage.calls.set, [[CAMPAIGN_PROGRESS_KEY, '{"version":1,"cleared":1}']]);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), '{"version":1,"cleared":1}');
});

test("A03b 写入格式无多余空白、字段顺序固定", () => {
  const storage = makeStorage();
  const store = createCampaignProgressStore(storage);
  store.recordClear(3);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), '{"version":1,"cleared":4}');
});

test("A04 读取已有里程碑时不写，继续入口只依赖快照", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(3) });
  const store = createCampaignProgressStore(storage);
  assert.deepEqual(store.snapshot(), { cleared: 3, readable: true, warning: "none" });
  assert.equal(storage.calls.set.length, 0);
});

test("A05 通过下一关推进到 4", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(3) });
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(3);
  assert.equal(result.ok, true);
  assert.equal(result.snapshot.cleared, 4);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(4));
});

test("A06 第 8 关通关后记录 8，可重复识别", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(7) });
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(7);
  assert.equal(result.snapshot.cleared, 8);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(8));
  // 重新创建 store 仍读到 8（8/8 可识别）
  const reloaded = createCampaignProgressStore(storage);
  assert.deepEqual(reloaded.snapshot(), { cleared: 8, readable: true, warning: "none" });
});

test("A07 已通关后重玩第 1 关：不写、不回退到 9 或 1", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(8) });
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(0);
  assert.equal(result.ok, true);
  assert.equal(result.persisted, true);
  assert.equal(result.snapshot.cleared, 8);
  assert.equal(storage.calls.set.length, 0);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(8));
});

test("A08 重玩已通过的低关：高水位不变且不写", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(5) });
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(1);
  assert.equal(result.snapshot.cleared, 5);
  assert.equal(storage.calls.set.length, 0);
});

test("A09 提前挑战高关：一次写跳到高水位", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(2) });
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(5);
  assert.equal(result.snapshot.cleared, 6);
  assert.equal(storage.calls.set.length, 1);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(6));
});

test("A10 从空白直接挑战第 8 关：一次写 8", () => {
  const storage = makeStorage();
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(7);
  assert.deepEqual(result, {
    ok: true,
    persisted: true,
    reason: null,
    snapshot: { cleared: 8, readable: true, warning: "none" },
  });
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(8));
});

test("A11–A13 失败/同归于尽不调用记录：单独调用 snapshot 不改变存储", () => {
  for (const initial of [null, canonical(3), canonical(8)]) {
    const storage = makeStorage(initial ? { [CAMPAIGN_PROGRESS_KEY]: initial } : {});
    const store = createCampaignProgressStore(storage);
    const before = store.snapshot();
    store.snapshot();
    store.snapshot();
    assert.deepEqual(store.snapshot(), before);
    assert.equal(storage.calls.set.length, 0);
    assert.equal(storage.calls.remove.length, 0);
  }
});

test("A14 非法关卡索引一律拒绝，不写", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(2) });
  const store = createCampaignProgressStore(storage);
  const before = store.snapshot();
  const getCountBefore = storage.calls.get.length;
  for (const bad of [-1, 8, 9, 1.5, "3", null, undefined, NaN, Infinity, "0"]) {
    const result = store.recordClear(bad);
    assert.equal(result.ok, false, `stageIndex ${String(bad)} 应被拒绝`);
    assert.equal(result.persisted, false);
    assert.equal(result.reason, "invalid-stage");
    assert.deepEqual(result.snapshot, before);
  }
  // 非法调用在写前校验就返回，不再增加读取次数，更不会写。
  assert.equal(storage.calls.get.length, getCountBefore);
  assert.equal(storage.calls.set.length, 0);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(2));
});

test("B01 损坏值：按未通关显示、原字节不动，真实清关后重建合法值", () => {
  const raw = '{"version":1,"cleared":5';
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: raw });
  const store = createCampaignProgressStore(storage);
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: true, warning: "corrupt" });
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), raw);
  assert.equal(storage.calls.set.length, 0);

  const result = store.recordClear(0);
  assert.deepEqual(result, {
    ok: true,
    persisted: true,
    reason: null,
    snapshot: { cleared: 1, readable: true, warning: "none" },
  });
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(1));
});

test("B02 各种损坏/越界/非规范值均归为 corrupt + cleared 0", () => {
  const corruptValues = [
    "",
    "   ",
    "{",
    "not json",
    "null",
    "[]",
    "3",
    '"3"',
    "true",
    canonical(0).replace('"version":1', '"version":2'),
    canonical(0).replace('"version":1', '"version":"1"'),
    '{"version":1,"cleared":"3"}',
    '{"version":1,"cleared":9}',
    '{"version":1,"cleared":99}',
    '{"version":1,"cleared":-1}',
    '{"version":1,"cleared":2.5}',
    '{"version":1,"cleared":null}',
    '{"version":1,"cleared":true}',
    '{"version":1,"cleared":[]}',
    '{"version":1}',
    '{"cleared":3}',
    '{"version":1,"cleared":3,"best":1}',
    '{"cleared":3,"version":1,"extra":0}',
    '{"version":1,"cleared":3,"version":1}',
    String(3),
  ];
  for (const raw of corruptValues) {
    const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: raw });
    const store = createCampaignProgressStore(storage);
    assert.deepEqual(
      store.snapshot(),
      { cleared: 0, readable: true, warning: "corrupt" },
      `值 ${JSON.stringify(raw)} 应归为 corrupt`,
    );
    assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), raw, "读取损坏值不得改写原字节");
    assert.equal(storage.calls.set.length, 0);
  }
});

test("B02b 非字符串原始值也算损坏", () => {
  const storage = makeStorage();
  storage.getItem = () => 42;
  const store = createCampaignProgressStore(storage);
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: true, warning: "corrupt" });
});

test("B02c 合法边界：0 与 8 可接受，空白包裹可接受，2.0 视为整数", () => {
  const cases = [
    [canonical(0), 0],
    [canonical(8), 8],
    [`  ${canonical(4)}\n`, 4],
    ['{"version":1,"cleared":2.0}', 2],
    ['{"cleared":6,"version":1}', 6],
    ['{"version":1,"cleared":-0}', 0],
  ];
  for (const [raw, expected] of cases) {
    const store = createCampaignProgressStore(makeStorage({ [CAMPAIGN_PROGRESS_KEY]: raw }));
    assert.deepEqual(
      store.snapshot(),
      { cleared: expected, readable: true, warning: "none" },
      `值 ${JSON.stringify(raw)} 应读为 ${expected}`,
    );
  }
});

test("B03 读取抛错：降为 read-unavailable，不写、不抛错", () => {
  const storage = withFailures(makeStorage(), { read: true });
  const store = createCampaignProgressStore(storage);
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: false, warning: "read-unavailable" });

  const result = store.recordClear(0);
  assert.equal(result.ok, false);
  assert.equal(result.persisted, false);
  assert.equal(result.reason, "read-unavailable");
  assert.deepEqual(result.snapshot, { cleared: 1, readable: false, warning: "read-unavailable" });
  assert.equal(storage.calls.set.length, 0);
});

test("B03b 显式 null / 缺方法 / 非对象存储按不可用处理，不回退到全局", () => {
  // 注意：省略参数（或显式 undefined，按默认参数语义视同省略）走 globalThis.localStorage，见 B03c/B03d。
  for (const candidate of [null, {}, { setItem() {}, removeItem() {} }, 42, "localStorage", [1, 2]]) {
    const store = createCampaignProgressStore(candidate);
    assert.deepEqual(store.snapshot(), { cleared: 0, readable: false, warning: "read-unavailable" });
    assert.equal(store.snapshot().cleared, 0);
    assert.deepEqual(store.clear(), {
      ok: false,
      reason: "read-unavailable",
      snapshot: { cleared: 0, readable: false, warning: "read-unavailable" },
    });
    assert.deepEqual(store.recordClear(0), {
      ok: false,
      persisted: false,
      reason: "read-unavailable",
      snapshot: { cleared: 1, readable: false, warning: "read-unavailable" },
    });
  }
});

test("B03c 全局 localStorage 缺失时创建 store 不抛错", () => {
  assert.equal(typeof globalThis.localStorage, "undefined");
  const store = createCampaignProgressStore();
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: false, warning: "read-unavailable" });
});

test("B03d 全局 localStorage 访问器抛错被捕获", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("SecurityError: localStorage denied");
    },
  });
  try {
    const store = createCampaignProgressStore();
    assert.deepEqual(store.snapshot(), { cleared: 0, readable: false, warning: "read-unavailable" });
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  }
});

test("B04 写失败：底层保持旧值，会话进度到 3 并标记 write-failed", () => {
  const storage = withFailures(makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(2) }), { write: true });
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(2);
  assert.deepEqual(result, {
    ok: false,
    persisted: false,
    reason: "write-failed",
    snapshot: { cleared: 3, readable: true, warning: "write-failed" },
  });
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(2));

  // 刷新：新 store 只能读到旧的 2，警告消失，体现诚实回退。
  const reloaded = createCampaignProgressStore(makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(2) }));
  assert.deepEqual(reloaded.snapshot(), { cleared: 2, readable: true, warning: "none" });
});

test("B04b 写失败会话里继续赢低关：不降级，仍保留待保存高水位", () => {
  const storage = withFailures(makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(2) }), { write: true });
  let failWrites = true;
  const original = storage.setItem;
  storage.setItem = (key, value) => {
    if (failWrites) return original(key, value);
    makeStorageSet(storage, key, value);
  };
  const store = createCampaignProgressStore(storage);
  store.recordClear(2);
  const result = store.recordClear(0);
  assert.equal(result.snapshot.cleared, 3);
  assert.equal(result.snapshot.warning, "write-failed");

  failWrites = false;
  const retried = store.recordClear(0);
  assert.equal(retried.ok, true);
  assert.equal(retried.snapshot.cleared, 3);
  assert.equal(retried.snapshot.warning, "none");
});

// 把一次成功写入落到 Map 上（绕过被注入的抛错 setItem）。
function makeStorageSet(storage, key, value) {
  storage.map.set(key, String(value));
}

test("B05 首次写失败后恢复：下一次真实清关一次写到位并清除警告", () => {
  const storage = makeStorage();
  let failNext = true;
  storage.setItem = (key, value) => {
    if (failNext) {
      failNext = false;
      throw new Error("QuotaExceededError");
    }
    storage.map.set(key, String(value));
  };
  const store = createCampaignProgressStore(storage);

  const first = store.recordClear(0);
  assert.equal(first.ok, false);
  assert.equal(first.snapshot.cleared, 1);
  assert.equal(first.snapshot.warning, "write-failed");
  assert.equal(storage.map.has(CAMPAIGN_PROGRESS_KEY), false);

  const second = store.recordClear(1);
  assert.equal(second.ok, true);
  assert.deepEqual(second.snapshot, { cleared: 2, readable: true, warning: "none" });
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(2));
});

test("B06 写一直失败且删除也失败：快照不降级，clear() 返回 storage-error", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(2) });
  storage.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  storage.removeItem = () => {
    throw new Error("SecurityError");
  };
  const store = createCampaignProgressStore(storage);
  store.recordClear(2);
  const result = store.clear();
  assert.deepEqual(result, {
    ok: false,
    reason: "storage-error",
    snapshot: { cleared: 3, readable: true, warning: "write-failed" },
  });
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(2));
});

test("B07 清零成功：只删除足迹键，快照回到首次状态", () => {
  const otherKeys = {
    "stick-arena-difficulty": "hard",
    "stick-arena-look-p1": "tall",
    "stick-arena-look-p2": "visor",
    "stick-arena-knockback": '{"scattergun":140}',
  };
  const storage = makeStorage({ ...otherKeys, [CAMPAIGN_PROGRESS_KEY]: canonical(5) });
  const store = createCampaignProgressStore(storage);
  const result = store.clear();
  assert.deepEqual(result, {
    ok: true,
    reason: null,
    snapshot: { cleared: 0, readable: true, warning: "none" },
  });
  assert.deepEqual(storage.calls.remove, [CAMPAIGN_PROGRESS_KEY]);
  assert.equal(storage.map.has(CAMPAIGN_PROGRESS_KEY), false);
  for (const [key, value] of Object.entries(otherKeys)) {
    assert.equal(storage.map.get(key), value, `${key} 不得被清零影响`);
  }
});

test("B08 清零从不调用整个 localStorage 的 clear()", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(5) });
  let clearAllCalled = 0;
  storage.clear = () => {
    clearAllCalled += 1;
  };
  const store = createCampaignProgressStore(storage);
  store.clear();
  assert.equal(clearAllCalled, 0);
});

test("B09 清零后真实通关第 3 关：写规范 3，而不是残留旧值", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(7) });
  const store = createCampaignProgressStore(storage);
  assert.equal(store.clear().ok, true);
  const result = store.recordClear(2);
  assert.equal(result.snapshot.cleared, 3);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(3));
});

test("B10 会话未保存值在清零成功后一起消失", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(5) });
  const original = storage.setItem;
  let failWrites = true;
  storage.setItem = (key, value) => {
    if (failWrites) throw new Error("QuotaExceededError");
    original(key, value);
  };
  const store = createCampaignProgressStore(storage);
  store.recordClear(6);
  assert.equal(store.snapshot().cleared, 7);
  assert.equal(store.snapshot().warning, "write-failed");

  failWrites = false;
  assert.equal(store.clear().ok, true);
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: true, warning: "none" });
  assert.equal(storage.map.has(CAMPAIGN_PROGRESS_KEY), false);
});

test("B10b 读取不可用时不访问存储，也不假称清零成功", () => {
  const storage = withFailures(makeStorage(), { read: true });
  const store = createCampaignProgressStore(storage);
  const before = store.snapshot();
  let removeCalls = 0;
  storage.removeItem = () => {
    removeCalls += 1;
  };
  const result = store.clear();
  assert.equal(result.ok, false);
  assert.equal(result.reason, "read-unavailable");
  assert.deepEqual(result.snapshot, before);
  assert.equal(removeCalls, 0);
});

test("B11 写入在成功落盘后抛错：仍保留待保存状态但不降级", () => {
  const storage = withFailures(makeStorage(), { write: true, after: true });
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(0);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "write-failed");
  assert.equal(result.snapshot.cleared, 1);
  // 下一次真实清关会按落盘后的值继续合并。
  const next = store.recordClear(1);
  assert.equal(next.snapshot.warning, "write-failed");
  assert.equal(next.snapshot.cleared, 2);
});

test("多标签页：写前重读，取最高合法值，不把已落盘的进度写低", () => {
  const storage = makeStorage();
  const tabA = createCampaignProgressStore(storage);
  const tabB = createCampaignProgressStore(storage);
  assert.equal(tabA.snapshot().cleared, 0);
  assert.equal(tabB.snapshot().cleared, 0);

  tabA.recordClear(4); // 写 5
  const result = tabB.recordClear(1); // B 的旧缓存是 0，但重读后 target = max(5, 2)
  assert.equal(result.snapshot.cleared, 5);
  assert.equal(storage.calls.set.length, 1, "B 不需要写，因为 5 已覆盖");
  assert.equal(tabB.snapshot().cleared, 5);
});

test("另一标签页清零后，陈旧页面不会凭旧显示值写回旧进度", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(6) });
  const tab = createCampaignProgressStore(storage);
  assert.equal(tab.snapshot().cleared, 6);

  // 另一标签页删除足迹键
  storage.map.delete(CAMPAIGN_PROGRESS_KEY);

  // 陈旧页面重玩第 1 关：已成功持久化的 6 不参与 target，只写 1。
  const result = tab.recordClear(0);
  assert.equal(result.snapshot.cleared, 1);
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(1));
});

test("高水位不变量：任意合法胜利序列都不会让有效值下降", () => {
  const storage = makeStorage();
  const store = createCampaignProgressStore(storage);
  const sequence = [0, 1, 0, 3, 2, 5, 4, 7, 0, 7];
  let best = 0;
  for (const stage of sequence) {
    const result = store.recordClear(stage);
    assert.equal(result.ok, true);
    assert.ok(result.snapshot.cleared >= best, "有效值只增不减");
    best = result.snapshot.cleared;
    const stored = JSON.parse(storage.map.get(CAMPAIGN_PROGRESS_KEY)).cleared;
    assert.equal(stored, best, "落盘值与快照一致");
  }
  assert.equal(best, 8);
});

test("同一关重复通过不累加", () => {
  const storage = makeStorage();
  const store = createCampaignProgressStore(storage);
  for (let i = 0; i < 5; i += 1) store.recordClear(2);
  assert.equal(store.snapshot().cleared, 3);
  assert.equal(storage.calls.set.length, 1);
});

test("snapshot() 返回新对象，修改它不会改变 store 内部状态", () => {
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(4) });
  const store = createCampaignProgressStore(storage);
  const first = store.snapshot();
  first.cleared = 8;
  first.warning = "corrupt";
  assert.deepEqual(store.snapshot(), { cleared: 4, readable: true, warning: "none" });
  assert.notEqual(store.snapshot(), store.snapshot());
});

test("快照组合始终只有契约允许的四种", () => {
  const scenarios = [
    makeStorage(),
    makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(3) }),
    makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(8) }),
    makeStorage({ [CAMPAIGN_PROGRESS_KEY]: "{bad" }),
    withFailures(makeStorage(), { read: true }),
    withFailures(makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(2) }), { write: true }),
  ];
  const allowed = new Set([
    "true/none",
    "true/corrupt",
    "true/write-failed",
    "false/read-unavailable",
  ]);
  for (const storage of scenarios) {
    const store = createCampaignProgressStore(storage);
    const snapshots = [store.snapshot()];
    for (const stage of [0, 1, 7]) {
      snapshots.push(store.recordClear(stage).snapshot);
    }
    snapshots.push(store.clear().snapshot);
    for (const snap of snapshots) {
      const key = `${snap.readable}/${snap.warning}`;
      assert.ok(allowed.has(key), `非法快照组合 ${key}`);
      assert.ok(Number.isInteger(snap.cleared) && snap.cleared >= 0 && snap.cleared <= 8);
      if (snap.warning === "corrupt") assert.equal(snap.cleared, 0, "corrupt 时必须是 0");
      if (snap.warning === "read-unavailable") assert.equal(snap.readable, false);
    }
  }
});

test("损坏值不会阻止普通不写入操作：snapshot 多次也不会改写坏值", () => {
  const raw = '{"version":1,"cleared":3,"best":1}';
  const storage = makeStorage({ [CAMPAIGN_PROGRESS_KEY]: raw });
  const store = createCampaignProgressStore(storage);
  for (let i = 0; i < 3; i += 1) store.snapshot();
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), raw);
  assert.equal(storage.calls.set.length, 0);
});

// ---------- 回归：存储能力探测本身抛错（访问器 getter）也不能冒泡到应用层 ----------

test("回归 能力探测：getItem 是抛错访问器时不冒泡，按读不可用降级", () => {
  const storage = withFailures(makeStorage(), { getter: "getItem" });
  const store = createCampaignProgressStore(storage);
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: false, warning: "read-unavailable" });
  // 读不可用时写入会先尝试重读，同样不能抛错，降级为 keep-pending 且不写存储。
  const result = store.recordClear(0);
  assert.equal(result.ok, false);
  assert.equal(result.persisted, false);
  assert.equal(result.reason, "read-unavailable");
  assert.equal(result.snapshot.cleared, 1);
  assert.equal(storage.map.size, 0);
  assert.equal(storage.calls.set.length, 0);
  const cleared = store.clear();
  assert.equal(cleared.ok, false);
  // 该状态已经是“读不可用”，清零不试图读存储，直接按读不可用拒绝。
  assert.equal(cleared.reason, "read-unavailable");
  assert.deepEqual(cleared.snapshot, { cleared: 1, readable: false, warning: "read-unavailable" });
  // 能力探测后不再触碰访问器：重复清理仍是降级结果，不抛错。
  assert.doesNotThrow(() => store.clear());
  assert.deepEqual(store.snapshot(), { cleared: 1, readable: false, warning: "read-unavailable" });
});

test("回归 能力探测：setItem 是抛错访问器时写入降级，快照与内存进度不变", () => {
  const storage = withFailures(makeStorage(), { getter: "setItem" });
  const store = createCampaignProgressStore(storage);
  const result = store.recordClear(2);
  assert.equal(result.ok, false);
  assert.equal(result.persisted, false);
  // 探测失败等价于 setItem 抛错：保留本次会话进度并标记 write-failed，不抛错、不写存储。
  assert.equal(result.reason, "write-failed");
  assert.deepEqual(result.snapshot, { cleared: 3, readable: true, warning: "write-failed" });
  assert.equal(storage.calls.set.length, 0);
  assert.equal(storage.map.size, 0);
});

test("回归 能力探测：removeItem 是抛错访问器时清零返回 storage-error，快照保持不变", () => {
  const storage = withFailures(makeStorage({ [CAMPAIGN_PROGRESS_KEY]: canonical(5) }), { getter: "removeItem" });
  const store = createCampaignProgressStore(storage);
  const result = store.clear();
  assert.equal(result.ok, false);
  assert.equal(result.reason, "storage-error");
  assert.deepEqual(result.snapshot, { cleared: 5, readable: true, warning: "none" });
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(5));
  assert.equal(storage.calls.remove.length, 0);
});

test("回归 能力探测：getter 恢复后由下一次真实清关重试读取，snapshot 不主动重读", () => {
  const storage = makeStorage();
  const normalGetItem = storage.getItem;
  const descriptor = { configurable: true, enumerable: true, writable: true, value: normalGetItem };
  Object.defineProperty(storage, "getItem", {
    configurable: true,
    enumerable: true,
    get() {
      throw new Error("getter getItem");
    },
  });
  const store = createCampaignProgressStore(storage);
  assert.equal(store.snapshot().readable, false);
  Object.defineProperty(storage, "getItem", descriptor);
  assert.equal(Object.getOwnPropertyDescriptor(storage, "getItem").value, normalGetItem);
  // 规格：snapshot() 只返回当前页面状态，不主动重读；恢复要等下一次真实清关。
  assert.deepEqual(store.snapshot(), { cleared: 0, readable: false, warning: "read-unavailable" });
  const result = store.recordClear(1);
  assert.equal(result.persisted, true);
  assert.deepEqual(result.snapshot, { cleared: 2, readable: true, warning: "none" });
  assert.equal(storage.map.get(CAMPAIGN_PROGRESS_KEY), canonical(2));
});
