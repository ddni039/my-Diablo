<script setup>
import { computed, watchEffect } from "vue";
import { useRoute } from "vue-router";
import NotFound from "./NotFound.vue";
import data from "../../../data/classes.json";

const route = useRoute();
const id = computed(() => route.params.id);
const c = computed(() => (Object.hasOwn(data.classes, id.value) ? data.classes[id.value] : null));
const others = computed(() => Object.entries(data.classes).filter(([k]) => k !== id.value));
watchEffect(() => { if (c.value) document.title = `${c.value.label}｜My-Diablo`; });
</script>

<template>
  <NotFound v-if="!c" />
  <main v-else class="class-page">
    <header class="class-head">
      <img class="emblem" :src="`/img/classes/${id}.svg`" alt="" width="64" height="64">
      <div>
        <h1>{{ c.label }}</h1>
        <p class="en">{{ c.en }}</p>
      </div>
    </header>

    <p class="intro">{{ c.intro }} <span class="tag">本站整理</span></p>

    <dl class="card facts">
      <dt>技能資源</dt>
      <dd>{{ c.resource_zh }}（{{ c.resource }}）</dd>
      <dt>技能分類</dt>
      <dd><span v-for="s in c.skill_categories" :key="s" class="pill">{{ s }}</span></dd>
    </dl>

    <section class="section">
      <h2>職業特色</h2>
      <p class="muted">以下為遊戲內原文（英文），# 表示依等級變動的數值。</p>
      <article v-for="m in c.mechanics" :key="m.name" class="card mech">
        <h3>{{ m.name }}</h3>
        <p v-if="m.text">{{ m.text }}</p>
        <ul v-if="m.options" class="options">
          <li v-for="o in m.options" :key="o.name">
            <strong>{{ o.name }}</strong><span v-if="o.flavor" class="muted">「{{ o.flavor }}」</span>
            <p v-if="o.text">{{ o.text }}</p>
            <p v-if="o.summon" class="muted">{{ o.summon }}</p>
          </li>
        </ul>
      </article>
    </section>

    <RouterLink class="btn" :to="{ path: '/uniques', query: { cls: id } }">查看此職業的暗金裝備（{{ c.uniques }} 件）</RouterLink>

    <nav class="others" aria-label="其他職業">
      <RouterLink v-for="[k, o] in others" :key="k" :to="`/classes/${k}`">{{ o.label }}</RouterLink>
    </nav>
    <p class="muted source">資料來源：{{ data.source }}</p>
  </main>
</template>

<style scoped>
/* 職業頁首：徽記放在一圈火光裡，像祭壇上的紋章 */
.class-head { display: flex; align-items: center; gap: 20px; margin-bottom: 8px; }
.class-head h1 { margin: 0; }
.class-head .en { margin: 0; font-family: var(--font-title); color: var(--muted); letter-spacing: .2em; }
.emblem { width: 96px; height: 96px; flex: none; padding: 8px; border-radius: 50%;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--ember) 22%, transparent), transparent); filter: drop-shadow(0 0 12px color-mix(in srgb, var(--blood) 55%, transparent)); }
.intro .tag { font-size: 13px; color: var(--muted); margin-left: 4px; white-space: nowrap; }
.intro { font-size: 17px; line-height: 1.8; max-width: 70ch; }
.facts { display: grid; grid-template-columns: auto 1fr; gap: 10px 20px; margin: 0 0 8px; }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; display: flex; flex-wrap: wrap; gap: 6px 8px; }
/* 技能分類：刻進石板的小凹槽 */
.pill { padding: 0 10px; font-size: 14px; background: var(--well); box-shadow: var(--sunken); border-radius: 2px; }
.mech { margin-bottom: 16px; }
.mech h3 { margin-top: 0; }
.options { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }
.options p { margin: 4px 0 0; }
.btn { margin: 16px 0 24px; }
.others { display: flex; flex-wrap: wrap; gap: 0 4px; }
</style>
