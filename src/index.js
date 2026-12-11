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

    // 暗黑 4 最新消息：抓官方繁中新聞頁，取前 8 張卡片的圖、標題、連結
    if (url.pathname === "/api/news") {
      // ponytail: 直接解析官方頁面 HTML，官方改版就會抓不到（回空陣列），屆時改正規表示式
      const res = await fetch("https://news.blizzard.com/zh-tw/diablo4", {
        headers: { "User-Agent": "Mozilla/5.0" },
        cf: { cacheTtl: 1800, cacheEverything: true }
      });
      const html = res.ok ? await res.text() : "";
      const re = /class="news-card-link" href="([^"]+)"[\s\S]*?<blz-image slot="media"[^>]*?src="([^"]+)" alt="([^"]*)"/g;
      const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
      const seen = new Set(), news = [];
      for (const [, href, img, title] of html.matchAll(re)) {
        if (seen.has(href)) continue;
        seen.add(href);
        news.push({ title: unescape(title), img, url: new URL(href, "https://news.blizzard.com").href });
        if (news.length === 8) break;
      }
      return Response.json(news, { headers: { "Cache-Control": "public, max-age=1800" } });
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
