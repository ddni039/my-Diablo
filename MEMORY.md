# MEMORY

## Anti-Patterns

| 出了什麼錯 | 修正 |
|---|---|
| 以為 Wowhead 技能樹模擬器就是當季資料 | 先拿暴雪官方更新說明的數值抽查；2026-12-15 Wowhead（繁中與英文）仍是 S16 前的數值 |

[LEARN:domain] Wowhead 技能樹資料＝當季 → 季初可能落後，需用官方更新說明（news.blizzard.com/zh-tw/diablo4）抽查 — applies when: 新賽季上線後抓技能資料

## Code Pitfalls

| Bug | 影響 | 修正 |
|---|---|---|
| op.gg 說明渲染程式的運算是右結合 | `a/b*100` 算成 `a/(b*100)`（德魯伊 石爆 200% → 0%） | 純 SF／Mod 運算式在 `tools/build-skilltree-opgg.mjs` 先自己算好 |
| 角色屬性一律當 0 | 攻速當分母時除以 0，引導消耗、每秒次數都變 0 | `PowerFinalizedAttackSpeed` 以 1 為基準；引導消耗取基礎公式 |
| 節點 id 用 `!==` 比較 | 網址還原時 id 是字串（`Object.keys`），互斥節點把自己當成同組，絕招多級被截成 1 級 | `exclusiveTaken` 改用 `String()` 比較 |

[LEARN:code] op.gg tooltip 運算式照 C 優先順序 → 它是右結合，`a/b*c` 會錯 — applies when: 用 op.gg 渲染程式算技能說明
[LEARN:domain] `{dot:X}` 只有「N 秒內」才乘持續時間 → 句中沒寫「每秒」時遊戲都顯示總傷害 — applies when: 中文技能說明的 dot 數值
[LEARN:code] 節點 id 直接用 `===`／`!==` 比較 → 先轉成同一型別（`String()`）— applies when: id 可能來自 `Object.keys` 或網址（字串），也可能來自資料（數字）
