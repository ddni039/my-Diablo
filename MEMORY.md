# MEMORY

## Anti-Patterns

| 出了什麼錯 | 修正 |
|---|---|
| 以為 Wowhead 技能樹模擬器就是當季資料 | 先拿暴雪官方更新說明的數值抽查；2026-12-15 Wowhead（繁中與英文）仍是 S16 前的數值 |
| 拿參考網站整棵樹的縮圖量圖示比例（2026-12-22） | 縮圖太小會配錯節點，誤算成「大 4 倍」；要用近照、同一個節點量 |
| 照縮圖猜參考網站的連線畫法，再在錯的座標上補轉角點（2026-12-22） | 真因是座標錯位；要讀參考網站實際的線段資料（它用貼圖拼線段＋圓角貼圖），換算回自己的座標逐條比對 |

[LEARN:domain] Wowhead 技能樹資料＝當季 → 季初可能落後，需用官方更新說明（news.blizzard.com/zh-tw/diablo4）抽查 — applies when: 新賽季上線後抓技能資料

## Code Pitfalls

| Bug | 影響 | 修正 |
|---|---|---|
| op.gg 說明渲染程式的運算是右結合 | `a/b*100` 算成 `a/(b*100)`（德魯伊 石爆 200% → 0%） | 純 SF／Mod 運算式在 `tools/build-skilltree-opgg.mjs` 先自己算好 |
| 角色屬性一律當 0 | 攻速當分母時除以 0，引導消耗、每秒次數都變 0 | `PowerFinalizedAttackSpeed` 以 1 為基準；引導消耗取基礎公式 |
| 節點中心翻轉時減 3（`H - y - 3`），連線轉折點沒減（`H - y`） | 轉折點錯開 3 單位，原本的直角路徑歪成斜線、V／U 字 | `flipY` 也減 3；測試檢查轉折點之後每段都是水平或垂直 |
| 站上 `::selection` 是血紅色，技能樹可選取文字 | 拖曳畫面時選到圖示，整片泛紅；誤當成截圖問題 | `.st-scroll` 加 `user-select: none` |
| 節點 id 用 `!==` 比較 | 網址還原時 id 是字串（`Object.keys`），互斥節點把自己當成同組，絕招多級被截成 1 級 | `exclusiveTaken` 改用 `String()` 比較 |

[LEARN:code] op.gg tooltip 運算式照 C 優先順序 → 它是右結合，`a/b*c` 會錯 — applies when: 用 op.gg 渲染程式算技能說明
[LEARN:domain] `{dot:X}` 只有「N 秒內」才乘持續時間 → 句中沒寫「每秒」時遊戲都顯示總傷害 — applies when: 中文技能說明的 dot 數值
[LEARN:code] 節點 id 直接用 `===`／`!==` 比較 → 先轉成同一型別（`String()`）— applies when: id 可能來自 `Object.keys` 或網址（字串），也可能來自資料（數字）
[LEARN:code] 畫面顏色怪 → 先查 `getSelection()` 與 `::selection`，不要先歸因截圖 — applies when: 拖曳／點擊後才出現的整片變色
[LEARN:method] 看縮圖判斷參考設計 → 裁切放大同一區域並排比較再動手 — applies when: 照參考網站的版面、比例、線條重做 UI
[LEARN:code] 節點和連線分開做座標轉換 → 兩者用同一個轉換函式或同樣的位移 — applies when: 原始座標翻轉／平移後畫圖
