// 執行：node test/timers.test.mjs（對照 2026-12-09 16:03 台北時間實際看到的時程）
import assert from "node:assert/strict";
import { nextWorldBoss, nextLegion, helltide, formatCountdown } from "../public/js/timers.js";

const now = Date.UTC(2026, 11, 9, 8, 3);
assert.deepEqual(nextWorldBoss(now), { at: Date.UTC(2026, 11, 9, 9, 30), name: "Ashava" });
assert.equal(nextLegion(now), Date.UTC(2026, 11, 9, 8, 25));
assert.deepEqual(helltide(now), { active: true, at: Date.UTC(2026, 11, 9, 8, 55) });
assert.deepEqual(helltide(Date.UTC(2026, 11, 9, 8, 57)), { active: false, at: Date.UTC(2026, 11, 9, 9, 0) });
assert.equal(nextLegion(Date.UTC(2026, 11, 9, 8, 25)), Date.UTC(2026, 11, 9, 8, 25)); // 剛好開始那一刻
assert.equal(nextLegion(Date.UTC(2026, 11, 9, 8, 26)), Date.UTC(2026, 11, 9, 8, 50));
assert.equal(formatCountdown(5220e3), "01:27:00");
assert.equal(formatCountdown(-1), "00:00:00");
console.log("timers ok");
