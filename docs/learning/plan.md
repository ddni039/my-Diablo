# AI 協作工程師上手計畫（12 週）

教材＝My-Diablo4 專案本身（約 500 行，小到能全部看懂）。
每週約 3～5 小時。每週結束時勾選，並在「學到什麼」記一行。

## 每週固定流程

1. 先讀本週的檔案，用自己的話寫下「它在做什麼」
2. 請 AI 逐段解釋，對照自己寫的哪裡理解錯了
3. 做本週的練習（自己先動手，卡住才問 AI）
4. 跑驗證：`npm test`、`npm run build`
5. commit，並寫一行心得到下方的「學習紀錄」

問 AI 的範本：
```
【目標】要做什麼
【資料】在哪個檔案
【限制】只改哪些檔案、不新增套件
【完成標準】test/build 通過、畫面上看到什麼
```

---

## 第 1 個月：看懂程式碼＋Git

### 第 1 週：專案地圖
- [ ] 讀 `package.json`，說出 `dev`、`build`、`test`、`preview` 各做什麼
- [ ] 畫出資料夾地圖：`web/`（前端）、`src/`（後端 API）、`data/`（JSON 資料）、`tools/`（解包工具）
- [ ] 跑一次 `npm run preview`，在瀏覽器把每一頁都點過
- 完成標準：不看筆記，能說出「改首頁要動哪個檔案」

### 第 2 週：Git 基本功
- [ ] 練習 `git status`、`git diff`、`git log --oneline`
- [ ] 開一個練習分支 `git switch -c practice`，隨便改一行字再 commit
- [ ] 學會放棄修改：`git restore <檔案>`
- 完成標準：能看懂 `git diff` 的輸出，知道自己改了什麼

### 第 3 週：JavaScript 基礎（教材：`web/src/timers.js`，36 行）
- [ ] 逐行看懂：函式、`Date`、取餘數 `%`、`return`
- [ ] 讀 `test/timers.test.mjs`，理解 `assert` 在檢查什麼
- [ ] 練習：自己新增一條 assert，故意寫錯，看看測試怎麼失敗
- 完成標準：能解釋「世界王的倒數是怎麼算出來的」

### 第 4 週：HTML/CSS（教材：`web/src/pages/About.vue`、`style.css`）
- [ ] 看懂 `<template>` 裡的 HTML 結構
- [ ] 用 DevTools（F12）→ Elements，找到畫面上某個元素對應的 CSS
- [ ] 練習：修改 About 頁的文字和顏色，看到結果後 commit
- 完成標準：能在 DevTools 裡即時修改樣式，再搬回程式碼

---

## 第 2 個月：Vue＋API＋資料

### 第 5 週：Vue 元件（教材：`Home.vue`）
- [ ] 看懂 `ref`、`computed`、`onMounted`、`{{ }}`、`v-if`、`v-for`
- [ ] 讀 `main.js`，理解 router 怎麼把網址對應到頁面
- 完成標準：能說出「首頁的倒數計時每秒是怎麼更新的」

### 第 6 週：資料流（教材：`Legendaries.vue` + `data/legendaries.json`）
- [ ] 看懂 JSON 結構，以及頁面怎麼讀進來、怎麼篩選
- [ ] 練習：用「問 AI 的範本」請 AI 加一個小功能（例如顯示總筆數）
- [ ] 檢查 AI 的 diff：有沒有改到不相關的檔案？
- 完成標準：能審查 AI 的修改，而不是直接全部接受

### 第 7 週：後端 API（教材：`src/index.js`，69 行）
- [ ] 看懂 4 個路由：`/api/hello`、`/api/visitors`、`/api/messages`（GET / POST）
- [ ] DevTools → Network：打開留言板，觀察發出了哪些請求、回傳了什麼
- [ ] 理解 `request.method`、`Response`、JSON 回應
- 完成標準：能畫出「按下送出留言 → 資料存進 D1 → 畫面更新」的流程

### 第 8 週：資料庫與 SQL
- [ ] 找出 `src/index.js` 裡的 SQL，看懂 SELECT / INSERT
- [ ] 理解為什麼要用 `.bind()`（預備語句，防 SQL Injection）
- [ ] 練習：`npx wrangler d1 execute` 在本機查詢留言資料
- 完成標準：能用自己的話解釋 SQL Injection 是什麼

---

## 第 3 個月：驗證、部署、安全、架構

### 第 9 週：除錯
- [ ] 故意改壞一個地方（例如打錯變數名稱），練習從錯誤訊息找到出錯的行
- [ ] 在 DevTools Console 看前端錯誤；在 `wrangler dev` 的輸出看後端錯誤
- [ ] 把錯誤貼給 AI 時，附上「完整錯誤訊息＋你做了什麼」
- 完成標準：簡單的錯誤能自己修好，不需要問 AI

### 第 10 週：部署流程（教材：`wrangler.jsonc`）
- [ ] 看懂部署流程：push → Cloudflare build → `npm run build` → 產生 `dist/` → 上線
- [ ] 複習 12/9 的事故：為什麼合併後網站沒有更新（缺少 build 步驟）
- [ ] 學會到 Cloudflare 後台查看 build log
- 完成標準：部署完成後，能自己確認線上網站真的更新了

### 第 11 週：安全
- [ ] 檢查留言板：輸入 `<script>alert(1)</script>`，看看會不會被執行（XSS）
- [ ] 確認 `.gitignore` 有排除 `.env`、`.wrangler/`
- [ ] 了解為什麼 API key 不能寫進程式碼
- 完成標準：能列出這個網站的 3 個潛在風險，以及各自怎麼防範

### 第 12 週：畢業專題——獨立完成一個功能
- [ ] 自己定目標、拆任務、寫完成標準（例如：傳奇威能頁加上搜尋）
- [ ] 跟 AI 協作完成，每完成一小步就 commit
- [ ] 部署上線並確認
- 完成標準：從需求到上線，全程由你主導判斷

---

## 學習紀錄

| 週 | 日期 | 學到什麼（一行） |
|---|---|---|
| 1 | | |
