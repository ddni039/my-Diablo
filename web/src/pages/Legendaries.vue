<script setup>
import { ref, computed } from "vue";
import { norm, matches } from "../search.js";
import { slots, slotLabel, classes, classTag } from "../labels.js";
import data from "../../../data/legendaries.json";

const cls = ref("");
const slot = ref("");
const q = ref("");

// 選某職業時也列出含該職業的多職業威能
const tag = it => classTag(it.classes);
const matchClass = it => !cls.value || (cls.value === "generic" ? !it.classes.length : it.classes.includes(cls.value));

// 關鍵字同時比對中英文名稱與效果，不分大小寫
const results = computed(() => {
  const k = norm(q.value);
  return data.items.filter(it =>
    matchClass(it) &&
    (!slot.value || it.slots.includes(slot.value)) &&
    matches(k, it.name, it.name_en, it.description)
  );
});
</script>

<template>
  <main>
    <h1>傳奇威能</h1>
    <p class="muted">{{ data.season }} 傳奇威能，可依職業、裝備部位篩選或輸入關鍵字搜尋。</p>
    <p v-if="data.sample" class="notice">目前是範例資料，等遊戲資料抽取完成後會換成完整內容。</p>
    <p v-else class="notice">目前為英文原文，官方繁中譯名整理中。數值為威能等級 1 到最高等級的範圍，[x] 表示乘法加成，# 表示依角色屬性計算。</p>

    <div class="filters">
      <input v-model="q" type="search" placeholder="搜尋，例如：Bleeding" aria-label="搜尋傳奇威能">

      <p class="filter-label">職業</p>
      <div class="chips" role="group" aria-label="依職業篩選">
        <button v-for="c in classes" :key="c.id" type="button" class="chip" :aria-pressed="cls === c.id" @click="cls = c.id">{{ c.label }}</button>
      </div>
      <p class="filter-label">部位</p>
      <div class="chips" role="group" aria-label="依裝備部位篩選">
        <button v-for="s in slots" :key="s.id" type="button" class="chip" :aria-pressed="slot === s.id" @click="slot = s.id">{{ s.label }}</button>
      </div>
    </div>

    <p class="muted count" aria-live="polite">共 {{ results.length }} 筆</p>
    <div class="grid">
      <article v-for="it in results" :key="it.id" class="card r-legendary">
        <span class="tag">{{ tag(it) }}</span>
        <h3>{{ it.name }}</h3>
        <p v-if="it.name_en && it.name_en !== it.name" class="en">{{ it.name_en }}</p>
        <p>{{ it.description }}</p>
        <p class="slots">部位：{{ it.slots.map(s => slotLabel[s]).join("、") }}</p>
      </article>
    </div>
    <p v-if="!results.length" class="muted">找不到符合的威能，換個關鍵字、職業或部位試試。</p>
    <p v-if="data.source" class="muted source">資料來源：{{ data.source }}</p>
  </main>
</template>
