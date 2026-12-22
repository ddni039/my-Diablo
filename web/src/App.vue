<script setup>
import { ref, watch, onMounted, onUnmounted } from "vue";
import { useRoute } from "vue-router";
import classData from "../../data/classes.json";
import Sidebar from "./components/Sidebar.vue";
import LiveBar from "./components/LiveBar.vue";
import BackToTop from "./components/BackToTop.vue";

// 即時資訊固定在最上方、裝備搜尋在左側欄，其餘功能都收在這個選單
const groups = [
  { title: "資料庫", links: [
    { to: "/uniques", label: "暗金裝備" },
    { to: "/legendaries", label: "傳奇威能" },
    { to: "/affixes", label: "赫拉迪姆詞綴" },
    { to: "/bosses", label: "Boss 掉落" },
    { to: "/war-plans", label: "征戰計畫戰術" }
  ] },
  { title: "職業", links: Object.entries(classData.classes).map(([id, c]) => ({ to: `/classes/${id}`, label: c.label, emblem: `/img/classes/${id}.svg` })) },
  { title: "工具", links: [{ to: "/skill-tree", label: "技能樹模擬器" }, { label: "配裝清單", soon: true }] },
  { title: "網站", links: [
    { to: "/", label: "首頁" },
    { href: "https://news.blizzard.com/zh-tw/diablo4", label: "官方新聞" },
    { to: "/guestbook", label: "留言板" },
    { to: "/about", label: "關於" }
  ] }
];

const route = useRoute();
const open = ref(false);
const btn = ref(null);
const panel = ref(null);
watch(() => route.fullPath, () => { open.value = false; });  // 點選連結換頁後自動收起

const onKey = e => { if (e.key === "Escape" && open.value) { open.value = false; btn.value.focus(); } };
const onClick = e => { if (open.value && !panel.value?.contains(e.target) && !btn.value.contains(e.target)) open.value = false; };
onMounted(() => { document.addEventListener("keydown", onKey); document.addEventListener("click", onClick); });
onUnmounted(() => { document.removeEventListener("keydown", onKey); document.removeEventListener("click", onClick); });
</script>

<template>
  <a class="skip-link" href="#main">跳到主要內容</a>
  <header class="topbar">
    <div class="topbar-inner">
      <RouterLink class="brand" to="/">My-Diablo</RouterLink>
      <LiveBar />
      <button ref="btn" type="button" class="menu-btn" :aria-expanded="open" aria-controls="site-menu" @click="open = !open">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path v-if="open" d="M6 6l12 12M18 6L6 18" />
          <path v-else d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        選單
      </button>
    </div>
    <nav v-show="open" id="site-menu" ref="panel" class="menu-panel" aria-label="網站選單">
      <div class="menu-inner">
        <section v-for="g in groups" :key="g.title" class="menu-group">
          <h2>{{ g.title }}</h2>
          <ul :class="{ cols: g.links.length > 4 }">
            <li v-for="l in g.links" :key="l.label">
              <a v-if="l.href" :href="l.href" target="_blank" rel="noopener">{{ l.label }}<span class="sr-only">（另開新視窗）</span></a>
              <span v-else-if="l.soon" class="soon" aria-disabled="true">{{ l.label }}<small>籌備中</small></span>
              <RouterLink v-else :to="l.to" :aria-current="route.path === l.to ? 'page' : undefined">
                <img v-if="l.emblem" :src="l.emblem" alt="" width="24" height="24">{{ l.label }}
              </RouterLink>
            </li>
          </ul>
        </section>
      </div>
      <!-- 選單背景：首頁的廢墟剪影陷在風中的大火裡（純裝飾） -->
      <div class="menu-fire" aria-hidden="true">
        <span class="flames back" />
        <span class="smoke" />
        <span class="flames mid" />
        <span class="embers" />
      </div>
    </nav>
  </header>
  <!-- 內容在前、側欄在後：螢幕閱讀器先讀到頁面標題，手機版內容排在搜尋上面；桌機用 grid 把側欄放回左欄 -->
  <div class="layout">
    <RouterView v-slot="{ Component }">
      <component :is="Component" id="main" tabindex="-1" />
    </RouterView>
    <Sidebar />
  </div>
  <!-- 暴雪粉絲網站授權（非商業）要求全站附版權、商標聲明 -->
  <footer class="legal">《暗黑破壞神 IV》為 Blizzard Entertainment, Inc. 的商標，本站為非官方粉絲工具，與暴雪無關，亦未經其認可。</footer>
  <BackToTop />
</template>
