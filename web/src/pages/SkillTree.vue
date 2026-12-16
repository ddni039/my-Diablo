<script setup>
import { ref, shallowRef, computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import classes from "../../../data/classes.json";
import { buildTree, rankOf, totalSpent, isLit, hubSpent, hubUnlocked, canAdd, canRemove, add, remove, describe, encode, decode, normalize } from "../skillTree.js";
import { PRESETS, MAX_POINTS, clampPoints, presetFor } from "../skillPoints.js";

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
const H = computed(() => data.value?.size[1] ?? 1);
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

const pos = n => ({ left: `${(n.x - 3 + 2.5) / 105 * 100}%`, top: `${n.y / H.value * 100}%` });
const rk = id => rankOf(pts.value, id);
// 修飾的數值依所屬技能目前等級計算
const rankFor = n => (n.type === "mod" ? rankOf(pts.value, skillNode.value[n.skill]?.id) : rk(n.id));
const lit = id => (byId.value[id].type === "hub" ? hubUnlocked(tree.value, pts.value, id) : isLit(tree.value, pts.value, id));
const need = id => Math.max(0, byId.value[id].req - hubSpent(tree.value, pts.value, id));

// 連線：端點中心 (x, y+3)，經 points 轉折
const edges = computed(() => nodes.value.flatMap(n => (n.to ?? []).filter(t => byId.value[t.id]).map(t => {
  const m = byId.value[t.id];
  const path = [[n.x, n.y + 3], ...(t.points ?? []).map(([x, y]) => [x, y]), [m.x, m.y + 3]];
  return { key: `${n.id}-${m.id}`, d: path.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(""),
    on: lit(n.id) && lit(m.id), trunk: n.type === "hub" && m.type === "hub" };
})));

const kind = { active: "技能", mod: "小升級", hub: "叢集", joint: "" };
const typeName = n => (n.type === "mod" && n.variant ? "變體" : kind[n.type]);
const label = n => (n.type === "hub" ? `${n.name}（還差 ${need(n.id)} 點解鎖）` : `${n.name}，${rk(n.id)}/${n.maxRanks} 級`);
const state = n => (n.type === "hub" ? (lit(n.id) ? "on" : "dim") : rk(n.id) ? "on" : canAdd(tree.value, pts.value, n.id) ? "can" : "dim");

const tip = computed(() => (tipId.value ? byId.value[tipId.value] : null));
const tipStyle = n => ({ ...pos(n), "--tx": n.x < 30 ? "-12%" : n.x > 75 ? "-88%" : "-50%" });
// 該技能已選的修飾（mod 編號）。修飾提示框預覽「選了它之後」：加入自己，並拿掉同互斥組的
const picked = skill => nodes.value.filter(n => n.type === "mod" && n.skill === skill && rk(n.id));
const selFor = n => (n.type === "mod"
  ? [...picked(n.skill).filter(m => m.id !== n.id && (n.exclusive == null || m.exclusive !== n.exclusive)).map(m => m.mod), n.mod]
  : picked(n.skill).map(m => m.mod));
const tipDesc = computed(() => (tip.value && tip.value.type !== "hub" ? describe(data.value, tip.value, rankFor(tip.value), selFor(tip.value)) : []));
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
      <p class="muted st-help">左鍵加點，右鍵、Backspace 或 Delete 退點；手機點節點旁的「−」退點。</p>

      <div class="st-scroll">
        <div class="st-tree" :style="{ aspectRatio: `105 / ${H}` }">
          <svg :viewBox="`-2.5 0 105 ${H}`" aria-hidden="true">
            <path v-for="e in edges" :key="e.key" :d="e.d" :class="['edge', { on: e.on, trunk: e.trunk }]" />
          </svg>
          <div v-for="n in nodes" :key="n.id" :class="['n', n.type, { variant: n.variant }]" :style="pos(n)">
            <span v-if="n.type === 'joint'" class="dot" aria-hidden="true"></span>
            <template v-else>
              <button type="button" :class="['face', state(n)]" :aria-label="label(n)" :aria-describedby="tipId === n.id ? 'st-tip' : null"
                @click="click(n.id)" @contextmenu.prevent="less(n.id)"
                @keydown.backspace.prevent="less(n.id)" @keydown.delete.prevent="less(n.id)"
                @mouseenter="tipId = n.id" @mouseleave="tipId = null" @focus="tipId = n.id" @blur="tipId = null">
                <span class="frame">
                  <b v-if="n.type === 'hub' && !lit(n.id)" class="need">{{ need(n.id) }}</b>
                  <img v-else-if="n.icon" :src="n.icon" alt="" loading="lazy">
                </span>
                <span v-if="n.type === 'active'" class="rk">{{ rk(n.id) }}/{{ n.maxRanks }}</span>
              </button>
              <button v-if="rk(n.id) && canRemove(tree, pts, n.id)" type="button" class="less" :aria-label="`${n.name}減 1 點`" @click="less(n.id)">−</button>
            </template>
          </div>

          <div v-if="tip" id="st-tip" role="tooltip" :class="['tip', tip.y > H / 2 ? 'up' : 'down']" :style="tipStyle(tip)">
            <h4>{{ tip.name }}</h4>
            <p v-if="tip.type !== 'hub'" class="meta">{{ typeName(tip) }}・等級 {{ rk(tip.id) }}/{{ tip.maxRanks }}</p>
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
.st-scroll { overflow-x: auto; background: var(--well); box-shadow: var(--sunken); }
.st-tree { position: relative; container-type: inline-size; min-width: 560px; max-width: 900px; margin: 0 auto;
  background: radial-gradient(ellipse 45% 30% at 50% 28%, color-mix(in srgb, var(--ember) 14%, transparent), transparent 70%), linear-gradient(180deg, var(--iron-1), var(--well)); }
svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.edge { fill: none; stroke: var(--iron-3); stroke-width: .5; stroke-linejoin: round; }
.edge.trunk { stroke-width: 1; }
.edge.on { stroke: var(--gold); filter: drop-shadow(0 0 1.2px var(--ember)); }
.n { position: absolute; width: calc(6 / 105 * 100%); aspect-ratio: 1; }
.n.hub { transform: scale(1.5); }
.n.joint .dot { position: absolute; inset: 35%; border-radius: 50%; background: var(--iron-4); }
.face, .face:hover, .face:active { position: relative; width: 100%; height: 100%; min-height: 0; padding: 0; background: none; border: 0; box-shadow: none; display: block; }
.face::before { content: ""; position: absolute; inset: -4px; }  /* 擴大點擊區 */
.frame { position: absolute; inset: 0; display: grid; place-items: center; overflow: hidden; background: var(--forged);
  box-shadow: var(--bevel), 0 0 0 1px var(--iron-5); transition: box-shadow .15s, filter .15s; }
.frame img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mod .frame { border-radius: 50%; inset: 12%; }
.mod.variant .frame { border-radius: 0; transform: rotate(45deg); inset: 16%; }
.mod.variant .frame img { transform: rotate(-45deg) scale(1.42); }
.hub .frame { border-radius: 50%; }
.need { font: 700 3.4cqw/1 var(--font-title); color: var(--blood-text); text-shadow: 0 0 6px var(--blood); }
.dim .frame { filter: grayscale(1) brightness(.55); }
.can .frame { box-shadow: var(--bevel), 0 0 0 1px var(--gold-lo), 0 0 6px color-mix(in srgb, var(--gold) 45%, transparent); }
.on .frame { box-shadow: var(--bevel), 0 0 0 1px var(--gold-hi), 0 0 10px var(--ember), 0 0 18px color-mix(in srgb, var(--ember) 50%, transparent); }
.face:hover .frame, .face:focus-visible .frame { box-shadow: var(--bevel), 0 0 0 1px var(--gold-hi), 0 0 12px var(--gold); }
.face:focus-visible { outline: 2px solid var(--gold-hi); outline-offset: 3px; }
.rk { position: absolute; right: 0; bottom: 0; padding: 0 2px; font: 600 max(10px, 1.3cqw)/1.3 var(--font-body); color: var(--bone); background: var(--void); box-shadow: 0 0 0 1px var(--gold-lo); }
.on .rk { color: var(--gold-hi); }
.less, .less:hover, .less:active { position: absolute; top: -12%; right: -22%; z-index: 2; width: 28px; min-height: 0; height: 28px; padding: 0; font-size: 16px; line-height: 1; border-radius: 0; }
@media (hover: hover) { .less { display: none; } }  /* 有滑鼠時用右鍵；手機才顯示 − */
.tip { position: absolute; z-index: 5; width: 270px; max-width: 60%; padding: 10px 12px; pointer-events: none; transform: translateX(var(--tx));
  background: var(--slab); color: var(--fg); box-shadow: var(--bevel), 0 6px 18px color-mix(in srgb, var(--void) 80%, transparent), 0 0 0 1px var(--gold-lo); }
.tip.down { margin-top: 7cqw; }
.tip.up { transform: translate(var(--tx), -100%); margin-top: -1cqw; }
.tip h4 { margin: 0; font: 700 16px var(--font-title); color: var(--gold-hi); }
.tip .meta { margin: 2px 0; font-size: 13px; color: var(--muted); }
.tip .desc { margin: 4px 0; font-size: 14px; line-height: 1.5; white-space: pre-line; }
.tip .warn { margin: 4px 0 0; font-size: 12px; line-height: 1.5; color: color-mix(in srgb, var(--ember) 65%, var(--muted)); }
.tip .warn.info { color: color-mix(in srgb, var(--muted) 80%, transparent); }
.tip b { color: var(--gold-hi); font-weight: 600; }
.tip strong { color: var(--bone); font-weight: 600; }
.st-sum h3 { margin: 16px 0 4px; font-size: 16px; color: var(--gold); }
.st-sum ul { margin: 0; padding-left: 20px; }
</style>
