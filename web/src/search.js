// 搜尋用的正規化：遊戲字串偶有不換行空格（U+00A0，例 "Kilt of Blackwing"），一律當一般空格、不分大小寫
// 網址 query 重複參數時是陣列（?q=a&q=b），取第一個值
export const norm = s => ([s].flat()[0] ?? "").replace(/\s+/g, " ").trim().toLowerCase();
export const matches = (k, ...fields) => !k || fields.some(s => norm(s).includes(k));
