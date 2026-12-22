<script setup>
import { ref, shallowRef, computed, watch, nextTick } from "vue";
import { useRoute, useRouter } from "vue-router";
import classes from "../../../data/classes.json";
import { buildTree, rankOf, totalSpent, isLit, hubSpent, hubUnlocked, exclusiveSiblings, excluded, removalImpact, canAdd, canRemove, add, remove, describe, encode, decode, normalize, toView } from "../skillTree.js";
import { PRESETS, MAX_POINTS, clampPoints, presetFor } from "../skillPoints.js";
import { pinchStart, pinchCam, inside } from "../pinch.js";

const route = useRoute();
const router = useRouter();
// 每個職業一個 chunk，只載入目前職業；檔案還沒產生的職業 glob 找不到，會轉回野蠻人
const loaders = Object.fromEntries(Object.entries(import.meta.glob("../../../data/skilltree-*.json"))
  .map(([f, load]) => [f.match(/skilltree-(.+)\.json$/)[1], load]));
const tabs = Object.entries(classes.classes).map(([slug, c]) => ({ slug, label: c.label }));

const data = shallowRef(null);
const cls = computed(() => route.params.cls);
const clsLabel = computed(() => classes.classes[cls.value]?.label ?? "");
// 總點數：網址 ?p= 優先，沒有就用預設（skillPoints.js）
const budget = ref(clampPoints(route.query.p ?? MAX_POINTS));
// 記住選的是哪一項：永恆與賽季同為 83 點，光看點數分不出來
const chosen = ref(presetFor(budget.value));
const preset = computed({
  get: () => chosen.value,
  set: id => { chosen.value = id; const p = PRESETS.find(x => x.id === id); if (p) budget.value = p.points; },
});
const setBudget = e => {
  budget.value = clampPoints(e.target.value);
  e.target.value = budget.value;
  chosen.value = presetFor(budget.value, chosen.value);
};
const tree = computed(() => data.value && buildTree(data.value, budget.value));
const nodes = computed(() => (data.value ? Object.values(data.value.nodes) : []));
// 照遊戲原始座標畫，「基本」在最上面，size[1] = 最大 y + 6（畫布高度）
const H = computed(() => data.value?.size[1] ?? 1);
// 節點中心的畫面座標
const P = id => { const n = byId.value[id], [x, y] = toView(n.x, n.y); return { x, y }; };
const byId = computed(() => data.value?.nodes ?? {});
const skillNode = computed(() => Object.fromEntries(nodes.value.filter(n => n.type === "active").map(n => [n.skill, n])));
const pts = ref({});
const used = computed(() => totalSpent(pts.value));
const note = ref("");
const tipId = ref(null);

// 載入目前職業；比對 token 丟棄過期的回應。配點改讀新網址的 ?b=（網址可被竄改，照規則重放）
let token = 0;
watch(cls, async c => {
  if (!c) return;  // 離開本頁
  const my = ++token;
  if (!loaders[c]) { router.replace("/skill-tree/barbarian"); return; }
  const d = (await loaders[c]()).default;
  if (my !== token) return;
  const t = buildTree(d, budget.value);
  tipId.value = null;
  note.value = "";
  data.value = d;
  pts.value = normalize(t, decode(String(route.query.b ?? "")));  // 觸發下面的網址同步，把無效 ?b= 改寫成修正後的結果
}, { immediate: true });

// 調低總點數：照規則重放，超出的點數從最後加的開始丟掉
watch(budget, () => { if (tree.value) pts.value = normalize(tree.value, pts.value); });

// 同步網址 ?b=（配點）與 ?p=（非預設的總點數）；空值時移除參數。
// 不用 immediate：載入完成前 pts 還是舊職業的，不能寫到新網址
watch([pts, budget], ([p, n]) => {
  const query = {};
  const b = encode(p);
  if (b) query.b = b;
  if (n !== MAX_POINTS) query.p = String(n);
  if (query.b !== route.query.b || query.p !== route.query.p) router.replace({ query });
}, { deep: true });
async function copyLink() {
  try { await navigator.clipboard.writeText(location.href); note.value = "已複製分享連結"; }
  catch { note.value = "無法自動複製，請直接複製網址列"; }
}
const reset = () => { pts.value = {}; note.value = ""; };

