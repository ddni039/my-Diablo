<script setup>
const links = [
  { to: "/", label: "首頁" },
  { to: "/#live", label: "即時" },
  { to: "/#data", label: "資料庫" },
  { to: "/#tools", label: "工具" },
  { href: "https://news.blizzard.com/zh-tw/diablo4", label: "官方新聞" },
  { to: "/guestbook", label: "留言板" },
  { to: "/about", label: "關於" }
];
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <RouterLink class="brand" to="/">MY-DIABLO</RouterLink>
      <nav>
        <template v-for="link in links" :key="link.label">
          <a v-if="link.href" :href="link.href" target="_blank" rel="noopener">{{ link.label }}</a>
          <RouterLink v-else :to="link.to" :aria-current="$route.fullPath === link.to ? 'page' : undefined">{{ link.label }}</RouterLink>
        </template>
      </nav>
    </div>
  </header>
  <RouterView />
</template>
