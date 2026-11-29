# 기준 자료 및 확인 범위
2026-11-29 GitHub 조회 기준.
- [통합본 v0.359.0](https://github.com/Sonjuwan/card-duel/tree/303cf98ec007dd231c533360bcc383e8790c23c2) / 브랜치 integration/tutorial-v0.359. 활성 카드 v0.31.0. 확인된 통합 기준이지 미래의 최신 상태를 보장하지 않음.
- [main v0.91.0](https://github.com/Sonjuwan/card-duel/tree/641104107a1306c99c78487f57f355dec407889d): 오래된 기본 브랜치, 현재 게임 설계의 기준으로 사용 금지.
- [AI 연구 브랜치 확인 커밋](https://github.com/Sonjuwan/card-duel/tree/a8d303e51a827fef7879e283de89efffc945aeb5): 최근 연구의 전체 최신 데이터 여부 미확인.
- [T2250 승인 패치](../../data/designs/t2250/confirmed-patch.json), [T2350 명칭 자료](../../data/designs/t2350/changes.json), [카드 포인터](../../data/cards/active.json).
- [여명의 길목 명세](../../data/designs/dawn-crossroads/00-IMPLEMENTATION-SPEC.md), [캠페인 데이터](../../data/designs/dawn-crossroads/01-campaign.json), [모험 진행](../dawn-crossroads-progress.md), [튜토리얼](../tutorial-adventure-v0.359.md).
- [강철과 잿더미](../t1100/steel-and-ashes.md).
- 사용자의 현 채팅 결정(2026-11-29): 개방형 세계관 승인, 카드 효과도 변경, 이름/효과 직관성, 기획 관리 구축. 기타 이전 대화 방향은 요약에 근거해 정리했으며 모든 원문 및 실제 최신 반영 여부를 전수 검증하지 못함. 충돌 발견 시 명시적 최신 결정을 우선해 수정.
- 이전 대화의 Wayrune_Design_Bible_v1.docx, Wayrune_Design_Catalog_v1.xlsx, Wayrune_Design_Data_v1.zip은 이 브랜치에 실파일로 복사하지 않았음. 세부안은 승인 전 후보로 기록.

## v1.1 추가 출처
다른 채팅의 검색 가능한 사용자 발언/이전 보고 및 자료 요약(11-24~29), T2250/T2350, 여명의 길목 공식 명세, T1100 보상 명단, v0.31.0 실제 607개 카드. 복원 가능한 원문 요약을 결정으로 기록하되, AI V4 설계 보고서와 UI 구조도 등 세부 제안은 승인 여부 미확인. 모든 채팅 전체 원문을 가져온 것은 아님. 과거 초안 파일 본문은 복제하지 않음.

## AI 연구 채팅의 원문 및 증빙
- 사용자 제출 [V4 명령](ai/V4_REQUIREMENTS.md), [통계 명령](ai/STATISTICS_REQUIREMENTS.md). [초기 명령](ai/FOUNDATION_HISTORY.md)과 [V2 명령](ai/V2_HISTORY.md)은 D025–D032에 따른 과거 출처다.
- 첨부 외 원문 지시에서 전체 해금 연구, 단일 기본 카드 평균 100, 프로그램 자동화 우선, 실험·승격 범위, 연속 개발, 통합 ZIP, AI 담당 역할 유지 및 공식 문서 기준을 확인했다.
- 구현 확인은 로컬 연구 브랜치의 90e028a, 11f89d0, 2394a3c와 실행 로그에 근거한다. 통합 게임 브랜치의 반영이나 실제 Windows 성공을 뜻하지 않는다.

## 이 채팅의 첨부 원문
과거 실행 명령의 증거다. 현재 효력은 DECISIONS와 담당 분야 문서의 최신 결정이 정한다. 예시·초기 목표·과거 명칭은 원문 보존으로 승인되지 않는다.

- [S01 · Card Duel — UI·UX 완성도 개선 통합 개발](sources/thread-2026-11-29/S01.md)
- [S02 · Card Duel — v0.333.0 기준 UI 통합 개선 및 안정화 개발](sources/thread-2026-11-29/S02.md)
- [S03 · Card Duel — 전투 UI 대칭화 및 덱 선택 시스템 통합 개선](sources/thread-2026-11-29/S03.md)
- [S04 · Card Duel — 퀘스트 시스템 통합 개발](sources/thread-2026-11-29/S04.md)
- [S05 · RUNEHALL — 공식 명칭 변경, 전체 UI 리디자인 및 성장 시스템 통합 개발](sources/thread-2026-11-29/S05.md)
- [S06 · RUNEHALL — 퀘스트 보상 개편 및 UI 그래픽 완성도 개선](sources/thread-2026-11-29/S06.md)
- [S07 · RUNEHALL — 화면 시인성 및 카드·고유효과 가독성 개선](sources/thread-2026-11-29/S07.md)
- [S08 · RUNEHALL — 카드 프레임 및 모바일 전투 UI 집중 개선](sources/thread-2026-11-29/S08.md)
- [S09 · RUNEHALL — 전체 UI 화풍 개선, 등급 강조형 메인 화면, 슬롯 관리, 보상의 길 테마 및 공격 연출 개선](sources/thread-2026-11-29/S09.md)
- [S10 · RUNEHALL — 공식 브랜드 통일 및 보상의 길 연동 라이브 메인 배경 제작](sources/thread-2026-11-29/S10.md)
- [S11 · RUNEHALL — 신규 플레이어 전용 실전형 튜토리얼 개발](sources/thread-2026-11-29/S11.md)
- [S12 · RUNEHALL 9직업 영웅 일러스트 독자화 개발 명령](sources/thread-2026-11-29/S12.md)

## 이번 채팅의 사용자 원문 및 확인 근거

| 항목 | 근거 |
|---|---|
| T1100 및 보상 | [최종 통합 명세](sources/T1100_INTEGRATION.md)와 본문의 「보상의 길 및 카드 해금 시스템 변경」. 100 XP, 전설 묶음, 저장 보호와 범위 제한을 재확인했다. |
| 카드 패치 | T1150 첨부 후 “패치”, T2250 확정 12종과 추가 제안 19종의 구분 및 후속 “ㅇㅇ”, T2350 선택 명칭 첨부 후 “패치”. 개별 카드의 승인 범위는 [T2250 확정 패치](../../data/designs/t2250/confirmed-patch.json)와 [T2350 변경표](../../data/designs/t2350/changes.json) 등 실제 프로젝트 자료 참조. |
| 모험·AI | [전환 명령](sources/DAWN_CAMPAIGN.md), 첨부 ZIP의 공식 명세·데이터, “초반부터 너무 고성능으로 만들면” 및 “초반 상대 덱이랑 AI부터 실제로 조정하고, 후반으로 갈수록 점점 강해지는지 검증”. |
| 튜토리얼 | [4경기 사용자 명세](sources/FOUR_BATTLE_TUTORIAL.md). 구체 덱·대사·안내·검증 기준 포함. |
| 운영·배포 | 사용자의 GitHub 실제 커밋·공식 기획 기준 요청, 이전 통합·배포 및 실제 버전과 카드 포함 확인 요구. |
| 현재 관측 | [구현 브랜치](https://github.com/Sonjuwan/card-duel/tree/d5aba7ced233a8e20c3d0e720452a136b2a568d5), [플레이테스트 버전](https://sonjuwan.github.io/card-duel/dawn-playtest/version.json), [정식 버전](https://sonjuwan.github.io/card-duel/ui-preview/version.json). |

## 전투 연출 채팅의 사용자 근거 · 2026-11-29 KST

- D056–D061의 근거는 사용자 첨부 `붙여넣은 텍스트.txt`의 §§1–8-4이다. 「엔진이 확정한 사건을 공통 연출 모듈로 표현」, 「코드 수정, 필요한 검증, 실행 가능한 결과물」 요청과 일반 공격 초기값·독립 잔여 효과·권위 판정 및 공개 기록 기준을 확인했다. §8-4 마지막 문장 뒤의 단편 이후는 확보되지 않았다.
- 이전 [S09](sources/thread-2026-11-29/S09.md)의 공격 시간·복귀 좌표는 D060·D061의 대체 기록 참조. D041의 약 3초 독립 소환 카드 공개에는 변경 근거가 없다.
- D054의 근거는 이 채팅의 후속 사용자 지시다. 최신 통합 기획을 공식 기준으로 사용하며 새 확정은 계속 문서에 반영한다. 이번 작업은 기획·결정·상태 기록의 GitHub 커밋 범위다.
- 원격 통합 기준 [`d5aba7c`](https://github.com/Sonjuwan/card-duel/commit/d5aba7ced233a8e20c3d0e720452a136b2a568d5)은 이전 코드 기준에 지침 파일을 추가했다. 로컬 후보의 검증 증거는 [구현 상태](IMPLEMENTATION_STATUS.md)에 기록한다.

## 콘텐츠 UI 검토 채팅(채팅 콘텐츠 2) · 2026-11-29 KST
직접 확인한 사용자 발언(표기 그대로):
- “현재 최신 모험 패치된버젼에서 모든 ui를 업로드하고 분석해서 개선안 구조도를 보여줘”
- “이미지는 나중에 변경사항을 반영해서 만들꺼니깐 지금은 ui 구조를 잘만드는게 중요해”
- “휴대폰이 가로형인거 잊지마”
- “모든 화면에서의 ui 구조도 만들어줘”
- “이게 최선이야? 가독성이랑 모험하는 느낌 최대로 살린거 맞아?”
- “하아.. 기존꺼는 너무 맘대로 바꾼거아니냐”
- 후속 지시: 최신 design/master 통합 기획 우선 확인, 이 채팅의 명시적 확정만 담당 문서·DECISIONS에 반영, 미확정·폐기 구분, 최신 명시 결정 우선, 작업/구현 상태 갱신 및 실제 GitHub 커밋, 기존 게임 코드·데이터 변경 금지, 이후 공식 기획 기준 사용 및 새 확정 반영.
해석 범위: D062는 직접 요구, D063은 전체 화면 분석과 가독성/모험 체감 목표, D064는 임의 전면 재설계에 대한 이의 및 기존 기준을 보존하는 보수적 개선 범위다. 상세한 assistant 제안이나 제시한 수치를 사용자 확정으로 간주하지 않는다. 기존 D019·D036 등의 결정에는 변경 승인 근거가 없다. 이전 v0.358 화면집 및 두 구조도는 과거 assistant 분석 보고이며 실파일과 실제 실행 화면을 이번에 재검증하지 않았다. 현재 원격 통합 및 gh-pages HEAD의 재조회 근거는 IMPLEMENTATION_STATUS의 T005/I019.
