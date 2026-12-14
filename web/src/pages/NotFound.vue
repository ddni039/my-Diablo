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
.not-found { max-width: 520px; margin-inline: auto; text-align: center; padding-top: 72px; position: relative; isolation: isolate; overflow-x: clip; }
/* 404：燒紅的鑄字，背後一團餘燼光（數字是大字，對比門檻 3:1） */
.not-found::before { content: ""; position: absolute; inset: 0 -20% auto; height: 300px; z-index: -1; pointer-events: none;
  background: radial-gradient(45% 50% at 50% 45%, color-mix(in srgb, var(--blood-hi) 22%, transparent), transparent 70%); }
.code { width: fit-content; margin: 0 auto; font-family: var(--font-title); font-weight: 700; font-size: clamp(80px, 20vw, 144px); line-height: 1; letter-spacing: .06em;
  background: linear-gradient(180deg, var(--ember), var(--blood-text) 50%, var(--blood-hi)); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 3px 2px rgb(0 0 0 / .9)) drop-shadow(0 0 24px color-mix(in srgb, var(--blood-hi) 55%, transparent)); }
h1 { font-size: 26px; margin: 12px auto; }
.path { display: inline-block; margin: 0 0 32px; padding: 6px 12px; background: var(--well); box-shadow: var(--sunken); border-radius: 2px; font-family: ui-monospace, Menlo, monospace; font-size: 14px; color: var(--muted); overflow-wrap: anywhere; }
.actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
</style>
