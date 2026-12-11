<script setup>
import { ref, computed } from "vue";
import { MAX, RANK_NEED, TREE_MAX, pointsAt, bonus, activities, rewards, presets, spent, locked, canAdd, add, remove, clear, syncOrder, unpick, canPick } from "../warplans.js";
import { trees, exclusiveWith, boonAdd, boonRemove, boonSpent, boonFull, boonReach } from "../warplanTrees.js";

const rank = ref(10);
const pts = ref({});
const order = ref([]);
const budget = computed(() => pointsAt(rank.value));
const used = computed(() => spent(pts.value));
// 降階後已用點數可能超過上限：不自動退點，提示使用者自己調
const over = computed(() => used.value > budget.value);
const set = next => { pts.value = next; order.value = syncOrder(order.value, next); };
const usePreset = p => { rank.value = 10; order.value = []; set({ ...p.pts }); };
const reset = () => { order.value = []; set({}); };

// 節點位置照暴雪官方截圖的遊戲介面量出（660×640 座標）：上半活動、下半獎勵，中央核心連兩個樞紐
const W = 660, H = 640, CORE = [333, 272], TOP = [333, 160], BOT = [333, 443];
const at = {
  hordes: [80, 55], lair: [247, 55], undercity: [412, 55], pit: [580, 55], helltide: [165, 160], nightmare: [497, 160],
  greater: [82, 262], escalation: [580, 265],
  咒符: [207, 348], 赫拉迪姆方塊: [57, 390], 活動鑰匙: [157, 480], 金幣: [107, 580], 寶石: [260, 558],
  武器: [457, 348], 防具: [607, 390], 珠寶: [507, 480], 符文: [400, 558], 拆解材料: [557, 580]
};
const nodes = [
  ...activities.map(n => ({ ...n, icon: n.id, group: "act", at: at[n.id], from: n.req ? at[n.req] : TOP })),
  ...rewards.map(n => ({ ...n, group: "rew", at: at[n.id], from: BOT }))
];
const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
const live = g => nodes.some(n => n.group === g && pts.value[n.id]);
const pct = ([x, y]) => ({ left: `${x / W * 100}%`, top: `${y / H * 100}%` });

// 提示框：文字照遊戲內說明翻譯（進階選項官方沒給百分比）
const tip = ref(null);
const tipText = n => n.req ? [`「${byId[n.req].label}」活動節點有更高機率變成「${n.label}」。`]
  : n.group === "act" ? [`提高「${n.label}」活動節點出現的機率 `, `${bonus(Math.max(pts.value[n.id] ?? 0, 1))}%`]
  : [`提高征戰計畫獎勵出現「${n.label}」的機率 `, `${bonus(Math.max(pts.value[n.id] ?? 0, 1))}%`];
const tipStyle = n => ({ ...pct(n.at), "--tx": n.at[0] < W * .3 ? "-12%" : n.at[0] > W * .7 ? "-88%" : "-50%" });