// 圖示大小（資料單位，畫布寬 105）。照 infinitybuilds 量的比例：圖示比間距小，連線才看得清楚；菱形變體比圓形修飾大
const SIZE = { active: 3.6, mod: 1.5, variant: 2.4, hub: 6.5, joint: 0.9 };
const sizeOf = n => SIZE[n.variant ? "variant" : n.type];
// 以節點中心為準放置；svg viewBox 從 -2.5 開始，所以 x 要加 2.5
const pos = n => {
  const s = sizeOf(n), p = P(n.id);
  return { left: `${(p.x + 2.5 - s / 2) / 105 * 100}%`, top: `${(p.y - s / 2) / H.value * 100}%`, width: `${s / 105 * 100}%` };
};
const rk = id => rankOf(pts.value, id);
// 修飾的數值依所屬技能目前等級計算
const rankFor = n => (n.type === "mod" ? rankOf(pts.value, skillNode.value[n.skill]?.id) : rk(n.id));
const lit = id => (byId.value[id].type === "hub" ? hubUnlocked(tree.value, pts.value, id) : isLit(tree.value, pts.value, id));
const prog = id => `${hubSpent(tree.value, pts.value, id)}/${byId.value[id].req}`;

// 連線：端點中心 (x, y+3)，經資料裡的 points 轉折，轉角畫成圓角
function rounded(p, r = 0.6) {
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, q, b] = [p[i - 1], p[i], p[i + 1]];
    const cut = (u, v) => { const len = Math.hypot(v[0] - u[0], v[1] - u[1]), k = Math.min(r, len / 2) / len; return [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k]; };
    const s = cut(q, a), e = cut(q, b);
    d += `L${s[0]} ${s[1]}Q${q[0]} ${q[1]} ${e[0]} ${e[1]}`;
  }
  const z = p[p.length - 1];
  return `${d}L${z[0]} ${z[1]}`;
}
const edges = computed(() => nodes.value.flatMap(n => (n.to ?? []).filter(t => byId.value[t.id]).map(t => {
  const m = byId.value[t.id];
  const a = [P(n.id).x, P(n.id).y], z = [P(m.id).x, P(m.id).y], pts = (t.points ?? []).map(([x, y]) => toView(x, y));
  // 分岔點在技能有點時就算「亮」（小升級才能點），但線要等分岔點後面真的點了小升級才發光
  const on = lit(n.id) && (m.type === "joint" ? (m.to ?? []).some(c => rk(c.id) > 0) : lit(m.id));
  return { key: `${n.id}-${m.id}`, d: rounded([a, ...pts, z]), on, trunk: n.type === "hub" && m.type === "hub" };
})));

