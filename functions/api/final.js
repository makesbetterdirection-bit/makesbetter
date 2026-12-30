// /api/final — 코칭 최종 접수 선착순 세기. 저장: D1(DB) final_entries
// 개인정보는 저장하지 않는다: 기기에서 만든 무작위 id, 주제, 시각만 남긴다.
// GET  → { ok, total, used, left }
// POST { id, topic }            → 자리 잡기. { ok:true, left } | { ok:false, full:true }
// POST { id, release:true }     → 메일 접수가 실패했을 때 잡은 자리 되돌리기
const TOTAL = 50;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export async function onRequest({ request, env }) {
  const db = env.DB;
  if (!db) return json({ ok: false, err: "no DB binding" }, 500);
  await db.prepare("CREATE TABLE IF NOT EXISTS final_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, who TEXT UNIQUE, topic TEXT, at INTEGER)").run();
  const count = async () => ((await db.prepare("SELECT COUNT(*) AS n FROM final_entries").first()) || {}).n || 0;
  if (request.method === "POST") {
    const o = await request.json().catch(() => ({}));
    const who = String(o.id || "");
    if (!/^[0-9a-z]{16,40}$/.test(who)) return json({ ok: false, err: "bad id" }, 400);
    if (o.release) {
      await db.prepare("DELETE FROM final_entries WHERE who = ?").bind(who).run();
      const n = await count();
      return json({ ok: true, total: TOTAL, used: n, left: Math.max(0, TOTAL - n) });
    }
    const had = await db.prepare("SELECT id FROM final_entries WHERE who = ?").bind(who).first();
    if (!had) {
      if ((await count()) >= TOTAL) return json({ ok: false, full: true, total: TOTAL, used: TOTAL, left: 0 });
      const topic = String(o.topic || "").replace(/[^a-z]/g, "").slice(0, 8);
      await db.prepare("INSERT OR IGNORE INTO final_entries (who, topic, at) VALUES (?, ?, ?)").bind(who, topic, Date.now()).run();
    }
    const n = await count();
    return json({ ok: true, total: TOTAL, used: n, left: Math.max(0, TOTAL - n) });
  }
  const n = await count();
  return json({ ok: true, total: TOTAL, used: n, left: Math.max(0, TOTAL - n) });
}
