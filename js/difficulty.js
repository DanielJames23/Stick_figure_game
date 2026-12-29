const STORAGE_KEY = "stick-arena-difficulty";

export const DIFFICULTIES = [
  { id: "easy", name: "简单", level: 1, hint: "电脑转身和出手都慢，较少抢武器，也不太会瞄准。" },
  { id: "normal", name: "普通", level: 2, hint: "电脑会追击、抢武器，并躲开明显的危险。" },
  { id: "hard", name: "困难", level: 3, hint: "电脑几乎立刻转向和出手，瞄准准，会积极抢武器并躲开危险。" },
];

export function difficultyById(id) {
  return DIFFICULTIES.find((item) => item.id === id) || DIFFICULTIES[1];
}

export function loadDifficulty() {
  try {
    return difficultyById(localStorage.getItem(STORAGE_KEY)).id;
  } catch {
    return "normal";
  }
}

export function saveDifficulty(id) {
  const chosen = difficultyById(id).id;
  try {
    localStorage.setItem(STORAGE_KEY, chosen);
  } catch {
    // 本地存储不可用时，本局仍使用当前选择。
  }
  return chosen;
}

export function campaignAiLevel(baseLevel, stageIndex) {
  return Math.min(5, baseLevel + Math.floor(stageIndex / 2));
}

export function freeMapTier(round) {
  if (round <= 1) return 0;
  if (round <= 3) return 1;
  return 2;
}

export function mapTierName(tier) {
  if (tier <= 0) return "轻松";
  if (tier === 1) return "普通";
  if (tier === 2) return "险恶";
  return "极险";
}

// 闯关地图复杂度 = 关卡基准 tier + 难度偏移：简单 -1、普通 0、困难 +1，封顶极险。
export function campaignMapTier(stageTier, difficultyId) {
  const offset = difficultyId === "easy" ? -1 : difficultyId === "hard" ? 1 : 0;
  return Math.max(0, Math.min(3, stageTier + offset));
}
