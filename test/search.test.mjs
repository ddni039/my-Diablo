// 執行：node test/search.test.mjs
import assert from "node:assert/strict";
import { norm, matches } from "../web/src/search.js";

assert.equal(norm("  Kilt of  Blackwing "), "kilt of blackwing");
assert.equal(norm(["A", "b"]), "a");                                  // 網址 ?q=a&q=b 是陣列
assert.ok(matches(norm("kilt of blackwing"), "Kilt of Blackwing"));  // 不換行空格
assert.ok(matches("", "任何東西"));                                        // 沒打關鍵字 = 全部符合
assert.ok(!matches("zzz", "Kilt of Blackwing", undefined));               // 欄位可為空
console.log("search ok");
