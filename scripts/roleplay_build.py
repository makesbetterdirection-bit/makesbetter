#!/usr/bin/env python3
"""MORE & MORE 롤플레이 페이지 생성기.

roleplay/weeks.json 하나만 고치고 이 스크립트를 돌리면
  - roleplay/index.html        : 고정 주소(이번 주 회차 + 누적 기록)
  - roleplay/<id>/index.html   : 회차별 페이지(카톡 미리보기 포함)
  - roleplay/<id>/og.png       : 회차별 썸네일 (--og 옵션, playwright 필요)
가 다시 만들어진다. 회차를 지우지 않으므로 기록은 계속 누적된다.

새 회차 추가: weeks 배열 끝에 항목 추가 → 실행 → 커밋.
평가 정리: 해당 회차 result 채움 → 실행 → 커밋.
  result 형식: {"people":[{"name":"홍민아","good":4,"bad":1}], "summary":"종합 평가 문장"}
  판정: 좋다 >= 나쁘다 이면 PASS.
"""
import html, json, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'roleplay')
SITE = 'https://calc.makesbetter.co.kr/roleplay'
HOOK = ['']
FONT = os.environ.get('PRETENDARD', '/tmp/node_modules/pretendard/dist/public/static')
E = html.escape

CSS = """
/* 학습노트 기준: 2027 Aqua Splash 지배색 + 남색 글자, 체리는 한 곳만, 순백·900 굵기 미사용 */
:root{color-scheme:light;--bg:#F0F8FF;--card:#F8F8FF;--ink:#121A24;--sub:#4A5663;--aqua:#85CED1;--aqua2:#D6EEEF;--cherry:#8E0007;--line:#C9DDE0}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif;word-break:keep-all}
.hero{background:var(--aqua);padding:30px 18px 28px}
.hero .in,.wrap{max-width:560px;margin:0 auto}
.wrap{padding:6px 18px 48px}
.logo{font-weight:800;font-size:15px;letter-spacing:.5px}
.hook{font-size:clamp(27px,7.4vw,34px);font-weight:800;line-height:1.3;margin:12px 0 10px;text-wrap:balance}
.date{display:inline-block;background:var(--cherry);color:var(--bg);border-radius:999px;padding:3px 12px;font-size:14px;font-weight:700}
.sub{color:var(--sub);font-size:15px;margin:0}
.step{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px;margin-top:12px}
.n{display:inline-block;background:var(--ink);color:var(--bg);border-radius:999px;padding:3px 12px;font-size:14px;font-weight:700;margin-bottom:8px}
.n.o{background:transparent;color:var(--ink);border:1.5px solid var(--ink)}
.step h2{font-size:20px;margin:0 0 6px}.step p{margin:0;font-size:16px}
.topic{font-size:clamp(22px,6vw,27px);font-weight:800;line-height:1.35;margin:4px 0 10px}
.goal{border-left:4px solid var(--aqua);padding-left:12px;font-size:16px}
.nx{display:grid;gap:10px;margin-top:12px}
.nx div{border-radius:12px;background:var(--aqua2);padding:12px 14px;font-size:15.5px}
.nx b{display:block;font-size:14px;margin-bottom:2px}
.nx ol{padding-left:20px;margin:4px 0 0}.nx li{margin-bottom:4px}
.go{display:flex;align-items:center;justify-content:center;margin-top:14px;min-height:60px;border-radius:16px;background:var(--ink);color:var(--bg);font-size:19px;font-weight:800;text-decoration:none}
.go.o{background:transparent;color:var(--ink);border:1.5px solid var(--ink);min-height:48px;font-size:16px;font-weight:700}
.res{display:grid;gap:8px;margin-top:10px}
.row{display:flex;justify-content:space-between;align-items:center;gap:8px;border-radius:12px;background:var(--aqua2);padding:10px 14px;font-size:16px}
.pass{font-weight:800}.again{color:var(--sub);font-weight:700}
.arch a{display:block;text-decoration:none;color:inherit;border-radius:12px;background:var(--aqua2);padding:12px 14px;margin-top:8px}
.arch a b{display:block;font-size:16px}.arch a span{font-size:14px;color:var(--sub)}
table{width:100%;border-collapse:collapse;font-size:15px;margin-top:8px}
th,td{padding:8px 4px;border-bottom:1px solid var(--line);text-align:right}th{font-size:13px;color:var(--sub);font-weight:600}
th:first-child,td:first-child{text-align:left}
.foot{text-align:center;margin-top:24px;font-weight:800}
"""

def hero(hook, sub, date=None):
    d = f'<span class="date">{E(date)}</span>' if date else ''
    return (f'<header class="hero"><div class="in"><div class="logo">MORE &amp; MORE 롤플레이 · 원앤식스</div>'
            f'<div class="hook">{E(hook)}</div>{d}{"<p class=sub style=margin-top:8px>"+E(sub)+"</p>" if sub else ""}</div></header>\n<div class="wrap">\n')

