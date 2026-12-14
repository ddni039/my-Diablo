<script setup>
import { ref, computed } from "vue";
import { norm, matches } from "../search.js";
import data from "../../../data/affixes.json";

// 遊戲資料的赫拉迪姆方塊分類標籤：HoradricCube_CoreStat_SkillRank / _Utility_Mobility / _Legendary_Utility_Mobility
const categories = [
  { id: "", label: "全部" },
  { id: "core", label: "主屬性・技能等級" },
  { id: "utility", label: "功能・機動" },
  { id: "legendary", label: "傳奇威能" }
];
const categoryLabel = Object.fromEntries(categories.map(c => [c.id, c.label]));
const classLabel = {
  barbarian: "野蠻人", druid: "德魯伊", necromancer: "死靈法師", rogue: "盜賊",
  sorcerer: "魔法師", spiritborn: "靈巫", paladin: "聖騎士", warlock: "術士"
};
const slots = [
  { id: "", label: "全部" },
  { id: "weapon", label: "武器" },
  { id: "offhand", label: "副手" },
  { id: "helm", label: "頭盔" },
  { id: "chest", label: "胸甲" },
  { id: "gloves", label: "手套" },
  { id: "pants", label: "褲子" },
  { id: "boots", label: "鞋子" },
  { id: "amulet", label: "項鍊" },
  { id: "ring", label: "戒指" }
];
const slotLabel = Object.fromEntries(slots.map(s => [s.id, s.label]));

const category = ref("");
const slot = ref("");
const q = ref("");

const tag = it => categoryLabel[it.category] + "・" + (it.classes.length ? it.classes.map(c => classLabel[c]).join("、") : "通用");

// 關鍵字同時比對名稱與說明，不分大小寫
const base = computed(() => {
  const k = norm(q.value);
  return data.items.filter(it =>
    (!category.value || it.category === category.value) &&
    matches(k, it.name, it.description)
  );
});
const results = computed(() => base.value.filter(it => !slot.value || it.slots.includes(slot.value)));
// 各部位在目前分類＋關鍵字下的筆數；0 筆的按鈕停用（例：功能・機動類威能不能裝武器、戒指）
const slotCount = computed(() => Object.fromEntries(slots.map(s => [s.id, s.id ? base.value.filter(it => it.slots.includes(s.id)).length : base.value.length])));
</script>

<template>
  <main>
    <h1>赫拉迪姆詞綴</h1>
    <p class="muted">{{ data.season }} 遊戲檔案中帶有赫拉迪姆方塊分類的裝備詞綴，可依分類、裝備部位篩選或輸入關鍵字搜尋。</p>
    <p class="notice">目前為英文原文，官方繁中譯名整理中。<strong>數值以先祖裝備（物品強度 800）的一般詞綴計算</strong>，巨型詞綴與較低物品強度的數值不同；依角色屬性計算的數值仍以 # 表示。分類名稱依遊戲資料標籤翻譯；已排除未啟用的詞綴，這是依資料欄位推論。</p>

    <div class="filters">
      <input v-model="q" type="search" placeholder="搜尋，例如：Teleport" aria-label="搜尋詞綴">

      <p class="filter-label">分類</p>
      <div class="chips" role="group" aria-label="依分類篩選">
        <button v-for="c in categories" :key="c.id" type="button" class="chip" :aria-pressed="category === c.id" @click="category = c.id">{{ c.label }}</button>
      </div>
      <p class="filter-label">部位</p>
      <div class="chips" role="group" aria-label="依裝備部位篩選">
        <button v-for="s in slots" :key="s.id" type="button" class="chip" :aria-pressed="slot === s.id" :disabled="!slotCount[s.id] && slot !== s.id" @click="slot = s.id">{{ s.label }} ({{ slotCount[s.id] }})</button>
      </div>
    </div>

    <p class="muted count" aria-live="polite">共 {{ results.length }} 筆</p>
    <div class="grid">
      <article v-for="it in results" :key="it.id" :class="['card', it.category === 'legendary' && 'r-legendary']">
        <span class="tag">{{ tag(it) }}</span>
        <h3>{{ it.name }}</h3>
        <p v-if="it.description !== it.name" class="desc">{{ it.description }}</p>
        <p class="slots">部位：{{ it.slots.map(s => slotLabel[s]).join("、") }}</p>
      </article>
    </div>
    <p v-if="!results.length" class="muted">找不到符合的詞綴，換個關鍵字、分類或部位試試。</p>
    <p v-if="data.source" class="muted source">資料來源：{{ data.source }}</p>
  </main>
</template>
