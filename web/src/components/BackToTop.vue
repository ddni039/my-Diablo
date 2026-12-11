<script setup>
import { ref, onMounted, onUnmounted } from "vue";

// 捲超過一個半螢幕才出現；系統要求減少動態時直接跳回頂端
const show = ref(false);
const onScroll = () => { show.value = scrollY > innerHeight * 1.5; };
const toTop = () => {
  const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
  document.getElementById("main")?.focus({ preventScroll: true });
};
onMounted(() => addEventListener("scroll", onScroll, { passive: true }));
onUnmounted(() => removeEventListener("scroll", onScroll));
</script>

<template>
  <button v-show="show" type="button" class="to-top" aria-label="回到頂端" @click="toTop">
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  </button>
</template>