def head(title, desc, og, url):
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta property="og:type" content="website">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:image" content="{og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="{url}">
<title>{E(title)} | MAKESBETTER</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/pretendard.css">
<style>{CSS}</style>
</head>
<body>
"""

TAIL = '<p class="foot">MORE &amp; MORE</p>\n</div>\n</body>\n</html>\n'

def stats(w):
    r = w.get('result') or {}
    ppl = r.get('people') or []
    return ppl, sum(p.get('good', 0) for p in ppl), sum(p.get('pass', p.get('good', 0) >= p.get('bad', 0)) for p in ppl)

def detail(w):
    flow = ''.join(f'<li>{E(s)}</li>' for s in w['flow'])
    return (f'<div class="nx"><div><b>상황</b>{E(w["situation"])}</div>'
            f'<div><b>목표</b>{E(w["goal"])}</div>'
            f'<div><b>시연 흐름</b><ol>{flow}</ol></div>'
            f'<div><b>준비물</b>{E(w["prep"])}</div></div>')

def week_page(w, nxt, form):
    out = head(w['hook'], f'MORE & MORE 롤플레이 · {w["label"]} · {w["topic"]}', f'{SITE}/{w["id"]}/og.png?v=2', f'{SITE}/{w["id"]}/')
    out += hero(w['hook'], '', w['label'])
    out += (f'<div class="step"><span class="n">1 · 주제 오픈</span><div class="topic">{E(w["topic"])}</div>'
            f'<p class="goal">{E(w["scene"])}</p>{detail(w)}</div>\n')
    out += ('<div class="step"><span class="n">2 · 시연</span><h2>한 명씩 시연하고, 나머지는 듣습니다.</h2>'
            '<p>시연이 모두 끝날 때까지 평가는 하지 않습니다.</p></div>\n')
    out += (f'<div class="step"><span class="n">3 · 평가 시간</span><h2>"{E(w["criterion"])}"</h2>'
            '<p>시연자마다 한 번씩, 좋다 또는 나쁘다와 이유를 익명으로 남깁니다.</p>'
            f'<a class="go" href="{form}">평가하기</a></div>\n')
    ppl, g, pc = stats(w)
    if ppl:
        rows = ''.join(f'<div class="row"><span>{E(p["name"])}</span><span>좋다 {p.get("good",0)} · 나쁘다 {p.get("bad",0)} '
                       + ('<span class="pass">PASS</span>' if p.get('good',0) >= p.get('bad',0) else '<span class="again">한 번 더</span>')
                       + '</span></div>' for p in ppl)
        summ = (w.get('result') or {}).get('summary', '')
        out += f'<div class="step"><span class="n">4 · 평가 결과</span>{"<p>"+E(summ)+"</p>" if summ else ""}<div class="res">{rows}</div></div>\n'
    else:
        out += '<div class="step"><span class="n o">4 · 평가 결과</span><p>미팅이 끝나면 대표님이 정리해 이곳에 기록합니다.</p></div>\n'
    if nxt:
        out += (f'<div class="step" style="border-style:dashed"><span class="n o">다음 주 예고 · {E(nxt["label"])}</span>'
                f'<p style="font-weight:700;margin-bottom:4px">{E(nxt["hook"])}</p><div class="topic" style="font-size:clamp(20px,5.5vw,24px)">{E(nxt["topic"])}</div><p>{E(nxt["scene"])}</p>'
                f'<a class="go o" href="{SITE}/{nxt["id"]}/">다음 주 주제 자세히 보기</a></div>\n')
    out += f'<a class="go o" href="{SITE}/">누적 기록 보기</a>\n'
    return out + TAIL

def hub(weeks, people):
    out = head(HOOK[0], 'MORE & MORE 롤플레이 · 이번 주 주제와 누적 기록', f'{SITE}/og.png?v=2', f'{SITE}/')
    out += hero(HOOK[0], '매주 목요일 · 주제 오픈 → 시연 → 익명 평가')
    data = json.dumps([{'id': w['id'], 'date': w['date'], 'label': w['label'], 'topic': w['topic'], 'scene': w['scene']} for w in weeks], ensure_ascii=False).replace('<', '\\u003c')
    first = weeks[0]
    out += (f'<div class="step" id="cur"><span class="n"><span id="cw">최근 회차</span> · <span id="cl">{E(first["label"])}</span></span>'
            f'<div class="topic" id="ct">{E(first["topic"])}</div><p id="cs">{E(first["scene"])}</p>'
            f'<a class="go" id="cg" href="{SITE}/{first["id"]}/">롤플레이 열기</a></div>\n'
            '<div class="step" id="nxt" style="border-style:dashed;display:none"><span class="n o">다음 회차 예고 · <span id="nl"></span></span>'
            '<div class="topic" id="nt" style="font-size:clamp(20px,5.5vw,24px)"></div><a class="go o" id="ng" href="#">자세히 보기</a></div>\n')
    items = ''
    for w in reversed(weeks):
        ppl, g, pc = stats(w)
        s = f'시연 {len(ppl)}명 · PASS {pc}명 · 좋다 {g}표' if ppl else '평가 정리 전'
        items += f'<a data-d="{w["date"]}" href="{SITE}/{w["id"]}/"><b>{E(w["label"])} · {E(w["topic"])}</b><span>{s}</span></a>'
    out += f'<div class="step arch"><span class="n">누적 기록</span>{items}</div>\n'
    agg = {p: {'w': 0, 'g': 0, 'b': 0, 'p': 0} for p in people}
    for w in weeks:
        for p in stats(w)[0]:
            a = agg.setdefault(p['name'], {'w': 0, 'g': 0, 'b': 0, 'p': 0})
            a['w'] += 1; a['g'] += p.get('good', 0); a['b'] += p.get('bad', 0); a['p'] += 1 if p.get('good', 0) >= p.get('bad', 0) else 0
    rows = ''.join(f'<tr><td>{E(n)}</td><td>{a["w"]}</td><td>{a["p"]}</td><td>{a["g"]}</td><td>{a["b"]}</td></tr>' for n, a in agg.items())
    out += f'<div class="step"><span class="n">사람별 누적</span><table><thead><tr><th>이름</th><th>시연</th><th>PASS</th><th>좋다</th><th>나쁘다</th></tr></thead><tbody>{rows}</tbody></table></div>\n'
    out += """<script>
{const W=%s;const d=new Date(),t=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
let i=0;W.forEach((w,k)=>{if(w.date<=t)i=k});const c=W[i],n=W[i+1],S='%s/';
const age=(new Date(t)-new Date(c.date))/864e5;document.getElementById('cw').textContent=age===0?'오늘':age<0?'다음 회차':age<7?'이번 주':'최근 회차';
document.getElementById('cl').textContent=c.label;document.getElementById('ct').textContent=c.topic;document.getElementById('cs').textContent=c.scene;document.getElementById('cg').href=S+c.id+'/';
document.querySelectorAll('.arch a[data-d]').forEach(a=>{if(a.dataset.d>t)a.style.display='none'});
if(n){document.getElementById('nxt').style.display='block';document.getElementById('nl').textContent=n.label;document.getElementById('nt').textContent=n.topic;document.getElementById('ng').href=S+n.id+'/';}}
</script>
""" % (data, SITE)
    return out + TAIL

def fmt(h):
    import re
    t = '<br>'.join(E(x) for x in h.split('|'))
    return re.sub(r'\[\[(.+?)\]\]', r'<u>\1</u>', t)

def og(path, hook, date):
    from playwright.sync_api import sync_playwright
    page = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:P;font-weight:700;src:url(file://{FONT}/Pretendard-Bold.otf)}}
@font-face{{font-family:P;font-weight:800;src:url(file://{FONT}/Pretendard-ExtraBold.otf)}}
*{{margin:0;box-sizing:border-box}}
body{{width:1200px;height:630px;font-family:P,sans-serif;background:#85CED1;color:#121A24;position:relative;overflow:hidden}}
.logo{{position:absolute;left:80px;top:64px;font-size:34px;font-weight:800;letter-spacing:1px}}
.hook{{position:absolute;left:80px;right:60px;top:160px;font-size:96px;font-weight:800;line-height:1.25;letter-spacing:-3px;white-space:nowrap}}
u{{text-decoration:none;background:linear-gradient(transparent 62%,#F0F8FF 62%,#F0F8FF 92%,transparent 92%)}}
.bot{{position:absolute;left:80px;bottom:60px;display:flex;align-items:center;gap:18px;font-size:30px;font-weight:700}}
.date{{background:#8E0007;color:#F0F8FF;border-radius:999px;padding:8px 24px}}
</style></head><body><div class="logo">MORE &amp; MORE 롤플레이</div><div class="hook">{fmt(hook)}</div>
<div class="bot">{'<span class="date">'+E(date)+'</span>' if date else ''}<span>원앤식스</span></div></body></html>"""
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
        tmp = path + '.html'; open(tmp, 'w', encoding='utf-8').write(page)
        pg = b.new_page(viewport={'width': 1200, 'height': 630}); pg.goto('file://' + os.path.abspath(tmp)); pg.wait_for_timeout(600)
        print('font', pg.evaluate("document.fonts.check('800 20px P')"))
        pg.screenshot(path=path); b.close(); os.remove(tmp)

def main():
    d = json.load(open(os.path.join(ROOT, 'weeks.json'), encoding='utf-8'))
    weeks = d['weeks']; HOOK[0] = d['hook']
    for i, w in enumerate(weeks):
        os.makedirs(os.path.join(ROOT, w['id']), exist_ok=True)
        open(os.path.join(ROOT, w['id'], 'index.html'), 'w', encoding='utf-8').write(week_page(w, weeks[i + 1] if i + 1 < len(weeks) else None, d['form']))
        if '--og' in sys.argv:
            og(os.path.join(ROOT, w['id'], 'og.png'), w.get('hook_og', w['hook']), w['label'])
    open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(hub(weeks, d['people']))
    if '--og' in sys.argv:
        og(os.path.join(ROOT, 'og.png'), d.get('hook_og', HOOK[0]), '매주 목요일')

if __name__ == '__main__':
    main()
