// 執行：node test/warplans.test.mjs
import assert from "node:assert/strict";
import { canPick, pick, unpick, add, remove, clear, syncOrder, spent, locked, pointsAt, presets, RANK_NEED, MAX } from "../web/src/warplans.js";

assert.equal(pointsAt(9), 9);
assert.equal(pointsAt(10), 12);
assert.equal(RANK_NEED.reduce((a, b) => a + b), 49);

let p = {};
assert.ok(locked(p, "greater"));                               // 沒點地獄浪潮，大型地獄浪潮鎖住
assert.deepEqual(add(p, "greater", 12), p);
p = add(p, "helltide", 12);
p = add(p, "greater", 12);
assert.equal(p.greater, 1);
for (let i = 0; i < 5; i++) p = add(p, "helltide", 12);
assert.equal(p.helltide, MAX);                                  // 單節點最多 3 點
assert.equal(add({ a: 3, b: 3, c: 3, d: 3 }, "e", 12).e, undefined);  // 總點數用完
assert.equal(remove({ helltide: 1, greater: 2 }, "helltide").greater, 0);  // 上層歸零，進階選項連帶退點
assert.equal(remove({ helltide: 2, greater: 2 }, "helltide").greater, 2);
const c = clear({ helltide: 3, greater: 1, pit: 2 }, "helltide");
assert.deepEqual([c.helltide, c.greater, c.pit], [0, 0, 2]);  // 整個節點清空，進階選項連帶清掉
assert.deepEqual(syncOrder(["pit", "helltide"], { helltide: 0, pit: 1, 寶石: 2 }), ["pit", "寶石"]);
for (const s of presets) assert.ok(spent(s.pts) <= 12, s.title);    // 推薦配點不超過 12 點（前期配點刻意留點）
// 活動樹：r → a → b，r → c
const E = [["r", "a"], ["a", "b"], ["r", "c"]];
assert.ok(!canPick([], "b", E, "r"));                           // 沒連到已點節點不能點
assert.deepEqual(pick(pick([], "a", E, "r"), "b", E, "r"), ["a", "b"]);
assert.deepEqual(pick(["a"], "c", E, "r", 1), ["a"]);           // 點數用完
assert.deepEqual(unpick(["a", "c", "b"], "a", E, "r"), ["c"]);  // 退 a，b 斷線一起退
console.log("warplans ok");
