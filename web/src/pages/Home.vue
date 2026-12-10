<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import { nextWorldBoss, nextLegion, helltide, formatCountdown } from "../timers.js";

const now = ref(Date.now());
let timer;
const visitors = ref("…");

const clock = t => new Date(t).toLocaleString("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

const timers = computed(() => {
  const boss = nextWorldBoss(now.value), legion = nextLegion(now.value), tide = helltide(now.value);
  return [
    { label: "世界 Boss", count: formatCountdown(boss.at - now.value), when: `${boss.name}・${clock(boss.at)} 出現` },
    { label: "軍團事件", count: formatCountdown(legion - now.value), when: `${clock(legion)} 開始` },
    { label: tide.active ? "地獄浪潮・進行中" : "地獄浪潮・下一場", count: formatCountdown(tide.at - now.value), when: `${clock(tide.at)} ${tide.active ? "結束" : "開始"}` }
  ];
});

// 職業卡：點擊進暗金裝備頁並預選該職業；徽記為原創線條圖示（public/img/classes.svg）
const classes = [
  { id: "barbarian", label: "野蠻人", en: "Barbarian" },
  { id: "druid", label: "德魯伊", en: "Druid" },
  { id: "necromancer", label: "死靈法師", en: "Necromancer" },
  { id: "rogue", label: "盜賊", en: "Rogue" },
  { id: "sorcerer", label: "魔法師", en: "Sorcerer" },
  { id: "spiritborn", label: "靈巫", en: "Spiritborn" },
  { id: "paladin", label: "聖騎士", en: "Paladin" },
  { id: "warlock", label: "術士", en: "Warlock" }
];

const databases = [
  { title: "暗金裝備", desc: "依職業、部位篩選，看完整特殊效果", to: "/uniques" },
  { title: "威能", desc: "傳奇威能效果與取得方式", to: "/legendaries" },
  { title: "赫拉迪姆詞綴", desc: "依赫拉迪姆方塊分類、部位查詢裝備詞綴", to: "/affixes" },
  { title: "Boss 掉落", desc: "各 Boss 的地點、所需道具與專屬掉落", to: "/bosses" }
];

onMounted(async () => {
  timer = setInterval(() => { now.value = Date.now(); }, 1000);
  // 第一次來的瀏覽器才加一，重新整理不重複算
  const isNew = !localStorage.getItem("visited");
  const d = await (await fetch("/api/visitors", { method: isNew ? "POST" : "GET" })).json();
  visitors.value = d.visitors.toLocaleString();
  if (isNew) { localStorage.setItem("visited", "1"); }
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <main>
    <section class="hero">
      <h1 class="ornament">庇護之地資料站</h1>
      <p class="tagline">暗黑破壞神 4 繁體中文資料與工具</p>
      <span class="season">S16 泰瑞爾之謀</span>
    </section>

    <section id="live" class="section">
      <h2>即時資訊</h2>
      <div class="grid">
        <div v-for="t in timers" :key="t.label.slice(0, 4)" class="card timer">
          <div class="label">{{ t.label }}</div>
          <div class="count">{{ t.count }}</div>
          <div class="when muted">{{ t.when }}</div>
        </div>
      </div>
    </section>

    <section id="data" class="section">
      <h2>資料庫</h2>
      <div class="grid">
        <template v-for="d in databases" :key="d.title">
          <RouterLink v-if="d.to" :to="d.to" class="card"><h3>{{ d.title }}</h3><p>{{ d.desc }}</p></RouterLink>
          <div v-else class="card"><span class="tag">籌備中</span><h3>{{ d.title }}</h3><p>{{ d.desc }}</p></div>
        </template>
      </div>
    </section>

    <section id="classes" class="section">
      <h2>職業</h2>
      <div class="grid classes">
        <RouterLink v-for="c in classes" :key="c.id" :to="{ path: '/uniques', query: { cls: c.id } }" class="card class-card">
          <svg class="emblem" aria-hidden="true"><use :href="`/img/classes.svg#${c.id}`" /></svg>
          <h3>{{ c.label }}</h3>
          <p class="en">{{ c.en }}</p>
        </RouterLink>
      </div>
    </section>

    <section id="tools" class="section">
      <h2>工具</h2>
      <div class="grid">
        <div class="card"><span class="tag">籌備中</span><h3>配裝清單</h3><p>選職業、各部位裝備與威能，產生分享連結</p></div>
      </div>
    </section>

    <footer class="site-footer">
      <span>非官方粉絲網站，與暴雪娛樂無關。</span>
      <span class="visitors">累計訪客 <strong>{{ visitors }}</strong> 人</span>
    </footer>
  </main>
</template>
