// 技能樹規則（純函式，不改輸入）。照 Wowhead SkillPlanner.js；pts = { [nodeId]: rank }
import { MAX_POINTS } from "./skillPoints.js";

const isHub = n => n.type === "hub";

export function buildTree(data, maxPoints = MAX_POINTS) {
  const nodes = data.nodes;
  const parents = {};
  for (const n of Object.values(nodes))
    for (const c of n.to || [])
      if (!isHub(nodes[c.id])) (parents[c.id] ||= []).push(n.id);
  const hubs = Object.values(nodes).filter(isHub).sort((a, b) => a.req - b.req).map(n => n.id);
  return { nodes, hubs, parents, maxPoints };
}

export const rankOf = (pts, id) => pts[id] || 0;
export const totalSpent = pts => Object.values(pts).reduce((a, b) => a + b, 0);

export function isLit(tree, pts, id) {
  if (rankOf(pts, id) > 0) return true;
  return tree.nodes[id].type === "joint" && (tree.parents[id] || []).some(p => isLit(tree, pts, p));
}

// id 自己加上沿 to 往下的點數（不進入 hub、不重複）
function under(tree, pts, id, seen = []) {
  if (seen.includes(id)) return 0;
  seen.push(id);
  let s = rankOf(pts, id);
  for (const c of tree.nodes[id].to || []) if (!isHub(tree.nodes[c.id])) s += under(tree, pts, c.id, seen);
  return s;
}

export function hubSpent(tree, pts, hubId) {
  let t = 0;
  for (const h of tree.hubs) {
    t += under(tree, pts, h);
    if (h === hubId) return t;
  }
  return 0;
}

export const hubUnlocked = (tree, pts, hubId) => hubSpent(tree, pts, hubId) >= tree.nodes[hubId].req;

// 節點所屬 hub（沿父節點往上找）
function hubOf(tree, id, seen = []) {
  if (isHub(tree.nodes[id])) return id;
  if (seen.includes(id)) return undefined;
  seen.push(id);
  return (tree.parents[id] || []).reduce((r, p) => r ?? hubOf(tree, p, seen), undefined);
}

// 是否還有別條路回到 hub（seen 內的節點視為已被移除路徑）
function anchored(tree, pts, id, seen = []) {
  if (isHub(tree.nodes[id])) return true;
  if (seen.includes(id)) return false;
  seen.push(id);
  return (tree.parents[id] || []).some(p => isHub(tree.nodes[p]) || (isLit(tree, pts, p) && anchored(tree, pts, p, seen)));
}

const exclusiveTaken = (tree, pts, id) => {
  const x = tree.nodes[id].exclusive;
  return x != null && Object.values(tree.nodes).some(n => n.exclusive === x && String(n.id) !== String(id) && rankOf(pts, n.id) > 0);
};

export function canAdd(tree, pts, id) {
  const n = tree.nodes[id];
  if (!n || (n.type !== "active" && n.type !== "mod")) return false;
  if (rankOf(pts, id) >= n.maxRanks) return false;
  if (exclusiveTaken(tree, pts, id)) return false;
  if (totalSpent(pts) >= tree.maxPoints) return false;
  const ps = tree.parents[id] || [];
  if (ps.some(p => isLit(tree, pts, p))) return true;
  const h = ps.find(p => isHub(tree.nodes[p]));
  return h != null && hubUnlocked(tree, pts, h);
}

export function canRemove(tree, pts, id) {
  const r = rankOf(pts, id);
  if (r <= 0) return false;
  let l = 1;
  if (r === 1) {
    const walk = (nid, seen) => {
      if (seen.includes(nid)) return 0;
      if (!isLit(tree, pts, nid)) return 0;
      if (seen.length && anchored(tree, pts, nid, seen)) return 0;
      seen.push(nid);
      let s = rankOf(pts, nid);
      for (const c of tree.nodes[nid].to || []) s += walk(c.id, seen);
      return s;
    };
    l = walk(id, []);
  }
  const mine = hubOf(tree, id);
  let i = 0, passed = false;
  for (const h of tree.hubs) {
    const req = tree.nodes[h].req;
    if (req > i) break;
    const n = under(tree, pts, h);
    if (passed && req > i - l && n > 0) return false;
    i += n;
    if (h === mine) passed = true;
  }
  return true;
}

export function add(tree, pts, id) {
  if (!canAdd(tree, pts, id)) return pts;
  return { ...pts, [id]: rankOf(pts, id) + 1 };
}

