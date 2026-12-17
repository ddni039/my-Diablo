// 執行：node test/skillTree.test.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { buildTree, rankOf, totalSpent, isLit, hubSpent, hubUnlocked, canAdd, canRemove, add, remove, describe, encode, decode, normalize, layoutTree, exclusiveSiblings, excluded, removalImpact } from "../web/src/skillTree.js";
import { MAX_POINTS, PRESETS, clampPoints, presetFor } from "../web/src/skillPoints.js";

const n = (id, type, o = {}) => ({ id, type, maxRanks: type === "active" ? 15 : type === "mod" ? 1 : 0, ...o });
const fixture = {
  nodes: {
    1: n(1, "hub", { req: 0, to: [{ id: 10 }, { id: 11 }] }),
    2: n(2, "hub", { req: 3, to: [{ id: 20 }, { id: 1 }] }),
    10: n(10, "active", { to: [{ id: 12 }, { id: 13 }, { id: 30 }], skill: 100 }),
    11: n(11, "active", { to: [{ id: 30 }] }),
    12: n(12, "mod", { exclusive: 7 }),
    13: n(13, "mod", { exclusive: 7 }),
    30: n(30, "joint", { to: [{ id: 31 }] }),
    31: n(31, "mod"),
    20: n(20, "active", { to: [{ id: 21 }] }),
    21: n(21, "mod"),
  },
  text: { 100: { tpl: "傷害 {0}% 持續 {1} 秒", vals: [[10, 2], [20, 3]] }, "100:5": { full: ["造成 15 點傷害", "造成 30.5 點傷害"] } },
};
const t = buildTree(fixture, 10);
assert.deepEqual(t.hubs, [1, 2]);
assert.deepEqual(t.parents[30], [10, 11]);                     // joint 有兩個父節點
assert.equal(t.parents[1], undefined);                          // hub 不記父節點

// 門檻：空樹只有 hub 1 底下可點；hub 2 要 3 點
assert.ok(canAdd(t, {}, 10) && !canAdd(t, {}, 12) && !canAdd(t, {}, 20));
assert.ok(!canAdd(t, {}, 1));                                   // hub 本身不能點
let p = add(t, {}, 10);
assert.ok(canAdd(t, p, 12) && !canAdd(t, p, 20));
p = add(t, add(t, p, 10), 10);                                  // 10 有 3 點
assert.equal(hubSpent(t, p, 1), 3);
assert.ok(hubUnlocked(t, p, 2) && canAdd(t, p, 20));
// exclusive
p = add(t, p, 12);
assert.ok(!canAdd(t, p, 13));
// joint 傳遞：10 有點 → joint lit → 31 可點
assert.ok(isLit(t, p, 30) && canAdd(t, p, 31));
assert.ok(!isLit(t, {}, 30));
// 單節點 maxRanks
assert.ok(!canAdd(t, { 12: 1 }, 12));
// 總點數上限
let q = {};
for (let i = 0; i < 15; i++) q = add(t, q, 10);
assert.equal(totalSpent(q), 10);
// 退點連帶清除：10 歸零時 12 一併清掉；31 還有 11 路徑？11 沒點 → 一併清
p = { 10: 1, 12: 1, 31: 1 };
assert.ok(canRemove(t, p, 10));
assert.deepEqual(remove(t, p, 10), {});
p = { 10: 1, 11: 1, 31: 1 };                                    // 31 經 joint 另有 11 支撐
assert.deepEqual(remove(t, p, 10), { 11: 1, 31: 1 });
// 退點會讓 hub 2 門檻失效 → 禁止
p = { 10: 3, 20: 1 };
assert.ok(!canRemove(t, p, 10));
assert.equal(remove(t, p, 10), p);                              // 不能退回傳原物件
assert.ok(canRemove(t, { 10: 4, 20: 1 }, 10));
assert.ok(canRemove(t, { 10: 3, 20: 1 }, 20));
assert.ok(!canRemove(t, {}, 10));
// 輸入不被改動
const frozen = Object.freeze({ 10: 2 });
add(t, frozen, 10); remove(t, frozen, 10);
// encode / decode
const e = encode({ 396: 5, 10: 1, 7: 0 });
assert.equal(e, "10.1-396.5");
assert.deepEqual(decode(e), { 10: 1, 396: 5 });
assert.deepEqual(decode("x-1.0-2.3-"), { 2: 3 });
assert.equal(encode({}), "");
// describe：rank 0 用等級 1，數值片段 num = true
const txt = ps => ps.map(x => x.text).join("");
assert.equal(txt(describe(fixture, t.nodes[10], 0)), "傷害 10% 持續 2 秒");
assert.equal(txt(describe(fixture, t.nodes[10], 2)), "傷害 20% 持續 3 秒");
assert.deepEqual(describe(fixture, t.nodes[10], 1).filter(x => x.num).map(x => x.text), ["10", "2"]);
assert.equal(txt(describe(fixture, { skill: 100, mod: 5 }, 2)), "造成 30.5 點傷害");
assert.deepEqual(describe(fixture, { skill: 100, mod: 5 }, 0).filter(x => x.num).map(x => x.text), ["15"]);

