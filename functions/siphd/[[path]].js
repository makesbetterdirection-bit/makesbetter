// /siphd — 현대자동차 퇴직연금 DC 전환 & IRP 이전 코칭 신청서로 바로 가는 주소 (12/8, mbkr.my/leedc).
// 페이지는 /sip/ 그대로(주소를 보고 담당 이종호·현대차판으로 열림). 카톡 미리보기 카드만 바꾼다.
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (!/^\/siphd\/?$/.test(url.pathname)) return next();
  const res = await env.ASSETS.fetch(new Request(new URL("/sip/", url), request));
  const title = "한국투자증권.이종호FC";
  const desc = "현대자동차 퇴직연금 DC & IRP 상담 신청";
  const img = url.origin + "/d/og/lee-1203.jpg";
  return new HTMLRewriter()
    .on('meta[property="og:title"]', { element(e) { e.setAttribute("content", title); } })
    .on('meta[property="og:description"]', { element(e) { e.setAttribute("content", desc); } })
    .on('meta[property="og:image"]', { element(e) { e.setAttribute("content", img); } })
    .on('meta[property="og:url"]', { element(e) { e.setAttribute("content", url.origin + "/siphd"); } })
    .on("title", { element(e) { e.setInnerContent(title); } })
    .transform(res);
}
