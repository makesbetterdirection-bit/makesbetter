// /d/<디렉터> — 디렉터 페이지. 페이지는 하나(/d/)이고 주소만 다름.
// 카카오톡 미리보기 카드: 디렉터 이름 · 썸네일(남/여)을 주소에 맞게 넣는다.
// ?by=이름 이 있으면 카드 제목에 보낸 사람 이름을 넣는다.
// lee1 = 현대자동차 DC 전환판(mbkr.my/leejoin1 에서 보낸 초대장). 제목·썸네일은 /d/lee 와 같고 설명만 「현대자동차 / 퇴직연금 DC & IRP 상담 신청」(11/26 밤)
const NAMES = { lee: "이종호", lee1: "이종호", oh: "오수현", byun: "변보라", hong: "홍민아", kang: "강소리", kimdh: "김다희", kimsy: "김상윤", sy: "김소연", jo: "조숙원", kimhh: "김현희", leejh: "이지훈", hwangbo: "황보순옥", parksh: "박성희", kimyj: "김윤정" };
const MALE = new Set(["lee", "lee1", "kimsy", "leejh"]);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const m = /^\/d\/([a-z0-9]+)\/?$/.exec(url.pathname);
  if (!m || !NAMES[m[1]]) return next();
  const k = m[1];
  const res = await env.ASSETS.fetch(new Request(new URL("/d/", url), request));
  const by = (url.searchParams.get("by") || "").replace(/\s+/g, "").slice(0, 10);
  // 디렉터 본인 사진 썸네일 — 본인이 보내는 /d/<코드>(by 없음)에만. 지인이 보낸 ?by=·현대차판·나머지 디렉터는 CASH FLOW DESIGN STUDIO 그대로
  // lee: JONGHO.LEE 사진(검정 배경·더블 수트, 12/3) · oh: SOOHYUN.OH 사진(12/2 밤) · kang: SOREE.KANG 사진(짙은 배경·남색 재킷, 12/3) · kimsy: SANGYUN.KIM 사진(12/3)
  const PHOTO = { lee: "lee-1211", oh: "oh-1202", kang: "kang-1203c", kimsy: "kimsy-1203", hwangbo: "hwangbo-1212", byun: "byun-1211", parksh: "parksh-1212b", kimyj: "kimyj-1214", sy: "sy-1216" };
  const img = `${url.origin}/d/og/${PHOTO[k] && !by ? PHOTO[k] : MALE.has(k) ? "m-1117" : "f-1117b"}.jpg`;
  const title = by ? `${esc(by)} 님이 보낸 초대장` : `${NAMES[k]} 디렉터의 초대장`;
  const desc = k === "lee1" ? "현대자동차\u2028퇴직연금 DC & IRP 상담 신청" : by ? `${NAMES[k]} 디렉터 · 메이크스베러` : "메이크스베러\u2028현금흐름을 디자인하다";
  return new HTMLRewriter()
    .on('meta[property="og:title"]', { element(e) { e.setAttribute("content", title); } })
    .on('meta[property="og:description"]', { element(e) { e.setAttribute("content", desc); } })
    .on('meta[property="og:image"]', { element(e) { e.setAttribute("content", img); } })
    .on("title", { element(e) { e.setInnerContent(title); } })
    .transform(res);
}
