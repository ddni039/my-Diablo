<script setup>
import { ref, computed } from "vue";
import { norm, matches } from "../search.js";

// 裝備搜尋：第一次輸入才載入暗金資料，不必每頁先下載
const q = ref("");
const uniques = ref(null);
const loadUniques = async () => { uniques.value ??= (await import("../../../data/uniques.json")).default.items; };
const rarityLabel = { unique: "暗金", mythic: "神話" };
const slotLabel = { weapon: "武器", offhand: "副手", helm: "頭盔", chest: "胸甲", gloves: "手套", pants: "褲子", boots: "鞋子", amulet: "項鍊", ring: "戒指" };
const hits = computed(() => {
  const k = norm(q.value);
  if (!k || !uniques.value) return [];
  return uniques.value.filter(it => matches(k, it.name, it.name_en, it.description));
});
const examples = ["Grandfather", "Harlequin Crest", "Bleeding"];
const tryExample = async e => { await loadUniques(); q.value = e; };
</script>

<template>
  <aside class="side" aria-label="裝備搜尋">
    <section id="search" class="section">
      <h2>裝備搜尋</h2>
      <label for="side-q">搜尋暗金與神話裝備</label>
      <input id="side-q" v-model="q" type="search" placeholder="例如：Grandfather" autocomplete="off" @focus="loadUniques" @input="loadUniques">
      <div v-if="!q.trim()" class="examples">
        <span class="muted">試試看：</span>
        <button v-for="e in examples" :key="e" type="button" class="chip" @click="tryExample(e)">{{ e }}</button>
      </div>
      <template v-else-if="uniques">
        <p class="muted count" aria-live="polite">找到 {{ hits.length }} 件</p>
        <ul class="hit-list">
          <li v-for="it in hits.slice(0, 8)" :key="it.id">
            <RouterLink :to="{ path: '/uniques', query: { q: it.name } }" :class="['hit', `r-${it.rarity}`]">
              <img v-if="it.icon" :src="it.icon" alt="" width="40" height="40" loading="lazy">
              <span class="hit-name">{{ it.name }}</span>
              <span class="hit-meta">{{ rarityLabel[it.rarity] }}・{{ slotLabel[it.slot] }}</span>
            </RouterLink>
          </li>
        </ul>
        <p v-if="!hits.length" class="muted">找不到「{{ q }}」，試試英文名稱的一部分，例如 Crest、Ring。</p>
        <RouterLink v-else :to="{ path: '/uniques', query: { q } }" class="more">在暗金裝備頁查看全部 {{ hits.length }} 件 →</RouterLink>
      </template>
      <p v-else class="muted" aria-busy="true">載入裝備資料中…</p>
    </section>
    <nav class="section side-links" aria-label="工具">
      <h2>工具</h2>
      <RouterLink to="/war-plans">征戰計畫戰術模擬器 →</RouterLink>
    </nav>
  </aside>
</template>
