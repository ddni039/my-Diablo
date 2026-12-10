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
      <svg class="emblem" aria-hidden="true"><use :href="`/img/classes.svg#${id}`" /></svg>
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
.class-head { display: flex; align-items: center; gap: 16px; }
.class-head h1 { margin: 0; }
.class-head .en { margin: 0; color: var(--muted); letter-spacing: .15em; }
.emblem { width: 72px; height: 72px; flex: none; color: var(--gold); }
.intro .tag { font-size: 12px; color: var(--muted); border: 1px solid var(--border); padding: 1px 6px; margin-left: 4px; white-space: nowrap; }
.intro { font-size: 17px; line-height: 1.8; max-width: 70ch; }
.facts { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin: 0 0 8px; }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.pill { border: 1px solid var(--border); padding: 2px 8px; font-size: 14px; }
.mech { margin-bottom: 16px; }
.mech h3 { margin-top: 0; }
.options { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }
.options p { margin: 4px 0 0; }
.btn { display: inline-flex; align-items: center; min-height: 44px; margin: 8px 0 24px; padding: 10px 28px; color: var(--fg); background: var(--blood); border: 1px solid var(--gold); text-decoration: none; font-weight: 600; }
.btn:hover { background: var(--blood-hi); color: var(--fg); }
.others { display: flex; flex-wrap: wrap; gap: 8px 16px; }
</style>
