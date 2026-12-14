// 征戰計畫戰術配點規則。名稱用暴雪繁中譯名；階級門檻、12 點總數只見於第三方攻略（games.gg），官方未公布
export const MAX = 3;
export const RANK_NEED = [1, 2, 3, 4, 5, 6, 6, 7, 7, 8];  // 升到第 1–10 階各需完成的活動數
export const pointsAt = rank => (rank >= 10 ? 12 : rank);  // 1–9 階各 1 點，第 10 階給 3 點
export const bonus = v => v * 200;                           // 1/2/3 點 = +200/400/600%

export const activities = [
  { id: "helltide", label: "地獄浪潮" },
  { id: "hordes", label: "煉獄大軍" },
  { id: "nightmare", label: "惡夢地城" },
  { id: "lair", label: "巢穴首領" },
  { id: "pit", label: "秘域魔境" },
  { id: "undercity", label: "荒城" },
  // 進階選項：上層至少 1 點才解鎖
  { id: "greater", label: "大型地獄浪潮", req: "helltide" },
  { id: "escalation", label: "昇華地城", req: "nightmare" }
];
// 圖示檔名 = web/public/img/warplans/<icon>.webp（活動節點用 id）
export const rewards = Object.entries({ 武器: "weapon", 防具: "armor", 珠寶: "jewelry", 咒符: "talisman", 拆解材料: "salvage",
  赫拉迪姆方塊: "cube", 寶石: "gems", 符文: "runes", 活動鑰匙: "keys", 金幣: "gold" }).map(([label, icon]) => ({ id: label, label, icon }));
const reqOf = Object.fromEntries(activities.filter(n => n.req).map(n => [n.id, n.req]));

export const spent = pts => Object.values(pts).reduce((a, b) => a + b, 0);
export const locked = (pts, id) => !!reqOf[id] && !pts[reqOf[id]];
export const canAdd = (pts, id, budget) => spent(pts) < budget && (pts[id] ?? 0) < MAX && !locked(pts, id);

export const add = (pts, id, budget) => (canAdd(pts, id, budget) ? { ...pts, [id]: (pts[id] ?? 0) + 1 } : pts);
// 上層退到 0，連帶退掉它解鎖的進階選項
const dropOrphans = next => { for (const [child, parent] of Object.entries(reqOf)) if (!next[parent]) next[child] = 0; return next; };
export const remove = (pts, id) => (pts[id] ? dropOrphans({ ...pts, [id]: pts[id] - 1 }) : pts);
export const clear = (pts, id) => dropOrphans({ ...pts, [id]: 0 });
// 解鎖順序：保留原順序、去掉歸零的、新投點的接在最後
export const syncOrder = (order, pts) => [...order.filter(id => pts[id]), ...Object.keys(pts).filter(id => pts[id] && !order.includes(id))];

// 攻略推薦配點（四個節點各 3 點）
export const presets = [
  { title: "前期（InfinityBuilds）", pts: { helltide: 3, greater: 1, 活動鑰匙: 3 } },
  { title: "升級雕紋", pts: { pit: 3, 寶石: 3, 符文: 3, 拆解材料: 3 } },
  { title: "打造材料", pts: { helltide: 3, nightmare: 3, 拆解材料: 3, 赫拉迪姆方塊: 3 } },
  { title: "刷首領", pts: { lair: 3, helltide: 3, pit: 3, 活動鑰匙: 3 } },
  { title: "咒符與珠寶", pts: { hordes: 3, helltide: 2, greater: 1, 珠寶: 3, 咒符: 3 } }
];

// ── 活動樹（分頁 2–9）：每個節點 1 點，必須連到根節點或已點的節點；最多 7 點（官方截圖 Lv x/7）
export const TREE_MAX = 7;
export const near = (edges, id) => edges.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
export const canPick = (sel, id, edges, root, budget = TREE_MAX) =>
  id !== root && !sel.includes(id) && sel.length < budget && near(edges, id).some(n => n === root || sel.includes(n));
export const pick = (sel, id, edges, root, budget) => (canPick(sel, id, edges, root, budget) ? [...sel, id] : sel);
// 退掉一個節點後，斷開根節點的節點一起退掉（保持原本的點選順序）
export function reachable(edges, root, ids) {
  const ok = new Set([root]);
  for (let grew = true; grew;) {
    grew = false;
    for (const n of ids) if (!ok.has(n) && near(edges, n).some(m => ok.has(m))) { ok.add(n); grew = true; }
  }
  return ok;
}
export function unpick(sel, id, edges, root) {
  const left = sel.filter(n => n !== id), ok = reachable(edges, root, left);
  return left.filter(n => ok.has(n));
}
