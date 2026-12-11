# Windows AI 연구기 무인 인계

D025·D027·D396·D407·D409·D414·D421, I263와 T139·T140·T151·T153·T157을 적용한다. 정본은 `design/master@79decbc`의 명령서다. 출발점은 연구 브랜치 `codex/ai-approved-pool-dec10@5e61c8e`, 배포 연구기 1.0.1, 정식 v0.407.0의 승인 D421 규칙이다. 연구기의 승인 v0.38.0 카드 및 편성 바이트는 검증된 `2952c1aa`와 일치한다. 이전 중지 기록의 SB, TF 고정 W, TF 생성 덱, GC의 네 원장을 읽어 SHA-256만 재검산했다. [승인 명령](https://github.com/Sonjuwan/card-duel/blob/79decbc/docs/design-master/orders/2026-12-11-ai-autonomous-handoff.md) · [기존 중지 기록](https://github.com/Sonjuwan/card-duel/blob/5e61c8e/docs/research/AI-RESEARCH-OPERATIONS.md#12-11-16시-사용자-요청으로-연구-일시-중지)

## 실제 실행 경로

1.0.1의 CMD 메뉴에서 1을 입력하면 `research-launch.mjs`가 선택된 설치본의 `research-session.ts`를 실행했다. 기존 파일럿이 대전을 실행하고 원장을 저장했으며, 초반 정해진 대진 이후 결과 크기로 덱·교차·독립 대진 유형을 제한적으로 골랐다. 코덱스는 개별 후보, 분석, 재생, 새 조건과 기점을 별도 스크립트로 정했다.

1.1.0에서 `START-APPROVED-RESEARCH.cmd`가 로컬 화면을 열고, [연구 시작]이 `research-launch.mjs → research-session.ts → research-autonomous.ts`로 이어진다. `research-match.ts`의 실제 대전과 기존 A/B/C/D를 사용한다. 실험 선택은 `research-planner.ts`, 동일 CPU·저점·상성별 짝비교는 `research-evidence.ts`가 담당한다. 프로그램은 외부 모델 호출 없이 실행된다.

## 자동 변경 범위

| 범위 | 허용된 조정 | 검증 |
| --- | --- | --- |
| A/B/C/D | D407·D409의 카드 역할 및 멀리건, 독립 드로우 표본화, 두 기능 결합 | 동일 카드·덱·상대·시드·선후공, 공통 D421·36노드 |
| 덱과 정책 | 법적 30장과 승인 카드 역할에 따른 기존 생성기, 생성 결과가 고정이면 비용·종류·역할이 가까운 합법 카드 한 장 교체 | A 고정 덱 효과, 고정 덱의 판단 효과, 네 칸 교차 및 상호작용 |
| 후속 대진 | 노출 재생, 새 개발 시드 보강, 새 덱·상성 전이, 단일 후보 독립 심사 | 첫 행동 차이, 멀리건 전 저점, 상성 퇴행, CPU·p95와 비교 구간 |

미승인 카드 법칙·새 수치 예외는 자동 변경 대상에 들어 있지 않다. 재생은 공개 상태에서 실제 행동이 갈린 원장 장면을 우선 사용한다. 같은 시드와 덱으로 재생한 결과는 신규 경기에서 제외한다. 두 좌석의 점수가 유효한 시드를 전체의 독립 단위로 세며, 저점은 미리 정한 멀리건 전 시작 패의 유효 좌석을 묶는다. 독립 후보별 검정은 한 번으로 제한하고 세 후보에 오류 예산을 나눈다. 전체 50묶음, 저점 30묶음, 16상성 각각 16묶음, 저점 하한 +2%p 초과 및 상성·시간·완주 조건을 함께 확인한다. 독립 결과는 후보 조정을 위한 자료에서 제외한다. 독립 기준을 만족한 연구 결과도 A를 자동 교체하지 않는다.

생성된 대진 계획은 부모 원장 해시, 후보 범위, 비교 대상, 예산·중지 조건, 양쪽 덱, 상대 A, 설정, 시드와 선후공을 고정한다. 각 경기 파일을 원자적으로 저장하고 키 순서를 재검산한다. 다음 계획은 부모 결과 파일이 저장된 뒤 작성한다. 실패로 다음 계획이 미작성 상태라면 저장된 부모 결과로부터 다시 결정한다. 같은 연구 코드로 업데이트한 경우 마지막 유효 경기부터 이어간다. 엔진·풀 변경은 새 연구 환경으로 분리한다. 호환되지 않는 연구 코드에서 기존 실험을 계속하려면 원래 패키지로 돌아간다. 이전 카드 환경과 덱·역할·정책·장면 정보는 남는다.

## 패키지와 검증 명령

Node.js 24를 설치한 Windows에서 ZIP을 풀고 `START-APPROVED-RESEARCH.cmd`를 실행한다. 로컬 화면에서 시간·CPU·실험 한도를 지정하고 [연구 시작]을 누른다. 저장 후 중지, 최신판·업데이트 검사와 롤백 경로는 패키지의 `RESEARCH-README.txt`에 있다. 사용자 장기 성능은 실제 기기에서 확인한다. [다운로드와 체크섬](https://github.com/Sonjuwan/card-duel/blob/codex/ai-autonomous-handoff/research-channel/latest.json)

```sh
node --test apps/server/test/research-planner.test.ts apps/server/test/research-update.test.mjs apps/server/test/approved-research.test.ts
node scripts/package-approved-research.mjs <새_패키지_폴더>
node scripts/verify-autonomous-research.mjs <압축_해제_폴더> <증거_폴더> <기존_1.0.1_폴더>
```