// 設定節點點數；歸零時連帶清掉失去支撐的子節點，之後再檢查 hub 門檻
function setRank(tree, pts, id, rank) {
  const cur = rankOf(pts, id);
  if (cur === rank) return pts;
  let next = { ...pts };
  if (rank <= 0) delete next[id]; else next[id] = rank;
  if (rank <= 0) {
    let kids = (tree.nodes[id].to || []).map(c => tree.nodes[c.id]);
    for (let j = kids.findIndex(k => k.type === "joint"); j >= 0; j = kids.findIndex(k => k.type === "joint"))
      kids.splice(j, 1, ...(kids[j].to || []).map(c => tree.nodes[c.id]));
    for (const k of kids)
      if (isLit(tree, next, k.id) && !anchored(tree, next, k.id)) next = setRank(tree, next, k.id, 0);
  }
  if (rank < cur) {
    let e = 0;
    for (const h of tree.hubs) {
      const hn = tree.nodes[h];
      if (e < hn.req) for (const c of hn.to || []) next = setRank(tree, next, c.id, 0);
      else e += under(tree, next, h);
    }
  }
  return next;
}

export function remove(tree, pts, id) {
  if (!canRemove(tree, pts, id)) return pts;
  return setRank(tree, pts, id, rankOf(pts, id) - 1);
}

// 同互斥組的其他節點（二選一、三選一）；沒有互斥組回傳 []
export const exclusiveSiblings = (tree, id) => {
  const x = tree.nodes[id].exclusive;
  return x == null ? [] : Object.values(tree.nodes).filter(n => n.exclusive === x && String(n.id) !== String(id)).map(n => n.id);
};
// 沒投點、且同組已選了別的：畫面顯示「已排除」
export const excluded = (tree, pts, id) => rankOf(pts, id) === 0 && exclusiveTaken(tree, pts, id);
// 退這個節點 1 點時，會連帶被清掉或降級的其他節點 id；不能退時回傳 []
export function removalImpact(tree, pts, id) {
  const next = remove(tree, pts, id);
  return Object.keys(pts).filter(k => String(k) !== String(id) && rankOf(next, k) < rankOf(pts, k));
}

// 回傳 [{ text, num }]；rank 0 用等級 1。數值片段 num = true
// sel：該技能目前已選的 mod 編號。修飾會互相改寫文字（例：變體把燃燒改成霜凍），有對應組合的文字就用它
export function describe(data, node, rank, sel = []) {
  const key = node.mod != null ? `${node.skill}:${node.mod}` : String(node.skill);
  const combo = sel.length ? `${key}+${[...sel].sort((a, b) => a - b).join(":")}` : null;
  const t = data.text?.[combo] ?? data.text?.[key];
  if (!t) return [];
  const i = Math.min(Math.max(rank, 1), (t.vals ?? t.full).length) - 1;
  const parts = [];
  if (t.full) {
    for (const [j, s] of t.full[i].split(/(\d+(?:\.\d+)?)/).entries()) if (s) parts.push({ text: s, num: j % 2 === 1 });
    return parts;
  }
  for (const [j, s] of t.tpl.split(/\{(\d+)\}/).entries()) {
    if (j % 2) parts.push({ text: String(t.vals[i][s]), num: true });
    else if (s) parts.push({ text: s, num: false });
  }
  return parts;
}

export const encode = pts =>
  Object.keys(pts).filter(k => pts[k] > 0).sort((a, b) => a - b).map(k => `${k}.${pts[k]}`).join("-");

export function decode(str) {
  const pts = {};
  for (const seg of String(str || "").split("-")) {
    const m = /^(\d+)\.(\d+)$/.exec(seg);
    if (m && +m[2] > 0) pts[m[1]] = +m[2];
  }
  return pts;
}

// 網址來的配點不可信：照 add 的規則逐點重放，不存在、超過等級、互斥、超過總點數、門檻未達的都會被丟掉
export function normalize(tree, wanted) {
  let pts = {};
  for (let moved = true; moved;) {
    moved = false;
    for (const id of Object.keys(wanted)) {
      if (!tree.nodes[id] || rankOf(pts, id) >= wanted[id]) continue;
      const next = add(tree, pts, id);
      if (next !== pts) { pts = next; moved = true; }
    }
  }
  return pts;
}