// 真實樹
const raw = readFileSync(new URL("../tools/data/wowhead-barbarian-raw.json", import.meta.url), "utf8");
const tree = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)).tree;
const nodes = {};
for (const [id, r] of Object.entries(tree.nodes)) {
  nodes[id] = {
    id: +id,
    type: r.rewardType === null ? (r.rootNodeType === 2 ? "joint" : "hub") : r.rewardType === 0 ? "active" : "mod",
    maxRanks: r.maxRanks, req: r.reqPointsSpent, exclusive: r.exclusiveSetId ?? undefined,
    to: r.connections.map(c => ({ id: c.nodeId })),
  };
}
const T = buildTree({ nodes });
assert.equal(T.maxPoints, MAX_POINTS);                         // 沒指定時用 skillPoints.js 的預設
assert.equal(T.nodes[T.hubs[0]].req, 0);
const [h0, h1] = T.hubs;
const reachable = id => canAdd(T, {}, +id);
const open = Object.keys(nodes).filter(reachable);
assert.ok(open.length > 0);
for (const id of open) assert.ok(T.parents[id].includes(h0), `空樹可點的 ${id} 應在基本 hub 底下`);
const skill = open.find(id => nodes[id].type === "active");
let P = {};
for (let i = 0; i < 3; i++) P = add(T, P, +skill);
assert.equal(rankOf(P, +skill), 3);
assert.ok(hubUnlocked(T, P, h1));
const core = Object.keys(nodes).find(id => canAdd(T, P, +id) && !open.includes(id) && T.parents[id]?.includes(h1));
assert.ok(core, "3 點後核心 hub 底下的技能可點");
assert.ok(!canAdd(T, {}, +core));
assert.ok(!canRemove(T, add(T, P, +core), +skill));            // 退了會讓核心技能失去門檻
// 總點數上限：反覆貪婪加點直到沒有可加
let G = {};
for (let go = true; go;) {
  go = false;
  for (const id of Object.keys(nodes)) if (canAdd(T, G, +id)) { G = add(T, G, +id); go = true; }
}
assert.equal(totalSpent(G), MAX_POINTS);
assert.equal(Object.keys(nodes).filter(id => canAdd(T, G, +id)).length, 0);
// 網址來的配點：合法的照原樣保留（順序打亂也行），非法的丟掉
assert.deepEqual(normalize(T, decode(encode(G).split("-").reverse().join("-"))), G);
const bad = normalize(T, decode(`${skill}.99-99999.5-${h1}.3-${core}.2`));
assert.equal(rankOf(bad, +skill), 15);                          // 超過等級上限截到 15
assert.equal(rankOf(bad, 99999), 0);                            // 不存在的節點
assert.equal(rankOf(bad, h1), 0);                               // hub 不能投點
assert.equal(rankOf(bad, +core), 2);                            // 門檻在重放中達成，保留
assert.deepEqual(normalize(T, decode(`${core}.2`)), {});        // 門檻沒達成，丟掉
const ex = Object.values(nodes).filter(x => x.exclusive != null && canAdd(T, bad, x.id));
const pair = ex.filter(x => x.exclusive === ex[0].exclusive).slice(0, 2);
assert.equal(pair.length, 2);
assert.equal(totalSpent(normalize(T, { ...bad, [pair[0].id]: 1, [pair[1].id]: 1 })), totalSpent(bad) + 1); // 互斥只留一個
assert.equal(totalSpent(normalize(T, Object.fromEntries(Object.keys(nodes).map(id => [id, 15])))), MAX_POINTS); // 總點數上限
// 調低總點數：同一份配點用較小的上限重放，會被截到新上限
for (const p of PRESETS) assert.equal(totalSpent(normalize(buildTree({ nodes }, p.points), G)), p.points, p.label);
// 網址／輸入框來的總點數：取整數、限制在 1～MAX_POINTS，無效值用預設
assert.deepEqual([clampPoints("80"), clampPoints(79.6), clampPoints(999), clampPoints(0), clampPoints("abc"), clampPoints(undefined)], [80, 80, MAX_POINTS, MAX_POINTS, MAX_POINTS, MAX_POINTS]);
assert.deepEqual(PRESETS.map(p => [p.id, p.points]), [["eternal", 83], ["eternal-no-skovos", 81], ["season", 83], ["level", 69]]);
assert.equal(MAX_POINTS, 83);
// 同點數的選項：目前選的仍相符就維持，否則取第一個相符，都不符是自訂
assert.deepEqual([presetFor(83, "season"), presetFor(83), presetFor(81, "season"), presetFor(50, "season")], ["season", "eternal", "eternal-no-skovos", "custom"]);
assert.equal(describe({ text: { 1: { tpl: "{0}", vals: [[1], [2]] } } }, { skill: 1 }, 99)[0].text, "2"); // 等級超出取最後一級
// 修飾組合：有對應組合文字就用它（sel 順序不影響），沒有就退回單獨文字
const combo = { text: {
  5: { tpl: "本體 {0}", vals: [[1]] }, "5+2:7": { tpl: "改寫本體 {0}", vals: [[9]] },
  "5:7": { tpl: "燃燒 {0}", vals: [[3]] }, "5:7+2:7": { tpl: "霜凍 {0}", vals: [[3]] },
} };
assert.equal(txt(describe(combo, { skill: 5 }, 1)), "本體 1");
assert.equal(txt(describe(combo, { skill: 5 }, 1, [7, 2])), "改寫本體 9");
assert.equal(txt(describe(combo, { skill: 5, mod: 7 }, 1, [7])), "燃燒 3");
assert.equal(txt(describe(combo, { skill: 5, mod: 7 }, 1, [2, 7])), "霜凍 3");
assert.equal(txt(describe(combo, { skill: 5, mod: 7 }, 1, [7, 9])), "燃燒 3");  // 沒有這組的改寫
console.log("skillTree ok");