// 視角：畫布固定 TREE_W 寬，用 transform 縮放／平移（原始座標很密，靠放大看細節）
const TREE_W = 1200;  // 1 單位約 11px，同 infinitybuilds 預設畫面的比例
const view = ref(null);
const cam = ref({ x: 0, y: 0, s: 1 });
const treeH = computed(() => TREE_W * H.value / 105);
const minScale = () => Math.min(view.value.clientWidth / TREE_W, view.value.clientHeight / treeH.value);
// 限制位置：樹比視窗小就置中，比視窗大就不能拖出空白
function setCam(s, x, y) {
  const v = view.value, fit = (p, size, room) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, p)));
  cam.value = { s, x: fit(x, TREE_W * s, v.clientWidth), y: fit(y, treeH.value * s, v.clientHeight) };
}
// 預設：0.65 倍（使用者指定的範例大小），「基本」樞紐放在視窗水平中央、高度 30% 處，下方留給往下延伸的技能
function fitView() {
  const v = view.value;
  if (!v || !tree.value) return;
  const h = tree.value.hubs[0], s = Math.max(minScale(), 0.65), k = TREE_W / 105 * s;
  setCam(s, v.clientWidth / 2 - (P(h).x + 2.5) * k, v.clientHeight * 0.3 - P(h).y * k);
}
watch(data, () => nextTick(fitView));
// 視窗尺寸變了（旋轉手機、拉視窗）：重新套用縮放下限與位置限制
watch(view, (v, _, onCleanup) => {
  if (!v) return;
  const ro = new ResizeObserver(() => setCam(Math.max(minScale(), cam.value.s), cam.value.x, cam.value.y));
  ro.observe(v);
  onCleanup(() => ro.disconnect());
});
// 以 (cx, cy)（視窗內座標）為中心縮放，該點底下的內容不動
const clampScale = s => Math.min(2.5, Math.max(minScale(), s));
function zoom(f, cx = view.value.clientWidth / 2, cy = view.value.clientHeight / 2) {
  const { x, y, s } = cam.value, n = clampScale(s * f);
  setCam(n, cx - (cx - x) * n / s, cy - (cy - y) * n / s);
}
// 倍率跟滾動量成正比：觸控板每次量小、縮得慢；滑鼠一格約 100 → 約 1.2 倍。deltaMode 1 是以「行」為單位（Firefox）
const onWheel = e => {
  const r = view.value.getBoundingClientRect(), dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
  zoom(Math.exp(-Math.max(-100, Math.min(100, dy)) * 0.002), e.clientX - r.left, e.clientY - r.top);
};
// 拖曳（只有滑鼠；觸控筆和手指一樣，由 touch-action: pan-x pan-y 交給瀏覽器捲頁）：移動超過 5px 才算拖曳（之前仍是點擊，不影響加點），拖曳後的那次 click 吃掉
let drag = null, eat = false;
function down(e) {
  eat = false;
  if (e.button === 0 && e.pointerType !== "touch") drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: cam.value.x, y: cam.value.y, moved: false };
}
function move(e) {
  if (drag?.id !== e.pointerId) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    tipId.value = null;
    view.value.setPointerCapture(e.pointerId);
  }
  setCam(cam.value.s, drag.x + dx, drag.y + dy);
}
function up() { eat = !!drag?.moved; drag = null; }
// 手機：單指交給瀏覽器捲頁面（CSS touch-action: pan-x pan-y），雙指拖曳移動樹、捏合縮放；
// 縮放以手勢開始時的視角為基準，雙指中點底下的內容跟著手指走
let pinch = null;
const rel = t => { const r = view.value.getBoundingClientRect(); return [...t].map(f => [f.clientX - r.left, f.clientY - r.top]); };
// 只算起點在樹上的手指（view 內）；手指數變動時，剛好 2 指就以目前位置與視角重建基準，否則清掉
const mine = e => inside(e.touches, el => view.value.contains(el));
function rebuild(e) {
  const t = mine(e);
  pinch = t.length === 2 ? pinchStart(rel(t), cam.value) : null;
  if (pinch) { e.preventDefault(); tipId.value = null; }
}
const touchStart = rebuild, touchEnd = rebuild;
function touchMove(e) {
  const t = mine(e);
  if (!pinch || t.length !== 2) return;
  e.preventDefault();
  setCam(...pinchCam(pinch, rel(t), clampScale));
}
function eatClick(e) { if (eat) { eat = false; e.stopPropagation(); e.preventDefault(); } }
// 節點中心在視窗裡的位置（px）；svg viewBox 從 -2.5 開始，所以 x 要加 2.5
const onScreen = id => { const k = TREE_W / 105 * cam.value.s; return { x: cam.value.x + (P(id).x + 2.5) * k, y: cam.value.y + P(id).y * k }; };
// 鍵盤 Tab 到畫面外的節點：移到視窗中央（.st-scroll 用 overflow: clip，瀏覽器不會自己捲）
function panTo(id) {
  const v = view.value, p = onScreen(id), m = 40;
  if (p.x > m && p.x < v.clientWidth - m && p.y > m && p.y < v.clientHeight - m) return;
  setCam(cam.value.s, cam.value.x + v.clientWidth / 2 - p.x, cam.value.y + v.clientHeight / 2 - p.y);
}
// 滑鼠按下按鈕也會 focus：只在鍵盤聚焦（:focus-visible）時平移，不然節點會在點擊途中被移走
// 在樹裡按 Tab：瀏覽器聚焦前會先把整頁捲去追畫面外的節點（focus 事件時已經捲完），
// 所以按鍵當下記住捲動位置，聚焦後捲回來，改由 panTo 平移樹。從樹外 Tab 進來不攔，讓瀏覽器把樹捲進畫面
let keep = null;
function keepScroll(e) {
  if (e.key !== "Tab") return;
  keep = [scrollX, scrollY];
  setTimeout(() => (keep = null));
}
function onFocus(e, id) {
  if (keep) scrollTo(...keep);
  if (e.target.matches(":focus-visible")) panTo(id);
  tipId.value = id;
}

