<script setup>
import { ref, onMounted, onUnmounted } from "vue";

const SITE_KEY = "0x4AAAAAAGluoumjaX6NS02p";
const messages = ref([]);
const name = ref("");
const body = ref("");
const status = ref("");
const sending = ref(false);
const widget = ref(null);
let widgetId;

async function load() {
  messages.value = await (await fetch("/api/messages")).json();
}

// Turnstile 人機驗證：換頁進來才載入、離開時移除
function loadTurnstile() {
  if (window.turnstile) { return Promise.resolve(); }
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

async function submit() {
  status.value = "送出中…";
  sending.value = true; // 避免連按重複送出
  try {
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.value, body: body.value, token: window.turnstile?.getResponse(widgetId) })
    });
    const data = await res.json();
    status.value = data.ok ? "已送出！" : data.error;
    if (data.ok) {
      name.value = "";
      body.value = "";
      load();
      if (window.gtag) { gtag("event", "guestbook_submit"); }
    }
  } catch {
    status.value = "送出失敗，請檢查網路後再試一次";
  } finally {
    sending.value = false;
    window.turnstile?.reset(widgetId);
  }
}

onMounted(async () => {
  load();
  await loadTurnstile();
  widgetId = window.turnstile.render(widget.value, { sitekey: SITE_KEY });
});
onUnmounted(() => { if (widgetId !== undefined) { window.turnstile?.remove(widgetId); } });
</script>

<template>
  <main class="prose">
    <h1>留言板</h1>

    <form @submit.prevent="submit">
      <p><label for="name">名字</label><input id="name" v-model="name" placeholder="例如：小明" maxlength="30" required></p>
      <p><label for="body">留言</label><textarea id="body" v-model="body" placeholder="想說的話（最多 500 字）" maxlength="500" rows="4" required></textarea></p>
      <div ref="widget"></div>
      <p><button :disabled="sending">送出</button> <span id="status" aria-live="polite">{{ status }}</span></p>
    </form>

    <ul id="list">
      <li v-for="m in messages" :key="m.created_at + m.name">{{ m.name }}：{{ m.body }}（{{ m.created_at }}）</li>
    </ul>
  </main>
</template>