// ── 修正檔（data/errata-skilltree.json）本身 ──
const STATUS = ["推定", "待驗證", "未知", "來源確認", "顯示說明", "已驗證"];
const errataSrc = JSON.parse(readFileSync(new URL("errata-skilltree.json", new URL("../data/", import.meta.url))));
for (const [k, e] of Object.entries(errataSrc)) {
  assert.ok(STATUS.includes(e.status), `修正檔 ${k} 的 status 應為 ${STATUS.join("／")}，實際 ${e.status}`);
  assert.ok(typeof e.note === "string" && e.note.trim(), `修正檔 ${k} 的 note 不可為空`);
  if (e.mod !== undefined) assert.ok(Number.isInteger(e.mod), `修正檔 ${k} 的 mod 應為整數，實際 ${e.mod}`);
  if (e.sources !== undefined) assert.ok(Array.isArray(e.sources) && e.sources.every(u => /^https:\/\//.test(u)), `修正檔 ${k} 的 sources 應為 https 網址陣列`);
  if (e.status === "來源確認") assert.ok(e.sources?.length, `修正檔 ${k} 標「來源確認」就要附 sources`);
  // expect：被覆寫欄位的原公式，key 為 sf.<數字> 或 fields.<名稱>，值為字串
  if (e.expect !== undefined) {
    assert.ok(e.expect && typeof e.expect === "object" && !Array.isArray(e.expect), `修正檔 ${k} 的 expect 應為物件`);
    for (const [ek, ev] of Object.entries(e.expect)) {
      assert.ok(/^(sf\.\d+|fields\.\w+)$/.test(ek), `修正檔 ${k} 的 expect key 應為 sf.<數字> 或 fields.<名稱>，實際 ${ek}`);
      assert.ok(typeof ev === "string", `修正檔 ${k} 的 expect["${ek}"] 應為字串`);
    }
  }
  // 有 sf／fields 覆寫的欄位，每一個都要在 expect 有對應的 key
  const overrides = [...Object.keys(e.sf ?? {}).map(n => `sf.${n}`), ...Object.keys(e.fields ?? {}).map(n => `fields.${n}`)];
  for (const ok of overrides) assert.ok(e.expect && ok in e.expect, `修正檔 ${k} 覆寫了 ${ok}，expect 要有對應的 key`);
}
// 各職業「必須包含」的修正 key（其餘由建置自動標示，數量不固定）
// 旋風斬 206435、刃舞 1690398、熾焚烈焰 292737 是從 data/skilltree-*.json 依節點名稱查出的 skill sno
const ERRATA_KEYS = { druid: ["281516", "548399", "333421:11"], rogue: ["399111:1", "1690398"], sorcerer: ["111422:7", "292737"], warlock: ["2214419:0"], barbarian: ["206435"] };
// 建置時自動標示的 5 種警示（status 都是「顯示說明」）
const AUTO_NOTES = [
  "持續傷害顯示為總傷害（原文未寫「每秒」），未與遊戲內數字核對。",
  "原文括號內依角色生命值計算的數值已移除（本站沒有角色資料）。",
  "此句為本站改寫：原文為依角色生命值計算的數值。",
  "數值依攻擊速度每秒 1 次計算，實際會隨攻速變化。",
  "選了特定修飾時，數值依攻擊速度每秒 1 次計算。", // 目前資料 0 筆，仍列為合法句子
];
const errataNotes = new Set(Object.values(errataSrc).map(e => e.note));
const errataStatusByNote = new Map(Object.values(errataSrc).map(e => [e.note, e.status]));

// ── 每個職業的資料健檢（data/skilltree-*.json 動態找，新職業資料產生後自動納入）──
const dataDir = new URL("../data/", import.meta.url);
for (const file of readdirSync(dataDir).filter(f => /^skilltree-.+\.json$/.test(f)).sort()) {
  const cls = file.slice(10, -5);
  const ck = (cond, msg) => assert.ok(cond, `[${cls}] ${msg}`);
  const d = JSON.parse(readFileSync(new URL(file, dataDir)));
  const T = buildTree(d);
  const all = Object.values(d.nodes);
  ck(!("maxPoints" in d), "總點數改由 web/src/skillPoints.js 設定，資料檔不應再有 maxPoints");
  ck(T.hubs.length === 6, `hub 應有 6 個，實際 ${T.hubs.length}`);
  const reqs = T.hubs.map(id => d.nodes[id].req);
  ck(reqs.every((r, i) => i === 0 || r > reqs[i - 1]), `hub 門檻應遞增：${reqs}`);
  // 空樹可點的節點都在第一個 hub 底下
  for (const x of all) if (canAdd(T, {}, x.id)) ck(T.parents[x.id]?.includes(T.hubs[0]), `空樹可點的節點 ${x.id}（${x.name}）不在第一個 hub 底下`);
  // 貪婪加點到不能再加，總點數剛好等於上限
  let pts = {};
  for (let changed = true; changed;) {
    changed = false;
    for (const x of all) { const q = add(T, pts, x.id); if (q !== pts && totalSpent(q) > totalSpent(pts)) { pts = q; changed = true; } }
  }
  ck(totalSpent(pts) === T.maxPoints, `貪婪加點應剛好 ${T.maxPoints} 點，實際 ${totalSpent(pts)}`);
  ck(!all.some(x => canAdd(T, pts, x.id)), "點滿後不應還有可加點的節點");
  // 網址還原：decode 出來的 id 是字串，互斥節點（絕招等）點了多級也要完整保留
  const ult = all.find(x => x.type === "active" && x.exclusive != null && x.maxRanks > 1);
  let u = {};
  for (let changed = true; changed;) {
    changed = false;
    for (const x of all) for (const y of [ult, x]) { const q = y ? add(T, u, y.id) : u; if (q !== u) { u = q; changed = true; } }
  }
  if (ult) ck(rankOf(u, ult.id) > 1, `互斥節點 ${ult.id} 應能點到 2 級以上`);
  ck(encode(normalize(T, decode(encode(u)))) === encode(u), "配點經網址還原後應不變（互斥節點多級不可被截斷）");
  // 修正（errata）：每個值是 [{status, note}, ...]；每個 key 都要對得到節點
  ck(d.errata && typeof d.errata === "object" && !Array.isArray(d.errata), "errata 應為物件");
  for (const [k, list] of Object.entries(d.errata)) {
    const [sk, mod] = k.split(":");
    const hit = all.some(x => String(x.skill) === sk && (mod === undefined ? x.type === "active" : x.type === "mod" && String(x.mod) === mod));
    ck(hit, `errata ${k} 找不到對應的${mod === undefined ? "主動技能" : "修飾"}節點`);
    ck(Array.isArray(list) && list.length > 0, `errata ${k} 應為非空陣列`);
    for (const e of list) {
      ck(STATUS.includes(e.status) && typeof e.note === "string" && e.note.trim(), `errata ${k} 缺 status 或 note`);
      ck(AUTO_NOTES.includes(e.note) || errataNotes.has(e.note), `errata ${k} 出現未知的 note：${e.note}`);
      if (AUTO_NOTES.includes(e.note)) ck(e.status === "顯示說明", `errata ${k} 自動標示句的 status 應為「顯示說明」，實際 ${e.status}`);
      else ck(e.status === errataStatusByNote.get(e.note), `errata ${k} 的 status 應等於修正檔的「${errataStatusByNote.get(e.note)}」，實際 ${e.status}`);
    }
    ck(new Set(list.map(e => e.note)).size === list.length, `errata ${k} 有重複的 note`);
  }
  // 必須包含的 key，且其下要有一筆等於修正檔對應條目的 note
  for (const k of ERRATA_KEYS[cls] ?? []) {
    ck(d.errata[k], `errata 應包含 ${k}`);
    ck(d.errata[k]?.some(x => errataNotes.has(x.note)), `errata ${k} 底下應有一筆 note 等於修正檔條目`);
  }
  const hasNote = (k, pre) => d.errata[k]?.some(e => e.note.startsWith(pre));
  if (cls === "druid") {
    ck(d.errata["333421:11"]?.some(e => e.note === errataSrc.Druid_EarthenBulwark?.note), "大地壁壘修飾 333421:11 底下應有修正檔 Druid_EarthenBulwark 的 note");
    ck(hasNote("333421", "原文括號內依角色生命值計算"), "大地壁壘 333421 應有「原文括號內依角色生命值…」");
    ck(hasNote("1473878", "數值依攻擊速度每秒 1 次"), "石爆 1473878 應有攻速那筆");
  }
  if (cls === "necromancer") ck(Object.values(d.errata).some(l => l.some(e => e.note.startsWith("此句為本站改寫"))), "死靈法師應至少有一個 key 帶「此句為本站改寫…」");
  // 已修正的數值：用 describe 產生第 1 級文字
  const lv1 = key => describe({ text: d.text }, { skill: key }, 1).map(p => p.text).join("");
  // 只取技能本體與組合（單一修飾 "技能:mod" 只改寫一小段，不含完整說明）
  const keysOf = pre => Object.keys(d.text).filter(k => k.startsWith(pre) && (!k.includes(":") || k.includes("+")));
  if (cls === "druid") {
    ck(keysOf("281516").length > 1 && keysOf("548399").length > 1, "德魯伊應有掠鴉與閃電風暴的本體與組合文字");
    for (const k of keysOf("281516")) ck(lv1(k).includes("在 6 秒內") && !lv1(k).includes("在 0 秒內"), `${k} 第 1 級應為「在 6 秒內」：${lv1(k)}`);
    // 修飾 14 把閃電風暴改成被動，文字不再有「每階段」消耗，排除
    for (const k of keysOf("548399").filter(k => !k.split("+")[1]?.split(":").includes("14"))) ck(lv1(k).includes("每階段 15 點"), `${k} 應含「每階段 15 點」：${lv1(k)}`);
  }
  if (cls === "druid") {
    // 大地壁壘修飾 11：第 1、2 級的吸收量
    // 數值由遊戲公式 (SF_6 + SF_9)×100 算出，修正檔標「推定」；實測若不同，這裡的 63%／66% 要一起改
    ck(lv1("333421:11").includes("63%"), `333421:11 第 1 級應含「63%」：${lv1("333421:11")}`);
    ck(describe({ text: d.text }, { skill: "333421:11" }, 2).map(p => p.text).join("").includes("66%"), "333421:11 第 2 級應含「66%」");
  }
  if (cls === "paladin") ck(!lv1("2292204:2").includes("}"), `2292204:2 不應殘留「}」：${lv1("2292204:2")}`);
  if (cls === "rogue") ck(lv1("399111:1").includes("+700"), `399111:1 應以 70 級算成 +700：${lv1("399111:1")}`);
  // 文字資料
  const skills = new Set(all.filter(x => x.type === "active").map(x => x.skill));
  for (const x of all.filter(x => x.type === "active" || x.type === "mod")) {
    if (x.type === "mod") ck(skills.has(x.skill), `修飾 ${x.id}（${x.name}）找不到對應的技能 ${x.skill}`);
    const key = x.type === "mod" ? `${x.skill}:${x.mod}` : x.skill;
    const t = d.text[key];
    ck(t, `節點 ${x.id}（${x.name}）缺文字 ${key}`);
    ck((t.vals ?? t.full)?.length === 15, `${key}（${x.name}）應有 15 級文字`);
    for (const r of [1, 15]) ck(describe(d, x, r).length > 0, `${key}（${x.name}）等級 ${r} 的說明是空的`);
  }
}
console.log("skillTree 各職業資料 ok");

// ── layoutTree：每個職業的版面健檢（技能、樞紐 x 不變；子節點往遠離樞紐的方向展開）──
const R = { hub: 4.5, active: 3, mod: 1.45, joint: 0.9 };
for (const file of readdirSync(dataDir).filter(f => /^skilltree-.+\.json$/.test(f)).sort()) {
  const cls = file.slice(10, -5);
  const ck = (cond, msg) => assert.ok(cond, `[${cls}] layoutTree ${msg}`);
  const d = JSON.parse(readFileSync(new URL(file, dataDir)));
  const before = structuredClone(d);
  const L = layoutTree(d), { pos, H } = L;
  const nodes = Object.values(d.nodes);
  // 1. 位置有限、在範圍內
  for (const x of nodes) {
    const p = pos[x.id];
    ck(p && Number.isFinite(p.x) && Number.isFinite(p.y), `節點 ${x.id} 沒有有限的位置`);
    ck(p.y >= 0 && p.y <= H, `節點 ${x.id} 的 y=${p.y} 超出 [0, ${H}]`);
    ck(p.x >= -2.5 && p.x <= 102.5, `節點 ${x.id} 的 x=${p.x} 超出 [-2.5, 102.5]`);
  }
  // 2. 不重疊（盒狀判定，不含演算法的 0.3 間距）
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j], r = R[a.type] + R[b.type];
    ck(!(Math.abs(pos[a.id].x - pos[b.id].x) < r && Math.abs(pos[a.id].y - pos[b.id].y) < r), `節點 ${a.id}（${a.type}）與 ${b.id}（${b.type}）重疊`);
  }
  // 3. 樞紐、技能保留原 x；樞紐上下順序不變
  for (const x of nodes.filter(x => x.type === "hub" || x.type === "active")) ck(pos[x.id].x === x.x, `${x.type} ${x.id} 的 x 被改動`);
  const hubs = nodes.filter(x => x.type === "hub");
  const byOld = hubs.map(h => h.id).sort((p, q) => d.nodes[p].y - d.nodes[q].y);
  const byNew = hubs.map(h => h.id).sort((p, q) => pos[p].y - pos[q].y);
  assert.deepEqual(byNew, byOld, `[${cls}] layoutTree 樞紐上下順序改變`);
  // 4. 子節點都在遠離樞紐的那一側；同一廣度深度的 x 相同
  const seen = new Set();
  for (const a of nodes.filter(x => x.type === "active")) {
    const h = hubs.find(h => (h.to ?? []).some(t => t.id === a.id));
    const dir = a.x < (h?.x ?? 50) ? -1 : 1;
    const depth = { [a.id]: 0 }, q = [a.id], xAt = {};
    while (q.length) {
      const id = q.shift();
      for (const t of d.nodes[id].to ?? []) {
        const m = d.nodes[t.id];
        if (!m || m.type === "hub" || m.type === "active" || t.id in depth || seen.has(t.id)) continue;
        depth[t.id] = depth[id] + 1; q.push(t.id); seen.add(t.id);
        ck((pos[t.id].x - a.x) * dir > 0, `技能 ${a.id} 的子節點 ${t.id} 不在遠離樞紐的那一側`);
        xAt[depth[t.id]] ??= pos[t.id].x;
        ck(xAt[depth[t.id]] === pos[t.id].x, `技能 ${a.id} 深度 ${depth[t.id]} 的節點 x 不一致`);
      }
    }
  }
  // 5. 確定性、不改動輸入
  assert.deepEqual(layoutTree(d), L, `[${cls}] layoutTree 兩次結果不同`);
  assert.deepEqual(d, before, `[${cls}] layoutTree 改動了輸入`);
  // 6. 高度沒有失控
  ck(H <= 2 * d.size[1], `H=${H} 超過原高度 ${d.size[1]} 的 2 倍`);
}
console.log("layoutTree 各職業版面 ok");

