// /f/<토큰> — 코칭 최종 접수(/db/final/) 짧은 주소. 주소는 그대로 두고 같은 페이지를 보여 준다.
// /f 만 쓰면 공통 링크(주제를 화면에서 고름).
// 토큰: 주제 1자(i·p·d·g) + 신청번호 4자 + 마감 4자 (+ x = 발송 시험). 풀이는 페이지가 한다.
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (!/^\/f(\/([0-9a-z]{9,10})?)?\/?$/i.test(url.pathname)) return next();
  return env.ASSETS.fetch(new Request(new URL("/db/final/", url), request));
}
