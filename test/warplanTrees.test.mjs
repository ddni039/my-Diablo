// 執行：node test/warplanTrees.test.mjs
import assert from "node:assert/strict";
import { trees, exclusiveWith, boonAdd, boonRemove, boonSpent } from "../web/src/warplanTrees.js";
import { pick, TREE_MAX } from "../web/src/warplans.js";

assert.deepEqual(trees.map(t => t.id), ["whispers", "nightmare", "helltide", "undercity", "lair", "hordes", "pit", "boons"]);
// 每棵樹：每個節點都能從根一路點到，座標都在 size 內
for (const t of trees) {
  const ids = t.nodes.map(x => x.id);
  let reach = [];
  for (let grew = true; grew;) { grew = false; for (const id of ids) { const s = pick(reach, id, t.edges, t.root, 999); if (s !== reach) { reach = s; grew = true; } } }
  assert.equal(reach.length, ids.length, t.id);
  assert.ok(t.nodes.every(x => x.at[0] > 0 && x.at[0] < t.size[0] && x.at[1] > 0 && x.at[1] < t.size[1]), t.id);
  assert.ok(t.edges.flat().every(id => id === t.root || ids.includes(id)), t.id);
}

const ht = trees.find(t => t.id === "helltide");
assert.ok(exclusiveWith(ht, ["C1", "C2"], "C3"));                  // 三選一互斥
assert.ok(!exclusiveWith(ht, ["C1", "C2"], "L1"));
assert.equal(trees.find(t => t.id === "lair").nodes.find(x => x.id === "A1").label, "符文巢穴");

const boons = trees.find(t => t.id === "boons"), [root, two] = boons.paths[0].nodes;
// 每條路徑點滿：起點 + 4 個非起點節點，第 5 個被擋；最佳組合 1+25+3+3+1 = 33，×4 = 132
let full = {};
for (let k = 0; k < 3; k++) for (const x of boons.paths[0].nodes) for (let i = 0; i < x.max; i++) full = boonAdd(boons, full, x, 999);
assert.equal(Object.values(full).filter(Boolean).length, 5);
assert.equal(boons.paths.length * (1 + 25 + 3 + 3 + 1), boons.total);
assert.deepEqual(boonAdd(boons, {}, two, 132), {});                // 沒點起點不能點
let b = boonAdd(boons, {}, root, 132); b = boonAdd(boons, b, two, 132); b = boonAdd(boons, b, root, 132);
assert.deepEqual(b, { "ca.root": 1, "ca.2for1": 1 });              // 起點最多 1 級
assert.equal(boonSpent(boonRemove(boons, b, root)), 0);            // 退掉起點，整條路徑清空
console.log("warplanTrees ok");

// InfinityBuilds 推薦配點：活動樹 7 點都能依序點到且不互斥；恩澤剛好 132 點、每條路徑 4 個非起點節點
for (const t of trees.filter(t => t.kind === "graph")) for (const p of t.presets ?? []) {
  let s = [];
  for (const id of p.pick) { assert.ok(!exclusiveWith(t, s, id), `${t.id} ${p.title} ${id}`); s = pick(s, id, t.edges, t.root, TREE_MAX); }
  assert.deepEqual(s, p.pick, `${t.id} ${p.title}`);
}
const bp = Object.fromEntries(boons.presets[0].pick);
assert.equal(boonSpent(bp), 132);
let bb = {};
for (const [id, lv] of boons.presets[0].pick) for (let i = 0; i < lv; i++) bb = boonAdd(boons, bb, boons.nodes.find(x => x.id === id), 132);
assert.deepEqual(bb, bp);
console.log("presets ok");