// ---- 規則提示函式：exclusiveSiblings / excluded / removalImpact ----
const dataDirUrl = new URL("../data/", import.meta.url);
const druid = buildTree(JSON.parse(readFileSync(new URL("skilltree-druid.json", dataDirUrl))));
// 前提：415 無 exclusive；678/679 同組 111；720/721/1066 同組 112
assert.equal(druid.nodes[415].exclusive, undefined);
assert.deepEqual(exclusiveSiblings(druid, 678), [679]);          // 二選一 → 一個同伴
assert.deepEqual(exclusiveSiblings(druid, 720).sort((a, b) => a - b), [721, 1066]); // 三選一 → 兩個同伴
assert.deepEqual(exclusiveSiblings(druid, 415), []);             // 主動技沒有互斥組
assert.deepEqual(exclusiveSiblings(t, 12), [13]);                // fixture

assert.ok(!excluded(druid, {}, 678) && !excluded(druid, {}, 679));
let dp = {};
dp = add(druid, add(druid, dp, 415), 678);
assert.equal(rankOf(dp, 678), 1);
assert.ok(excluded(druid, dp, 679) && !excluded(druid, dp, 678) && !excluded(druid, dp, 415));
assert.ok(excluded(t, { 10: 1, 12: 1 }, 13));                    // fixture