// ── 分頁 2–9：活動樹與泰瑞爾的恩澤，各自獨立配點
const tab = ref(1);
const tabs = [{ tab: 1, label: "征戰計畫戰術" }, ...trees];
const cur = computed(() => trees.find(t => t.tab === tab.value));
const sel = ref(Object.fromEntries(trees.map(t => [t.id, []])));
const lv = ref(Object.fromEntries(trees.map(t => [t.id, TREE_MAX])));
const boonPts = ref({});
const boonBudget = ref(132);
const treeNode = (t, id) => t.nodes.find(x => x.id === id);
const treeUsed = t => sel.value[t.id].length;
const lost = t => treeUsed(t) > lv.value[t.id];  // 降級後點數超出，提示自己退點
function toggle(t, id) {
  const s = sel.value[t.id];
  sel.value[t.id] = s.includes(id) ? unpick(s, id, t.edges, t.root) : can(t, id) ? [...s, id] : s;
}
const can = (t, id) => canPick(sel.value[t.id], id, t.edges, t.root, lv.value[t.id]) && !exclusiveWith(t, sel.value[t.id], id);
const isOn = (t, id) => (t.kind === "boons" ? boonPts.value[id] > 0 : sel.value[t.id].includes(id));
const gpos = (t, [x, y]) => ({ left: `${x / t.size[0] * 100}%`, top: `${y / t.size[1] * 100}%` });
const gat = (t, id) => (id === t.root ? t.rootAt : treeNode(t, id).at);
const edgeOn = (t, e) => e.every(x => x === t.root || isOn(t, x));
const boonCan = (t, x) => (boonPts.value[x.id] ?? 0) < x.max && boonSpent(boonPts.value) < boonBudget.value && boonReach(t, boonPts.value, x.id) && !boonFull(boonPts.value, x);
const nodeCan = (t, x) => (t.kind === "boons" ? boonCan(t, x) : can(t, x.id));
const nodeIcon = (t, x) => `/img/warplans/${x.icon ?? t.icon}.webp`;
const hue = x => (x.hue ? { "--hue": `${x.hue}deg` } : null);  // 分支染色，亮暗由 CSS 決定
function nodeAdd(t, x) { if (t.kind === "boons") boonPts.value = boonAdd(t, boonPts.value, x, boonBudget.value); else toggle(t, x.id); }
function nodeRemove(t, x) { if (t.kind === "boons") boonPts.value = boonRemove(t, boonPts.value, x); else if (isOn(t, x.id)) toggle(t, x.id); }
const gtip = ref(null);
// 左欄標題列：目前分頁的名稱
const head = computed(() => ({ name: tab.value === 1 ? "征戰計畫戰術" : cur.value.label }));
// 活動樹推薦配點：照解鎖順序點；恩澤照順序給等級
const treeNote = ref("");
function useTreePreset(t, p) {
  if (t.kind === "boons") boonPts.value = Object.fromEntries(p.pick);
  else sel.value[t.id] = [...p.pick];
  treeNote.value = p.note;
}
const boonNodes = computed(() => trees.find(t => t.kind === "boons").paths.flatMap(p => p.nodes));
const boonById = id => boonNodes.value.find(x => x.id === id);
const boonOrder = computed(() => Object.keys(boonPts.value).filter(k => boonPts.value[k]));
</script>