// 畫面版型：樞紐與技能的 x 不變；每個技能底下的節點（連接點、修飾、變體）重排成往遠離樞紐方向展開的樹，
// 同一層對齊成一欄、葉節點各佔一列，父節點置中於子節點。再照原本的上下順序逐一放下，撞到已放好的才往下推。
// 回傳 { pos: { [id]: { x, y } }, H, routes: { "樞紐id-目標id": [[x, y], ...] } }；座標單位同資料（寬 105），圖示中心在 (x, y + 3)
const ROW = 3.6, COL = 4.5, FIRST = 5.5, GAP = 0.3;
const RADIUS = { hub: 4.5, active: 3, mod: 1.45, joint: 0.9 };  // 碰撞半徑，對應 SkillTree.vue 的圖示大小
export function layoutTree(data) {
  const N = data.nodes, all = Object.values(N);
  const hubOf = {};
  for (const h of all) if (isHub(h)) for (const t of h.to ?? []) hubOf[t.id] = h;
  const rel = {}, groups = [];
  for (const a of all) {
    if (isHub(a)) { groups.push({ a, ids: [a.id] }); rel[a.id] = { x: a.x, y: 0 }; continue; }
    if (a.type !== "active") continue;
    const dir = a.x < (hubOf[a.id]?.x ?? 50) ? -1 : 1;
    // 廣度優先建樹：多個父節點時歸給第一個找到的，子節點照原本的 y 排序
    const kids = {}, depth = { [a.id]: 0 }, q = [a.id];
    while (q.length) {
      const id = q.shift();
      kids[id] = [];
      for (const t of N[id].to ?? []) {
        const m = N[t.id];
        if (!m || isHub(m) || m.type === "active" || t.id in depth) continue;
        depth[t.id] = depth[id] + 1; kids[id].push(t.id); q.push(t.id);
      }
      kids[id].sort((p, r) => N[p].y - N[r].y);
    }
    let row = 0;
    const place = id => {
      const ys = kids[id].map(place);
      return (rel[id] = { x: id === a.id ? a.x : a.x + dir * (FIRST + COL * (depth[id] - 1)), y: ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : row++ * ROW }).y;
    };
    const y0 = place(a.id);
    for (const id of Object.keys(depth)) rel[id].y -= y0;  // 以技能為原點
    groups.push({ a, ids: Object.keys(depth) });
  }
  // ponytail: 每次推 0.1 並和所有已放節點比對，O(n²)；節點數約 350，夠快
  const pos = {}, placed = [];
  const hit = (id, x, y) => placed.some(p => Math.abs(p.x - x) < RADIUS[N[id].type] + p.r + GAP && Math.abs(p.y - y) < RADIUS[N[id].type] + p.r + GAP);
  let shift = 0;
  for (const g of groups.sort((p, q) => p.a.y - q.a.y)) {
    const at = id => g.a.y + rel[id].y + shift;
    while (g.ids.some(id => hit(id, rel[id].x, at(id)))) shift += 0.1;
    for (const id of g.ids) { pos[id] = { x: rel[id].x, y: at(id) }; placed.push({ ...pos[id], r: RADIUS[N[id].type] }); }
  }
  for (const n of all) pos[n.id] ??= { x: n.x, y: n.y };  // 不屬於任何技能的節點（目前沒有）維持原位
  const ys = Object.values(pos).map(p => p.y), top = Math.min(...ys) - 5;
  for (const p of Object.values(pos)) p.y -= top;
  // 樞紐出去的線：直線、先垂直再水平、先水平再垂直三選一，挑穿過最少「別的技能叢集範圍」的；平手用前面的
  const boxes = groups.filter(g => g.a.type === "active").map(g => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const id of g.ids) { const p = pos[id], r = RADIUS[N[id].type]; b[0] = Math.min(b[0], p.x - r); b[1] = Math.min(b[1], p.y - r); b[2] = Math.max(b[2], p.x + r); b[3] = Math.max(b[3], p.y + r); }
    return { id: g.a.id, b };
  });
  const crosses = (path, skip) => boxes.filter(({ id, b }) => id !== skip && path.slice(1).some((q, i) => {
    const p = path[i];
    for (let t = 0; t <= 1; t += 0.02) { const x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) return true; }
    return false;
  })).length;
  const routes = {};
  for (const h of all) if (isHub(h)) for (const t of h.to ?? []) {
    if (!N[t.id]) continue;
    const a = [pos[h.id].x, pos[h.id].y], z = [pos[t.id].x, pos[t.id].y];
    routes[`${h.id}-${t.id}`] = [[a, z], [a, [a[0], z[1]], z], [a, [z[0], a[1]], z]]
      .map(path => ({ path, n: crosses(path, t.id) })).reduce((p, q) => (q.n < p.n ? q : p)).path;
  }
  return { pos, H: Math.max(...ys) - top + 6, routes };
}
