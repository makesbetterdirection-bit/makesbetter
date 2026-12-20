/* 디렉터 링크 일시 중지 (12/21 대표 지시: 조숙원 · 이지훈 — 다시 요청할 때까지)
   되살리기: 아래 OFF 목록에서 지우면 즉시 복구된다. 공용 목록에서 뺀 이름은 저장소에서 "OFF-1221" 로 찾는다. */
const OFF = { jo: "조숙원", leejh: "이지훈" };

const CODES = Object.keys(OFF), NAMES = Object.values(OFF);
const PATH_RE = new RegExp(
  "^/(?:(?:d|s|p|user)/(?:" + CODES.join("|") + ")(?:/.*)?|(?:cash|pro|meta|sip)(?:" + CODES.join("|") + "))/?$", "i");

function blocked(url) {
  if (PATH_RE.test(url.pathname)) return true;
  const d = url.searchParams.get("d") || url.searchParams.get("dir") || "";
  return !!d && (CODES.includes(d.toLowerCase()) || NAMES.includes(d));
}

const PAGE = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>MAKESBETTER</title><meta property="og:title" content="MAKESBETTER"><meta property="og:description" content="현재 이용할 수 없는 링크입니다">
<style>html,body{margin:0;height:100%;background:#111214;color:#ECEAE4;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}
main{min-height:100%;display:grid;place-content:center;padding:32px 24px;text-align:center}
h1{font-size:20px;font-weight:600;margin:0 0 12px;letter-spacing:-.02em}p{margin:0;color:#9A978F;font-size:15px;line-height:1.6}
i{display:inline-block;width:6px;height:6px;border-radius:50%;background:#C8102E;margin-left:3px;vertical-align:2px}</style></head>
<body><main><h1>현재 이용할 수 없는 링크입니다<i></i></h1><p>메이크스베러 카카오톡 채널로 문의해 주세요.</p></main></body></html>`;

export async function onRequest(ctx) {
  try {
    if (blocked(new URL(ctx.request.url))) {
      return new Response(PAGE, { status: 403, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
  } catch (e) { /* 판단 실패 시 평소대로 */ }
  return ctx.next();
}
