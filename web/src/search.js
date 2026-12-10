// 搜尋用的正規化：遊戲字串偶有不換行空格（U+00A0，例 "Kilt of Blackwing"），一律當一般空格、不分大小寫
export const norm = s => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
export const matches = (k, ...fields) => !k || fields.some(s => norm(s).includes(k));
