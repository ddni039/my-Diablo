// 執行：node test/ui.test.mjs（UI 相關的純函式測試，每段一個區塊，往下追加）
import assert from "node:assert/strict";

// --- scrollBehavior：只有技能樹同 path 改 query 不捲動 ---
import { scrollBehavior } from "../web/src/scrollBehavior.js";
{
  const r = (path, hash = "") => ({ path, hash });
  assert.equal(scrollBehavior(r("/skill-tree/barbarian"), r("/skill-tree/barbarian")), false);
  assert.deepEqual(scrollBehavior(r("/uniques"), r("/uniques")), { top: 0 });
  assert.deepEqual(scrollBehavior(r("/uniques"), r("/")), { top: 0 });
  assert.deepEqual(scrollBehavior(r("/skill-tree/rogue"), r("/skill-tree/barbarian")), { top: 0 });
  assert.deepEqual(scrollBehavior(r("/about", "#x"), r("/about")), { el: "#x", behavior: "smooth" });
}

// --- pinch：雙指縮放數學 ---
import { pinchStart, pinchCam, inside } from "../web/src/pinch.js";
{
  const cam = { s: 1, x: 10, y: 20 }, clamp = s => Math.min(4, Math.max(0.5, s));
  assert.equal(pinchStart([[50, 50], [50, 50]], cam), null);  // 距離 0 不可建立（否則 NaN）
  assert.equal(pinchStart([[50, 50], [50.5, 50]], cam), null);
  const pin = pinchStart([[100, 100], [200, 100]], cam);
  const [s, x, y] = pinchCam(pin, [[50, 100], [250, 100]], clamp);  // 距離加倍、中點不動
  assert.equal(s, 2);
  assert.deepEqual([x, y], [150 - (150 - 10) * 2, 100 - (100 - 20) * 2]);  // 中點底下的內容位置不變
  assert.deepEqual(pinchCam(pin, [[130, 120], [230, 120]], clamp), [1, 40, 40]);  // 平移 (30,20)
  assert.equal(pinchCam(pin, [[0, 100], [1000, 100]], clamp)[0], 4);  // clamp
  const re = pinchStart([[0, 0], [30, 40]], { s: 2, x: 5, y: 6 });  // 以目前視角重建基準
  assert.deepEqual([re.d, re.s, re.x, re.y], [50, 2, 5, 6]);
  // 兩指 target 不同但都在容器內 → 兩指都算；一指在容器外 → 只算一指
  const A = { target: "img" }, B = { target: "svg" }, C = { target: "out" }, has = el => el !== "out";
  assert.equal(inside([A, B], has).length, 2);
  assert.deepEqual(inside([A, C], has), [A]);
}

console.log("ui ok");
