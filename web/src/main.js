import { createApp, nextTick } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import App from "./App.vue";
import Home from "./pages/Home.vue";
import "./style.css";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", component: Home, meta: { title: "My-Diablo｜庇護之地資料站" } },
    { path: "/classes/:id", component: () => import("./pages/Class.vue"), meta: { title: "職業介紹｜My-Diablo" } },
    { path: "/uniques", component: () => import("./pages/Uniques.vue"), meta: { title: "暗金裝備｜My-Diablo" } },
    { path: "/legendaries", component: () => import("./pages/Legendaries.vue"), meta: { title: "傳奇威能｜My-Diablo" } },
    { path: "/affixes", component: () => import("./pages/Affixes.vue"), meta: { title: "赫拉迪姆詞綴｜My-Diablo" } },
    { path: "/war-plans", component: () => import("./pages/WarPlans.vue"), meta: { title: "征戰計畫戰術模擬器｜My-Diablo" } },
    { path: "/skill-tree", redirect: "/skill-tree/barbarian" },
    { path: "/skill-tree/:cls", component: () => import("./pages/SkillTree.vue"), meta: { title: "技能樹模擬器｜My-Diablo" } },
    { path: "/bosses", component: () => import("./pages/Bosses.vue"), meta: { title: "Boss 掉落｜My-Diablo" } },
    { path: "/guestbook", component: () => import("./pages/Guestbook.vue"), meta: { title: "留言板｜My-Diablo" } },
    { path: "/about", component: () => import("./pages/About.vue"), meta: { title: "關於本站｜My-Diablo" } },
    { path: "/:path(.*)*", component: () => import("./pages/NotFound.vue"), meta: { title: "找不到頁面｜My-Diablo" } }
  ],
  // 同一頁只改 query（例如技能樹每次加點都寫回 ?b=）不捲動，換頁才回頁首
  scrollBehavior: (to, from) => (to.hash ? { el: to.hash, behavior: "smooth" } : to.path === from.path ? false : { top: 0 })
});
// 部署新版後舊分頁的 chunk 檔名已不存在；整頁重載抓新版，同一路徑只重載一次避免無限迴圈
router.onError((err, to) => {
  const isChunkError = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(err?.message || "");
  if (!isChunkError) {
    console.error(err);
    return;
  }
  const key = `chunk-reload:${to.fullPath}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    // 儲存被禁用（無痕等）時無法防重複重載，接受這個風險，仍重載一次
  }
  location.assign(to.fullPath);
});
router.afterEach((to, from) => {
  document.title = to.meta.title;
  // 換頁後把焦點移到主要內容，螢幕閱讀器才知道換頁了；第一次載入不動
  if (from.matched.length) nextTick(() => document.getElementById("main")?.focus({ preventScroll: true }));
  try { sessionStorage.removeItem(`chunk-reload:${to.fullPath}`); } catch {}
});

createApp(App).use(router).mount("#app");
