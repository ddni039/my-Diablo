#!/usr/bin/env node
// 技能樹資料建置（op.gg，S16）
//
// 用途：樹的形狀（節點位置、連線、hub 門檻、點數上限）沿用 data/skilltree-<slug>.json，
//       名稱、標籤、圖示、互斥組、說明文字與每級數值改用 op.gg 技能樹規劃器的資料。
//       op.gg 只給公式與繁中模板，數值用它網頁自己的說明渲染程式在本機算出
//       （使用者 2026-12-16 同意在本機執行該程式；它只做字串與數學計算，不連網）。
//       格式見 docs/plans/2026-12-14-skill-tree.md。
//
// 執行：node tools/build-skilltree-opgg.mjs              （全部職業）
//       node tools/build-skilltree-opgg.mjs rogue druid  （指定職業）
//
// 注意：op.gg 的 API 沒有公開文件，格式變了就讓腳本直接報錯，不猜。
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://op.gg/zh-tw/diablo4/skill-tree";
const API = c => `https://op.gg/api/stats/diablo4/meta-projection?class=${c}&locale=zh_TW&type=skillTree&season=season-16`;
const D4_POWER = "https://raw.githubusercontent.com/DiabloTools/d4data/master/json/base/meta/Power/";
let TABLES = {};
const D4_TABLES = "https://raw.githubusercontent.com/DiabloTools/d4data/master/json/base/meta/GameBalance/PowerFormulaTables.gam.json";
const CLASSES = ["barbarian", "druid", "necromancer", "paladin", "rogue", "sorcerer", "spiritborn", "warlock"];
const TODAY = new Date().toISOString().slice(0, 10);
const MAX_RANK = 15;
const UA = { "User-Agent": "Mozilla/5.0" };
const KIND = { category: "hub", gate: "joint", skill: "active", upgrade: "mod" };
const NUM = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g; // 和 build-skilltree.py 相同

async function get(url, binary = false) {
  for (let i = 0; ; i++) {
    try {
      await new Promise(r => setTimeout(r, 500));
      const res = await fetch(url, { headers: UA });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) {
      if (i === 2) throw new Error(`抓取失敗 ${url}: ${e.message}`);
    }
  }
}

