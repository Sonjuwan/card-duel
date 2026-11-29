# 구현 상태
기계 판독 기준은 [implementation-status.json](implementation-status.json). 기획 승인과 실제 코드 반영, 배포, 물리 기기 검증을 별개로 관리한다.
- 통합 기준: integration/tutorial-v0.359 @ 303cf98ec007dd231c533360bcc383e8790c23c2, 카드 v0.31.0.
- 공개 버전 응답 확인: [정식 v0.357.0](https://sonjuwan.github.io/card-duel/ui-preview/)과 [모험 플레이테스트 v0.359.0](https://sonjuwan.github.io/card-duel/dawn-playtest/). 후자는 앞서 이 채팅에서 확인한 v0.358.0을 교체했으며 별도 저장 경로다.
- 정식 v0.350 등급 XP·v0.352 소환 공개/덱 한도·v0.353 제1확장 제한·v0.354 교육·v0.355 설정 재진입·v0.356 영웅·v0.357 터치 교육의 구현 증거는 JSON 참조. 개별 UI 전체와 최신 통합 브랜치의 동작을 다시 검증한 것은 아니다.
- 기존 문서의 테스트 결과는 이전 보고로만 기록. 이번 작업에서 게임 테스트/배포를 실행한 것은 아니다.
- T004·T014의 로컬 AI 연구 기준은 feature/research-v4의 2394a3c 및 90e028a. Linux에서 통계 27개 테스트와 원장 보존, 4→8경기 재개를 확인했다. 독립 Windows ZIP 제공 상태이며 실제 노트북 재부팅·장시간 안정성과 최신 게임 통합은 별도 검증한다.
- 모든 구현 완료 기록에 task ID, 기획 커밋, 구현 브랜치/커밋, 테스트 명령·결과, 배포 상태를 기입한다.
