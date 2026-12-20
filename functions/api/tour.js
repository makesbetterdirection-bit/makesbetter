// /api/tour — 원앤식스 2027 메이크스 투어(희망 여행지·투표) · 1&6 데이 담당자 일정. 저장: D1(DB) tour_kv
// GET  /api/tour                         → { ok, proposals, votes, days }
// POST /api/tour {op:"put"|"del", kind, id, data}
//   proposals/<이름> : { place, why, plan }     한 사람당 한 곳 (다시 올리면 수정)
//   votes/<이름>     : { to: <제안자 이름> }     한 사람당 한 표
//   days/<01~12>     : { type, date, program }  담당자 두 달씩
//   feedback/<대상>_<이름> : { text }  대상 = 01~12(1&6 데이) · trip1 · trip2 (한 사람당 대상별 한 개, 다시 쓰면 수정)
const MEMBERS = ["오수현", "강소리", "김상윤", "변보라", "홍민아", "이종호", "김다희"];
const OWNER = { "01": "오수현", "02": "오수현", "03": "강소리", "04": "강소리", "05": "김상윤", "06": "김상윤",
  "07": "변보라", "08": "변보라", "09": "홍민아", "10": "홍민아", "11": "이종호", "12": "이종호" };
const TYPES = ["play", "study", "plus"];
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const txt = (s, n) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

function clean(kind, id, d) {
  d = d || {};
  if (kind === "proposals") {
    if (!MEMBERS.includes(id)) return null;
    const place = txt(d.place, 40);
    if (!place) return null;
    return { name: id, place, why: txt(d.why, 80), plan: txt(d.plan, 300) };
  }
  if (kind === "votes") {
    if (!MEMBERS.includes(id) || !MEMBERS.includes(d.to)) return null;
    return { to: d.to };
  }
  if (kind === "days") {
    if (!OWNER[id]) return null;
    const date = /^2027-\d\d-\d\d$/.test(d.date || "") && d.date.slice(5, 7) === id ? d.date : "";
    return { type: TYPES.includes(d.type) ? d.type : "", date, program: txt(d.program, 60), by: OWNER[id] };
  }
  if (kind === "feedback") {
    const [target, name] = id.split("_");
    if (!(OWNER[target] || target === "trip1" || target === "trip2") || !MEMBERS.includes(name)) return null;
    const text = txt(d.text, 200);
    if (!text) return null;
    return { target, name, text };
  }
  return null;
}

export async function onRequest({ request, env }) {
  const db = env.DB;
  if (!db) return json({ ok: false, err: "no DB binding" }, 500);
  await db.prepare("CREATE TABLE IF NOT EXISTS tour_kv (kind TEXT NOT NULL, id TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, id))").run();

  if (request.method === "POST") {
    const o = await request.json().catch(() => ({}));
    const kind = String(o.kind || ""), id = String(o.id || "");
    if (o.op === "del") {
      if (!["proposals", "votes", "days", "feedback"].includes(kind)) return json({ ok: false }, 400);
      await db.prepare("DELETE FROM tour_kv WHERE kind = ? AND id = ?").bind(kind, id).run();
      if (kind === "proposals") await db.prepare("DELETE FROM tour_kv WHERE kind = 'votes' AND json_extract(v, '$.to') = ?").bind(id).run();
      return json({ ok: true });
    }
    const data = clean(kind, id, o.data);
    if (!data) return json({ ok: false, msg: "입력값을 확인해 주세요." }, 400);
    const at = Date.now();
    await db.prepare("INSERT INTO tour_kv (kind, id, v, at) VALUES (?, ?, ?, ?) ON CONFLICT(kind, id) DO UPDATE SET v = excluded.v, at = excluded.at")
      .bind(kind, id, JSON.stringify({ ...data, ts: at }), at).run();
    return json({ ok: true, ts: at });
  }

  const { results } = await db.prepare("SELECT kind, id, v FROM tour_kv").all();
  const out = { ok: true, proposals: {}, votes: {}, days: {}, feedback: {} };
  for (const r of results) { try { if (out[r.kind]) out[r.kind][r.id] = JSON.parse(r.v); } catch (e) {} }
  return json(out);
}