const kind = { active: "技能", mod: "小升級", hub: "叢集", joint: "" };
const typeName = n => (n.type === "mod" && n.variant ? "變體" : kind[n.type]);
const label = n => (n.type === "hub" ? `${n.name}（已投 ${hubSpent(tree.value, pts.value, n.id)} / 需要 ${n.req}）`
  : `${n.name}，${rk(n.id)}/${n.maxRanks} 級${state(n) === "excluded" ? "（已排除）" : ""}`);
// max 滿級、on 已投未滿（只有技能）、excluded 同互斥組已選別的
const state = n => (n.type === "hub" ? (lit(n.id) ? "on" : "dim")
  : rk(n.id) === n.maxRanks ? "max" : rk(n.id) ? "on" : excluded(tree.value, pts.value, n.id) ? "excluded" : canAdd(tree.value, pts.value, n.id) ? "can" : "dim");

const tip = computed(() => (tipId.value ? byId.value[tipId.value] : null));
// 提示框方向看節點在「視窗」裡的位置：下半部往上開、靠左右邊緣往內開，免得被視窗裁掉
// --ox：提示框反向縮放的原點，對準節點（--tx 的相反數）
const tipUp = id => onScreen(id).y > view.value.clientHeight / 2;
// 提示框貼在圖示上緣（往上開）或下緣（往下開），水平對準圖示中心
const tipStyle = n => {
  const f = onScreen(n.id).x / view.value.clientWidth, o = f < 0.3 ? 12 : f > 0.75 ? 88 : 50;
  const s = sizeOf(n), p = P(n.id), edge = p.y + (tipUp(n.id) ? -s / 2 : s / 2);
  return { left: `${(p.x + 2.5) / 105 * 100}%`, top: `${edge / H.value * 100}%`, "--tx": `-${o}%`, "--ox": `${o}%` };
};
// 該技能已選的修飾（mod 編號）。修飾提示框預覽「選了它之後」：加入自己，並拿掉同互斥組的
const picked = skill => nodes.value.filter(n => n.type === "mod" && n.skill === skill && rk(n.id));
const selFor = n => (n.type === "mod"
  ? [...picked(n.skill).filter(m => m.id !== n.id && (n.exclusive == null || m.exclusive !== n.exclusive)).map(m => m.mod), n.mod]
  : picked(n.skill).map(m => m.mod));
const tipDesc = computed(() => (tip.value && tip.value.type !== "hub" ? describe(data.value, tip.value, rankFor(tip.value), selFor(tip.value)) : []));
// 提示框節點的互斥同組（標記用）與退 1 點會連帶清掉的節點（只算被指到的那個）
const NUM = ["", "一", "二", "三", "四", "五"];
const sibs = computed(() => (tip.value?.type === "mod" ? exclusiveSiblings(tree.value, tip.value.id).map(String) : []));
const doomed = computed(() => (tip.value && rk(tip.value.id) && canRemove(tree.value, pts.value, tip.value.id) ? removalImpact(tree.value, pts.value, tip.value.id).map(String) : []));
const doomedText = computed(() => doomed.value.slice(0, 5).map(i => byId.value[i].name).join("、") + (doomed.value.length > 5 ? `等 ${doomed.value.length} 個` : ""));
const tipNext = computed(() => (tip.value?.type === "active" && canAdd(tree.value, pts.value, tip.value.id) ? describe(data.value, tip.value, rk(tip.value.id) + 1, selFor(tip.value)) : []));
// 技能提示框的「強化」：照 Wowhead，列出已選修飾在目前等級的文字
const tipMods = computed(() => (tip.value?.type === "active"
  ? picked(tip.value.skill).map(m => ({ id: m.id, name: m.name, parts: describe(data.value, m, rankFor(tip.value), selFor(tip.value)) }))
  : []));
