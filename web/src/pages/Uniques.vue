<script setup>
import { ref, computed, watch } from "vue";
import { norm, matches } from "../search.js";
import { slots, slotLabel, classes, classLabel, classTag } from "../labels.js";
import { useRoute } from "vue-router";
import data from "../../../data/uniques.json";

const rarities = [
  { id: "", label: "全部" },
  { id: "unique", label: "暗金" },
  { id: "mythic", label: "神話" }
];

const route = useRoute();
const rarity = ref("");
const first = v => [v].flat()[0] ?? "";  // 重複參數是陣列，取第一個值
const cls = ref("");
const slot = ref("");
const q = ref("");
// 首頁職業卡 /uniques?cls=barbarian、Boss 掉落頁 /uniques?q=裝備名；同頁換網址（側欄搜尋、上下頁）也要同步
watch(() => route.query, ({ cls: c, q: s }) => {
  cls.value = Object.hasOwn(classLabel, first(c)) ? first(c) : "";
  q.value = first(s);
}, { immediate: true });

const tag = it => (it.rarity === "mythic" ? "神話・" : "") + classTag(it.classes);
const matchClass = it => !cls.value || (cls.value === "generic" ? !it.classes.length : it.classes.includes(cls.value));

// 關鍵字同時比對中英文名稱與效果，不分大小寫
const results = computed(() => {
  const k = norm(q.value);
  return data.items.filter(it =>
    matchClass(it) &&
    (!rarity.value || it.rarity === rarity.value) &&
    (!slot.value || it.slot === slot.value) &&
    matches(k, it.name, it.name_en, it.description)
  );
});
</script>

<template>
  <main>
    <h1>暗金裝備</h1>
    <p class="muted">{{ data.season }} 遊戲檔案中的暗金與神話裝備特殊效果，可依稀有度、職業、部位篩選或輸入關鍵字搜尋。</p>
    <p class="notice">目前為英文原文，官方繁中譯名整理中。數值為掉落時的隨機範圍，[x] 表示乘法加成，# 表示依角色屬性計算。已排除 S12 季節限定與未啟用的舊裝備；遊戲資料沒有官方的「本季可取得」標記，這是依資料欄位推論。</p>

    <div class="filters">
      <input v-model="q" type="search" placeholder="搜尋，例如：Grandfather" aria-label="搜尋暗金裝備">

      <p class="filter-label">稀有度</p>
      <div class="chips" role="group" aria-label="依稀有度篩選">
        <button v-for="r in rarities" :key="r.id" type="button" class="chip" :aria-pressed="rarity === r.id" @click="rarity = r.id">{{ r.label }}</button>
      </div>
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
      <article v-for="it in results" :key="it.id" :class="['card', `r-${it.rarity}`]">
        <span class="tag">{{ tag(it) }}</span>
        <img v-if="it.icon" :src="it.icon" alt="" class="icon" loading="lazy" width="64" height="64">
        <h3>{{ it.name }}</h3>
        <p v-if="it.name_en && it.name_en !== it.name" class="en">{{ it.name_en }}</p>
        <p class="desc">{{ it.description }}</p>
        <p class="slots">部位：{{ slotLabel[it.slot] }}</p>
      </article>
    </div>
    <p v-if="!results.length" class="muted">找不到符合的裝備，換個關鍵字或篩選條件試試。</p>
    <p v-if="data.source" class="muted source">資料來源：{{ data.source }}</p>
  </main>
</template>
