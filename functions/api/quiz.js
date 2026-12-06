// /api/quiz — 퀴즈 참여 등록 (Netlify Forms 대신). 저장: D1(DB) quiz_entries
// GET /api/quiz?key=관리자키 → 전체 목록(JSON). 관리자 키는 초대 이벤트와 같음.
const ADMIN_HASH = "4fac70b63fc7034f6813f1bfbc68d93c8bac5a1b18523993f471a4f37cc24bc9";
// 퀴즈 순위 확인 전용 키 (/quiz/rank/) — 이름·점수·번호 뒤 4자리만 볼 수 있음
const RANK_HASH = "e7e8a9495215d6f65d3f0eb98eb810b56911d2c1bd132ead67b68d01a16caa23";
async function sha(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export async function onRequest({ request, env }) {
  const db = env.DB;
  if (!db) return json({ ok: false, err: "no DB binding" }, 500);
  await db.prepare("CREATE TABLE IF NOT EXISTS quiz_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, form TEXT, at INTEGER, data TEXT)").run();
  if (request.method === "POST") {
    const ct = request.headers.get("content-type") || "";
    let o = {};
    if (ct.includes("json")) o = await request.json().catch(() => ({}));
    else { const f = new URLSearchParams(await request.text()); for (const [k, v] of f) o[k] = String(v).slice(0, 200); }
    if (o["bot-field"]) return json({ ok: true });
    const form = String(o["form-name"] || "quiz").slice(0, 40);
    delete o["bot-field"];
    await db.prepare("INSERT INTO quiz_entries (form, at, data) VALUES (?, ?, ?)").bind(form, Date.now(), JSON.stringify(o)).run();
    return json({ ok: true });
  }
  const url = new URL(request.url);
  const kh = await sha(url.searchParams.get("key") || "");
  if (kh !== ADMIN_HASH && kh !== RANK_HASH) return json({ ok: false, msg: "관리자 키가 맞지 않아요." }, 401);
  const { results } = await db.prepare("SELECT id, form, at, data FROM quiz_entries ORDER BY id").all();
  const all = results.map((r) => ({ ...r, data: JSON.parse(r.data) }));
  if (kh === ADMIN_HASH) return json({ ok: true, entries: all });
  // 순위 확인 키: 이름·답·제출 시각과 번호 뒤 4자리만 (전체 번호는 주지 않음)
  const out = [];
  for (const r of all) {
    const d = r.data, ph = String(d.phone || "").replace(/[^0-9]/g, "");
    const o = { name: d.name || "", phone: ph.slice(-4), pid: (await sha("mbq:" + ph)).slice(0, 16) };
    for (const k of Object.keys(d)) if (/^q\d+$/.test(k)) o[k] = d[k];
    out.push({ id: r.id, form: r.form, at: r.at, data: o });
  }
  return json({ ok: true, entries: out });
}
