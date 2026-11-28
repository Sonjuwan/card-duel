# RUNEHALL T1100 일러스트 제작본

T1100 공식 설계에 등록된 카드 ID 607종에 대한 신규 원본 일러스트 후보와 기술 검사 기록이다. 현재 배치는 미술 검수 진행본이다.

| 작업 | 카드 수 |
| --- | ---: |
| 신규 일러스트 후보와 ID 매핑 | 607 |
| WebP 디코딩·세로 비율·경로·SHA-256 확인 | 607 |
| 개별 미술 QA 합격 | 7 |
| 개별 미술 QA 대기 | 600 |

포함 유형은 하수인 397종, 주문 168종, 비밀 19종, 무기 17종, 부품 6종이다. WebP는 360×480 573개와 384×512 34개로 구성된다. 시트의 실제 원본 칸은 360×480 또는 543×724이며 확대하지 않았다. 원본 권장 768×1024는 현재 시트 방식에서 확보하지 못했다.

## 파일

- `images/<card-id>.webp`는 카드별 이미지다. 전달 경로와 해시의 기준은 `art/image-mapping.json`이다.
- `art/coverage.json`은 전체 포함 여부 및 미승인 카드 ID를 기록한다.
- `art/card-art-profiles.json`에는 카드별 콘셉트와 생성 지시, 원본 크롭 좌표, 목표값, 후보 해시 및 검수 이력이 있다. 숫자로 채운 목표값은 관찰 점수와 구분한다.
- `art/art-direction.json`과 `art/card-design.json`은 공식 설정 및 설계 원본이다.
- `art/reports/art-only-audit.json`에는 607종의 매핑·파일 점검 및 색상·해시 유사도 결과가 있다. 동일 이미지와 차분 해시 8 이하 근접 후보는 0쌍이다. 색상 분포가 비슷한 3,132쌍은 시각 검토 후보이며 중복 판정이 아니다.
- `art/reports/production-technical.json`과 `art/reports/production-structure.json`에는 축소·중앙 크롭 진단값과 전체 카드쌍 구조 비교 결과가 있다.
- `art/reports/rework-review.json`과 `art/reports/initial-production-review.json`에 개별 검수 점수와 증거가 있다. `T1100-STATUS.md`는 앞선 엔진 비교 시점의 기록이다.
- 원본 생성 시트, 이전 후보 및 제작 도구는 [작업 브랜치](https://github.com/Sonjuwan/card-duel/tree/art/t1100-renewal)에 보존한다. 전달 ZIP의 `art/candidates`와 `art/masters`를 생략한 경우 프로필에 표기된 원본 상대 경로는 해당 브랜치에서 찾을 수 있다.

## 남은 검수

공식 85점 합격 기준은 유지했다. 미승인 카드에는 개별 효과·종족·구도·소형 식별성·생성 결함 검수와 필요한 재제작이 남아 있다. 색상 및 구조 비교는 우선 검토 대상을 좁히는 용도로 사용한다. 엔진 및 게임 적용은 추후 단계다.