// 提示框底部的勘誤警示：修飾查自己；主動技能查技能本身加上已選修飾（修飾會改變主技能說明）。已驗證不顯示；呈現說明（來源確認、顯示說明）用灰色 ⓘ 排在後面，數值可能不對（推定、待驗證、未知）維持琥珀色 ⚠ 排前面
const isInfo = x => x.status === "來源確認" || x.status === "顯示說明";
const tipWarn = computed(() => {
  const t = tip.value, e = data.value?.errata ?? {};
  if (!t || t.type === "hub" || t.type === "joint") return [];
  const keys = t.type === "mod" ? [`${t.skill}:${t.mod}`] : [t.skill, ...picked(t.skill).map(m => `${t.skill}:${m.mod}`)];
  // 每個 key 可有多筆警示（陣列；舊格式單一物件也接受），相同的 note 只顯示一次
  const seen = new Set();
  return keys.flatMap(k => [].concat(e[k] ?? [])).filter(x => x && x.status !== "已驗證" && !seen.has(x.note) && seen.add(x.note)).sort((a, b) => isInfo(a) - isInfo(b));
});

const click = id => { if (byId.value[id].type !== "hub" && byId.value[id].type !== "joint") pts.value = add(tree.value, pts.value, id); };
const less = id => { pts.value = remove(tree.value, pts.value, id); };

// 摘要：沿 to 把節點歸到所屬樞紐（遇到下一個樞紐就停）
const clusterOf = computed(() => {
  const m = {};
  for (const h of tree.value?.hubs ?? []) {
    const stack = [h];
    while (stack.length) for (const t of byId.value[stack.pop()].to ?? []) if (byId.value[t.id].type !== "hub" && !(t.id in m)) { m[t.id] = h; stack.push(t.id); }
  }
  return m;
});
const summary = computed(() => (tree.value?.hubs ?? []).map(h => ({
  hub: byId.value[h],
  skills: nodes.value.filter(n => n.type === "active" && clusterOf.value[n.id] === h && rk(n.id)).map(n => ({
    n, mods: nodes.value.filter(m => m.type === "mod" && m.skill === n.skill && rk(m.id)).map(m => m.name)
  }))
})).filter(c => c.skills.length));
</script>

