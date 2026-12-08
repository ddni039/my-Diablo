const GA_ID = "G-AB12CD34EF"; // ← 換成你的評估 ID

// 載入 Google 的追蹤程式
const s = document.createElement("script");
s.async = true;
s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
document.head.appendChild(s);

window.dataLayer = window.dataLayer || [];
function gtag() { dataLayer.push(arguments); }
window.gtag = gtag;

gtag("js", new Date());
// 網址加上 ?ga_debug 時開啟偵錯模式，方便測試
gtag("config", GA_ID, location.search.includes("ga_debug") ? { debug_mode: true } : {});