// removalImpact：415 只有 1 點，退掉後 joint 熄滅，678 連帶被清
const dpBefore = JSON.stringify(dp);
assert.deepEqual(removalImpact(druid, dp, 415), ["678"]);
assert.equal(JSON.stringify(dp), dpBefore, "removalImpact 不得改動 pts");
assert.deepEqual(removalImpact(druid, { 415: 3, 678: 1 }, 415), []); // 退一點仍亮著，技能還在
assert.deepEqual(removalImpact(druid, {}, 415), []);             // rank 0
assert.deepEqual(removalImpact(t, { 10: 3, 20: 1 }, 10), []);    // hub 2 門檻擋住 → 不能退
assert.deepEqual(removalImpact(t, { 10: 1, 12: 1, 31: 1 }, 10).sort(), ["12", "31"]); // fixture 連帶清除

// 一致性：隨機（固定種子）合法配點，removalImpact 必須剛好等於 remove() 的差異
let seed = 12345;
const rnd = k => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
for (const file of readdirSync(dataDirUrl).filter(f => /^skilltree-.+\.json$/.test(f)).sort()) {
  const tr = buildTree(JSON.parse(readFileSync(new URL(file, dataDirUrl))));
  const ids = Object.keys(tr.nodes);
  for (let run = 0; run < 3; run++) {
    let pp = {};
    for (let i = 0; i < 400; i++) pp = add(tr, pp, ids[rnd(ids.length)]);
    for (const k of Object.keys(pp)) {
      if (!canRemove(tr, pp, k)) { assert.deepEqual(removalImpact(tr, pp, k), [], `[${file}] ${k} 不能退卻有影響`); continue; }
      const nx = remove(tr, pp, k);
      const changed = Object.keys(pp).filter(j => j !== k && rankOf(nx, j) !== rankOf(pp, j));
      assert.deepEqual(removalImpact(tr, pp, k).sort(), changed.sort(), `[${file}] 退 ${k} 的影響不一致`);
    }
  }
}
console.log("規則提示函式 ok");