<template>
  <main>
    <div class="prose">
      <h1>{{ clsLabel }}技能樹模擬器</h1>
      <p v-if="data" class="muted">資料來源：{{ data.source }}。</p>
    </div>

    <nav class="st-tabs" aria-label="選擇職業">
      <RouterLink v-for="t in tabs" :key="t.slug" :to="`/skill-tree/${t.slug}`">
        <img :src="`/img/classes/${t.slug}.svg`" alt="" width="28" height="28">{{ t.label }}
      </RouterLink>
    </nav>

    <p v-if="!data" class="muted" role="status">載入技能樹中…</p>
    <template v-else>

    <section class="section" aria-labelledby="st-h">
      <h2 id="st-h">配點</h2>
      <div class="st-bar">
        <p aria-live="polite">已用 {{ used }} / {{ budget }}</p>
        <label>總點數
          <select v-model="preset">
            <option v-for="p in PRESETS" :key="p.id" :value="p.id">{{ p.label }}（{{ p.points }}）</option>
            <option value="custom">自訂</option>
          </select>
        </label>
        <input type="number" min="1" :max="MAX_POINTS" :value="budget" aria-label="自訂總點數" class="st-points" @change="setBudget">
        <button type="button" :disabled="!used" @click="reset">重設</button>
        <button type="button" @click="copyLink">複製分享連結</button>
        <span class="muted" aria-live="polite">{{ note }}</span>
      </div>
      <p class="muted st-help">左鍵加點，右鍵、Backspace 或 Delete 退點；手機點節點旁的「−」退點。拖曳移動畫面，滾輪或右上角按鈕縮放；手機用雙指移動、縮放。</p>

      <div ref="view" class="st-scroll" @wheel.prevent="onWheel" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @click.capture="eatClick" @keydown.capture="keepScroll"
        @touchstart="touchStart" @touchmove="touchMove" @touchend="touchEnd" @touchcancel="touchEnd">
        <div class="st-zoom">
          <button type="button" aria-label="放大" @click="zoom(1.3)">＋</button>
          <button type="button" aria-label="縮小" @click="zoom(1 / 1.3)">－</button>
          <button type="button" aria-label="重設視角" @click="fitView">⟲</button>
        </div>
        <div class="st-tree" :style="{ aspectRatio: `105 / ${H}`, transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.s})`, '--inv': 1 / cam.s }">
          <svg :viewBox="`-2.5 0 105 ${H}`" aria-hidden="true">
            <path v-for="e in edges" :key="e.key" :d="e.d" :class="['edge', { on: e.on, trunk: e.trunk }]" />
          </svg>
          <div v-for="n in nodes" :key="n.id" :class="['n', n.type, { variant: n.variant, sib: sibs.includes(String(n.id)), doomed: doomed.includes(String(n.id)) }]" :style="pos(n)">
            <span v-if="n.type === 'joint'" class="dot" aria-hidden="true"></span>
            <template v-else>
              <button type="button" :class="['face', state(n)]" :aria-label="label(n)" :aria-describedby="tipId === n.id ? 'st-tip' : null"
                @click="click(n.id)" @contextmenu.prevent="less(n.id)"
                @keydown.backspace.prevent="less(n.id)" @keydown.delete.prevent="less(n.id)"
                @mouseenter="tipId = n.id" @mouseleave="tipId = null" @focus="onFocus($event, n.id)" @blur="tipId = null">
                <span class="frame" :class="{ ico: n.type === 'hub' && n.icon }" :style="n.type === 'hub' && n.icon ? { '--icon': `url(${n.icon})` } : null">
                  <b v-if="n.type === 'hub' && !lit(n.id)" class="need">{{ prog(n.id) }}</b>
                  <img v-else-if="n.icon" :src="n.icon" alt="" loading="lazy" draggable="false">
                </span>
                <span v-if="n.type === 'active'" class="rk">{{ rk(n.id) }}/{{ n.maxRanks }}</span>
              </button>
              <button v-if="rk(n.id) && canRemove(tree, pts, n.id)" type="button" class="less" :aria-label="`${n.name}減 1 點`" @click="less(n.id)">−</button>
            </template>
          </div>

          <div v-if="tip" id="st-tip" role="tooltip" :class="['tip', tipUp(tip.id) ? 'up' : 'down']" :style="tipStyle(tip)">
            <h4>{{ tip.name }}</h4>
            <p v-if="tip.type !== 'hub'" class="meta">{{ typeName(tip) }}・等級 {{ rk(tip.id) }}/{{ tip.maxRanks }}</p>
            <p v-if="sibs.length" class="meta">{{ NUM[sibs.length + 1] }}選一：{{ sibs.map(i => byId[i].name).join("、") }}</p>
            <p v-if="doomed.length" class="warn cut">退 1 點會連帶清掉：{{ doomedText }}</p>
            <template v-if="tip.type === 'hub'">
              <p class="desc">{{ tip.desc }}</p>
              <p class="meta">已投 {{ hubSpent(tree, pts, tip.id) }} / 需要 {{ tip.req }}</p>
            </template>
            <p v-else class="desc"><template v-for="(s, i) in tipDesc" :key="i"><b v-if="s.num">{{ s.text }}</b><template v-else>{{ s.text }}</template></template></p>
            <template v-if="tipMods.length">
              <p class="meta">強化</p>
              <p v-for="m in tipMods" :key="m.id" class="desc"><strong>{{ m.name }}</strong>：<template v-for="(s, i) in m.parts" :key="i"><b v-if="s.num">{{ s.text }}</b><template v-else>{{ s.text }}</template></template></p>
            </template>
            <template v-if="tipNext.length">
              <p class="meta">下一級</p>
              <p class="desc"><template v-for="(s, i) in tipNext" :key="i"><b v-if="s.num">{{ s.text }}</b><template v-else>{{ s.text }}</template></template></p>
            </template>
            <p v-for="(w, i) in tipWarn" :key="i" class="warn" :class="{ info: isInfo(w) }">{{ isInfo(w) ? "ⓘ" : "⚠" }} {{ w.status }}：{{ w.note }}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section" aria-labelledby="sum-h">
      <h2 id="sum-h">配點摘要</h2>
      <p v-if="!summary.length" class="muted">還沒投點。</p>
      <div v-for="c in summary" :key="c.hub.id" class="st-sum">
        <h3>{{ c.hub.name }}</h3>
        <ul>
          <li v-for="s in c.skills" :key="s.n.id"><strong>{{ s.n.name }}</strong> {{ rk(s.n.id) }}/{{ s.n.maxRanks }}<span v-if="s.mods.length" class="muted">・{{ s.mods.join("、") }}</span></li>
        </ul>
      </div>
    </section>
    </template>
  </main>
</template>

