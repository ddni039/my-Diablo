# 野蠻人技能樹模擬器（2026-12-14）

## 目標
仿 Wowhead 技能樹模擬器（https://www.wowhead.com/diablo-4/tw/skill-tree-calc/barbarian），新增 `/skill-tree` 頁：
節點可點（左鍵加點、右鍵退點、手機用按鈕退點），點數、解鎖門檻、技能／修飾數值依等級正確計算。

## 限制
- 只新增檔案；既有檔案只動 `web/src/main.js` 加一條路由。
- 顏色只用 `web/src/style.css` 的 `:root` 變數；直角、無大圓角（圓形節點圖示例外）。
- 不熱連結 Wowhead / zamimg：圖示下載到本機 `web/public/img/skilltree/`。節點外框用 CSS 畫，不用遊戲框圖。

## 分工（多 agent）
| 角色 | 產出 |
|---|---|
| A 資料 | `tools/build-skilltree.py` → `data/skilltree-barbarian.json`、`web/public/img/skilltree/*.webp` |
| B 規則 | `web/src/skillTree.js`、`test/skillTree.test.mjs` |
| C 介面 | `web/src/pages/SkillTree.vue`、`main.js` 路由 |
| 驗收 | code-reviewer、ui-reviewer、npm test / build |

## 來源資料
`tools/data/wowhead-barbarian-raw.json`：開頭可能有非 JSON 前綴，取第一個 `{` 到最後一個 `}` 再 parse。
`tree.maxPoints = 71`；`tree.nodes` 以 id 為 key，共 270 個。節點類型判斷（照 Wowhead SkillPlanner.js `getNodeTypeSlug`）：
- `rewardType === null`：`rootNodeType === 2` → `joint`（轉接點，無點數），否則 → `hub`（叢集樞紐，`reqPointsSpent` 是門檻；tooltip 第一個 span 是叢集名）
- `rewardType === 0` → `active`（技能，maxRanks 15）
- `rewardType === 1` → `mod`（修飾，maxRanks 1；有 `borderImageUrl` 的是「變體」，畫成菱形；沒有的是小升級，畫成圓形）
- `exclusiveSetId`：同一組只能有一個節點有點數。

Tooltip 端點（JSON，`{name, tooltip}`，tooltip 是 HTML）：
- 技能：`https://nether.wowhead.com/diablo-4/tw/tooltip/skill/{skill}?rank={r}` → `.whtt-description` 是本體說明
- 同一請求加 `&mods=a:b:c` 會在 `<ul data-format="modifiers"><li>` 依序附上所有修飾在等級 r 的說明（**順序不保證**和 mods 參數一致，要用 `?mod={m}`（rank 1 單筆）的文字去除數字後比對）
- 修飾數值跟著所屬技能的等級放大；技能 0 點時顯示等級 1 數值。

## 資料檔格式 `data/skilltree-barbarian.json`
```json
{
  "source": "Wowhead 技能樹模擬器（https://www.wowhead.com/diablo-4/tw/skill-tree-calc/barbarian），抓取日期 2026-12-14",
  "maxPoints": 71,
  "maxRank": 15,
  "size": [105, 219.87],
  "nodes": {
    "396": { "id": 396, "type": "active", "name": "旋風斬", "x": 45.81, "y": 57.89,
             "maxRanks": 15, "skill": 206435, "tags": ["核心"], "icon": "/img/skilltree/3374508764.webp",
             "to": [{ "id": 498, "points": [[46.88, 60.17]] }, { "id": 658 }] },
    "397": { "id": 397, "type": "mod", "variant": true, "name": "爆裂", "skill": 206435, "mod": 7, "exclusive": 212, "maxRanks": 1, "...": "" },
    "385": { "id": 385, "type": "hub", "name": "基本", "req": 0, "desc": "技能可造成傷害，且隨時都能施放", "...": "" },
    "500": { "id": 500, "type": "joint", "...": "" }
  },
  "text": {
    "206435": { "tpl": "怒氣消耗：每秒 {0} 點\n幸運觸發機率：{1}%\n快速攻擊附近敵人，造成 {2}% 點傷害。", "vals": [[15,20,72], "...共 15 組，index 0 = 等級 1"] },
    "206435:7": { "tpl": "旋風斬會爆炸，造成 {0}% 點火焰傷害並在 {1} 秒內造成 {2}% 點燃燒傷害。\n\n旋風斬現在會造成火焰傷害。", "vals": [[18,5,50], "..."] }
  }
}
```
- 座標單位照原始資料；節點方塊邊長 6，中心為 `(x, y + 3)`；連線的 `points` 是轉折點，也要 `y + 3`。
- `size = [105, max(y) + 6]`；畫面上 `left% = (x - 3 + 2.5) / 105 * 100`，`top% = y / size[1] * 100`。
- 文字：`<br>` → `\n`，去掉所有標籤與 `[+]` `[x]` 標記；數字（含小數）換成 `{n}`。若某等級的模板和等級 1 不同，該 key 改存 `"full": [15 個完整字串]`。

