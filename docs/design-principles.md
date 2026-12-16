# 暗黑風格設計原則

ui-reviewer agent 與人工審查共用的判準。研究日期：2026-12-14。
學精神，不搬素材：Blizzard 的 logo、字型（Exocet、Old Fenris）、裝飾圖檔一律不用，用自己的 CSS 做出同樣的感覺。

## 系列演變：精神從哪來

| 代 | 定位 | 出處 |
|---|---|---|
| 一代 (1996) | 哥德恐怖，不是史詩奇幻。光照半徑：地城邊緣淡入全黑，只有角色身邊與火把、燃燒十字架形成小光池。256 色、色盤極受限 | [1][2] |
| 二代 (2000) | 從哥德恐怖擴展到史詩奇幻（沙漠等多種場景），但維持陰暗、粗礪、偏寫實 | [3][4] |
| 三代 (2012) | 改走明亮、繪畫感、風格化；色彩用來區分玩家與怪物。粉絲連署 5.3 萬人抗議「太多彩」，原創開發者也說不像暗黑 | [5][6] |
| 四代 (2023) | 兩大支柱：「回歸黑暗」（刻意遠離三代、回到二代的哥德陰沉）＋「古典大師」（林布蘭、卡拉瓦喬的明暗對照） | [7] |

**結論**：二十多年來不變的核心是「黑暗中的光」。三代是反例，它證明玩家心中的暗黑就是暗的；但三代「用顏色提升可讀性」這一點值得保留。

## 四代官網共同點（2026-12-14 觀察）

| 觀察 | D2R | D3 | D4 |
|---|---|---|---|
| 頁面底色 | 純黑 | 純黑 | 純黑 |
| 標題 | 雕刻感字體＋金屬漸層填色 | 同左，銀灰金屬 | 襯線字體＋材質填色 |
| 主色調 | 冷青＋火光，資料片段落帶紫 | 暖褐、餘燼橘 | 低飽和灰綠＋血紅 |
| 按鈕 | 金屬框＋藍寶石，直角 | 暗紅／暗鋼＋雕花角飾，直角 | 血紅材質／深棕，直角 |
| 段落分隔 | 石材斷面 | 青銅雕花條（帶火光） | 鐵鑄雕花條 |
| 媒體框 | 金色角飾框 | 金色角飾框 | 細框 |

⚠️ 四個網站的版面骨架一模一樣（全幅主視覺 → 圖文左右交替 → 置中特色區），這是 Blizzard 共用的網站模板，屬於公司品牌，不是暗黑精神。版面不列為審查標準。

## 審查規則

### A. 光與暗（一代起的核心）
1. 大面積保持暗色，亮度只給焦點：標題、稀有物品、主要按鈕、目前所在位置。
2. 光要像光源：用 `text-shadow`、`box-shadow`、`radial-gradient` 做出發光或火光，不要整塊提高亮度。
3. 禁止淺色底的區塊或卡片。

### B. 哥德，不是友善
4. 不用大圓角（> 4px）、膠囊按鈕、霓虹色、粉嫩色、扁平多彩插畫風。例外：圓形的裝飾圖示與徽記（像印記、徽章）可以用 `border-radius: 50%`，按鈕與面板不適用。
5. 按鈕與面板是直角，要有份量（用材質、內陰影、漸層）。

### C. 材質與重量（四代古典大師、全系列框飾）
6. 用漸層和陰影做出體積，不用單一平塗色塊。
7. 厚重的材質邊框可以接受：金屬框、雕花分隔、角飾。
8. 細而扁平的裝飾線不可以：例如紅色左側直條、1px 彩色底線。這是現代 SaaS 的手法，不是暗黑。
   （這條同時滿足你「去裝飾色條」的偏好：要去掉的是扁平線條，不是厚重框飾。）

### D. 色彩紀律（四代「回歸黑暗」、三代反例）
9. 顏色只用 `web/src/style.css` 的 `:root` 變數，不寫死新色碼。
10. 低飽和。紅色代表血與危險，只能少量使用；紅字用 `--blood-text`（為了可讀性）。
11. 稀有度顏色是玩家的共同語言，不能挪作他用：暗金 `--rare-unique`、傳奇 `--rare-legendary`、神話 `--rare-mythic`。

### E. 字體
12. 標題用 `--font-title`（雕刻感襯線體），內文用 `--font-body`。不用圓體或手寫體。

## 出處

1. [Architects of Terror（Medium，轉述 Brevik、Schaefer 訪談，二手資料）](https://medium.com/@dlcraddock/architects-of-terror-how-blizzard-north-designed-the-ultimate-final-boss-in-diablo-and-diablo-2-c12d86cf20f)
2. [The origin of Diablo（Destructoid，《Stay Awhile and Listen》書摘）](https://www.destructoid.com/the-origin-of-diablo/)
3. [How Diablo 2 Evolved from Gothic Horror to Epic Fantasy（Shacknews）](https://shacknews.com/article/105720/how-diablo-2-evolved-from-gothic-horror-to-epic-fantasy)
4. [Original Diablo Dev Lukewarm on Diablo 3 Look（Tom's Hardware，Bill Roper）](https://www.tomshardware.com/news/diablo-blizzard-bill-roper-warcraft,7300.html)
5. [Art controversy（Diablo Wiki）](https://di.diablowiki.net/Art_controversy)
6. [Wilson talks Diablo III design（Kotaku）](https://kotaku.com/art-apocalypse-blizzards-wilson-talks-diablo-iii-desig-5031732)
7. [Diablo 4 feels "like a painting"（TechRadar）](https://techradar.com/features/diablo-4-feels-like-a-painting-thanks-to-its-classical-influences)
8. 官網：[D2R](https://diablo2.blizzard.com/zh-tw/)、[D3](https://diablo3.blizzard.com/zh-tw/)、[D4](https://diablo4.blizzard.com/zh-tw/)。一代沒有獨立官網，只有 [Blizzard 上架 GOG 新聞稿](https://news.blizzard.com/en-us/article/22887361/diablo-now-available-on-gog-com)