<style scoped>
.st-tabs { display: flex; gap: 6px; margin: 0 0 20px; overflow-x: auto; padding: 4px 2px 8px; }
.st-tabs a { flex: none; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 6px 14px; border-radius: 0; text-decoration: none;
  font-family: var(--font-title); color: var(--muted); background: var(--forged); box-shadow: var(--bevel), 0 0 0 1px var(--iron-5); }
.st-tabs a:hover { color: var(--gold-hi); box-shadow: var(--bevel), 0 0 0 1px var(--gold-lo); }
.st-tabs a:focus-visible { outline: 2px solid var(--gold-hi); outline-offset: 2px; }
.st-tabs a[aria-current="page"] { color: var(--gold-hi); background: var(--slab);
  box-shadow: var(--bevel), 0 0 0 1px var(--gold-hi), 0 0 10px var(--ember), 0 0 18px color-mix(in srgb, var(--ember) 45%, transparent); }
.st-tabs img { width: 28px; height: 28px; display: block; }
@media (min-width: 640px) { .st-tabs { flex-wrap: wrap; overflow: visible; } }
.st-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.st-bar p { margin: 0; font-family: var(--font-title); color: var(--gold-hi); }
.st-bar label { display: flex; align-items: center; gap: 6px; }
.st-bar select { min-height: 44px; padding: 10px 12px; font: inherit; color: var(--bone); background: var(--well); border: 1px solid var(--iron-3); border-radius: 2px; box-shadow: var(--sunken); } /* 同 style.css 的 input */
.st-points { width: 5em; }
.st-help { font-size: 14px; }
/* user-select: none：拖曳時不要選取內容，否則被選取的圖示會蓋上站上的血紅選取色（style.css 的 ::selection） */
.st-scroll { position: relative; overflow: clip; height: min(75vh, 900px); min-height: 420px; touch-action: pan-x pan-y; cursor: grab; -webkit-user-select: none; user-select: none; background: var(--well); box-shadow: var(--sunken); }
.st-scroll:active { cursor: grabbing; }
.st-zoom { position: absolute; top: 8px; right: 8px; z-index: 6; display: flex; flex-direction: column; gap: 6px; }
.st-zoom button { width: 44px; min-height: 44px; padding: 0; font-size: 20px; line-height: 1; }
/* 寬度同 script 的 TREE_W；縮放平移由 transform 處理 */
.st-tree { position: absolute; top: 0; left: 0; width: 1200px; transform-origin: 0 0; container-type: inline-size;
  background: radial-gradient(ellipse 45% 30% at 50% 28%, color-mix(in srgb, var(--ember) 14%, transparent), transparent 70%), linear-gradient(180deg, var(--iron-1), var(--well)); }
svg { position: absolute; inset: 0; width: 100%; height: 100%; }
/* 連線細而淡、不搶圖示；已點的路線加粗加光，一眼看出點了哪條路（參考 infinitybuilds 的可讀性） */
/* 粗細單位是資料座標（1 單位約 11px） */
.edge { fill: none; stroke: var(--iron-5); stroke-width: .15; stroke-linejoin: round; stroke-linecap: round; }
.edge.trunk { stroke-width: .5; }
.edge.on { stroke: var(--gold); stroke-width: .3; filter: drop-shadow(0 0 .6px var(--ember)); }
.edge.on.trunk { stroke-width: 1; }
/* 位置與寬度由 script 的 pos()／SIZE 給 */
.n { position: absolute; aspect-ratio: 1; }
.n.joint .dot { position: absolute; inset: 25%; border-radius: 50%; background: var(--iron-5); }
.face, .face:hover, .face:active { position: relative; width: 100%; height: 100%; min-height: 0; padding: 0; background: none; border: 0; box-shadow: none; display: block; }
.face::before { content: ""; position: absolute; inset: -4px; }  /* 擴大點擊區 */
.frame { position: absolute; inset: 0; display: grid; place-items: center; overflow: hidden; background: var(--forged);
  box-shadow: var(--bevel), 0 0 0 1px var(--iron-5); transition: box-shadow .15s, filter .15s; }
.frame img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mod .frame { border-radius: 50%; }
.mod.variant .frame { border-radius: 0; transform: rotate(45deg); inset: 15%; }  /* 菱形：轉 45 度後對角線約等於方框寬 */
.mod.variant .frame img { transform: rotate(-45deg) scale(1.42); }
.hub .frame { border-radius: 50%; }
/* 已解鎖的叢集：金色底、血紅符號。圖示是透明底的淺灰符號，濾鏡調不出指定色，
   改把圖示當遮罩、填 --blood（原圖隱藏但保留位置） */