## 規則 API `web/src/skillTree.js`（純函式，不改輸入）
`pts` 是 `{ [nodeId]: rank }`，0 或缺 = 沒點。
```js
export function buildTree(data)           // → { nodes, hubs: [依 req 排序的 hub id], parents: {id:[父 id]}, maxPoints }
export const rankOf = (pts, id) => …
export const totalSpent = pts => …
export function isLit(tree, pts, id)      // 有點數；joint 則任一父節點 lit
export function hubSpent(tree, pts, hubId)// 到這個 hub 為止（含）所有 hub 底下的點數總和（不跨 hub）
export function hubUnlocked(tree, pts, hubId) // hubSpent >= req
export function canAdd(tree, pts, id)
export function canRemove(tree, pts, id)
export function add(tree, pts, id)        // 不能加回傳原物件
export function remove(tree, pts, id)     // 歸零時連帶清掉失去支撐的子節點；不能退回傳原物件
export function describe(data, node, rank)// → [{ text, num }] 片段陣列（num=true 是數值），rank 0 用等級 1
export function encode(pts) / decode(str) // 網址分享：`396.5-397.1`（id.rank 用 - 串接）
```
規則（照 Wowhead SkillPlanner.js）：
- `parents`：遍歷每個節點的 `to`，目標不是 hub 時把來源記成目標的父節點。
- `v(id)`：id 自己的點數 + 沿 `to` 往下（遇到 hub 不進入、防重複）的點數總和。
- `hubSpent(h)`：照 hubs 順序累加 `v(hub)`，加到 h 為止。
- `canAdd`：rank < maxRanks；exclusive 組已有別的節點有點 → 否；totalSpent >= maxPoints → 否；任一父節點 isLit → 可；否則父節點中的 hub 若 hubUnlocked → 可。
- `canRemove`：rank > 0；要退的量 l = 1，若退完歸零則 l = 該節點加上它往下所有 lit 且「沒有別條路回到 hub」的節點點數；照 hubs 順序走，累計 i：若 hub.req > i 就停；若已經走過該節點所屬 hub 且 hub.req > i - l 且這個 hub 底下有點數 → 不可退；i += v(hub)。
- `remove` 歸零：檢查子節點（joint 展開成它的子節點），lit 且沒有別條路回到 hub 的一併歸零（遞迴）。

---

## 第二階段：全職業（2026-12-15）

### 目標
8 個職業（Wowhead slug：barbarian、druid、necromancer、rogue、sorcerer、spiritborn、paladin、warlock）都能在模擬器切換，數值照各職業自己的 Wowhead 資料。只做技能樹，不做職業專屬系統（野蠻人技藝、德魯伊靈獸恩賜等 `classFeature` 一律不做）。

### 已確認（2026-12-15 抓 Wowhead `d4.trees`）
8 個職業格式完全相同：節點類型只有 hub／joint／active／mod（含變體），hub 門檻都是 0/3/4/8/13/19，`maxPoints` 都是 71，技能上限都是 15，沒有額外欄位、沒有重複技能、沒有無主修飾；絕招都是同一互斥組。→ `web/src/skillTree.js` 規則不需要改。

