// 對照 Wowhead 技能樹模擬器，驗證本站各職業技能樹的資料、數值與加退點行為是否相同。
// 會連線 Wowhead，不放進 npm test；資料更新（tools/build-skilltree.py）後手動跑一次。
//
// 執行：node tools/verify-skilltree.mjs [--class=<slug>[,<slug>...]（預設 data/ 底下全部職業）] [--ranks=1,8,15] [--combos=3] [--skip-values] [--browser [--steps=300] [--seed=1]]
//   1. 結構：抓 Wowhead 目前的樹資料，逐節點比對 data/skilltree-<slug>.json（資料端點只抓一次）
//   2. 數值：每個技能的每個等級抓 tooltip（本體不帶修飾、修飾單選、--combos=N 組隨機合法組合），比對 describe(data, node, rank, sel) 的文字與數字
//   3. 行為（加 --browser 才跑）：開一個 Chrome 視窗（所有職業共用，每職業一個分頁）操作 Wowhead 頁面，和 web/src/skillTree.js 跑同一組隨機加點／退點，每一步比對狀態。
//      Wowhead 會擋無頭瀏覽器，所以用一般視窗（會短暫跳出，跑完自動關閉）。
// 只用 Node 22 內建的 fetch 與 WebSocket；第 3 段需要本機裝有 Google Chrome（或用 CHROME 環境變數指定路徑）。

import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { buildTree, add, remove, canAdd, rankOf, describe } from "../web/src/skillTree.js";
import { MAX_POINTS } from "../web/src/skillPoints.js";

const PAGE = "https://www.wowhead.com/diablo-4/tw/skill-tree-calc/";  // 後面接職業 slug
const TOOLTIP = "https://nether.wowhead.com/diablo-4/tw/tooltip/skill/";
const UA = "Mozilla/5.0";  // 只給 fetch 用；假冒完整瀏覽器字串反而會被 Wowhead 的防火牆擋（403）
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.split("=")[1] ?? d;
const flag = k => process.argv.includes(`--${k}`);
const RANKS = arg("ranks", "1,2,3,4,5,6,7,8,9,10,11,12,13,14,15").split(",").map(Number);
const STEPS = +arg("steps", 300);
let seed = +arg("seed", 1);
// 參數打錯時直接停，避免「0 步也算通過」
if (!Number.isInteger(STEPS) || STEPS < 1 || !Number.isInteger(seed) || RANKS.some(r => !Number.isInteger(r) || r < 1 || r > 15)) {
  console.error("參數錯誤：--steps 要是正整數、--seed 要是整數、--ranks 要是 1–15 的整數（逗號分隔）");
  process.exit(2);
}

const DATA = new URL("../data/", import.meta.url);
const available = readdirSync(DATA).map(f => f.match(/^skilltree-(.+)\.json$/)?.[1]).filter(Boolean).sort();
const CLASSES = arg("class", available.join(",")).split(",").filter(Boolean);
const unknown = CLASSES.filter(c => !available.includes(c));
if (!CLASSES.length || unknown.length) {
  console.error(`參數錯誤：--class 找不到職業資料 ${unknown.join("、") || "（沒有任何 data/skilltree-*.json）"}；可用：${available.join("、")}`);
  process.exit(2);
}