<template>
  <main>
    <div class="prose">
      <h1>征戰計畫戰術模擬器</h1>
      <p>戰術決定之後的征戰計畫會出現哪些活動和獎勵。先在這裡試配點，想好再進遊戲花智慧印記。需要「憎恨之王」資料片，永恆與賽季領域通用。</p>
    </div>

    <section class="section wp-sim" aria-labelledby="sim-h">
      <h2 id="sim-h">配點</h2>
      <div v-if="tab === 1" class="wp-bar">
        <p aria-live="polite">全部重置需 {{ used }} 個智慧印記</p>
        <button type="button" :disabled="!used" @click="reset">清空</button>
      </div>
      <div v-if="tab === 1" class="chips wp-presets" role="group" aria-label="套用推薦配點">
        <span class="muted">推薦配點：</span>
        <button v-for="p in presets" :key="p.title" type="button" class="chip" @click="usePreset(p)">{{ p.title }}</button>
      </div>
      <div v-else-if="cur.presets" class="chips wp-presets" role="group" :aria-label="`套用${cur.label}推薦配點`">
        <span class="muted">InfinityBuilds 推薦：</span>
        <button v-for="p in cur.presets" :key="p.title" type="button" class="chip" @click="useTreePreset(cur, p)">{{ p.title }}</button>
      </div>
      <p v-if="tab !== 1 && treeNote" class="notice" aria-live="polite">{{ treeNote }}</p>

      <div class="wp-board">
        <div class="d4-panel wp-main">
          <div class="d4-head">
            <div class="d4-lv">
              <span class="d4-lv-name">{{ head.name }}</span>
              <div class="d4-tabs" role="tablist" aria-label="征戰計畫樹">
                <button v-for="t in tabs" :key="t.tab" type="button" role="tab" :aria-selected="tab === t.tab" :title="t.label" @click="tab = t.tab; gtip = null; treeNote = ''">
                  <img :src="`/img/warplans/tab${t.tab}.webp`" :alt="t.label" width="32" height="32">
                </button>
              </div>
            </div>
          </div>
          <template v-if="tab === 1">
          <div class="d4-tree">
            <svg :viewBox="`0 0 ${W} ${H}`" aria-hidden="true">
              <g v-for="e in [{ a: TOP, b: CORE, on: live('act') }, { a: BOT, b: CORE, on: live('rew') }, ...nodes.map(n => ({ a: n.from, b: n.at, on: pts[n.id] }))]" :class="{ on: e.on }">
                <line class="edge" :x1="e.a[0]" :y1="e.a[1]" :x2="e.b[0]" :y2="e.b[1]" />
                <line class="fill" :x1="e.a[0]" :y1="e.a[1]" :x2="e.b[0]" :y2="e.b[1]" />
              </g>
            </svg>
            <span v-for="(h, g) in { act: TOP, rew: BOT }" :key="g" :class="['d4-hub', { on: live(g) }]" :style="pct(h)" aria-hidden="true"></span>
            <span class="d4-core" :style="pct(CORE)" aria-hidden="true"><i></i></span>
            <button v-for="n in nodes" :key="n.id" type="button"
              :class="['d4-n', { on: pts[n.id], dim: locked(pts, n.id) }]" :style="pct(n.at)"
              :aria-label="`${n.label}，${pts[n.id] ?? 0}/${MAX} 點${locked(pts, n.id) ? `，需先在${byId[n.req].label}投點` : ''}。點擊加點，右鍵或 Delete 退點`"
              :aria-disabled="!canAdd(pts, n.id, budget)"
              @click="set(add(pts, n.id, budget))" @contextmenu.prevent="set(remove(pts, n.id))" @keydown.delete.prevent="set(remove(pts, n.id))"
              @mouseenter="tip = n" @mouseleave="tip = null" @focus="tip = n" @blur="tip = null">
              <img :src="`/img/warplans/${n.icon}.webp`" alt="" width="40" height="40">
              <span v-if="pts[n.id]" class="lv">{{ pts[n.id] }}/{{ MAX }}</span>
            </button>
            <div v-if="tip" :class="['d4-tip', tip.at[1] > H / 2 ? 'up' : 'down']" :style="tipStyle(tip)" aria-hidden="true">
              <img :src="`/img/warplans/${tip.icon}.webp`" alt="" width="40" height="40">
              <h4>{{ tip.label }}</h4>
              <p v-if="locked(pts, tip.id)" class="d4-lock">需先在「{{ byId[tip.req].label }}」投 1 點</p>
              <p>{{ tipText(tip)[0] }}<b v-if="tipText(tip)[1]">{{ tipText(tip)[1] }}</b>{{ tipText(tip)[1] ? "。" : "" }}</p>
              <p class="d4-tip-foot">{{ pts[tip.id] ? `已投 ${pts[tip.id]}/${MAX}・退點花費：1 智慧印記` : `0/${MAX}・點擊加點` }}</p>
            </div>
          </div>
          <p class="d4-foot">推進征戰計畫活動以獲得此樹的點數</p>
          </template>

          <template v-else>
            <div class="d4-tree d4-graph" :style="{ aspectRatio: `${cur.size[0]} / ${cur.size[1]}` }">
              <svg :viewBox="`0 0 ${cur.size[0]} ${cur.size[1]}`" aria-hidden="true">
                <g v-for="e in cur.edges" :key="e.join()" :class="{ on: edgeOn(cur, e) }">
                  <line class="edge" :x1="gat(cur, e[0])[0]" :y1="gat(cur, e[0])[1]" :x2="gat(cur, e[1])[0]" :y2="gat(cur, e[1])[1]" />
                  <line class="fill" :x1="gat(cur, e[0])[0]" :y1="gat(cur, e[0])[1]" :x2="gat(cur, e[1])[0]" :y2="gat(cur, e[1])[1]" />
                </g>
              </svg>
              <span class="d4-root" :style="gpos(cur, cur.rootAt)" aria-hidden="true"><img :src="`/img/warplans/tab${cur.tab}.webp`" alt=""></span>
              <button v-for="x in cur.nodes" :key="x.id" type="button"
                :class="['d4-n', { on: isOn(cur, x.id), dim: !isOn(cur, x.id) && !nodeCan(cur, x) }]" :style="gpos(cur, x.at)"
                :aria-label="`${x.label}：${x.desc}${x.max ? `，${boonPts[x.id] ?? 0}/${x.max} 級` : isOn(cur, x.id) ? '（已點）' : ''}`" :aria-pressed="isOn(cur, x.id)"
                @click="nodeAdd(cur, x)" @contextmenu.prevent="nodeRemove(cur, x)" @keydown.delete.prevent="nodeRemove(cur, x)"
                @mouseenter="gtip = x" @mouseleave="gtip = null" @focus="gtip = x" @blur="gtip = null">
                <img :src="nodeIcon(cur, x)" :style="hue(x)" alt="" width="40" height="40">
                <span v-if="x.max" class="lv">{{ boonPts[x.id] ?? 0 }}/{{ x.max }}</span>
              </button>
              <div v-if="gtip" :class="['d4-tip', gtip.at[1] > cur.size[1] / 2 ? 'up' : 'down']" :style="{ ...gpos(cur, gtip.at), '--tx': gtip.at[0] < cur.size[0] * .3 ? '-12%' : gtip.at[0] > cur.size[0] * .7 ? '-88%' : '-50%' }" aria-hidden="true">
                <img :src="nodeIcon(cur, gtip)" :style="hue(gtip)" alt="" width="40" height="40">
                <h4>{{ gtip.label }}</h4>
                <p>{{ gtip.desc }}</p>
                <p v-if="cur.kind !== 'boons' && !isOn(cur, gtip.id) && exclusiveWith(cur, sel[cur.id], gtip.id)" class="d4-lock">與已點節點互斥</p>
                <p class="d4-tip-foot">{{ cur.kind === 'boons'
                  ? `${boonPts[gtip.id] ?? 0}/${gtip.max} 級・點擊加點，右鍵退點${boonFull(boonPts, gtip) ? '・此路徑已點滿 4 個節點' : ''}`
                  : isOn(cur, gtip.id) ? "已點・再點一次取消" : can(cur, gtip.id) ? "點擊加點" : "需連到已點的節點" }}</p>
              </div>
            </div>
            <p class="d4-foot">{{ cur.kind === 'boons' ? "提升希望閃光聲望以獲得點數・重置每點 5,000,000 金幣" : "完成含此活動的征戰計畫以推進進度" }}</p>
          </template>
        </div>

        <aside v-if="tab === 1" class="d4-panel wp-order" aria-label="解鎖順序">
          <p class="d4-title">解鎖順序 <span>{{ used }}/{{ budget }}</span></p>
          <ol v-if="order.length">
            <li v-for="(id, i) in order" :key="id">
              <span class="idx">{{ i + 1 }}</span>
              <img :src="`/img/warplans/${byId[id].icon}.webp`" alt="" width="28" height="28">
              <span class="what">{{ pts[id] }}× {{ byId[id].label }}</span>
              <button type="button" class="mini" :aria-label="`${byId[id].label}減 1 點`" @click="set(remove(pts, id))">−</button>
              <button type="button" class="mini" :aria-label="`移除${byId[id].label}`" @click="set(clear(pts, id))">×</button>
            </li>
          </ol>
          <p v-else class="muted">還沒投點。點節點開始配點；右鍵、Delete 鍵或這裡的 − 退點。</p>
          <p v-if="over" class="over">目前階級只有 {{ budget }} 點，請退掉 {{ used - budget }} 點。</p>
          <p class="d4-title wp-fx-title">目前效果</p>
          <ul v-if="order.length" class="wp-fx">
            <li v-for="id in order" :key="id">{{ tipText(byId[id])[0] }}<b v-if="tipText(byId[id])[1]">{{ tipText(byId[id])[1] }}</b></li>
          </ul>
          <p v-else class="muted">投點後在這裡列出效果。</p>
        </aside>
        <aside v-else-if="cur.kind !== 'boons'" class="d4-panel wp-order" :aria-label="`${cur.label}已點節點`">
          <p class="d4-title">{{ cur.label }} <span>{{ treeUsed(cur) }}/{{ lv[cur.id] }}</span></p>
          <ol v-if="sel[cur.id].length">
            <li v-for="(id, i) in sel[cur.id]" :key="id">
              <span class="idx">{{ i + 1 }}</span>
              <img :src="nodeIcon(cur, treeNode(cur, id))" :style="hue(treeNode(cur, id))" alt="" width="28" height="28">
              <span class="what">{{ treeNode(cur, id).label }}</span>
              <button type="button" class="mini" :aria-label="`移除${treeNode(cur, id).label}`" @click="toggle(cur, id)">×</button>
            </li>
          </ol>
          <p v-else class="muted">還沒點任何節點。</p>
          <p v-if="lost(cur)" class="over">目前等級只有 {{ lv[cur.id] }} 點，請退掉 {{ treeUsed(cur) - lv[cur.id] }} 點。</p>
          <p v-if="sel[cur.id].length" class="muted">重置需 {{ sel[cur.id].length }} 個智慧印記（每點 1 個為推測）<button type="button" class="mini wide" @click="sel[cur.id] = []">清空</button></p>
          <p class="d4-title wp-fx-title">目前效果</p>
          <ul v-if="sel[cur.id].length" class="wp-fx">
            <li v-for="id in sel[cur.id]" :key="id"><b>{{ treeNode(cur, id).label }}</b>：{{ treeNode(cur, id).desc }}</li>
          </ul>
          <p v-else class="muted">投點後在這裡列出效果。</p>
        </aside>
        <aside v-else class="d4-panel wp-order" aria-label="泰瑞爾的恩澤已點節點">
          <p class="d4-title">泰瑞爾的恩澤 <span>{{ boonSpent(boonPts) }}/{{ boonBudget }}</span></p>
          <ol v-if="boonOrder.length">
            <li v-for="(id, i) in boonOrder" :key="id">
              <span class="idx">{{ i + 1 }}</span>
              <span class="what">{{ boonPts[id] }}× {{ boonById(id).label }}</span>
              <button type="button" class="mini" :aria-label="`移除${boonById(id).label}`" @click="boonPts = boonRemove(cur, boonPts, boonById(id), true)">×</button>
            </li>
          </ol>
          <p v-else class="muted">還沒點任何節點。</p>
          <p v-if="boonOrder.length" class="muted">重置需 {{ (boonSpent(boonPts) * 5).toLocaleString() }},000,000 金幣<button type="button" class="mini wide" @click="boonPts = {}">清空</button></p>
          <p class="d4-title wp-fx-title">目前效果</p>
          <ul v-if="boonOrder.length" class="wp-fx">
            <li v-for="id in boonOrder" :key="id"><b>{{ boonById(id).label }} {{ boonPts[id] }}/{{ boonById(id).max }}</b>：{{ boonById(id).desc }}</li>
          </ul>
          <p v-else class="muted">投點後在這裡列出效果。</p>
        </aside>
      </div>
    </section>

    <div class="prose section">
      <h2>規則說明</h2>
      <ul>
        <li>完成征戰計畫裡的<strong>活動</strong>累積階級（算活動數，不是算整個計畫）。升到第 1–10 階各需 {{ RANK_NEED.join("、") }} 個活動，共 49 個。</li>
        <li>第 1–9 階各給 1 點，第 10 階給 3 點，總共 12 點。</li>
        <li>每個節點最多 3 點，投 1／2／3 點讓該活動或獎勵出現機率 +200%／+400%／+600%，只提高機率，不保證出現。</li>
        <li>地獄浪潮至少 1 點解鎖「大型地獄浪潮」，惡夢地城至少 1 點解鎖「昇華地城」；解鎖用的點不算在進階選項裡。</li>
        <li>戰術只決定「出現什麼」，活動內部的變化（例如多加首領遭遇）由同一視窗的「活動樹」負責。</li>
        <li>重置用智慧印記，每退 1 點花 1 個，最多存 20 個；難度越高，交付征戰計畫拿到越多。可以只退一部分。</li>
      </ul>
      <p class="muted">剛開始把點投在你清得最快的活動（多數人是地獄浪潮）；清得慢就先降難度。「打造材料」範例用地獄浪潮＋惡夢地城，換成你常跑的兩個活動即可。</p>
      <p class="muted">模擬器樣式與節點圖示參照暴雪娛樂《暗黑破壞神 IV》官方遊戲介面（取自暴雪官方新聞的遊戲截圖），版權屬暴雪娛樂所有。</p>
      <p class="muted">活動樹：巢穴首領的版面與連線照官方截圖還原；其他活動樹官方未公開連線圖，節點與效果整理自<a href="https://news.blizzard.com/zh-tw/article/24316980/iv" target="_blank" rel="noopener">暴雪 3.3.0 更新說明</a>、<a href="https://d4guides.gg/en/database/war-plans" target="_blank" rel="noopener">d4guides</a> 與 <a href="https://www.purediablo.com/d4/war-plans" target="_blank" rel="noopener">PureDiablo</a>，效果為摘要，英文名稱為尚無官方繁中譯名的節點。泰瑞爾的恩澤規則依<a href="https://news.blizzard.com/zh-tw/article/24316979/" target="_blank" rel="noopener">第 16 賽季介紹</a>。</p>
      <p class="muted">資料來源：暴雪官方<a href="https://news.blizzard.com/zh-tw/article/24316980/iv" target="_blank" rel="noopener">3.3.0 更新說明</a>與<a href="https://news.blizzard.com/zh-tw/article/24316979/" target="_blank" rel="noopener">第 16 賽季介紹</a>（名稱、每節點 3 點、機率、印記上限）；<a href="https://games.gg/diablo-iv/guides/diablo-iv-war-plans-tactics-guide-points-nodes-rewards/" target="_blank" rel="noopener">games.gg 攻略</a>（階級門檻、12 點、每點 1 印記、獎勵節點清單、推薦配點，官方未公布，僅供參考）。</p>
    </div>
  </main>
</template>
