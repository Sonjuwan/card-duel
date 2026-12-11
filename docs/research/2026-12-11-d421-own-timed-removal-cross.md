# 공개 전장 정리와 자기 턴 종료 예정 제거의 독립 교차

I263, D396·D414·D421, 정식 v0.407.0의 D421과 승인 v0.38.0 기본·오리지널 403종을 사용한다. K의 자연 대진과 TD의 고정 A 흑마법사 대진은 서로 다른 덱·시드에서 판정했다. 두 효과가 같은 환경에서 얼마나 함께 개선되는지 보기 위해 네 정책을 새로 짝비교한다. [K 자연 대진 운영 기록](https://github.com/Sonjuwan/card-duel/blob/442c854/docs/research/AI-RESEARCH-OPERATIONS.md#12-11-0600-kst-재개-기준) · [TD 고정 A 완료](https://github.com/Sonjuwan/card-duel/blob/2a81115/docs/research/2026-12-11-d421-own-timed-removal-holdout.md#독립-검증-완료)

| 정책 | 상대 턴 시작의 공개 전장 정리 | 자기 턴 종료 예정 제거 |
| --- | --- | --- |
| P | 꺼짐 | 꺼짐 |
| K | 켜짐 | 꺼짐 |
| TO | 꺼짐 | 켜짐 |
| TD | 켜짐 | 켜짐 |

정책마다 같은 덱과 같은 대진을 제공한다. 흑마법사 네 유형마다 상대 9직업·네 유형에 세 시드를 배정한다. 네 유형에서 효과가 있는 주문을 덱에 두고 시작 패를 지정하거나 선별하지 않는다. D421·고정 A 상대·36노드·두 좌석, 신규 432묶음·3,456경기로 고정한다. 시드 기점은 `306108377`이다.

주 판정은 TD−P 전체 유효 420묶음 이상과 +3.00%p 이상, 95% 근사 하한 0 초과, 같은 CPU 유효 380묶음 이상 및 +1.50%p 이상, TD 총 CPU가 P의 110% 이하 및 결정 p95 50ms 이하다. 같은 CPU는 네 정책의 최소 총 CPU에 맞춘 완결 묶음을 사용한다. 묶음 표준편차 32%p 가정에서 표준오차는 약 1.54%p다. 실제 +4.40%p에서 전체 효과와 하한 기준을 함께 넘을 정규 근사 확률은 약 81%다. 보조 대비는 K−P, TO−P, TD−K, TD−TO와 짝비교 상호작용 `(TD−K)−(TO−P)`다. 전체 완주 후 한 번 판정한다. 흑마법사 밖 또는 정식 챔피언 승격은 별도 근거를 요구한다.

계획 SHA-256 `32c6aad5f0a1e49a0c1b21a9cabb5b8b19d489de95c228b0738b0479691ce13a`, 첫 경기 키 `ef5895e34a20c093dd3657ab181f4e772b90ed39f1c96c8cb3c121d2a74c27ac`다. 등록된 기존 25,065개 시드와 신규 432개는 겹치지 않는다.

```sh
node scripts/run-approved-hour-slot.mjs "$frozenCheckout" "$journal" "$approvedCatalog" "$approvedRoster"
node scripts/summarize-d421-study.mjs "$journal"
```