// 從規劃器頁面找出含說明渲染程式的 chunk，載入後回傳純文字渲染函式 P(node, tooltips, opts)
async function loadRenderer() {
  const html = await get(SITE);
  const urls = [...new Set(html.match(/https:\/\/[^"'\s]+\/_next\/static\/chunks\/[\w-]+\.js/g) || [])];
  for (const u of urls) {
    const src = await get(u);
    if (!src.includes("ADVANCED_TOOLTIP") || !src.includes("preserveMarkup")) continue;
    fs.writeFileSync(path.join(os.tmpdir(), "opgg-render.js"), src); // 留一份方便事後檢查
    globalThis.TURBOPACK = [];
    new Function("document", src)(undefined);
    const arr = globalThis.TURBOPACK.flat();
    for (const f of arr.filter(x => typeof x === "function" && String(x).includes("ADVANCED_TOOLTIP"))) {
      const exp = {};
      f({ s: l => { for (let i = 0; i < l.length; i += 3) exp[l[i]] = l[i + 2]; }, i: () => { throw new Error("渲染模組有外部依賴，格式已改變"); } });
      if (typeof exp.P === "function") return { P: exp.P, url: u };
    }
  }
  throw new Error("頁面找不到 op.gg 說明渲染程式");
}

function clean(t) {
  t = String(t).replace(/\r\n/g, "\n").replace(/\[[x+]\]/gi, "");
  t = t.split("\n").map(l => l.replace(/[ \t ]+/g, " ").trim()).join("\n");
  return t.replace(/\n{3,}/g, "\n\n").trim();
}

function templ(t) {
  const vals = [];
  const tpl = t.replace(NUM, m => { const s = m.replace(/,/g, ""); vals.push(Number(s)); return `{${vals.length - 1}}`; });
  return [tpl, vals];
}

function pack(texts) {
  const parts = texts.map(templ);
  return parts.every(p => p[0] === parts[0][0]) ? { tpl: parts[0][0], vals: parts.map(p => p[1]) } : { full: texts };
}

// 所有合法的非空修飾組合（同一 exclusive 組最多一個），mod 由小到大
function legalCombos(mods) {
  const groups = new Map(), pools = [];
  for (const m of mods) {
    if (m.exclusive == null) pools.push([[m], []]);
    else (groups.get(m.exclusive) || groups.set(m.exclusive, []).get(m.exclusive)).push(m);
  }
  for (const g of groups.values()) pools.push([...g.map(m => [m]), []]);
  let out = [[]];
  for (const pool of pools) out = out.flatMap(a => pool.map(b => [...a, ...b]));
  return out.filter(c => c.length).map(c => c.sort((a, b) => a.mod - b.mod));
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// ---- 公式計算 ----
// op.gg 的渲染程式用字串代換算公式，遇到巔峰、詞綴、技能標籤等巢狀引用會算壞（輸出「+」），
// 所以公式先在這裡算成數字，渲染程式只負責套模板與數字格式。
// 基準狀態：沒有裝備、巔峰、角色屬性加成（一律當 0），角色等級 70；和 Wowhead 的顯示一致。
const hash = s => { let a = 0; for (const c of String(s).toLowerCase()) a = ((a << 5) >>> 0) + a + c.charCodeAt(0) >>> 0; return a >>> 0; }; // op.gg 的 X()
const FN = {
  min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil, round: Math.round, abs: Math.abs, pow: Math.pow,
  clamp: (x, a, b) => Math.min(Math.max(x, a), b),
  getcollectiblepowerequippedslotindex: () => -1, // 沒裝備時是 -1（公式用「> -1」判斷有沒有裝備）
};
export const unknown = new Map(); // 當成 0 的名稱 → 次數，建置後印出來檢查

function tokenize(s) {
  const re = /\s*(?:(\d+(?:\.\d*)?|\.\d+)|("[^"]*")|([A-Za-z_][\w]*(?:\s*\.\s*(?:\w+|"[^"]*"))*(?:#[\w.]+)?)|(\|\||&&|==|!=|>=|<=|[-+*/?:()<>!,]))/y;
  const out = [];
  for (let m; re.lastIndex < s.length;) {
    const at = re.lastIndex;
    if (!(m = re.exec(s))) { if (!s.slice(at).trim()) break; throw new Error(`無法解析公式：${s}（位置 ${at}）`); }
    out.push(m[1] ? { n: Number(m[1]) } : m[2] ? { s: m[2] } : m[3] ? { id: m[3].replace(/\s*\.\s*/g, ".") } : { op: m[4] });
  }
  return out;
}

// C 優先順序：?: < || < && < == != < 比較 < + - < * / < 一元。
// 例外：算術運算子右邊的運算元後面接「? :」時，三元式只綁那個運算元
// （「1.8 * Table(34,sLevel) * Mod.UpgradeB ? (1+SF_23) : 1」＝ 1.8 × 表值 × (有 B ? 1+SF_23 : 1)），
// 和遊戲顯示（Wowhead）及 op.gg 的處理一致
export function evaluate(src, look) {
  const t = tokenize(String(src));
  let i = 0;
  const peek = op => t[i]?.op === op, eat = op => (peek(op) ? (i++, true) : false);
  const need = op => { if (!eat(op) && !(op === ")" && i >= t.length)) throw new Error(`公式缺少「${op}」：${src}`); }; // 結尾少的「)」視為已補上
  const ternary = () => { const c = or(); if (!eat("?")) return c; const a = ternary(); need(":"); const b = ternary(); return c ? a : b; };
  const tight = r => { if (!eat("?")) return r; const a = or(); need(":"); const b = unary(); return r ? a : b; };
  const bin = (next, ops) => () => { let v = next(); for (let o; (o = ops.find(peek));) { i++; let r = next(); if ("+-*/".includes(o)) r = tight(r); v = ops === OR ? (v || r ? 1 : 0) : ops === AND ? (v && r ? 1 : 0) : o === "==" ? +(v === r) : o === "!=" ? +(v !== r) : o === ">" ? +(v > r) : o === "<" ? +(v < r) : o === ">=" ? +(v >= r) : o === "<=" ? +(v <= r) : o === "+" ? v + r : o === "-" ? v - r : o === "*" ? v * r : v / r; } return v; };
  const OR = ["||"], AND = ["&&"];
  const unary = () => (eat("-") ? -unary() : eat("+") ? unary() : eat("!") ? +!unary() : primary());
  const primary = () => {
    const k = t[i++];
    if (!k) throw new Error(`公式提早結束：${src}`);
    if (k.op === "(") { const v = ternary(); need(")"); return v; }
    if ("n" in k) return k.n;
    if ("s" in k) return 0;
    if (!k.id) throw new Error(`公式出現多餘的「${k.op}」：${src}`);
    if (peek("(")) { // 函式
      i++;
      const args = [];
      if (!eat(")")) { do args.push(ternary()); while (eat(",")); need(")"); }
      return look.call(k.id, args);
    }
    return look.id(k.id);
  };
  const mul = bin(unary, ["*", "/"]), add = bin(mul, ["+", "-"]), rel = bin(add, [">=", "<=", ">", "<"]), eq = bin(rel, ["==", "!="]), and = bin(eq, AND), or = bin(and, OR);
  const v = ternary();
  if (i < t.length) malformed.add(String(src)); // 遊戲資料本身寫錯（例：多一個「: X」），只取能解析的前段
  return v;
}
export const malformed = new Set();

// 算出某個 power 在（等級, 啟用中的 mod id）下所有公式欄位的數值，回傳給渲染程式用的 tooltips
export function numericTooltips(tt, power, rank, active, tags = [], atkSpeed = 1) {
  const memo = new Map();
  const tagOf = t => tt.powerTags?.[t] ?? tt.powers[t]; // 引用其他技能（或自己）的公式時，op.gg 放在 powers
  const sf = (tag, k) => {
    const key = `${tag ?? ""}:${k}`;
    if (memo.has(key)) return memo.get(key);
    memo.set(key, 0); // 防循環
    const f = (tag ? tagOf(tag)?.sf : tt.powers[power].sf)?.[k];
    const v = f == null || f === "" ? 0 : calc(f, tag);
    memo.set(key, v);
    return v;
  };
  const zero = name => { unknown.set(name, (unknown.get(name) || 0) + 1); return 0; };
  const calc = (f, tag = null) => {
    let v;
    try { v = evaluate(f, {
      id(id) {
        let m;
        if ((m = /^SF_(\d+)$/i.exec(id))) return sf(tag, m[1]);
        if (/^sLevel$/i.test(id) || id === "Mod.SkillRank") return rank;
        if (id === "Level") return 70;
        if (id === "PowerFinalizedAttackSpeed") return atkSpeed; // 沒有角色：攻速預設以 1 次／秒為基準（避免除以 0）；自動標示會再用 2 比對
        if ((m = /^Mod\.(?:"([^"]+)"|(\w+))$/.exec(id))) return +active.has(hash(m[1] ?? m[2]));
        if ((m = /^PowerTag\.(\w+)\."Script Formula (\d+)"$/.exec(id))) return tagOf(m[1]) ? sf(m[1], m[2]) : zero(`PowerTag.${m[1]}`);
        return zero(id.replace(/#.*/, "#…").replace(/\."[^"]*"$/, "").replace(/^(Affix|SNO)\..*/, "$1.…"));
      },
      call(name, args) {
        if (/^Table$/i.test(name)) { const tb = tt.tables[args[0]]; if (!tb) throw new Error(`沒有數值表 ${args[0]}`); return tb[Math.min(Math.max(Math.round(args[1]), 0), tb.length - 1)]; }
        if (/^SkillRank$/i.test(name)) return rank;
        const f = FN[name.toLowerCase()];
        return f ? f(...args) : zero(`${name}()`);
      },
    }); } catch (e) { malformed.add(String(f)); v = 0; }
    return Number.isFinite(v) ? Number(v.toPrecision(6)) : 0; // 數值表是 float32（1.3 存成 1.2999999），取 6 位有效數字消掉誤差，71.5 才不會捨成 71
  };
  const numify = (o, tag) => {
    if (typeof o === "string") return o === "" || /^-?\d+(\.\d+)?$/.test(o) ? o : String(calc(o, tag));
    if (Array.isArray(o)) return o.map(x => numify(x, tag));
    if (o && typeof o === "object") return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === "modsByMask" ? v : numify(v, tag)]));
    return o;
  };
  const p = tt.powers[power];
  return {
    tables: tt.tables,
    powers: p ? { [power]: numify(p, null) } : {},
    powerTags: Object.fromEntries([...Object.keys(tt.powerTags || {}), ...tags].filter(k => tagOf(k)).map(k => [k, numify(tagOf(k), k)])),
  };
}

// 已知格式錯誤的公式（遊戲資料本身寫錯）→ 為什麼不影響顯示。清單外的格式錯誤公式一律讓建置失敗，要人工判斷。
// 標 PERTURB 的條目另有擾動檢查（見 build）：值沒被任何說明用到，把該欄位改成 12345 後說明文字必須完全不變。
const KNOWN_MALFORMED = {
  "Mod.UpgradeB ? 0 : SF_2 : SF_46 ? 0 : SF_2": "野蠻人 鐵之風暴 冷卻時間（有顯示，不做擾動）：能解析的前段「Mod.UpgradeB ? 0 : SF_2」在沒有裝備的基準下已正確，後段「SF_46 ? 0 : SF_2」的 SF_46 只在裝備特定物品時才有作用。",
  "Mod.Upgrade 4 ? 1 : 0": "德魯伊 大地壁壘 sf.24：沒有任何說明引用。",
  "Power_Duration_Bonus_Pct[Druid_GrizzlyRage]": "德魯伊 灰熊之怒 sf.30：詞綴加成值，基準下當 0，沒有說明引用。",
  "?  : 0": "死靈法師 骨矛 冷卻時間：公式空白，值沒有被說明引用。",
  "Sorc_Conjurations_BonusSummons_Chance[Sorcerer_IceBlades]": "術士 冰刃 sf.20：額外召喚機率（裝備／詞綴），沒有說明引用。",
  "Sorc_Conjurations_BonusSummons_Chance[Sorcerer_LightningSpear]": "術士 閃電矛 sf.21：額外召喚機率（裝備／詞綴），沒有說明引用。",
};
const PERTURB = [
  { power: "Druid_EarthenBulwark", field: ["sf", "24"] },
  { power: "Druid_GrizzlyRage", field: ["sf", "30"] },
  { power: "Necromancer_BoneSpear", field: ["fields", "cooldownTime"] },
  { power: "Sorcerer_IceBlades", field: ["sf", "20"] },
  { power: "Sorcerer_LightningSpear", field: ["sf", "21"] },
];

const ERRATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/errata-skilltree.json"), "utf8"));

async function build(slug, P) {
  const OUT = path.join(ROOT, `data/skilltree-${slug}.json`);
  const RAW = path.join(ROOT, `tools/data/opgg-${slug}-raw.json`);
  const ICON_DIR = path.join(ROOT, "web/public/img/skilltree");
  const data = JSON.parse(fs.readFileSync(OUT, "utf8"));
  const api = JSON.parse(await get(API(slug)));
  if (api.context?.season !== 16 || api.context?.resolvedLocale !== "zh_TW") throw new Error(`${slug} 不是 S16 繁中資料：${JSON.stringify(api.context)}`);
  fs.writeFileSync(RAW, JSON.stringify(api));
  const cls = api.payload.classes.find(c => c.id === slug);
  const op = new Map(cls.tree.nodes.map(n => [n.id, n]));
  const ids = Object.keys(data.nodes);
  if (ids.length !== op.size || ids.some(k => !op.has(k))) throw new Error(`${slug} 節點 id 和現有資料不同，樹的形狀變了，需要重新處理結構`);

  // ---- 節點 ----
  const changed = [], icons = [];
  for (const [k, n] of Object.entries(data.nodes)) {
    const o = op.get(k);
    if (KIND[o.kind] !== n.type) throw new Error(`${slug} 節點 ${k} 類型 ${o.kind} ≠ ${n.type}`);
    if (n.type === "joint") continue;
    if (n.type === "hub") {
      if (o.requiredLevel !== n.req) throw new Error(`${slug} hub ${k} 門檻 ${o.requiredLevel} ≠ ${n.req}`);
      n.name = o.name;
      n.desc = o.description.startsWith(o.name) ? o.description.slice(o.name.length) : o.description;
    } else {
      if (o.source.sno !== n.skill) throw new Error(`${slug} 節點 ${k} 技能 ${o.source.sno} ≠ ${n.skill}`);
      if (o.name !== n.name) changed.push(`${k} ${n.name} → ${o.name}`);
      n.name = o.name;
      n.maxRanks = o.maxRanks;
      if (o.exclusiveGroupId === -1) delete n.exclusive; else n.exclusive = o.exclusiveGroupId;
      const tags = o.displayTags.map(t => t.label);
      if (tags.length) n.tags = tags; else delete n.tags;
      n.powerMod = o.source.powerMod; // 只給本腳本算組合文字用，輸出前移除
    }
    const handle = o.icon?.match(/\/(\d+)\.png$/)?.[1];
    if (handle && path.parse(n.icon || "").name !== handle) {
      n.icon = `/img/skilltree/${handle}.png`;
      icons.push([path.join(ICON_DIR, `${handle}.png`), o.icon]);
    }
  }
  for (const [f, url] of icons) if (!fs.existsSync(f)) fs.writeFileSync(f, await get(url, true));

  // ---- 說明文字 ----
  const tt = { ...cls.tooltips, tables: { ...cls.tooltips.tables } };
  for (const [k, v] of Object.entries(TABLES)) {
    if (!tt.tables[k]) tt.tables[k] = v; // op.gg 只附部分數值表（缺的表它自己也算不出來）
    else if (!same(tt.tables[k], v)) throw new Error(`${slug} 數值表 ${k} 和 d4data 不同`);
  }
  // 模板引用、但 op.gg 沒附公式的技能（例：Barbarian_Earthquake），從 d4data 3.3.0 的 power 檔補
  for (const t of new Set(cls.tree.nodes.flatMap(n => [...(n.description || "").matchAll(/PowerTag\.(\w+)\./g)].map(m => m[1]))))
    if (!tt.powers[t] && !tt.powerTags?.[t]) {
      const pw = JSON.parse(await get(`${D4_POWER}${t}.pow.json`));
      tt.powerTags = { ...tt.powerTags, [t]: { sf: Object.fromEntries(pw.ptScriptFormulas.map((f, i) => [i, f.tFormula?.value ?? ""])) } };
      console.log(`  補 ${t} 公式（d4data）`);
    }
  // 修正檔（data/errata-skilltree.json）：sf／fields 覆寫進 tt.powers；所有條目（含只標註不覆寫的）寫進輸出的 errata
  // 每筆有 sf／fields 覆寫的條目都附 expect（op.gg 原本的公式字串）；現值不同代表 op.gg 改過資料，該重新檢查修正檔
  const errata = {};
  const sno = new Map([...op.values()].filter(o => o.source?.sno).map(o => [o.power, o.source.sno]));
  for (const [p, e] of Object.entries(ERRATA)) {
    if (!tt.powers[p]) continue;
    for (const [f, want] of Object.entries(e.expect || {})) {
      const [group, name] = f.split(".");
      const got = tt.powers[p][group]?.[name];
      if (String(got ?? "") !== want) console.log(`⚠ ${p} ${f} op.gg 原值已變（預期 ${want}，實際 ${got ?? "（無）"}），請重新檢查這筆修正`);
    }
    if (e.sf || e.fields) tt.powers[p] = { ...tt.powers[p], sf: { ...tt.powers[p].sf, ...e.sf }, fields: { ...tt.powers[p].fields, ...e.fields } };
    (errata[e.mod == null ? sno.get(p) : `${sno.get(p)}:${e.mod}`] ??= []).push({ status: e.status, note: e.note });
  }
  // dot 公式寫成「總傷害 / 持續時間」卻沒附 durations（術士 開腸破肚）：分母就是持續時間
  for (const [p, pw] of Object.entries(tt.powers))
    for (const [id, f] of Object.entries(pw.dots || {})) {
      const d = /\/\s*(SF_\d+|PowerTag\.\w+\."[^"]+")\s*$/.exec(f)?.[1];
      if (d && pw.durations?.[id] == null) tt.powers[p] = pw = { ...pw, durations: { ...pw.durations, [id]: d } };
    }
  const cache = new Map();
  const render = (n, r, act, atk = 1, hit = null) => {
    const o = op.get(String(n.id));
    const ids = [n.powerMod, tt.powers[o.power]?.modsByMask?.[n.powerMod], ...act.map(m => m.powerMod)].filter(Boolean).map(Number);
    const key = `${o.power}|${r}|${[...new Set(ids)].sort()}|${o.description.match(/PowerTag\.\w+/g)}|${atk}`; // 攻速也是快取 key 的一部分
    // 模板直接引用的其他技能公式（例：[PowerTag.Barbarian_Earthquake."Script Formula 1"]）要一起算好
    const desc = o.description
      .replace(/\[\{(SF_\d+)\|([^|}]*)\|\}\]/g, "[$1|$2|]") // 「[{SF_1|1|}]」寫法渲染程式讀不懂
      .replace(/\{(SF_\d+(?:\s*[-+*/]\s*(?:SF_\d+|\d+(?:\.\d+)?))+)\}/g, "($1)") // 大括號內放運算式「[{SF_6+SF_9}*100|%|]」渲染程式讀不懂（沒乘 100），改成括號
      .replace(/(?:\{c_number\})?（\[[^\]]*\(\)[^\]]*\]）(?:\{\/c\})?/g, () => (hit?.add("hp"), "")) // 「（[PlayerHealthMax() * SF_10]）」依角色實際生命值，規劃器沒有角色，拿掉
      .replace(/(?:\{c_number\})?（(?:\{c_number\})?\{(?:shield|heal|fortified):[^}]*\}(?:\{\/c\})?）(?:\{\/c\})?/g, () => (hit?.add("hp"), "")) // 「（{shield:BARRIER}）」同上
      // 寵物生命值＝公式 × 角色生命值上限，沒有角色就改寫成百分比（目前只有死靈 骸骨牢籠）
      .replace(/\s*(?:\{c_number\})?\{pet_health:([^}]+)\}(?:\{\/c\})?\s*點生命值/g, (m, name) => {
        const e = tt.powers[o.power]?.petHealth?.[name.trim()];
        if (e) hit?.add("pet");
        return e ? `你生命值上限 {c_number}[(${e})*100|%|]{/c} 的生命值` : m;
      })
      .replace(/\[\{Resource Cost\}\/SF_\d+\]/g, "{Resource Cost}") // 熾焚烈焰：除以攻速係數，上面已改用基礎消耗
      .replace(/(\{c_\w+\})\}/g, "$1") // 遊戲原文多打的「}」：「{c_important}}聖禦之盾」
      .replace(/\[(\d+(?:\.\d+)?)%\|/g, "[$1|") // 「[50%|%x|]」數字帶 % 號算不出來
      .replace(/\[[^[\]\n]*\]/g, s => { let d = 0; return [...s].filter(ch => (ch === "{" ? ++d : ch === "}" ? d > 0 && d-- >= 0 : true)).join(""); }); // 遊戲資料多打的「}」：[{SF_31}*100}|%x|]
    const tags = [...desc.matchAll(/PowerTag\.(\w+)\./g)].map(m => m[1]);
    if (!cache.has(key)) cache.set(key, numericTooltips(tt, o.power, r, new Set(ids), tags, atk));
    const nt = cache.get(key), pw = nt.powers[o.power] || {}, on = new Set(ids);
    // 巢狀 {if}：op.gg 用非貪婪比對，外層 {if} 會配到內層的 {/if}（死亡之擊的冷卻時間因此不見），
    // 這裡由內而外先展開
    const cond = c => {
      if (c.trim() === "ADVANCED_TOOLTIP") return 1;
      try {
        return evaluate(c, {
          id: id => { let m; if ((m = /^SF_(\d+)$/i.exec(id))) return Number(pw.sf?.[m[1]] || 0); if ((m = /^Mod\.(?:"([^"]+)"|(\w+))$/.exec(id))) return +on.has(hash(m[1] ?? m[2])); return 0; },
          call: () => 0,
        });
      } catch { return 0; }
    };
    let flat = desc;
    for (let prev; prev !== flat;) {
      prev = flat;
      flat = flat.replace(/\{if:([^}]+)\}((?:(?!\{if:|\{\/if\})[\s\S])*?)(?:\{else\}((?:(?!\{if:|\{\/if\})[\s\S])*?))?\{\/if\}/, (_, c, a, b = "") => (cond(c) ? a : b));
    }
    // op.gg 的運算是右結合：「(SF_7*SF_10)/SF_9*100」被算成 …/(SF_9*100)（德魯伊 石爆 200% → 0%）。
    // 只含 SF／Mod 與運算子（含「/」或括號）的 [運算式] 先用本腳本的求值器算成數字
    flat = flat.replace(/\[([^[\]|]+)(\|[^\]]*)?\]/g, (m, e, fmt = "") => {
      const x = e.replace(/\{(SF_\d+)\}/g, "$1");
      if (!/[/(]/.test(x) || !/^(?:[\s\d.+\-*/()?:<>=!&|]|SF_\d+|Mod\.\w+)+$/.test(x)) return m;
      return `[${Number(Number(cond(x)).toPrecision(6))}${fmt}]`;
    });
    // {dot:X} 存的是每秒傷害。op.gg 只認英文／韓文的「over N seconds」才乘上持續時間，
    // 中文「N 秒內造成」它不認得，結果整段顯示成每秒數值；這裡改成句中沒寫「每秒」就乘上持續時間
    const dotted = flat.replace(/\{dot:([^}]+)\}/gi, (m, name, at) => {
      const raw = flat.slice(0, at).split(/[，。\n]/).pop(), clause = raw.replace(/\{[^}]*\}/g, "");
      // 句中寫明「{SF_n} 秒內」時以它為準：durations 有時存的是跳數間隔（先祖召喚 受到強化 存 1/60）
      const sec = /\{SF_(\d+)\}(?:\{\/c\})?\s*秒內/.exec(raw);
      const id = String(hash(name.trim())), dot = pw.dots?.[id] ?? pw.buffs?.[id]?.dot, dur = sec ? pw.sf?.[sec[1]] : pw.durations?.[id] ?? pw.buffs?.[id]?.duration;
      if (clause.includes("每秒") || !dot || !dur) return m; // 沒寫「每秒」的句子，遊戲顯示總傷害（Wowhead 同）
      hit?.add("dot");
      return `[${Number((Number(dot) * Number(dur) * 100).toPrecision(6))}|%|]`;
    });
    return clean(P({ ...o, description: dotted }, nt, { sLevel: r, activeMods: act.map(m => m.powerMod) }));
  };
  const ranks = (n, act) => Array.from({ length: MAX_RANK }, (_, i) => render(n, i + 1, act));
  const nodes = Object.values(data.nodes);
  const text = {};
  let combos = 0, stored = 0;
  const atkCombo = new Map(); // skill → 只有在組合下才受攻速影響的目標 key 集合
  for (const s of nodes.filter(n => n.type === "active").sort((a, b) => a.skill - b.skill)) {
    const mods = nodes.filter(n => n.type === "mod" && n.skill === s.skill);
    const base = ranks(s, []);
    text[s.skill] = pack(base);
    const solo = new Map(mods.map(m => [m, ranks(m, [])]));
    for (const [m, t] of solo) text[`${s.skill}:${m.mod}`] = pack(t);
    for (const C of legalCombos(mods)) {
      combos++;
      const key = C.map(m => m.mod).join(":");
      const b = ranks(s, C);
      if (!same(b, base)) { text[`${s.skill}+${key}`] = pack(b); stored++; }
      const atk = (n, act, t1) => { if (render(n, 1, act, 2) !== t1) (atkCombo.get(s.skill) ?? atkCombo.set(s.skill, new Set()).get(s.skill)).add(n === s ? `${s.skill}` : `${s.skill}:${n.mod}`); };
      atk(s, C, b[0]); // 第 1 級、攻速 2 與攻速 1 比對
      for (const m of C) {
        const t = ranks(m, C.filter(x => x !== m));
        atk(m, C.filter(x => x !== m), t[0]);
        if (!same(t, solo.get(m))) { text[`${s.skill}:${m.mod}+${key}`] = pack(t); stored++; }
      }
    }
  }
  const empty = Object.entries(text).filter(([, v]) => (v.full || [v.tpl]).some(x => !x)).map(([k]) => k);
  if (empty.length) throw new Error(`${slug} 有空白說明：${empty.join(", ")}`);

  // 自動標示：規則是否實際改到說明，只用第 1 級判斷。dot／hp／pet 不帶組合；
  // 攻速用 1 與 2 各渲染一次，文字不同才標：單獨就受影響標在該 key，只有某些修飾組合下才受影響則標在技能 key
  const AUTO = {
    dot: "持續傷害顯示為總傷害（原文未寫「每秒」），未與遊戲內數字核對。",
    hp: "原文括號內依角色生命值計算的數值已移除（本站沒有角色資料）。",
    pet: "此句為本站改寫：原文為依角色生命值計算的數值。",
    atk: "數值依攻擊速度每秒 1 次計算，實際會隨攻速變化。",
    atkCombo: "選了特定修飾時，數值依攻擊速度每秒 1 次計算。",
  };
  const autoCount = { dot: 0, hp: 0, pet: 0, atk: 0, atkCombo: 0 }, autoEx = { dot: [], hp: [], pet: [], atk: [], atkCombo: [] };
  const soloAtk = new Set();
  for (const n of nodes.filter(n => n.type === "active" || n.type === "mod")) {
    const key = n.type === "active" ? `${n.skill}` : `${n.skill}:${n.mod}`;
    const hit = new Set();
    const t1 = render(n, 1, [], 1, hit);
    if (render(n, 1, [], 2) !== t1) { hit.add("atk"); soloAtk.add(key); }
    for (const k of hit) {
      const list = (errata[key] ??= []);
      if (!list.some(x => x.note === AUTO[k])) list.push({ status: "顯示說明", note: AUTO[k] });
      autoCount[k]++;
      autoEx[k].push(n.name);
    }
  }
  for (const s of nodes.filter(n => n.type === "active" && atkCombo.has(n.skill))) {
    if ([...atkCombo.get(s.skill)].every(k => soloAtk.has(k))) continue; // 都已單獨標示
    (errata[`${s.skill}`] ??= []).push({ status: "顯示說明", note: AUTO.atkCombo });
    autoCount.atkCombo++;
    autoEx.atkCombo.push(s.name);
  }

  // 格式錯誤公式守門：清單外的丟錯；「值沒被說明用到」的欄位改成 12345 渲染第 1 級，文字有變就失敗
  const unknownBad = [...malformed].filter(f => !(f in KNOWN_MALFORMED));
  if (unknownBad.length) throw new Error(`${slug} 出現清單外的格式錯誤公式，請人工判斷後加進 KNOWN_MALFORMED：\n  ${unknownBad.join("\n  ")}`);
  const perturbed = [];
  for (const { power, field: [grp, name] } of PERTURB) {
    const pw = tt.powers[power];
    if (!pw) continue;
    const used = nodes.filter(n => (n.type === "active" || n.type === "mod") && (op.get(String(n.id)).power === power || new RegExp(`PowerTag\\.${power}\\.`).test(op.get(String(n.id)).description || "")));
    const before = used.map(n => render(n, 1, []));
    tt.powers[power] = { ...pw, [grp]: { ...pw[grp], [name]: "12345" } };
    cache.clear();
    const after = used.map(n => render(n, 1, []));
    tt.powers[power] = pw;
    cache.clear();
    const diff = used.filter((n, i) => before[i] !== after[i]).map(n => n.name);
    if (diff.length) throw new Error(`${slug} ${power} ${grp}.${name} 格式錯誤公式的值其實有被說明用到（${diff.join("、")}），不能放進 KNOWN_MALFORMED 當作不影響顯示`);
    perturbed.push(`${power} ${grp}.${name}：通過（${used.length} 個節點）`);
  }
  for (const l of perturbed) console.log(`  擾動檢查 ${l}`);

  for (const n of nodes) delete n.powerMod;
  data.source = `op.gg 技能樹規劃器（${SITE}?class=${slug}，S16 組建 3.3.0.74415），抓取日期 ${TODAY}；樹的形狀沿用 Wowhead 技能樹模擬器`;
  data.text = text;
  data.errata = errata;
  fs.writeFileSync(OUT, JSON.stringify(data, null, 1));
  const full = Object.values(text).filter(v => v.full).length;
  console.log(`== ${slug} ==`);
  console.log(`自動標示：${Object.keys(AUTO).map(k => `${k} ${autoCount[k]}（例：${autoEx[k].slice(0, 2).join("、") || "無"}）`).join("，")}`);
  console.log(`text key：${Object.keys(text).length}（full：${full}），組合列舉：${combos}，組合 key：${stored}，新圖示：${icons.length}`);
  console.log(changed.length ? `S16 改名：\n  ${changed.join("\n  ")}` : "S16 改名：無");
  const bad = Object.entries(text).filter(([, v]) => (v.full || [v.tpl]).some(x => /(^|[^\d})%])\+(?![\d{])/.test(x))).map(([k]) => k);
  if (bad.length) console.log(`⚠ 仍有算不出的數值（顯示成 +）：${bad.length} 段，例：${bad.slice(0, 5).join(", ")}`);
}

// 直接執行才建置；被 import 時只提供計算函式（測試用）
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const want = process.argv.slice(2);
  for (const c of want) if (!CLASSES.includes(c)) { console.error(`沒有這個職業：${c}（可用：${CLASSES.join(", ")}）`); process.exit(2); }
  const { P, url } = await loadRenderer();
  console.log(`渲染程式：${url}`);
  // 技能數值表（Table(n, sLevel)）：d4data 從 3.3.0.74415 遊戲檔解出的 PowerFormulaTables，索引就是表號
  TABLES = Object.fromEntries(JSON.parse(await get(D4_TABLES)).ptData[0].tEntries.map((e, i) => [i, e.flValue]));
  for (const c of want.length ? want : CLASSES) await build(c, P);
  if (malformed.size) console.log(`格式錯誤、只取前段計算的公式 ${malformed.size} 條：\n  ${[...malformed].join("\n  ")}`);
  console.log("當成 0 的名稱（無裝備／巔峰／屬性加成）：", [...unknown].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k}×${v}`).join("、") || "無");
}
