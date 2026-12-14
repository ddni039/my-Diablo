async function verifyTurnstile(token, secret, ip) {
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: form }
    );
    const data = await res.json();
    return data.success === true;
  } catch {
    return false; // 驗證服務暫時失敗，視為驗證失敗（403）
  }
}

const warned = new Set();

// 超過限制回 429，沒超過回 null；key 用來源 IP，沒有標頭也照樣限制（共用 "unknown"）
async function rateLimited(env, name, request) {
  const limiter = env[name];
  if (!limiter) {
    // ponytail: 刻意失敗開放：頻率限制屬於可用性保護、不是存取控制，缺設定時不該讓寫入 API 整個壞掉
    if (!warned.has(name)) { warned.add(name); console.warn(`找不到 ${name} binding，略過頻率限制`); }
    return null;
  }
  const { success } = await limiter.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
  if (success) return null;
  return Response.json({ error: "操作太頻繁，請稍後再試" }, { status: 429, headers: { "Retry-After": "60" } });
}

async function route(request, env) {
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
      if (request.method !== "GET" && request.method !== "POST") {
        return Response.json({ error: "不支援的方法" }, { status: 405, headers: { Allow: "GET, POST" } });
      }
      if (request.method === "POST") {
        const limited = await rateLimited(env, "VISITOR_LIMITER", request);
        if (limited) return limited;
      }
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
      const news = [];
      try {
        // cacheTtlByStatus：只快取成功回應，4xx/5xx 不快取
        const res = await fetch("https://news.blizzard.com/zh-tw/diablo4", {
          headers: { "User-Agent": "Mozilla/5.0" },
          cf: { cacheTtlByStatus: { "200-299": 1800, "400-599": 0 } }
        });
        const html = res.ok ? await res.text() : "";
        const re = /class="news-card-link" href="([^"]+)"[\s\S]*?<blz-image slot="media"[^>]*?src="([^"]+)" alt="([^"]*)"/g;
        const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
        const seen = new Set();
        for (const [, href, img, title] of html.matchAll(re)) {
          if (seen.has(href)) continue;
          seen.add(href);
          const link = new URL(href, "https://news.blizzard.com").href;
          // 只收 https:// 網址，擋掉被竄改的 javascript: 等協定
          if (!link.startsWith("https://") || !img.startsWith("https://")) continue;
          news.push({ title: unescape(title), img, url: link });
          if (news.length === 8) break;
        }
      } catch {
        news.length = 0;
      }
      // 空結果不帶長快取，避免暫時出錯讓首頁空白 30 分鐘
      return Response.json(news, news.length ? { headers: { "Cache-Control": "public, max-age=1800" } } : undefined);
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
      // 放在輸入驗證之前：連亂送的無效請求也算額度，且一定早於 Turnstile 與 D1 寫入
      const limited = await rateLimited(env, "MESSAGE_LIMITER", request);
      if (limited) return limited;
      let data;
      try {
        data = await request.json();
      } catch {
        return Response.json({ error: "請求格式錯誤" }, { status: 400 });
      }
      const { token } = data ?? {};
      const name = typeof data?.name === "string" ? data.name.trim() : "";
      const body = typeof data?.body === "string" ? data.body.trim() : "";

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

    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "找不到這個 API" }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    const res = await route(request, env);
    // 靜態資源的 headers 不可改（由 _headers 處理），只對 /api 回應補 nosniff
    if (new URL(request.url).pathname.startsWith("/api/")) res.headers.set("X-Content-Type-Options", "nosniff");
    return res;
  }
};
