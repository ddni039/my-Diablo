<script setup>
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();
// 記錄哪些網址被打錯
if (window.gtag) { gtag("event", "page_not_found", { page_path: route.path }); }
const goBack = () => (history.length > 1 ? router.back() : router.push("/"));
</script>

<template>
  <main class="not-found">
    <p class="code">404</p>
    <h1>這個頁面不存在</h1>
    <p class="muted">可能是網址打錯了，或這個頁面已經搬走。</p>
    <span class="path">{{ route.path }}</span>
    <div class="actions">
      <RouterLink class="btn" to="/">回到首頁</RouterLink>
      <button class="ghost" @click="goBack">回上一頁</button>
    </div>
  </main>
</template>

<style scoped>
.not-found { max-width: 480px; text-align: center; padding-top: 80px; }
.code { font-family: "Cinzel", serif; font-size: clamp(72px, 18vw, 128px); line-height: 1; margin: 0; color: var(--blood); }
h1 { font-size: 24px; margin: 8px 0 12px; }
.path { display: inline-block; margin: 0 0 28px; padding: 4px 10px; background: var(--card); border: 1px solid var(--border); font-family: ui-monospace, Menlo, monospace; font-size: 14px; color: var(--muted); overflow-wrap: anywhere; }
.actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
.btn { display: inline-flex; align-items: center; min-height: 44px; padding: 10px 28px; color: var(--fg); background: var(--blood); border: 1px solid var(--gold); text-decoration: none; font-weight: 600; }
.btn:hover { background: var(--blood-hi); color: var(--fg); }
.ghost { background: transparent; border-color: var(--border-gold); }
.ghost:hover { background: var(--card-hi); box-shadow: none; }
</style>
