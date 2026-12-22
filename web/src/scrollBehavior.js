// 技能樹每次加點都寫回 ?b=，同 path 只改 query 時不捲動；其他頁（如 /uniques?q=）照常回頁首
export const scrollBehavior = (to, from) =>
  to.hash ? { el: to.hash, behavior: "smooth" }
  : to.path === from.path && to.path.startsWith("/skill-tree/") ? false
  : { top: 0 };
