async function verifyTurnstile(token, secret, ip) {
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    { method: "POST", body: form }
  );
  const data = await res.json();
  return data.success === true;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/hello") {
      return Response.json({
        message: "哈囉，這是從 Worker 回來的資料",
        time: new Date().toISOString(),
        country: request.cf?.country ?? "未知"
      });
    }

    // 訪客人數：POST 加一、GET 只讀；同一個瀏覽器只 POST 一次（前端用 localStorage 記住）
    if (url.pathname === "/api/visitors") {
      // ponytail: 表格在這裡自動建立，省掉一次手動建表；人數有人刻意灌就會灌，要防就改成依 IP 去重
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL DEFAULT 0)").run();
      if (request.method === "POST") {
        await env.DB
          .prepare("INSERT INTO counters (name, value) VALUES ('visitors', 1) ON CONFLICT(name) DO UPDATE SET value = value + 1")
          .run();
      }
      const row = await env.DB.prepare("SELECT value FROM counters WHERE name = 'visitors'").first();
      return Response.json({ visitors: row?.value ?? 0 });
    }

    // 讀取留言
    if (url.pathname === "/api/messages" && request.method === "GET") {
      const { results } = await env.DB
        .prepare("SELECT name, body, created_at FROM messages ORDER BY id DESC LIMIT 50")
        .all();
      return Response.json(results);
    }

    // 新增留言
    if (url.pathname === "/api/messages" && request.method === "POST") {
      const { name, body, token } = await request.json();

      if (!name || !body || name.length > 30 || body.length > 500) {
        return Response.json({ error: "名字最多 30 字、內容最多 500 字" }, { status: 400 });
      }

      const ip = request.headers.get("CF-Connecting-IP");
      if (!(await verifyTurnstile(token, env.TURNSTILE_SECRET, ip))) {
        return Response.json({ error: "人機驗證失敗，請重試" }, { status: 403 });
      }

      await env.DB
        .prepare("INSERT INTO messages (name, body) VALUES (?, ?)")
        .bind(name, body)
        .run();
      return Response.json({ ok: true });
    }

    return env.ASSETS.fetch(request);
  }
};
