<script setup>
import { ref, onMounted } from "vue";

const visitors = ref("…");
const news = ref([]);

onMounted(async () => {
  fetch("/api/news").then((r) => r.json()).then((d) => (news.value = d)).catch(() => {});
  // 第一次來的瀏覽器才加一，重新整理不重複算
  const isNew = !localStorage.getItem("visited");
  const d = await (await fetch("/api/visitors", { method: isNew ? "POST" : "GET" })).json();
  visitors.value = d.visitors.toLocaleString();
  if (isNew) { localStorage.setItem("visited", "1"); }
});
</script>

<template>
  <main>
    <section class="hero">
      <h1 class="ornament">庇護之地資料站</h1>
      <p class="tagline">暗黑破壞神 4 繁體中文資料與工具</p>
      <span class="season">S16 泰瑞爾之謀</span>
    </section>

    <section v-if="news.length" class="section">
      <h2>最新消息</h2>
      <div class="grid">
        <a v-for="n in news" :key="n.url" class="card news" :href="n.url" target="_blank" rel="noopener">
          <img :src="n.img" :alt="n.title" loading="lazy" />
          <h3>{{ n.title }}</h3>
        </a>
      </div>
    </section>

    <footer class="site-footer">
      <span>非官方粉絲網站，與暴雪娛樂無關。</span>
      <span class="visitors">累計訪客 <strong>{{ visitors }}</strong> 人</span>
    </footer>
  </main>
</template>
