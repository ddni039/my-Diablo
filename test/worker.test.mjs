// 執行：node test/worker.test.mjs
// Worker 的留言驗證、Turnstile、新聞過濾、/api/* 404；用假的 env 與假的 fetch，不連網
import assert from "node:assert/strict";
import worker from "../src/index.js";

const inserts = [];
const stmt = { bind(...a) { inserts.push(a); return stmt; }, run: async () => ({}), all: async () => ({ results: [] }), first: async () => null };
const env = { DB: { prepare: () => stmt }, ASSETS: { fetch: async () => new Response("html") }, TURNSTILE_SECRET: "s" };
const post = (body) => worker.fetch(new Request("https://x/api/messages", { method: "POST", body }), env);
const json = (o) => JSON.stringify(o);
const realFetch = globalThis.fetch;
const mockFetch = (fn) => { globalThis.fetch = fn; };
const warns = [], realWarn = console.warn;
console.warn = (m) => warns.push(m);

try {
  assert.equal((await post("not json")).status, 400, "非 JSON");
  assert.equal((await post("[]")).status, 400, "陣列");
  assert.equal((await post(json({ name: ["a"], body: "b", token: "t" }))).status, 400, "欄位是陣列");
  assert.equal((await post(json({ name: "a", body: "   ", token: "t" }))).status, 400, "純空白");

  mockFetch(async () => { throw new Error("down"); });
  assert.equal((await post(json({ name: "a", body: "b", token: "t" }))).status, 403, "Turnstile 丟錯");

  mockFetch(async () => Response.json({ success: true }));
  const ok = await post(json({ name: " a ", body: "b", token: "t" }));
  assert.deepEqual(await ok.json(), { ok: true });
  assert.deepEqual(inserts.at(-1), ["a", "b"], "寫入前要去空白");

  const typo = await worker.fetch(new Request("https://x/api/typo"), env);
  assert.equal(typo.status, 404);
  assert.equal((await worker.fetch(new Request("https://x/other"), env)).status, 200, "非 API 走 ASSETS");

  const put = await worker.fetch(new Request("https://x/api/visitors", { method: "PUT" }), env);
  assert.equal(put.status, 405, "visitors 只收 GET/POST");
  assert.equal(put.headers.get("Allow"), "GET, POST");
  for (const method of ["GET", "POST"]) {
    const v = await worker.fetch(new Request("https://x/api/visitors", { method }), env);
    assert.deepEqual(await v.json(), { visitors: 0 }, `visitors ${method}`);
  }
  assert.equal(typo.headers.get("X-Content-Type-Options"), "nosniff", "/api 回應帶 nosniff");

  const card = (href) => `<a class="news-card-link" href="${href}"></a><blz-image slot="media" src="https://i/a.png" alt="t">`;
  mockFetch(async () => new Response(card("javascript:alert(1)") + card("/zh-tw/x")));
  const news = await (await worker.fetch(new Request("https://x/api/news"), env)).json();
  assert.deepEqual(news.map(n => n.url), ["https://news.blizzard.com/zh-tw/x"]);

  mockFetch(async () => { throw new Error("down"); });
  const bad = await worker.fetch(new Request("https://x/api/news"), env);
  assert.deepEqual(await bad.json(), []);
  assert.equal(bad.headers.get("Cache-Control"), null, "空結果不帶長快取");

  // 頻率限制：被擋回 429，且不碰 Turnstile 與 D1 寫入；GET 不呼叫 limiter
  let calls = 0, prepares = 0, fetches = 0;
  const limiterEnv = (success) => ({
    ...env,
    DB: { prepare: (...a) => { prepares++; return env.DB.prepare(...a); } },
    VISITOR_LIMITER: { limit: async () => { calls++; return { success }; } },
    MESSAGE_LIMITER: { limit: async () => { calls++; return { success }; } }
  });
  mockFetch(async () => { fetches++; return Response.json({ success: true }); });
  const blocked = limiterEnv(false);
  for (const path of ["visitors", "messages"]) {
    const r = await worker.fetch(new Request(`https://x/api/${path}`, { method: "POST", body: json({ name: "a", body: "b", token: "t" }) }), blocked);
    assert.equal(r.status, 429, `${path} 被限制`);
    assert.equal(r.headers.get("Retry-After"), "60");
    assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff", `${path} 429 帶 nosniff`);
  }
  assert.deepEqual([prepares, fetches], [0, 0], "被限制時不碰 DB 與 Turnstile");
  const passed = limiterEnv(true);
  assert.equal((await worker.fetch(new Request("https://x/api/visitors", { method: "POST" }), passed)).status, 200);
  assert.equal((await worker.fetch(new Request("https://x/api/messages", { method: "POST", body: json({ name: "a", body: "b", token: "t" }) }), passed)).status, 200);
  calls = 0;
  await worker.fetch(new Request("https://x/api/visitors"), blocked);
  await worker.fetch(new Request("https://x/api/messages"), blocked);
  assert.equal(calls, 0, "GET 不限制");
  assert.equal((await worker.fetch(new Request("https://x/api/visitors", { method: "POST" }), env)).status, 200, "沒有 binding 照常放行");
  // 警告按名稱各一次（模組層狀態無法重設，從檔案開頭收集，只斷言兩個名稱都出現過）
  for (const n of ["VISITOR_LIMITER", "MESSAGE_LIMITER"]) assert.ok(warns.some((m) => m.includes(n)), `${n} 缺失有警告`);
} finally {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
}
console.log("worker ok");
