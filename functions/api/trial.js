// /api/trial — 신입 플래너 프리미팅 체험 진행표. 저장: D1(DB) trial_kv
// POST {op:"join", name, data:"real"|"sample", agree:true}  → { ok, id }        참여 동의 · 진행표 만들기
// POST {op:"done", id, step}                                 → { ok, steps }     단계 완료 기록(처음 시각 유지)
// GET  ?id=<아이디>                                          → { ok, me }        내 진행표
// POST {op:"init", key}                                      → { ok }            관리 키 등록(키가 없을 때 한 번만)
// GET  ?list=1  (헤더 x-trial-key)                           → { ok, list }      전체 진행 현황(베러용)
// POST {op:"del", id, key}                                   → { ok }            진행표 지우기(베러용)
// 관리 키는 저장소에 두지 않고 D1 에만 있다(저장소가 공개라서).
// 카카오 알림톡을 붙일 때는 notify() 한 곳만 채우면 된다(참여 · 단계 완료가 모두 여기를 지난다).
const STEPS = ["invite", "open", "meta", "basic", "data", "pre", "back"];
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const txt = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
const ID_RE = /^[a-z0-9]{8,16}$/;

function newId() {
  const a = new Uint8Array(10); crypto.getRandomValues(a);
  return Array.from(a, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
}

// 알림톡 연결 자리. 딜러사 API 키를 Cloudflare 환경 변수에 넣고, 여기서 베러 휴대폰으로 보낸다.
// ev = { type: "join" | "done", name, step, data }  ·  지금은 메일(화면 쪽 EmailJS)로만 알린다.
async function notify(env, ev) { void env; void ev; }

export async function onRequest({ request, env, waitUntil }) {
  const db = env.DB;
  if (!db) return json({ ok: false, err: "no DB binding" }, 500);
  await db.prepare("CREATE TABLE IF NOT EXISTS trial_kv (kind TEXT NOT NULL, id TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, id))").run();
  const get = async (kind, id) => { const r = await db.prepare("SELECT v FROM trial_kv WHERE kind = ? AND id = ?").bind(kind, id).first(); try { return r ? JSON.parse(r.v) : null; } catch (e) { return null; } };
  const put = (kind, id, v) => db.prepare("INSERT INTO trial_kv (kind, id, v, at) VALUES (?, ?, ?, ?) ON CONFLICT(kind, id) DO UPDATE SET v = excluded.v, at = excluded.at").bind(kind, id, JSON.stringify(v), Date.now()).run();
  const keyOk = async (k) => { const s = await get("admin", "key"); return !!(s && s.key && k && s.key === k); };
  const url = new URL(request.url);

  if (request.method === "POST") {
    const o = await request.json().catch(() => ({}));
    if (o.op === "join") {
      const name = txt(o.name, 20);
      if (!name || !["real", "sample"].includes(o.data) || o.agree !== true) return json({ ok: false, msg: "이름과 동의를 확인해 주세요." }, 400);
      const id = newId(), at = Date.now();
      await put("p", id, { name, data: o.data, at, steps: {} });
      waitUntil(notify(env, { type: "join", name, data: o.data }));
      return json({ ok: true, id });
    }
    if (o.op === "done") {
      const id = String(o.id || ""), step = String(o.step || "");
      if (!ID_RE.test(id) || !STEPS.includes(step)) return json({ ok: false }, 400);
      const me = await get("p", id);
      if (!me) return json({ ok: false, msg: "진행표를 찾을 수 없어요." }, 404);
      me.steps = me.steps || {};
      if (!me.steps[step]) {
        me.steps[step] = Date.now();
        await put("p", id, me);
        waitUntil(notify(env, { type: "done", name: me.name, step, data: me.data }));
      }
      return json({ ok: true, steps: me.steps });
    }
    if (o.op === "init") {
      const k = String(o.key || "");
      if (k.length < 20) return json({ ok: false }, 400);
      if (await get("admin", "key")) return json({ ok: false, msg: "이미 등록됨" }, 409);
      await put("admin", "key", { key: k });
      return json({ ok: true });
    }
    if (o.op === "del") {
      if (!(await keyOk(String(o.key || "")))) return json({ ok: false }, 403);
      const id = String(o.id || "");
      if (!ID_RE.test(id)) return json({ ok: false }, 400);
      await db.prepare("DELETE FROM trial_kv WHERE kind = 'p' AND id = ?").bind(id).run();
      return json({ ok: true });
    }
    return json({ ok: false }, 400);
  }

  if (url.searchParams.get("list")) {
    if (!(await keyOk(request.headers.get("x-trial-key") || ""))) return json({ ok: false }, 403);
    const { results } = await db.prepare("SELECT id, v FROM trial_kv WHERE kind = 'p' ORDER BY at DESC").all();
    const list = [];
    for (const r of results) { try { list.push({ id: r.id, ...JSON.parse(r.v) }); } catch (e) {} }
    return json({ ok: true, list });
  }
  const id = url.searchParams.get("id") || "";
  if (!ID_RE.test(id)) return json({ ok: false }, 400);
  const me = await get("p", id);
  if (!me) return json({ ok: false, msg: "진행표를 찾을 수 없어요." }, 404);
  return json({ ok: true, me: { name: me.name, data: me.data, at: me.at, steps: me.steps || {} } });
}
