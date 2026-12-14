<script setup>
import { ref, computed } from "vue";
import { norm, matches } from "../search.js";
import data from "../../../data/bosses.json";
import uniques from "../../../data/uniques.json";

const tiers = [
  { id: "", label: "全部" },
  { id: "initiate", label: "初階巢穴" },
  { id: "greater", label: "高階巢穴" },
  { id: "superior", label: "頂級巢穴" },
  { id: "event", label: "活動 Boss" },
  { id: "council", label: "魔王議會" }
];
const tierLabel = Object.fromEntries(tiers.map(t => [t.id, t.label]));
const slotLabel = { weapon: "武器", offhand: "副手", helm: "頭盔", chest: "胸甲", gloves: "手套", pants: "褲子", boots: "鞋子", amulet: "項鍊", ring: "戒指" };
const item = Object.fromEntries(uniques.items.map(it => [it.name, it]));

const tier = ref("");
const q = ref("");
const k = computed(() => norm(q.value));

// 關鍵字比對 Boss 名稱或掉落物名稱：搜裝備名 = 查「哪個 Boss 掉」
const results = computed(() => data.bosses.filter(b =>
  (!tier.value || b.tier === tier.value) &&
  matches(k.value, b.name, ...b.drops)
));
const hit = n => k.value && norm(n).includes(k.value);
const host = url => new URL(url).hostname.replace(/^www\./, "");
</script>

<template>
  <main>
    <h1>Boss 掉落</h1>
    <p class="muted">{{ data.season }} 各 Boss 的地點、召喚／開寶箱所需道具與專屬暗金掉落。搜尋裝備名稱可查出由哪個 Boss 掉落。</p>
    <p class="notice">掉落表在遊戲伺服器上，不在遊戲檔案裡，本頁整理自攻略網站（{{ data.updated }} 查詢），並以遊戲資料核對裝備與鑰匙名稱。標示「來源不一致」的欄位請以遊戲內為準。</p>

    <div class="filters">
      <input v-model="q" type="search" placeholder="搜尋 Boss 或裝備，例如：Harlequin Crest" aria-label="搜尋 Boss 或掉落物">

      <p class="filter-label">類型</p>
      <div class="chips" role="group" aria-label="依 Boss 類型篩選">
        <button v-for="t in tiers" :key="t.id" type="button" class="chip" :aria-pressed="tier === t.id" @click="tier = t.id">{{ t.label }}</button>
      </div>
    </div>

    <p class="muted count" aria-live="polite">共 {{ results.length }} 個 Boss</p>
    <div class="boss-list">
      <article v-for="b in results" :key="b.id" class="card boss">
        <span class="tag">{{ tierLabel[b.tier] }}</span>
        <h3>{{ b.name }}</h3>
        <dl>
          <dt>地點</dt>
          <dd>
            <span v-if="b.locations.length > 1" class="warn">來源不一致：</span>
            <span v-for="l in b.locations" :key="l" class="loc">{{ l }}</span>
          </dd>
          <dt>所需道具</dt>
          <dd>{{ b.key }}</dd>
        </dl>
        <p v-if="b.note" class="desc">{{ b.note }}</p>
        <ul v-if="b.drops.length" class="drops">
          <li v-for="n in b.drops" :key="n" :class="{ hit: hit(n) }">
            <RouterLink :to="{ path: '/uniques', query: { q: n } }">{{ n }}</RouterLink>
            <span class="muted">{{ slotLabel[item[n]?.slot] }}</span>
          </li>
        </ul>
        <p class="slots">來源：<template v-for="(s, i) in b.sources" :key="s"><span v-if="i">、</span><a :href="s" target="_blank" rel="noopener">{{ host(s) }}</a></template></p>
      </article>
    </div>
    <p v-if="!results.length" class="muted">找不到符合的 Boss 或裝備。也可能是所有 Boss 共用的掉落，見下方。</p>

    <section class="shared">
      <h2>所有巢穴 Boss 共用掉落</h2>
      <p class="muted">以下裝備可以從任何巢穴 Boss 掉落。</p>
      <div class="card r-mythic">
        <h3>神話（{{ data.shared.mythic.length }}）</h3>
        <ul class="drops">
          <li v-for="n in data.shared.mythic" :key="n" :class="{ hit: hit(n) }"><RouterLink :to="{ path: '/uniques', query: { q: n } }">{{ n }}</RouterLink> <span class="muted">{{ slotLabel[item[n]?.slot] }}</span></li>
        </ul>
      </div>
      <div class="card r-unique">
        <h3>暗金（{{ data.shared.unique.length }}）</h3>
        <ul class="drops">
          <li v-for="n in data.shared.unique" :key="n" :class="{ hit: hit(n) }"><RouterLink :to="{ path: '/uniques', query: { q: n } }">{{ n }}</RouterLink> <span class="muted">{{ slotLabel[item[n]?.slot] }}</span></li>
        </ul>
      </div>
    </section>
    <p class="muted source">資料來源：{{ data.source }}</p>
  </main>
</template>

<style scoped>
.boss-list { display: grid; gap: 16px; }
.boss dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0 0 10px; font-size: 15px; }
.boss dt { color: var(--muted); }
.boss dd { margin: 0; }
.loc { display: block; }
.warn { color: var(--blood-text); font-size: 13px; }
.drops { list-style: none; padding: 0; margin: 8px 0 0; columns: 3 220px; column-gap: 24px; font-size: 14px; }
.drops li { break-inside: avoid; padding: 2px 0; }
.drops li.hit a { color: var(--gold-hi); font-weight: 600; }
.drops .muted { font-size: 13px; margin-left: 4px; }
.shared { margin-top: 32px; display: grid; gap: 16px; }
.shared h2 { margin: 0; }
</style>
