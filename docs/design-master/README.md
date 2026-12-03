# 웨이룬 통합 기획 관리소
기획 기준 v1.0 · 2026-11-29 KST · 담당: 사용자(최종 결정), 채팅(설계), Codex(구현)

이 폴더는 게임 실행 코드와 분리한 공식 기획 기록이다. 브랜치 `design/master`의 최신 커밋을 기준으로 읽는다. 기존 브랜치에 포함된 문서와 게임 코드가 최신 구현인지 별도로 확인한다.

## 메인 통합기획방
채팅을 옮길 때는 [메인 통합기획방](MAIN_INTEGRATION.md)의 시작 문구와 마지막 재개 지점을 사용한다.

코덱스 개발장 1·2는 시작할 때 [D287 코덱스 개발장 지침](CODEX_WORKFLOW.md)을 사용한다.

## 읽는 순서
1. [MASTER_DESIGN](MASTER_DESIGN.md) — 절대 원칙 및 상태 구분
2. 해당 분야 문서: [WORLD](WORLD_DESIGN.md), [CARD](CARD_DESIGN.md), [AI](AI_DESIGN.md), [UI](UI_DESIGN.md), [전투 애니메이션](BATTLE_ANIMATION.md), [ADVENTURE](ADVENTURE_DESIGN.md), [EXPANSION](EXPANSION_DESIGN.md)
3. [DECISIONS](DECISIONS.md) — 사용자 결정 이력
4. [PENDING](PENDING_DESIGN.md) — 승인 전 제안 및 불확실 사항
5. [폐기된 설계](SUPERSEDED_DESIGN.md) · [튜토리얼](TUTORIAL_DESIGN.md)
6. [CHANGELOG](CHANGELOG.md) · [SOURCES](SOURCES.md) — 변경 및 근거

## 새 채팅 시작 문구
> Sonjuwan/card-duel의 design/master 브랜치 docs/design-master/README.md와 MASTER_DESIGN.md, DECISIONS.md, 관련 분야 문서, PENDING_DESIGN.md를 먼저 읽어. 최신 구현 브랜치와 카드 버전도 확인하고, 확정·미확정·구현 상태를 분리해 이어서 분석해. 내가 요청하기 전에는 코덱스 명령 작성이나 게임 코드 변경을 하지 마.

## 갱신 규칙
- 모든 작업 시작 시 이 브랜치의 최신 문서와 실제 구현 브랜치/커밋을 확인. 옛 채팅 기억은 근거 확인용으로만 사용.
- 사용자 결정은 ID와 날짜를 부여해 DECISIONS 및 해당 분야 문서를 같은 커밋에서 갱신. 변경된 결정은 이전 결정을 대체했다는 기록을 남긴다.
- 제안은 PENDING으로 분리. 승인되지 않은 효과·수치·세계관 세부사항은 확정으로 승격하지 않는다.
- 구현 완료는 실제 커밋, 파일, 테스트 및 배포 증거를 확인한 경우에만 기록. 기획 승인과 구현 완료는 별개.
- 충돌 시 더 최근의 명시적 사용자 결정 우선. 확인할 수 없는 최신 상태는 미확인으로 표시. 오래된 브랜치를 최신이라고 가정하지 않는다.
- 기획 변경 시 게임 코드, 카드 카탈로그, AI 학습 기록, 배포 파일을 동시에 수정하지 않는다.
- 이 저장소는 공개 상태로 확인됨. 개인 정보, 비밀 값, 계정 데이터는 기록하지 않는다.

## v1.1 운영 자료
[TASKS](TASKS.md) · [IMPLEMENTATION_STATUS](IMPLEMENTATION_STATUS.md) · [카드 DB](cards/README.md) · [채팅 인계](HANDOFF_PROTOCOL.md) · [성장](PROGRESSION_DESIGN.md) · [미술/사운드](ART_SOUND_DESIGN.md) · [전투 애니메이션](BATTLE_ANIMATION.md) · [확장 템플릿](EXPANSION_TEMPLATE.md).
검사: 저장소 루트에서 `node docs/design-master/validate.mjs`. 후보 카드 JSON 검사: `node docs/design-master/validate.mjs --candidate <후보 파일>`. 승인되지 않은 실제 변경을 거부한다. 기획 의미 전체나 게임 동작을 자동 증명하지는 않는다.