// 目前正在驗證的職業；每個職業跑之前由 main 設定
let cls, data, tree, failures;
const fail = (part, msg) => { failures.push(`[${part}] ${msg}`); if (failures.length <= 30) console.log(`  ✗ ${msg}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, as = "text") {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return as === "json" ? r.json() : r.text();
    } catch (e) {
      if (i >= 3) throw new Error(`${url}：${e.message}`);
      await sleep(1000 * i);
    }
  }
}

// ── 1. 結構 ─────────────────────────────────────────
const typeOf = r => (r.rewardType === null ? (r.rootNodeType === 2 ? "joint" : "hub") : r.rewardType === 0 ? "active" : "mod");

let treesCache;
async function loadTrees() {
  if (treesCache) return treesCache;
  const html = await get(PAGE + CLASSES[0]);
  const url = html.match(/https:\/\/nether\.wowhead\.com\/diablo-4\/tw\/data\/skill-tree-planner[^"']*/)?.[0];
  if (!url) throw new Error("頁面裡找不到 skill-tree-planner 資料網址，Wowhead 可能改版");
  // 資料檔是一行行 WH.setPageData("key", JSON)；只解析 JSON，不執行遠端程式
  const js = await get(url.replace(/&amp;/g, "&"));
  const seg = js.split('WH.setPageData("d4.skillTreePlanner.d4.trees",')[1];
  return treesCache = JSON.parse(seg.slice(0, seg.indexOf(");\nWH.setPageData") >= 0 ? seg.indexOf(");\nWH.setPageData") : seg.lastIndexOf(")")));
}

async function checkStructure() {
  console.log("1. 結構比對");
  const live = Object.values(await loadTrees()).find(t => t.slug === cls);
  if (!live) throw new Error(`Wowhead 資料裡找不到職業 ${cls}`);
  if (live.maxPoints !== MAX_POINTS) fail("結構", `總點數：Wowhead ${live.maxPoints}，本站預設 ${MAX_POINTS}（web/src/skillPoints.js）`);
  const ids = new Set([...Object.keys(live.nodes), ...Object.keys(data.nodes)]);
  for (const id of ids) {
    const w = live.nodes[id], m = data.nodes[id];
    if (!w || !m) { fail("結構", `節點 ${id} 只存在於${w ? " Wowhead" : "本站"}`); continue; }
    const want = {
      type: typeOf(w), maxRanks: w.maxRanks, skill: w.skill || undefined, mod: typeOf(w) === "mod" ? w.mod : undefined,  // Wowhead 主動技能偶爾帶殘留 mod 欄位（術士 惡魔視界），本站只在修飾節點存 mod
      exclusive: w.exclusiveSetId ?? undefined, variant: w.borderImageUrl ? true : undefined,
      req: typeOf(w) === "hub" ? w.reqPointsSpent : undefined, name: w.name,
      to: w.connections.map(c => c.nodeId).sort().join(),
    };
    const have = { ...m, maxRanks: m.maxRanks ?? 0, req: m.type === "hub" ? m.req : undefined, variant: m.variant || undefined, name: m.type === "hub" || m.type === "joint" ? undefined : m.name, to: (m.to ?? []).map(t => t.id).sort().join() };
    for (const k of Object.keys(want)) if (want[k] !== have[k] && !(want[k] == null && have[k] == null)) fail("結構", `節點 ${id}（${m.name ?? m.type}）${k}：Wowhead ${want[k]}，本站 ${have[k]}`);
  }
  console.log(`  比對 ${ids.size} 個節點`);
}

// ── 2. 數值 ─────────────────────────────────────────
// 只比對遊戲裡實際可能的選法：本體不帶修飾、修飾單選、隨機合法組合（同一互斥組最多一個）
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", lsqb: "[", rsqb: "]", lpar: "(", rpar: ")", colon: ":", comma: ",", period: ".", hellip: "…", mdash: "—", ndash: "–" };
const clean = h => h.replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "")
  .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (s, e) => ENT[e.toLowerCase()] ?? (e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : s))
  .replace(/\[[+x]\]/g, "").replace(/\s+/g, " ").trim();
// 拆成「骨架」與數字：1,339 與 15.0 都視為數字，比較時用數值而非字串
const NUM = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
const split = s => ({ skel: s.replace(NUM, "#"), nums: (s.match(NUM) ?? []).map(x => +x.replace(/,/g, "")) });
const ours = (node, rank, sel) => clean(describe(data, node, rank, sel).map(p => p.text).join(""));
const COMBOS = +arg("combos", 3);
if (!Number.isInteger(COMBOS) || COMBOS < 0) { console.error("參數錯誤：--combos 要是非負整數"); process.exit(2); }

// 每個技能一個可重現的亂數（mulberry32），不影響第 3 段的 seed
const rng = n => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// 抽一組非空的合法修飾組合：打亂後逐一嘗試，同一 exclusive 組只留第一個
function randomCombo(mods, rnd) {
  for (let tries = 0; tries < 20; tries++) {
    const used = new Set(), sel = [];
    for (const m of [...mods].sort(() => rnd() - .5)) {
      if (rnd() < .5 || (m.exclusive != null && used.has(m.exclusive))) continue;
      if (m.exclusive != null) used.add(m.exclusive);
      sel.push(m);
    }
    if (sel.length) return sel.sort((x, y) => x.mod - y.mod);
  }
  return [mods[0]];
}

async function checkValues() {
  console.log(`2. 數值比對（等級 ${RANKS.join("、")}，每技能 ${COMBOS} 組隨機組合）`);
  const actives = Object.values(data.nodes).filter(n => n.type === "active");
  let checked = 0;
  const q = async (skill, r, sel) => {
    await sleep(300);  // 禮貌抓取
    const { tooltip } = await get(`${TOOLTIP}${skill}?rank=${r}${sel.length ? `&mods=${sel.map(m => m.mod).join(":")}` : ""}`, "json");
    return {
      desc: split(clean(tooltip.match(/<div class="whtt-description">([\s\S]*?)<\/div>/)?.[1] ?? "")),
      lis: [...tooltip.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(m => split(clean(m[1]))),
    };
  };
  const cmp = (label, r, w, m) => {
    checked++;
    if (w.skel !== m.skel) fail("數值", `${label} 等級 ${r} 文字不同\n      Wowhead：${w.skel}\n      本站：  ${m.skel}`);
    else if (w.nums.join() !== m.nums.join()) fail("數值", `${label} 等級 ${r} 數值不同：Wowhead [${w.nums}]，本站 [${m.nums}]`);
  };
  // 比對本體與所選修飾；li 用文字骨架對應（Wowhead 的順序不固定），對應不到就算不一致
  const cmpSel = (s, r, sel, { desc, lis }, tag) => {
    const ids = sel.map(m => m.mod);
    cmp(`${s.name}${tag}`, r, desc, split(ours(s, r, ids)));
    if (lis.length !== sel.length) { fail("數值", `${s.name}${tag} 等級 ${r}：Wowhead 有 ${lis.length} 個修飾，本站 ${sel.length} 個`); return; }
    for (const m of sel) {
      const mine = split(ours(m, r, ids));
      const hit = lis.filter(l => l.skel === mine.skel);
      if (hit.length === 0) fail("數值", `${s.name}／${m.name}${tag} 等級 ${r}：Wowhead 找不到相同文字的修飾\n      本站：${mine.skel}`);
      else cmp(`${s.name}／${m.name}${tag}`, r, hit.find(l => l.nums.join() === mine.nums.join()) ?? hit[0], mine);
    }
  };
  for (const s of actives) {
    const mods = Object.values(data.nodes).filter(n => n.type === "mod" && n.skill === s.skill);
    const rnd = rng(s.skill);
    for (const r of RANKS) {
      cmpSel(s, r, [], await q(s.skill, r, []), "");             // 本體（不帶修飾）
      for (const m of mods) cmpSel(s, r, [m], await q(s.skill, r, [m]), `（單選）`);  // 修飾單選
    }
    for (let i = 0; i < COMBOS; i++) {
      const r = RANKS[Math.floor(rnd() * RANKS.length)], sel = randomCombo(mods, rnd);
      if (mods.length) cmpSel(s, r, sel, await q(s.skill, r, sel), `（組合 ${sel.map(m => m.mod)}）`);
    }
    process.stdout.write(`  ${s.name} ✓\n`);
  }
  console.log(`  比對 ${checked} 段說明`);
}

// ── 3. 行為 ─────────────────────────────────────────
// 可重現的亂數（mulberry32），同一個 --seed 產生同一組操作
const rand = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rand() * a.length)];

// 依本站狀態挑操作：多數是合法加點，也混入退點與「應被拒絕」的操作，才測得到防呆
function makeSequence() {
  const ids = Object.values(data.nodes).filter(n => n.type === "active" || n.type === "mod").map(n => n.id);
  const seq = [];
  let pts = {};
  for (let i = 0; i < STEPS; i++) {
    const can = ids.filter(id => canAdd(tree, pts, id));
    const lit = ids.filter(id => rankOf(pts, id));
    const r = rand();
    const step = r < .6 && can.length ? ["add", pick(can)] : r < .85 && lit.length ? ["remove", pick(lit)] : [rand() < .5 ? "add" : "remove", pick(ids)];
    seq.push(step);
    pts = step[0] === "add" ? add(tree, pts, step[1]) : remove(tree, pts, step[1]);
  }
  return seq;
}

// 在 Wowhead 頁面裡執行：左鍵加點、右鍵退點，每步讀回各節點已投點數
const runInPage = async seq => {
  const node = id => document.querySelector(`.d4-skill-planner-tree-node[data-id="${id}"] a`);
  const state = () => Object.fromEntries([...document.querySelectorAll(".d4-skill-planner-tree-node")]
    .map(n => [n.dataset.id, +(n.querySelector(".d4-skill-planner-tree-node-points-spent")?.textContent || 0)]).filter(([, v]) => v));
  const out = [];
  for (const [act, id] of seq) {
    node(id).dispatchEvent(new MouseEvent(act === "add" ? "click" : "contextmenu", { bubbles: true, cancelable: true, button: act === "add" ? 0 : 2 }));
    await Promise.resolve();  // 點擊處理是同步的；不用 setTimeout，視窗在背景時會被 Chrome 節流到每分鐘一次
    out.push(state());
  }
  return out;
};

async function cdp(port) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0;
  const wait = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); wait.delete(m.id); };
  const send = (method, params = {}) => new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error(`${method} 超過 3 分鐘沒有回應`)), 180000);
    wait.set(++id, m => { clearTimeout(t); m.error ? no(new Error(m.error.message)) : ok(m.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return { send, evaluate, targetId: target.id, close: () => ws.close() };
}

// 所有職業共用一個 Chrome 視窗（一般視窗，不能 headless）；每個職業開新分頁
let browser;
async function startChrome() {
  const dir = mkdtempSync(join(tmpdir(), "skilltree-chrome-"));
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, [`--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
  const stop = async () => { chrome.kill(); await sleep(300); rmSync(dir, { recursive: true, force: true }); };
  const quit = () => { chrome.kill(); rmSync(dir, { recursive: true, force: true }); process.exit(130); };  // 被中斷也關掉 Chrome
  process.once("SIGINT", quit).once("SIGTERM", quit);
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) break; } catch { await sleep(200); }
  }
  return browser = { port, stop };
}

