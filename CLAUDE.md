# 작업 규칙 (이 저장소)

## 배당 화면 — 반드시 지킬 것 (2026-12-31 대표 지시)

배당 데이터(studio/dividends.json · dividends.js)를 읽는 화면은 세 곳이다. 하나를 고치면 셋 다 같이 본다.

| 화면 | 파일 | 짧은 주소 |
|---|---|---|
| Studio 다음 배당 | studio/index.html | mbkr.my/studio |
| 중간배당 안내 | monthly/index.html | mbkr.my/monthly1 |
| 월말배당 안내 | monthly/end.html | mbkr.my/monthly2 |

카톡 썸네일 제목(og:title)은 scripts/update_monthly_og.py 가 같은 규칙으로 바꾼다. 페이지 규칙을 바꾸면 이 스크립트도 같이 바꾼다.

1. 배당 화면·데이터·썸네일 스크립트를 고치면 완료를 알리기 전에 `python3 scripts/check_div_pages.py --days 40` 을 돌려 통과를 확인한다.
2. 검사 규칙
   - R1 금액이 들어온 회차 중 기준일이 지난 가장 최근 회차보다 옛 달을 보여 주지 않는다.
   - R2 금액이 하나도 없는 회차를 보여 주지 않는다(금액 있는 회차가 있을 때).
   - R3 앞으로 지급일이 있는데 Studio Next payment 를 '공시 전'으로 비우지 않는다.
   - R4 monthly 카톡 썸네일 제목의 월은 화면의 월과 같다.
3. `est`(예정)는 날짜를 규칙으로 계산했다는 뜻일 뿐이다. 금액(`amt`)이 있으면 그 회차는 나온 것으로 본다.
4. 월말배당은 기준일이 말일이고 지급은 다음 달 초다. 화면을 볼 때 월말~다음 달 5일 구간을 꼭 확인한다.
5. GitHub 워크플로 「배당 화면 검사」가 매일 두 번 같은 검사를 돌리고, 실패하면 메일이 간다.
