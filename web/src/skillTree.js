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

// 原始座標 → 畫面座標（不翻轉：「基本」在上、「絕招」在下，照加點順序往下走）。資料的 y 是圖示上緣、中心在 y + 3；
// 連線轉折點和節點的 y 在同一座標系，所以節點中心與轉折點都要用這一個函式換算
export const toView = (x, y) => [x, y + 3];