.hub .on .frame { background: radial-gradient(circle at 50% 35%, var(--gold-hi), var(--gold) 50%, var(--gold-lo)); }
.hub .on .frame.ico img { visibility: hidden; }
.hub .on .frame.ico::after { content: ""; position: absolute; inset: 0; background: var(--blood); -webkit-mask: var(--icon) center / cover; mask: var(--icon) center / cover; }
.need { font: 700 1.5cqw/1 var(--font-title); color: var(--blood-text); text-shadow: 0 0 6px var(--blood); }
.dim .frame { filter: grayscale(1) brightness(.55); }
.excluded .frame { filter: grayscale(1); opacity: .3; }
.can .frame { box-shadow: var(--bevel), 0 0 0 1px var(--gold-lo), 0 0 6px color-mix(in srgb, var(--gold) 45%, transparent); }
.on .frame { box-shadow: var(--bevel), 0 0 0 1px var(--gold-hi), 0 0 4px var(--ember); }  /* 已投未滿：邊框金、光暈較弱 */
.max .frame, .hub .on .frame { box-shadow: var(--bevel), 0 0 0 1px var(--gold-hi), 0 0 10px var(--ember), 0 0 18px color-mix(in srgb, var(--ember) 50%, transparent); }
.face:hover .frame, .face:focus-visible .frame { box-shadow: var(--bevel), 0 0 0 1px var(--gold-hi), 0 0 12px var(--gold); }
.face:focus-visible { outline: 2px solid var(--gold-hi); outline-offset: 3px; }
.rk { position: absolute; right: 0; bottom: 0; padding: 0 2px; font: 600 max(10px, .9cqw)/1.3 var(--font-body); color: var(--bone); background: var(--void); box-shadow: 0 0 0 1px var(--gold-lo); }
.on .rk, .max .rk { color: var(--gold-hi); }
.sib .frame { outline: 1px dashed var(--gold-lo); outline-offset: 3px; }  /* 提示框節點的互斥同組 */
.doomed .frame { outline: 1px dashed var(--blood-text); outline-offset: 3px; }  /* 退點會連帶清掉 */
.less, .less:hover, .less:active { position: absolute; top: -12%; right: -22%; z-index: 2; width: 28px; min-height: 0; height: 28px; padding: 0; font-size: 16px; line-height: 1; border-radius: 0; }
@media (hover: hover) { .less { display: none; } }  /* 有滑鼠時用右鍵；手機才顯示 − */
/* 提示框反向縮放（scale(--inv)），不管畫面放大縮小，字都維持原尺寸 */
.tip { position: absolute; z-index: 5; width: 270px; max-width: 60%; padding: 10px 12px; pointer-events: none; transform: translateX(var(--tx)) scale(var(--inv)); transform-origin: var(--ox) 0;
  background: var(--slab); color: var(--fg); box-shadow: var(--bevel), 0 6px 18px color-mix(in srgb, var(--void) 80%, transparent), 0 0 0 1px var(--gold-lo); }
.tip.down { margin-top: .6cqw; }
.tip.up { transform: translate(var(--tx), -100%) scale(var(--inv)); transform-origin: var(--ox) 100%; margin-top: -.6cqw; }
.tip h4 { margin: 0; font: 700 16px var(--font-title); color: var(--gold-hi); }
.tip .meta { margin: 2px 0; font-size: 13px; color: var(--muted); }
.tip .desc { margin: 4px 0; font-size: 14px; line-height: 1.5; white-space: pre-line; }
.tip .warn { margin: 4px 0 0; font-size: 12px; line-height: 1.5; color: color-mix(in srgb, var(--ember) 65%, var(--muted)); }
.tip .warn.cut { color: var(--blood-text); }
.tip .warn.info { color: color-mix(in srgb, var(--muted) 80%, transparent); }
.tip b { color: var(--gold-hi); font-weight: 600; }
.tip strong { color: var(--bone); font-weight: 600; }
.st-sum h3 { margin: 16px 0 4px; font-size: 16px; color: var(--gold); }
.st-sum ul { margin: 0; padding-left: 20px; }
</style>
