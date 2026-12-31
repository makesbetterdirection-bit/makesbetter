#!/usr/bin/env python3
"""
그림자 계좌 병렬 비교 → studio/board/shadow.json

같은 날 같은 가격으로 다섯 방식을 동시에 기울이고, 겹치지 않는 5거래일(주간) 성과로 맞대결한다.
  기본 비중   : studio/weights.json 그대로
  자동 신호   : 그날 log.json 기록의 auto(강=2배, 중립=1배, 보류=0.5배)
  Claude 판단 : 그날 log.json 기록의 etf.tilt
  되돌림 5일  : 직전 5거래일 상대수익률 하위 2종 2배, 상위 2종 0.5배
  모멘텀 60일 : 직전 60거래일 수익률 상위 2종 2배, 하위 2종 0.5배

- 공식 비교 시작일 START(2027-01-04)부터 5거래일마다 한 번 기울이고 다음 5거래일 수익을 잰다(사전 등록, 규칙을 중간에 바꾸지 않는다).
  (2026-12-31 사용자 승인: 일일 판단 규칙을 바꿔(극단 공포 구간 11종 기본, 확신도 기록만, 약화 집계) 완료된 주가 없던 12/28 시작을 2027-01-04 로 다시 잡았다.)
- 참고용으로 BACK(2026-11-12, 자동 신호 기록 시작)부터 같은 방식으로 소급한 결과도 따로 싣는다.
- 초과 성과 = 방식의 가중 수익률 − 기본 비중 수익률(%p). 수익률은 분배금이 반영된 수정종가.
- 그 주 기울이는 날에 Claude 기록이 없으면 Claude·자동 신호 칸은 비운다(추정하지 않음).
"""
import json
import os
import statistics as st

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOARD = os.path.join(ROOT, "studio", "board")
START = "2027-01-04"
BACK = "2026-11-12"
H = 5
TILT = {"확대": 2, "기본": 1, "축소": 0.5}
AUTO = {"강": 2, "중립": 1, "보류": 0.5}
NAMES = ["기본 비중", "자동 신호", "Claude 판단", "되돌림 5일", "모멘텀 60일"]


def main():
    W = json.load(open(os.path.join(ROOT, "studio", "weights.json"), encoding="utf-8"))["weights"]
    px = json.load(open(os.path.join(BOARD, "prices.json"), encoding="utf-8"))["adj"]
    log = json.load(open(os.path.join(BOARD, "log.json"), encoding="utf-8"))["entries"]
    codes = list(W)
    dates = [d for d, _ in px[codes[0]]]
    V = {c: dict(px[c]) for c in codes}
    ent = {e["date"]: e for e in log if str(e.get("by", "")).startswith("Claude")}

    def ret(c, i, j):
        return (V[c][dates[j]] / V[c][dates[i]] - 1) * 100

    def rank_tilt(score, high_up=True):
        s = sorted(codes, key=lambda c: score[c], reverse=high_up)
        t = {c: 1 for c in codes}
        for c in s[:2]:
            t[c] = 2
        for c in s[-2:]:
            t[c] = 0.5
        return t

    def tilts(i):
        d = dates[i]
        e = ent.get(d)
        out = {"기본 비중": {c: 1 for c in codes}}
        if e and all(c in (e.get("auto") or {}) for c in codes):
            out["자동 신호"] = {c: AUTO[e["auto"][c]] for c in codes}
        if e:
            out["Claude 판단"] = {c: TILT[e["etf"][c]["call"]] for c in codes}
        if i >= 5:
            out["되돌림 5일"] = rank_tilt({c: ret(c, i - 5, i) for c in codes}, high_up=False)
        if i >= 60:
            out["모멘텀 60일"] = rank_tilt({c: ret(c, i - 60, i) for c in codes}, high_up=True)
        return out

    def wret(t, i, j):
        tw = sum(W[c] * t[c] for c in codes)
        return sum(W[c] * t[c] * ret(c, i, j) for c in codes) / tw

    def run(start):
        i0 = next((k for k, d in enumerate(dates) if d >= start), None)
        weeks = []
        if i0 is None:
            return weeks
        for i in range(i0, len(dates) - H, H):
            ts = tilts(i)
            base = wret(ts["기본 비중"], i, i + H)
            row = {"from": dates[i], "to": dates[i + H], "base_ret": round(base, 3), "excess": {}}
            for n in NAMES[1:]:
                row["excess"][n] = round(wret(ts[n], i, i + H) - base, 3) if n in ts else None
            weeks.append(row)
        return weeks

    def summary(weeks):
        s = {}
        for n in NAMES[1:]:
            v = [w["excess"][n] for w in weeks if w["excess"][n] is not None]
            s[n] = {"weeks": len(v), "cum": round(sum(v), 2) if v else None,
                    "mean": round(st.mean(v), 3) if v else None,
                    "win": sum(1 for x in v if x > 0),
                    "t": round(st.mean(v) / (st.stdev(v) / len(v) ** 0.5), 2) if len(v) > 2 and st.stdev(v) > 0 else None}
        b = [w["base_ret"] for w in weeks]
        s["기본 비중"] = {"weeks": len(b), "cum_ret": round(sum(b), 2) if b else None}
        return s

    official, back = run(START), run(BACK)
    out = {"about": "그림자 계좌 병렬 비교. scripts/board_shadow.py 가 계산한다. 손으로 고치지 않는다.",
           "start": START, "back_start": BACK, "horizon": H, "asof": dates[-1], "names": NAMES,
           "official": {"weeks": official, "summary": summary(official)},
           "backfill": {"weeks": back, "summary": summary(back)}}
    path = os.path.join(BOARD, "shadow.json")
    old = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
    new = json.dumps(out, ensure_ascii=False, indent=1)
    if new != old:
        open(path, "w", encoding="utf-8").write(new)
        print("shadow_changed=true")
    else:
        print("shadow_changed=false")
    for k, v in (("공식", out["official"]["summary"]), ("소급", out["backfill"]["summary"])):
        print(k, json.dumps(v, ensure_ascii=False))


if __name__ == "__main__":
    main()
