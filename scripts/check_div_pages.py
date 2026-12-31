#!/usr/bin/env python3
"""
배당 화면 3곳(Studio 다음 배당 · monthly1 중간배당 · monthly2 월말배당)이
studio/dividends.json 과 맞게 보이는지, 오늘부터 앞으로 DAYS 일 동안 하루씩 날짜를 바꿔 가며 검사한다.

규칙 (하나라도 어기면 실패 → 워크플로 실패 메일)
  R1 monthly1/monthly2: 금액이 들어온 회차 중 기준일이 지난 가장 최근 회차보다 옛 달을 보여 주면 안 된다.
  R2 monthly1/monthly2: 보여 주는 회차는 금액이 하나라도 들어온 회차여야 한다(데이터에 금액 있는 회차가 있을 때).
  R4 monthly1/monthly2: 카톡 썸네일 제목(og:title)의 월이 화면의 회차 월과 같아야 한다(오늘 날짜에만 검사).
  R3 Studio Next payment: 앞으로 지급일이 데이터에 하나라도 있으면 '공시 전'으로 비워 두면 안 된다.

사용: 저장소 폴더에서  python3 scripts/check_div_pages.py [--days 40] [--base http://localhost:8765]
기본값은 이 폴더를 임시 서버로 띄워 검사한다. playwright(chromium) 필요.
"""
import argparse
import asyncio
import datetime as dt
import functools
import http.server
import json
import os
import sys
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KST = dt.timezone(dt.timedelta(hours=9))
CODES = {"mid": ["498400", "480030", "441640"], "end": ["494300", "0022T0", "332610", "473330"]}
STUDIO_SHOW = {"498400", "480030", "441640", "494300", "0022T0", "473330", "332610"}
PAGES = {"mid": "/monthly/", "end": "/monthly/end.html"}


def expected_floor(ev, cyc, day):
    """R1 기준: 금액이 있고 기준일이 지난 가장 최근 회차(ym)."""
    mine = [e for e in ev if e["cyc"] == cyc and e["code"] in CODES[cyc]]
    ok = sorted({e["ym"] for e in mine if e.get("amt") is not None and e["rec"] <= day})
    return ok[-1] if ok else None


def has_amount(ev, cyc, ym):
    return any(e["ym"] == ym and e["cyc"] == cyc and e["code"] in CODES[cyc] and e.get("amt") is not None for e in ev)


def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    h = functools.partial(Q, directory=ROOT)
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{s.server_port}"


MOCK = """(()=>{const T=%d;const D=Date;class F extends D{constructor(...a){super(...(a.length?a:[T]))}static now(){return T}};window.Date=F})()"""


async def run(base, days):
    from playwright.async_api import async_playwright
    data = json.load(open(os.path.join(ROOT, "studio", "dividends.json"), encoding="utf-8"))
    ev = data["ev"]
    today = dt.datetime.now(KST).date()
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for i in range(days + 1):
            d = today + dt.timedelta(days=i)
            iso = d.isoformat()
            ts = int(dt.datetime(d.year, d.month, d.day, 10, 0, tzinfo=KST).timestamp() * 1000)
            ctx = await b.new_context()
            await ctx.add_init_script(MOCK % ts)
            # 외부 요청(시세 등)은 막아 검사를 빠르고 일정하게
            await ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            pg = await ctx.new_page()
            for cyc, path in PAGES.items():
                await pg.goto(base + path, wait_until="load")
                await pg.wait_for_timeout(300)
                title = await pg.title()
                shown = await pg.evaluate("window.__YM||null")
                floor = expected_floor(ev, cyc, iso)
                if shown is None:
                    fails.append(f"{iso} {path}: 회차를 읽지 못함 (title={title})")
                    continue
                if floor and shown < floor:
                    fails.append(f"{iso} {path}: {shown} 표시 — 금액이 들어온 {floor} 회차보다 옛 달 (R1)")
                if i == 0:
                    og = await pg.evaluate("(document.querySelector('meta[property=\"og:title\"]')||{}).content||''")
                    if not og.startswith(f"{int(shown[5:7])}월"):
                        fails.append(f"{iso} {path}: 카톡 썸네일 제목 '{og}' ≠ 화면 {int(shown[5:7])}월 (R4)")
                if floor and not has_amount(ev, cyc, shown):
                    fails.append(f"{iso} {path}: {shown} 표시 — 금액 없는 회차 (R2)")
            await pg.goto(base + "/studio/", wait_until="load")
            await pg.wait_for_timeout(500)
            when = (await pg.evaluate("(document.querySelector('#nextCard .when')||{}).textContent||''")).strip()
            future = [e for e in ev if e["code"] in STUDIO_SHOW and e.get("pay") and e["pay"] > iso]
            if future and when.startswith("공시 전"):
                fails.append(f"{iso} /studio/: Next payment '공시 전' — 다음 지급일 {min(e['pay'] for e in future)} 이 데이터에 있음 (R3)")
            await ctx.close()
        await b.close()
    return fails


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=40)
    ap.add_argument("--base", default="")
    a = ap.parse_args()
    base = a.base or serve()
    fails = asyncio.run(run(base, a.days))
    if fails:
        print("배당 화면 검사 실패")
        for f in fails:
            print(" -", f)
        sys.exit(1)
    print(f"배당 화면 검사 통과: 오늘부터 {a.days}일, 3개 페이지")


if __name__ == "__main__":
    main()
