// /m4s/<코드> — 고객별 Money 4 Square 확인서. 페이지는 /m4s/ 하나, 데이터는 /api/m4s 에서 읽음.
// 카톡 미리보기 제목에 고객 이름을 넣는다.
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const m = /^\/m4s\/([a-z0-9][a-z0-9-]{1,39})\/?$/.exec(url.pathname);
  if (!m || m[1] === "make" || m[1] === "report") return next();
  let name = "";
  try {
    const r = env.DB && await env.DB.prepare("SELECT data FROM m4s_links WHERE code=?").bind(m[1]).first();
    if (r) name = (JSON.parse(r.data).n || "").slice(0, 20);
  } catch (e) {}
  const res = await env.ASSETS.fetch(new Request(new URL("/m4s/", url), request));
  const title = (name ? name + "님 · " : "") + "M4S 기준 확인";
  return new HTMLRewriter()
    .on('meta[property="og:title"]', { element(e) { e.setAttribute("content", title); } })
    .on("title", { element(e) { e.setInnerContent(title + " | MAKESBETTER"); } })
    .transform(res);
}
