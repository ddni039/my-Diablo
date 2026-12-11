<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import { nextWorldBoss, nextLegion, helltide, formatCountdown } from "../timers.js";

const now = ref(Date.now());
let timer;

const clock = t => new Date(t).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });

// 名稱・倒數・時間，固定在網站最上方
const timers = computed(() => {
  const boss = nextWorldBoss(now.value), legion = nextLegion(now.value), tide = helltide(now.value);
  return [
    { label: `世界 Boss・${boss.name}`, at: boss.at, when: `${clock(boss.at)} 出現` },
    { label: "軍團事件", at: legion, when: `${clock(legion)} 開始` },
    { label: tide.active ? "地獄浪潮・進行中" : "地獄浪潮", at: tide.at, when: `${clock(tide.at)} ${tide.active ? "結束" : "開始"}` }
  ].map(t => {
    const left = t.at - now.value;
    return { ...t, count: formatCountdown(left), soon: left < 5 * 60 * 1000, late: left < 30 * 60 * 1000 };  // 最後 30 分鐘亮黃、最後 5 分鐘變紅
  });
});

onMounted(() => { timer = setInterval(() => { now.value = Date.now(); }, 1000); });
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <section class="live-bar" aria-label="即時資訊">
    <span v-for="i in 8" :key="i" class="meteor" :style="{ '--i': i }" aria-hidden="true"></span>
    <ul class="live-inner">
      <li v-for="t in timers" :key="t.label.slice(0, 4)">
        <span class="live-name">{{ t.label }}</span>
        <span :class="['live-count', { late: t.late, soon: t.soon }]">{{ t.count }}</span>
        <span class="muted">{{ t.when }}</span>
      </li>
    </ul>
  </section>
</template>
