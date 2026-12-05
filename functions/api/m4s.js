// /api/m4s — Money 4 Square 확인 링크(고객별 짧은 주소) 데이터. 저장: D1(DB) m4s_links
// GET  /api/m4s?c=코드            → 그 고객 확인서 데이터(JSON)
// POST /api/m4s {key,code,data}   → 만들기·고치기 (관리자 키 필요)
// 고객 숫자는 D1 에만 있고 저장소(GitHub)에는 올리지 않는다.
const ADMIN_HASHES = new Set([
  "4fac70b63fc7034f6813f1bfbc68d93c8bac5a1b18523993f471a4f37cc24bc9", // 초대 이벤트 관리 키
  "e7e8a9495215d6f65d3f0eb98eb810b56911d2c1bd132ead67b68d01a16caa23"  // Money 4 Square 전용 키
]);
async function sha(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const CODE = /^[a-z0-9][a-z0-9-]{1,39}$/;
export async function onRequest({ request, env }) {
  const db = env.DB;
  if (!db) return json({ ok: false, err: "no DB binding" }, 500);
  await db.prepare("CREATE TABLE IF NOT EXISTS m4s_links (code TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)").run();
  const url = new URL(request.url);
  if (request.method === "POST" && url.searchParams.get("submit") === "1") {
    // 고객 제출 백업 — 메일이 안 가도 여기 남는다 (보기: 관리자 키로 GET ?subs=1)
    const o = await request.json().catch(() => ({}));
    const v = JSON.stringify(o);
    if (v.length > 20000) return json({ ok: false }, 400);
    await db.prepare("CREATE TABLE IF NOT EXISTS m4s_subs (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT, at INTEGER, data TEXT)").run();
    await db.prepare("INSERT INTO m4s_subs (code, at, data) VALUES (?, ?, ?)").bind(String(url.searchParams.get("c") || "").slice(0, 40), Date.now(), v).run();
    return json({ ok: true });
  }
  if (request.method === "GET" && url.searchParams.get("subs") === "1") {
    if (!ADMIN_HASHES.has(await sha(url.searchParams.get("key") || ""))) return json({ ok: false }, 401);
    await db.prepare("CREATE TABLE IF NOT EXISTS m4s_subs (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT, at INTEGER, data TEXT)").run();
    const { results } = await db.prepare("SELECT id, code, at, data FROM m4s_subs ORDER BY id DESC LIMIT 200").all();
    return json({ ok: true, subs: results.map((r) => ({ ...r, data: JSON.parse(r.data) })) });
  }
  if (request.method === "POST") {
    // 짧은 키라서 IP별로 1시간에 10번 틀리면 막는다
    const ip = request.headers.get("cf-connecting-ip") || "?";
    const hour = Math.floor(Date.now() / 3600000);
    await db.prepare("CREATE TABLE IF NOT EXISTS m4s_fail (ip TEXT, hour INTEGER, n INTEGER, PRIMARY KEY (ip, hour))").run();
    const f = await db.prepare("SELECT n FROM m4s_fail WHERE ip=? AND hour=?").bind(ip, hour).first();
    if (f && f.n >= 10) return json({ ok: false, msg: "여러 번 틀려서 1시간 동안 막혔어요." }, 429);
    const o = await request.json().catch(() => ({}));
    if (!ADMIN_HASHES.has(await sha(o.key || ""))) {
      await db.prepare("INSERT INTO m4s_fail (ip, hour, n) VALUES (?, ?, 1) ON CONFLICT(ip, hour) DO UPDATE SET n=n+1").bind(ip, hour).run();
      return json({ ok: false, msg: "관리자 키가 맞지 않아요." }, 401);
    }
    const code = String(o.code || "").toLowerCase();
    if (!CODE.test(code) || code === "make" || code === "report") return json({ ok: false, msg: "주소 코드는 영문 소문자·숫자·하이픈 2~40자" }, 400);
    if (o.delete) { await db.prepare("DELETE FROM m4s_links WHERE code=?").bind(code).run(); return json({ ok: true, deleted: code }); }
    const data = JSON.stringify(o.data || {});
    if (data.length > 20000) return json({ ok: false, msg: "too large" }, 400);
    await db.prepare("INSERT INTO m4s_links (code, data, at) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET data=excluded.data, at=excluded.at").bind(code, data, Date.now()).run();
    return json({ ok: true, url: url.origin + "/m4s/" + code });
  }
  const code = String(url.searchParams.get("c") || "").toLowerCase();
  if (!CODE.test(code)) return json({ ok: false }, 404);
  const r = await db.prepare("SELECT data FROM m4s_links WHERE code=?").bind(code).first();
  if (!r) return json({ ok: false }, 404);
  return json({ ok: true, data: JSON.parse(r.data) });
}
