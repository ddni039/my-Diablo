// 世界事件時程（UTC 錨點＋固定週期），換季時程有變就改這裡
const WORLD_BOSS = { anchor: Date.UTC(2023, 9, 27, 14, 0), periodMs: 210 * 60e3 };
const LEGION = { anchor: Date.UTC(2023, 9, 22, 6, 55), periodMs: 25 * 60e3 };
const HELLTIDE_ACTIVE_MIN = 55;

// 世界 Boss 15 場一輪：第幾場 → 哪隻 Boss
const BOSS_ROTATION = "AAADDWWWAADDDWW";
// ponytail: 先用英文原名，等抽出遊戲的繁中字串再換成官方譯名
const BOSS_NAMES = { A: "Ashava", D: "Wandering Death", W: "Avarice" };

/** 錨點之後、現在之後的第一場；回傳 { at, index } */
export function nextOccurrence({ anchor, periodMs }, now) {
  const index = Math.max(0, Math.ceil((now - anchor) / periodMs));
  return { at: anchor + index * periodMs, index };
}

export function nextWorldBoss(now) {
  const { at, index } = nextOccurrence(WORLD_BOSS, now);
  return { at, name: BOSS_NAMES[BOSS_ROTATION[index % BOSS_ROTATION.length]] };
}

export function nextLegion(now) {
  return nextOccurrence(LEGION, now).at;
}

/** 地獄浪潮：每小時 :00 開始、:55 結束 */
export function helltide(now) {
  const hourStart = now - (now % 3600e3);
  const end = hourStart + HELLTIDE_ACTIVE_MIN * 60e3;
  return now < end ? { active: true, at: end } : { active: false, at: hourStart + 3600e3 };
}

export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [s / 3600, (s % 3600) / 60, s % 60].map(n => String(Math.floor(n)).padStart(2, "0")).join(":");
}
