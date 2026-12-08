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
