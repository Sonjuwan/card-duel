# 룬홀 일러스트 제작

공식 설정은 [art-direction.json](art-direction.json) v1.0.0이다. [card-design.json](card-design.json)은 전달받은 T1100 설계 원본이다. 게임의 실행 카탈로그는 `data/cards/active.json`이 선택하는 스냅샷과 엔진의 영웅 능력 토큰이다.

## 카드 및 배치 작업

1. Node.js 24와 Pillow를 설치한다. `python scripts/card-art.py`로 카드 ID, 외형과 효과에 영향을 주는 필드, 아트 프로필, 후보 파일을 점검한다. 전체 카드 수는 설계 데이터에서 계산한다.
2. 확장팩은 전체 신규 설계 스냅샷을 `--design`으로 지정하고 작업 기준 `art/card-design.json`도 해당 스냅샷으로 갱신한다. 동일한 카드 레코드는 제작 정보를 유지한다. 변경된 레코드는 이전 프로필을 이력에 보존하고 재검토로 전환한다. 제거 ID도 프로필에 보존한다.
3. `card-art-profiles.json`에 카드별 콘셉트, 포즈, 화풍, 구도, 연출, 프롬프트와 적용 가능한 목표 스펙트럼을 기록한다. 수치 배정 전에 카드 설정과 효과를 확인한다. 관찰 스펙트럼은 이미지 검수 후 별도 필드에 작성한다. `reports/catalog-and-assets.json`에서 값별 표본 수, 평균, 표준편차와 화풍 분포를 확인한다.
4. [시험 배치 지시 파일](reports/pilot-01-brief.json)과 같은 형식으로 배치를 작성한다. 시트의 각 칸은 왼쪽 위부터 행 순서대로 카드 ID에 대응한다. 기본값으로 3×3 생성부터 검토하고, 해상도나 경계 품질이 부족하면 더 작은 시트나 단일 이미지를 사용한다.
5. `python scripts/card-art-sheet.py 원본.png 지시.json`으로 원본 시트와 384×512 WebP를 저장한다. 칸의 실제 해상도가 런타임 크기보다 작으면 시트를 거부한다. 원본 권장 크기는 768×1024이다. 이전 배치와 이미 검수된 이미지는 보존하고, 배치마다 프로필을 저장한다.
6. `python scripts/card-art.py`를 다시 실행한다. SHA-256, 차분 해시와 색상 히스토그램이 전체 등록 후보를 비교한다. 유사도 후보의 얼굴, 실루엣, 포즈, 카메라, 화풍 및 장면은 직접 검수하고 필요한 연속성은 카드 쌍과 사유를 기록한다. 이미지 임베딩 비교는 아직 구현되지 않았다.
7. `python scripts/card-art-contact.py 결과.png [카드ID ...]`로 이름을 가린 32·48·64px 연락판을 생성한다. 위에서부터 컬러, 흑백, 녹색맹 모의 화면이다. `python scripts/card-art-runtime.py --preview 미리보기.css`로 실제 게임 화면에서 후보까지만 덮어쓰는 별도 CSS를 만든다.
8. PC·모바일 전투, 손패, 도감, 덱메이커, 멀리건, 전장 및 전투 기록에서 품질을 검수한다. 공식 배점과 치명적 결함을 적용한다. 확인한 환경은 `qa_evidence.ui_checks`, 치명적 결함은 `qa_evidence.fatal_failures`, 점수는 `qa_scores`에 기록한다. 유사도 경고의 판정은 `similarity_flags`에 상대 카드 ID별로 기록한다. 문제가 없는 후보를 `qa_passed` 상태로 바꾼다.
9. `python scripts/card-art.py && python scripts/card-art-runtime.py`로 승인 자산에 대한 런타임 CSS를 생성한다. 대응 카드의 주요 설계 필드와 해시를 확인한다. 빌드·회귀 검증과 실제 게임 표시 확인 후 프로필 상태를 갱신한다.

배치 작업과 검수는 같은 체크아웃에서 순차로 실행한 뒤, 각 배치의 원본·후보·프로필을 함께 커밋한다. 보고서의 카탈로그 비교는 표시 설명과 숫자 기반의 보수적 비교다. 번역 문구가 다른 카드도 수동 재검토 대상으로 나타날 수 있다. 게임 효과의 실제 동작은 엔진에서 확인한다. 라이브 배포는 별도 승인이 필요하다.

## 게임 적용 없이 일러스트 제작

`python scripts/card-art.py --art-only`는 카드 설계와 이미지 파일만으로 검수 보고서를 갱신한다. 이미지마다 소형/흑백/색각 모의, 형태 식별성, 카드 효과 및 설정, 프레임을 가정한 중심 크롭, 생성 오류를 평가한다. 공식 가중치는 그대로 적용하며, 점수와 치명 결함, 확인한 환경은 `qa_scores`, `qa_evidence.fatal_failures`, `qa_evidence.art_checks`에 기록한다. 게임 빌드는 후속 작업에서 검증한다.

`python scripts/card-art-package.py 결과.zip`은 모든 카드가 기준을 통과한 경우에만 최종본을 패키징한다. `--checkpoint`를 지정하면 검수 대기 및 누락 카드 ID를 함께 담는 중간본을 만들 수 있다. 확장팩 작업에서는 같은 설정, 프로필 스키마와 검수 절차를 사용한다.

`python scripts/card-art-plan.py 계획.json`은 대기 중인 카드의 설계 효과, 구도, 화풍, 색상과 적용 가능한 스펙트럼 목표의 초안을 만든다. 제작자는 초안을 검토해 효과 대상 수와 개별 콘셉트를 확정한 뒤 이미지 생성에 사용한다. 계획값과 실제 이미지 관찰·검수값은 별도로 기록한다. `python scripts/card-art-import.py 생성폴더`는 완료된 시트와 칸별 지시 JSON을 배치 순서대로 가져온다. 배치 JSON에는 원본 `path`, 전체 `prompt`, 순서대로 나열한 `[card_id, concept]` 쌍 `cells`, 필요시 개별 목표를 담은 `profiles`가 들어간다. 파일명은 `sheet-배치번호.json`을 사용한다.

`python scripts/card-art-technical.py`는 축소 대비와 중심선 강도를, NumPy를 사용하는 `python scripts/card-art-structure.py`는 전체 카드쌍의 구조 유사도 상위 후보를 기록한다. 이 수치는 후보 선별용이다. 구조 특징은 작은 흑백 이미지의 공간적 윤곽 및 질감 차이를 나타내며, 인물이나 주문의 의미를 확인하려면 직접 대조한다.