async function checkBehavior() {
  console.log(`3. 行為比對（${STEPS} 步，seed ${arg("seed", 1)}）`);
  seed = +arg("seed", 1);  // 每個職業都從同一個 seed 開始，結果可重現
  {
    const page = await cdp(browser.port);
    await page.send("Page.navigate", { url: PAGE + cls });
    // 各職業節點數不同（死靈法師 259、德魯伊 337），等到和本站資料一樣多才開始
    let n = 0;
    const total = Object.keys(data.nodes).length;
    for (let i = 0; i < 120 && n !== total; i++) { await sleep(500); n = await page.evaluate(`document.querySelectorAll(".d4-skill-planner-tree-node").length`).catch(() => 0); }
    if (n !== Object.keys(data.nodes).length) throw new Error(`Wowhead 技能樹沒載入（找到 ${n} 個節點），可能被擋或改版；頁面：${await page.evaluate(`document.title + "｜" + document.body?.innerText.slice(0, 120)`).catch(e => e.message)}`);
    const seq = makeSequence();
    const wh = await page.evaluate(`(${runInPage})(${JSON.stringify(seq)})`);
    page.close();
    await fetch(`http://127.0.0.1:${browser.port}/json/close/${page.targetId}`).catch(() => {});
    let pts = {};
    const show = p => JSON.stringify(Object.fromEntries(Object.entries(p).filter(([, v]) => v)));
    for (let i = 0; i < seq.length; i++) {
      const [act, id] = seq[i];
      const before = pts;
      pts = act === "add" ? add(tree, pts, id) : remove(tree, pts, id);
      if (show(pts) !== show(wh[i])) {
        const name = data.nodes[id].name;
        fail("行為", `第 ${i + 1} 步 ${act === "add" ? "加點" : "退點"}「${name}」(${id}) 後狀態不同\n      之前：${show(before)}\n      Wowhead：${show(wh[i])}\n      本站：  ${show(pts)}`);
        break;  // 之後的步驟都建立在不同狀態上，比下去沒有意義
      }
    }
    const adds = seq.filter(s => s[0] === "add").length;
    console.log(`  ${seq.length} 步（加點 ${adds}、退點 ${seq.length - adds}），最終 ${Object.values(pts).reduce((a, b) => a + b, 0)} 點`);
  }
}

const results = {};
try {
  if (flag("browser")) await startChrome();
  for (const c of CLASSES) {
    cls = c; failures = [];
    data = JSON.parse(readFileSync(new URL(`skilltree-${c}.json`, DATA)));
    tree = buildTree(data);
    console.log(`\n══ 職業：${c} ══`);
    try {
      await checkStructure();
      if (!flag("skip-values")) await checkValues();
      if (flag("browser")) await checkBehavior();
    } catch (e) {
      failures.push(`[執行] ${e.message}`);
      console.log(`  ✗ ${e.message}`);
    }
    results[c] = failures;
  }
} finally {
  await browser?.stop();
}
const ran = ["結構", !flag("skip-values") && "數值", flag("browser") && "行為"].filter(Boolean).join("、");
console.log("\n══ 彙總 ══");
for (const [c, f] of Object.entries(results)) console.log(`${f.length ? "✗" : "✓"} ${c}${f.length ? `：${f.length} 項不一致` : ""}`);
const bad = Object.values(results).filter(f => f.length).length;
console.log(bad ? `\n✗ ${bad} 個職業有不一致` : `\n✓ ${CLASSES.length} 個職業的${ran}都和 Wowhead 相同`);
process.exit(bad ? 1 : 0);
