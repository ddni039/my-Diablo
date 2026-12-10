// 執行：node test/bosses.test.mjs
// bosses.json 是人工整理（攻略網站）的；掉落物名稱必須對得上遊戲資料的 uniques.json，改版後重跑就知道哪些要更新
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const load = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const names = new Set(load("uniques").items.map(it => it.name));
const { bosses, shared } = load("bosses");

const all = [...bosses.flatMap(b => b.drops), ...shared.mythic, ...shared.unique];
const missing = all.filter(n => !names.has(n));
assert.deepEqual(missing, [], `uniques.json 找不到：${missing.join("、")}`);
assert.equal(new Set(bosses.map(b => b.id)).size, bosses.length, "Boss id 重複");
assert.ok(bosses.every(b => b.locations.length && b.key && b.sources.length), "每個 Boss 都要有地點、鑰匙、來源");
console.log("bosses ok");
