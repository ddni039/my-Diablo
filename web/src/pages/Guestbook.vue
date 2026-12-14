<script setup>
import { ref, onMounted, onUnmounted } from "vue";

const SITE_KEY = "0x4AAAAAAGuw5LTmWvMbyIN2";
const messages = ref([]);
const name = ref("");
const body = ref("");
const status = ref("");
const sending = ref(false);
const widget = ref(null);
let widgetId;

let unmounted = false;

async function load() {
  try {
    const res = await fetch("/api/messages");
    const data = await res.json();
    if (!res.ok || !Array.isArray(data)) { throw new Error("bad response"); }
    messages.value = data;
  } catch {
    status.value = "留言載入失敗，請稍後重新整理";
  }
}

// Turnstile 人機驗證：換頁進來才載入、離開時移除
const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
function loadTurnstile() {
  if (window.turnstile) { return Promise.resolve(); }
  return new Promise((resolve, reject) => {
    // script 已存在（上次載入中或失敗）就等它，不重複 append
    let s = document.querySelector(`script[src="${TURNSTILE_SRC}"]`);
    if (s?.dataset.failed) { s.remove(); s = null; }
    if (!s) {
      s = document.createElement("script");
      s.src = TURNSTILE_SRC;
      s.onerror = () => { s.dataset.failed = "1"; };
      document.head.appendChild(s);
    }
    // 已載入完成的 script 不會再觸發 load，加逾時避免永遠等下去
    const done = (fn, arg) => {
      clearTimeout(timer);
      s.removeEventListener("load", onLoad);
      s.removeEventListener("error", onError);
      fn(arg);
    };
    const onLoad = () => done(window.turnstile ? resolve : reject, new Error("turnstile missing"));
    const onError = () => done(reject, new Error("turnstile load error"));
    const timer = setTimeout(() => done(reject, new Error("turnstile timeout")), 10000);
    s.addEventListener("load", onLoad);
    s.addEventListener("error", onError);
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
  try {
    await loadTurnstile();
  } catch {
    status.value = "人機驗證載入失敗，請關閉廣告攔截後重新整理";
    return;
  }
  if (unmounted || !widget.value) { return; }
  widgetId = window.turnstile.render(widget.value, { sitekey: SITE_KEY, theme: "dark" });
});
onUnmounted(() => { unmounted = true; if (widgetId !== undefined) { window.turnstile?.remove(widgetId); } });
</script>

<template>
  <main class="prose">
    <h1>留言板</h1>

    <form @submit.prevent="submit">
      <p><label for="name">名字</label><input id="name" v-model="name" autocomplete="nickname" placeholder="例如：小明" maxlength="30" required></p>
      <p><label for="body">留言</label><textarea id="body" v-model="body" autocomplete="off" placeholder="想說的話（最多 500 字）" maxlength="500" rows="4" required></textarea></p>
      <div ref="widget"></div>
      <p><button :disabled="sending">送出</button> <span id="status" aria-live="polite">{{ status }}</span></p>
    </form>

    <ul id="list">
      <li v-for="m in messages" :key="m.created_at + m.name">{{ m.name }}：{{ m.body }}（{{ m.created_at }}）</li>
    </ul>
  </main>
</template>