### 檔案約定
- 資料：`data/skilltree-<slug>.json`，格式同第一階段，另加 `"class": "<slug>"`。
- 原始快照：`tools/data/wowhead-<slug>-raw.json`（格式同 `wowhead-barbarian-raw.json`：`{ "tree": {...} }`）。
- 圖示：共用 `web/public/img/skilltree/`（檔名是 Wowhead 的 hash，跨職業不衝突）。
- 路由：`/skill-tree/:cls`；`/skill-tree` 轉到 `/skill-tree/barbarian`；不認得的 cls 轉到 barbarian。
- 職業名稱與圖示用站上既有的 `data/classes.json` 的 `label` 與 `/img/classes/<slug>.svg`，和其他頁面一致。

### 分工
| 角色 | 產出 |
|---|---|
| A 資料 | `tools/build-skilltree.py` 改成直接抓 Wowhead 資料端點、支援全部職業 → 8 份資料＋原始快照＋圖示 |
| B 介面 | `SkillTree.vue` 加職業切換、依職業動態載入資料；`main.js` 路由；側欄連結文字改成「技能樹模擬器」 |
| C 驗證 | `test/skillTree.test.mjs` 對每個職業的資料做規則健檢；`tools/verify-skilltree.mjs` 支援 `--class=<slug>`（預設全部） |

---

## 第三階段：修飾組合的正確性（2026-12-15）

### 發現的問題
1. 技能本體說明是用 `?rank=r&mods=<全部修飾>` 抓的，會混入修飾帶來的改寫（例：盜賊「隱匿」多了「產生能量：40」、聖騎士「天堂之矛」的「冷卻時間：14 秒」變成「信仰消耗：0」）。388 段裡 48 段和「不帶修飾」不同（含少數 `&lsqb;` 解碼誤判）。
2. 修飾之間會互相改寫，但只在「可以同時選」時才有意義（同一互斥組的修飾遊戲裡不可能同時選）。實測例：德魯伊「狂犬撕咬」選了「附加感染」後「消耗降低」從「冷卻縮短 4 秒」變成核心技能的靈力消耗；魔法師「火焰彈」選了「顫抖」後其他修飾的「燃燒」都變「霜凍」。
3. Wowhead 本身：技能節點的提示框 = `?rank=<技能等級>&mods=<目前已選修飾>`（本體＋「強化」清單）；修飾節點的提示框 = `?mod=<m>`。

### 資料格式 v2（`text` 新增可選 key，其餘不變）
- `"<skill>"`：本體，**不帶修飾**（`?rank=r`）。
- `"<skill>:<mod>"`：修飾單獨選取時的文字（等同 `?rank=r&mods=<mod>` 的那個 li）。
- `"<skill>+<m1>:<m2>..."`：選了這組修飾（mod 編號由小到大）時的本體文字，只在和無修飾本體不同時才存。
- `"<skill>:<mod>+<m1>:<m2>..."`：選了這組修飾（集合包含 mod 自己）時該修飾的文字，只在和單獨文字不同時才存。
- 「合法組合」：同一 `exclusive` 組最多一個；技能本身互斥組（絕招）不在此列。

### describe 新簽名
`describe(data, node, rank, sel = [])`：`sel` 是該技能目前已選的 mod 編號陣列。active → 先找 `"<skill>+<sel 排序>"`，沒有就用 `"<skill>"`；mod → 先找 `"<skill>:<mod>+<sel 排序>"`，沒有就用 `"<skill>:<mod>"`。

### 驗證方式改變
- 本體比對 `?rank=r`（不帶修飾）。
- 修飾比對 `?rank=r&mods=<mod>`（單選）。
- 隨機合法組合：每個技能抽 N 組合法的修飾組合與等級，比對 `?rank=r&mods=<組合>` 的本體與每個 li，和 `describe(..., sel)` 結果相同。
- HTML 實體一律完整解碼（含 `&lsqb;` `&rsqb;` 與數字實體）。
