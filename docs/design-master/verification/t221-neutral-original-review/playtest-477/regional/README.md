# T230 · T221 반영 후 지역별 카드 검토표

[게임 후보 2d56606](https://github.com/Sonjuwan/card-duel/commit/2d56606837bae90730c524f331fc59a97f0075a0) · v0.414.0 · 카드 v0.43.0 · [기존 증거](../../../t230-regional-collection/playtest-198) · [현재 ID별 원장](audit.json)

이전 후보 070ce9b에서 달라진 53장의 정의를 반영해 게임의 등장 카드 목록을 다시 캡처했다. 각 표와 이미지는 비용 오름차순이다. 비용이 바뀌면 기존 값도 왼쪽에 표시했다. 조우 추첨 순서는 변경하지 않았다. 사양이 달라진 카드의 효과 비교는 [189장 대조표](../compare-189.md)에 있다.

9지역마다 일반 7 · 희귀 6 · 영웅 5 · 전설 4장이다. 고유 ID 198개, 기존 재사용 109장, 구도 조정 26장, 신규 63장이다. 실제 브라우저에 연결한 아트 파일 198개를 디코딩해 원본 픽셀과 파일 해시의 중복을 각각 검사했다. 게임 내 프레임 캡처를 순서대로 묶었다. 모바일 두 크기는 DPR 2 가로 터치 에뮬레이션이다. D504 지역 배치·이름·원화는 검토 중이다. 원본명과 다른 표시명 10개도 시안이다.

## I277 · 등장 카드 가독성

로컬 PWA `4ba69323e648683bf3f15085d1d526423139517be288662c5fee65d10a3b7734` · [검사 결과](results.txt) · [확대](640-detail.jpg) · [전투](640-battle.jpg) · [승리](640-reward.jpg) · [도감](640-collection.jpg)

0ab3082에서 이름과 효과 문구가 표시 영역 아래로 넘어가는 현상을 재현했다. 지역 카드 창에서만 카드 크기를 128×202 CSS 픽셀, 삽화 높이를 88픽셀로 조정했다. 높이 370픽셀 이하에는 창을 화면 높이의 최대 96%까지 사용한다. 마지막 카드까지 목록으로 스크롤할 수 있고 카드 내부의 설명을 별도로 스크롤할 필요가 없다.

|화면|변경 전 본문 높이 초과|최대 초과량|변경 후 이름·본문 초과|
|---|---:|---:|---:|
|1280×800 [전](1280-before.jpg) · [후](1280-after.jpg)|65/198|28px|0/198|
|844×390 [전](844-before.jpg) · [후](844-after.jpg)|65/198|28px|0/198|
|640×300 [전](640-before.jpg) · [후](640-after.jpg)|173/198|46px|0/198|

변경 전은 각 카드 본문의 scrollHeight가 clientHeight보다 1px 넘게 큰 사례를 집계했다. 변경 후는 이름과 본문 각각의 폭과 높이를 같은 허용 오차로 검사했다. PC와 가로 터치 Chromium에서 각 지역 22장씩 검사하고, 실제 Android·iPhone에서는 아직 확인하지 못했다. 구도와 명칭은 시안이며 승인 상태를 유지한다.

## 1. 초원길

[PC](01-1280.jpg) · [844×390](01-844.jpg) · [640×300](01-640.jpg)

![초원길 22장](01-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|1|일반|첫 순찰의 종자|첫 순찰의 종자|`silver_squire`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/silver_squire.webp)|
|1|일반|갈대밧줄지기|갈대밧줄지기|`wr1_reed_rope`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_reed_rope.webp)|
|1|희귀|화난 닭|화난 닭|`angry_chicken`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/angry_chicken.webp)|
|1|희귀|젊은 여사제|젊은 여사제|`young_priestess`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/young_priestess.webp)|
|1|희귀|빛의 감시자|빛의 감시자|`light_warden`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/light_warden.webp)|
|1|영웅|굶주린 게|굶주린 게|`hungry_crab`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/hungry_crab.webp)|
|1|영웅|마나 기생충|마나 기생충|`draft_neutral_17`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_17.webp)|
|2|일반|젊은 양조사|젊은 양조사|`young_brewer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/young_brewer.webp)|
|5→2|일반|재둑 방울새|재둑 방울새|`wr1_ash_finch`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_ash_finch.webp)|
|2|희귀|단검 곡예사|단검 곡예사|`knife_juggler`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/knife_juggler.webp)|
|2|영웅|여울 종잡이|여울 종잡이|`wr1_toll_ringer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_toll_ringer.webp)|
|3|일반|허수아비골렘|허수아비골렘|`harvest_golem`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/wayrune-card-art/harvest_golem.webp)|
|4|희귀|암초의 잠복자|밀밭 둑의 잠복자|`draft_neutral_41`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_41.webp)|
|4|영웅|역전의 검투사|역전의 검투사|`draft_neutral_44`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_44.webp)|
|4|전설|알둥지를 깨운 돌격수|알둥지를 깨운 돌격수|`leeroy_jenkins`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/wayrune-card-art/leeroy_jenkins.webp)|
|4|전설|방랑기사 에르반|방랑기사 에르반|`draft_neutral_46`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_46.webp)|
|9→5|일반|들길의 순회 기사|들길의 순회 기사|`silver_knight`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/silver_knight.webp)|
|5|전설|밀밭 장날의 북지기|밀밭 장날의 북지기|`elite_tauren_chieftain`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/elite_tauren_chieftain.webp)|
|5→6|전설|둑길의 놀 두목|둑길의 놀 두목|`hogger`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/hogger.webp)|
|7|일반|변방의 처형인|변방의 처형인|`draft_neutral_1`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_1.webp)|
|7|영웅|망자의 군주|들판의 망자 군주|`draft_neutral_59`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_59.webp)|
|8|희귀|성역의 수호자|성역의 수호자|`draft_neutral_4`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_4.webp)|

## 2. 숲속 오솔길

[PC](02-1280.jpg) · [844×390](02-844.jpg) · [640×300](02-640.jpg)

![숲속 오솔길 22장](02-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|1|일반|성문 정찰병|성문 정찰병|`draft_neutral_7`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_7.webp)|
|2|일반|광포한 늑대 우두머리|광포한 늑대 우두머리|`pack_wolf`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/pack_wolf.webp)|
|2|일반|무쇠부리 올빼미|무쇠부리 올빼미|`silent_owl`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/silent_owl.webp)|
|2|희귀|자그마한 소환사|자그마한 소환사|`tiny_summoner`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/tiny_summoner.webp)|
|2|영웅|봉인술사|봉인술사|`draft_neutral_31`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_31.webp)|
|3|일반|밀림 표범|밀림 표범|`jungle_cat`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/jungle_cat.webp)|
|3|일반|갈대등 나방|갈대등 나방|`wr1_reed_moth`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_reed_moth.webp)|
|1→3|희귀|황제 코브라|황제 코브라|`venom_snake`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/venom_snake.webp)|
|7→3|희귀|가시길의 선발 검객|가시길의 선발 검객|`injured_sword`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/injured_sword.webp)|
|4→3|전설|과실숲의 외눈왕|과실숲의 외눈왕|`king_mukla`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/king_mukla.webp)|
|4|전설|황혼의 예언자|황혼의 예언자|`draft_neutral_47`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_47.webp)|
|5|일반|가시덤불 호랑이|가시덤불 호랑이|`jungle_tiger`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/jungle_tiger.webp)|
|5|일반|여울뿔 사슴|여울뿔 사슴|`wr1_ferry_elk`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_ferry_elk.webp)|
|7→5|희귀|숲길을 여는 코도|숲길을 여는 코도|`stampede_kodo`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/stampede_kodo.webp)|
|5|영웅|은종뿔 길잡이|은종뿔 길잡이|`wr1_bell_hart`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_bell_hart.webp)|
|5|영웅|망각의 주술사|망각의 주술사|`draft_neutral_49`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_49.webp)|
|6|희귀|철갑 코뿔소|철갑 코뿔소|`draft_neutral_54`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_54.webp)|
|6|영웅|덫사냥꾼을 삼킨 짐승|덫사냥꾼을 삼킨 짐승|`the_beast`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/the_beast.webp)|
|5→6|전설|두 세대의 길지기 아람|두 세대의 길지기 아람|`cairne_bloodhoof`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/cairne_bloodhoof.webp)|
|8|영웅|심연의 포식자|뿌리굴 포식자|`draft_neutral_67`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_67.webp)|
|9|희귀|성채 파괴자|성채 파괴자|`draft_neutral_5`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_5.webp)|
|9|전설|꿈숲의 숨결 세이란|꿈숲의 숨결 세이란|`ysera`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/ysera.webp)|

## 3. 산악 교역로

[PC](03-1280.jpg) · [844×390](03-844.jpg) · [640×300](03-640.jpg)

![산악 교역로 22장](03-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|1|일반|고독한 검객|고독한 검객|`draft_neutral_8`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_8.webp)|
|1|희귀|불안정한 불씨|용광로의 불씨|`draft_neutral_10`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_10.webp)|
|1|영웅|거울 정령|거울 정령|`draft_neutral_18`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_18.webp)|
|1|영웅|봉인의 파편|봉인의 파편|`draft_neutral_20`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_20.webp)|
|1|전설|잿불의 어린 용|잿불의 어린 용|`draft_neutral_21`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_21.webp)|
|1|전설|첫 번째 파수령|첫 번째 파수령|`draft_neutral_25`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_25.webp)|
|2|희귀|검 제작의 대가|검 제작의 대가|`master_smith`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/master_smith.webp)|
|8→3|희귀|고갯길 낙석포|고갯길 낙석포|`demolisher`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/demolisher.webp)|
|3|희귀|노움 자동경보기|노움 자동경보기|`alarm_bot`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/alarm_bot.webp)|
|6→3|영웅|유리날개 보초|유리날개 보초|`wr1_glass_wing`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_glass_wing.webp)|
|4→3|전설|형틀장인 베르코|형틀장인 베르코|`tinkmaster_overspark`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/tinkmaster_overspark.webp)|
|4|일반|검은무쇠 드워프|검은무쇠 드워프|`iron_dwarf`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/iron_dwarf.webp)|
|4|일반|가마터 돌지기|가마터 돌지기|`wr1_kiln_guard`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_kiln_guard.webp)|
|4|일반|원한 맺힌 대장장이|원한 맺힌 대장장이|`weapon_smith`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/weapon_smith.webp)|
|5|일반|고갯길 통행세 징수인|고갯길 통행세 징수인|`venture_merc`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/venture_merc.webp)|
|6→5|희귀|광석 계량소의 경매인|광석 계량소의 경매인|`auctioneer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/auctioneer.webp)|
|6|일반|돌고개 짐소|돌고개 짐소|`wr1_ridge_ox`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_ridge_ox.webp)|
|6|영웅|갱도 발명가 모란|갱도 발명가 모란|`gelbin_mekkatorque`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/gelbin_mekkatorque.webp)|
|7|희귀|분열석 거인|분열석 거인|`draft_neutral_2`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_2.webp)|
|7|전설|노심의 주인 붉은맥|노심의 주인 붉은맥|`baron_geddon`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/baron_geddon.webp)|
|8|일반|백악절벽 문지기|백악절벽 문지기|`wr1_chalk_warden`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_chalk_warden.webp)|
|10→12|영웅|산악 거인|산악 거인|`mountain_giant`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/mountain_giant.webp)|

## 4. 해안 마을

[PC](04-1280.jpg) · [844×390](04-844.jpg) · [640×300](04-640.jpg)

![해안 마을 22장](04-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|1|일반|남쪽바다 갑판원|남쪽바다 갑판원|`deckhand`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/deckhand.webp)|
|1|일반|숲길 약초꾼|포구 약초꾼|`draft_neutral_9`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_9.webp)|
|1|희귀|어인족 파도술사|어인족 파도술사|`tide_caller`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/tide_caller.webp)|
|1|희귀|붉은해적단 바다사냥꾼|붉은해적단 바다사냥꾼|`blood_corsair`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/blood_corsair.webp)|
|1|희귀|마력의 수련생|마력의 수련생|`draft_neutral_13`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_13.webp)|
|1|영웅|밀수품 상인|밀수품 상인|`draft_neutral_19`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_19.webp)|
|1|전설|마지막 나룻배의 로하|마지막 나룻배의 로하|`wr1_ferry_roha`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_ferry_roha.webp)|
|2|일반|붉은해적단 약탈자|붉은해적단 약탈자|`blood_raider`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/blood_raider.webp)|
|7→2|일반|여울길 연락병|여울길 연락병|`wr1_shoal_runner`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_shoal_runner.webp)|
|2|희귀|침몰선 약탈자|침몰선 약탈자|`draft_neutral_30`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_30.webp)|
|3|일반|나룻쇠 수리공|나룻쇠 수리공|`wr1_ford_smith`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_ford_smith.webp)|
|3|희귀|시린빛 점쟁이|시린빛 점쟁이|`cold_oracle`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/cold_oracle.webp)|
|3|희귀|시린빛 예언자|시린빛 예언자|`cold_seer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/cold_seer.webp)|
|3|영웅|어인족 전투대장|어인족 전투대장|`murloc_warleader`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/murloc_warleader.webp)|
|3|영웅|남쪽바다 선장|남쪽바다 선장|`southsea_captain`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/southsea_captain.webp)|
|4|일반|공포의 해적|공포의 해적|`blade_raider`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/blade_raider.webp)|
|4|전설|갯골의 늙은 거먹눈|갯골의 늙은 거먹눈|`old_murk_eye`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/old_murk_eye.webp)|
|1→5|일반|부싯돌 잠수부|부싯돌 잠수부|`wr1_flint_diver`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_flint_diver.webp)|
|5|영웅|함선의 무기장인|함선의 무기장인|`draft_neutral_51`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_51.webp)|
|5|전설|녹청항의 칼장이 선장|녹청항의 칼장이 선장|`captain_greenskin`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/captain_greenskin.webp)|
|5|전설|밀항선장 로벤|밀항선장 로벤|`draft_neutral_52`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_52.webp)|
|8|영웅|영혼의 감옥|영혼의 감옥|`draft_neutral_68`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_68.webp)|

## 5. 버려진 마을

[PC](05-1280.jpg) · [844×390](05-844.jpg) · [640×300](05-640.jpg)

![버려진 마을 22장](05-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|9→1|일반|역병 망자|역병 망자|`plague_gnome`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/plague_gnome.webp)|
|7→1|일반|해골 방패병|해골 방패병|`heavy_shield`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/heavy_shield.webp)|
|1|희귀|묘역의 파수꾼|묘역의 파수꾼|`draft_neutral_14`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_14.webp)|
|1|영웅|등잔 심지꾼|등잔 심지꾼|`wr1_lamp_keeper`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_lamp_keeper.webp)|
|1|전설|기억의 수집가|기억의 수집가|`draft_neutral_23`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_23.webp)|
|2|일반|망자의 수집가|망자의 수집가|`courier`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/courier.webp)|
|2|일반|성난비늘 투사|폐촌의 성난비늘|`draft_neutral_29`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_29.webp)|
|2|희귀|광기의 연금술사|광기의 연금술사|`mad_alchemist`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/mad_alchemist.webp)|
|2|희귀|마나 망령|마나 망령|`tax_collector`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/tax_collector.webp)|
|2|영웅|마력의 흡수자|마력의 흡수자|`draft_neutral_32`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_32.webp)|
|2|영웅|쌍둥이 망령|쌍둥이 망령|`draft_neutral_33`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_33.webp)|
|2|전설|옛 보의 마지막 낚시꾼|옛 보의 마지막 낚시꾼|`nat_pagle`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/nat_pagle.webp)|
|2|전설|우물 아래의 혈문지기|우물 아래의 혈문지기|`bloodmage_thalnos`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/bloodmage_thalnos.webp)|
|3|일반|굶주린 식인 구울|굶주린 식인 구울|`battle_watcher`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/battle_watcher.webp)|
|3|일반|흉포한 늑대인간|흉포한 늑대인간|`raging_wolf`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/raging_wolf.webp)|
|4→3|일반|상흔 기록사|상흔 기록사|`pain_scholar`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/pain_scholar.webp)|
|7→3|희귀|폐촌의 신호 조작공|폐촌의 신호 조작공|`crowd_recruiter`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/wayrune-card-art/crowd_recruiter.webp)|
|4|영웅|무덤의 약탈자|무덤의 약탈자|`draft_neutral_43`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_43.webp)|
|5|희귀|누더기골렘|누더기골렘|`abomination`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/abomination.webp)|
|6|영웅|옛 보의 파수령|옛 보의 파수령|`wr1_weir_keeper`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_weir_keeper.webp)|
|6|전설|빈집의 주인 세이라|빈집의 주인 세이라|`sylvanas_windrunner`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/sylvanas_windrunner.webp)|
|8|희귀|폐허의 수집가|폐허의 수집가|`draft_neutral_65`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_65.webp)|

## 6. 용의 발자취

[PC](06-1280.jpg) · [844×390](06-844.jpg) · [640×300](06-640.jpg)

![용의 발자취 22장](06-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|1|일반|어린 용매|어린 용매|`young_hawk`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/young_hawk.webp)|
|1|희귀|비늘 수호자|비늘 수호자|`draft_neutral_11`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_11.webp)|
|1|영웅|잠든 석상|협곡의 잠든 석상|`draft_neutral_16`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_16.webp)|
|2|일반|요정용|요정용|`faerie_drake`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/faerie_drake.webp)|
|2|전설|맥문을 연 리오|맥문을 연 리오|`millhouse_manastorm`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/millhouse_manastorm.webp)|
|2|전설|메아리 필사관 초연|메아리 필사관 초연|`lorewalker_cho`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/lorewalker_cho.webp)|
|3|일반|진홍 비룡|진홍 비룡|`scarlet_knight`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/scarlet_knight.webp)|
|3|일반|협곡의 맞바람잡이|협곡의 맞바람잡이|`wind_farseer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/wind_farseer.webp)|
|4|희귀|황혼의 비룡|황혼의 비룡|`twilight_drake`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/twilight_drake.webp)|
|8→4|희귀|고대의 마법사|고대의 마법사|`ancient_mage`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/ancient_mage.webp)|
|4|희귀|발자국 학교의 교사|발자국 학교의 교사|`violet_teacher`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/violet_teacher.webp)|
|4|영웅|잊힌 제단의 수호자|잊힌 제단의 수호자|`draft_neutral_42`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_42.webp)|
|5|일반|늪지 비룡|늪지 비룡|`fen_creeper`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/fen_creeper.webp)|
|5|희귀|하늘빛 비룡|하늘빛 비룡|`azure_drake`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/azure_drake.webp)|
|7|영웅|저주받은 석상|저주받은 석상|`draft_neutral_57`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_57.webp)|
|8|일반|잔불 등짐거인|잔불 등짐거인|`wr1_ember_carrier`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_ember_carrier.webp)|
|8|일반|고산의 거대용|고산의 거대용|`draft_neutral_3`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_3.webp)|
|8|희귀|고대의 폭풍룡|고대의 폭풍룡|`draft_neutral_66`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_66.webp)|
|8|전설|탈피석 거인 우람|탈피석 거인 우람|`gruul`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/gruul.webp)|
|9|영웅|골짜기 어미 네라|골짜기 어미 네라|`onyxia`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/wayrune-card-art/onyxia.webp)|
|9|영웅|세계를 삼키는 거인|세계를 삼키는 거인|`draft_neutral_76`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_76.webp)|
|1→9|전설|숨결의 계량자 아라|숨결의 계량자 아라|`alexstrasza`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/alexstrasza.webp)|

## 7. 북부 변경

[PC](07-1280.jpg) · [844×390](07-844.jpg) · [640×300](07-640.jpg)

![북부 변경 22장](07-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|5→1|일반|가혹한 하사관|가혹한 하사관|`harsh_sergeant`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/harsh_sergeant.webp)|
|1|전설|순례자 아르넨|순례자 아르넨|`draft_neutral_22`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_22.webp)|
|1→2|일반|상처눈 광전사|상처눈 광전사|`scarred_rager`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/scarred_rager.webp)|
|1→2|희귀|새벽 교대 파수병|새벽 교대 파수병|`sun_protector`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/sun_protector.webp)|
|3|일반|뿔투구 성문병|뿔투구 성문병|`tauren_guard`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/tauren_guard.webp)|
|8→3|영웅|변경의 거수 사냥꾼|변경의 거수 사냥꾼|`big_game_hunter`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/wayrune-card-art/big_game_hunter.webp)|
|3|영웅|혈기사|혈기사|`blood_knight`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/blood_knight.webp)|
|3|전설|전장의 기록자|전장의 기록자|`draft_neutral_36`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_36.webp)|
|4|일반|서리유리 수호병|서리유리 수호병|`crystal_sentinel`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/wayrune-card-art/crystal_sentinel.webp)|
|4|희귀|망루의 삼열대장|망루의 삼열대장|`banner_captain`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/banner_captain.webp)|
|5|희귀|황혼의 추적자|황혼의 추적자|`draft_neutral_48`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_48.webp)|
|6|일반|성난바람 하피|성난바람 하피|`wind_harpy`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/wind_harpy.webp)|
|6|일반|냉기 정령|냉기 정령|`frost_elemental`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/frost_elemental.webp)|
|6|희귀|태양길잡이|태양길잡이|`sun_walker`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/sun_walker.webp)|
|6|희귀|서리능선 기병대장|서리능선 기병대장|`silver_champion`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/silver_champion.webp)|
|6|희귀|고대의 치유목|고대의 치유목|`draft_neutral_53`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_53.webp)|
|6|영웅|흑기사|흑기사|`the_black_knight`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/the_black_knight.webp)|
|7|일반|산맥의 포식자|산맥의 포식자|`draft_neutral_55`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_55.webp)|
|7|영웅|심연의 거울|서리숲의 거울|`draft_neutral_58`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_58.webp)|
|7|전설|백야의 기사 라헨|백야의 기사 라헨|`draft_neutral_60`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_60.webp)|
|8|영웅|눈보루 성문 견인기|눈보루 성문 견인기|`wr1_gate_winch`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_gate_winch.webp)|
|9|전설|극광룡 이스렌|극광룡 이스렌|`malygos`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/malygos.webp)|

## 8. 잊힌 교역로

[PC](08-1280.jpg) · [844×390](08-844.jpg) · [640×300](08-640.jpg)

![잊힌 교역로 22장](08-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|5→1|일반|늑대인간 침투요원|늑대인간 침투요원|`night_cat`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/night_cat.webp)|
|1|희귀|비밀지기|비밀지기|`secret_keeper`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/secret_keeper.webp)|
|1|희귀|버려진 인형|버려진 인형|`draft_neutral_12`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_12.webp)|
|2|일반|수몰창고 발파공|수몰창고 발파공|`chaos_bomber`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/chaos_bomber.webp)|
|2|영웅|선장의 앵무새|선장의 앵무새|`captains_parrot`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/captains_parrot.webp)|
|3|희귀|갑문 축전 골렘|갑문 축전 골렘|`arcane_golem`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/arcane_golem.webp)|
|3|희귀|퀘스트 중인 모험가|퀘스트 중인 모험가|`quest_adventurer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/quest_adventurer.webp)|
|3|전설|고대의 인형술사|수몰지 인형술사|`draft_neutral_37`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_37.webp)|
|4|일반|갑문 경비조장|갑문 경비조장|`wr1_lock_bridge`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_lock_bridge.webp)|
|4|일반|고대의 양조사|고대의 양조사|`old_brewer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/old_brewer.webp)|
|4|영웅|침수 화물 기록관|침수 화물 기록관|`wr1_flood_scribe`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_flood_scribe.webp)|
|4|영웅|수정 분쇄자|수정 분쇄자|`draft_neutral_45`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_45.webp)|
|5|영웅|거울의 수호병|거울의 수호병|`draft_neutral_50`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_50.webp)|
|5|전설|인양감정사 로엔|인양감정사 로엔|`harrison_jones`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/harrison_jones.webp)|
|7|일반|수문 충각기|수문 충각기|`wr1_sluice_ram`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_sluice_ram.webp)|
|7|희귀|침수회랑의 잠복자|침수회랑의 잠복자|`raven_assassin`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/raven_assassin.webp)|
|7|전설|폭풍의 지휘관 카르온|폭풍의 지휘관 카르온|`draft_neutral_61`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_61.webp)|
|7→8|전설|봉인 화물의 잔화왕|봉인 화물의 잔화왕|`ragnaros`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/ragnaros.webp)|
|9|일반|늪등 큰거북|늪등 큰거북|`wr1_marsh_back`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/wr1_marsh_back.webp)|
|9|일반|심해의 거대괴수|심해의 거대괴수|`draft_neutral_72`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_72.webp)|
|9|희귀|왕국의 마지막 군단|왕국의 마지막 군단|`draft_neutral_74`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_74.webp)|
|10|영웅|바다 거인|바다 거인|`sea_giant`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/sea_giant.webp)|

## 9. 금단의 폐허

[PC](09-1280.jpg) · [844×390](09-844.jpg) · [640×300](09-640.jpg)

![금단의 폐허 22장](09-1280.jpg)

|비용|희귀도|기존명|게임 표시명|카드·조우·보상 ID|원화|
|---:|---|---|---|---|---|
|5→0|일반|위습|위습|`wisp`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/wisp.webp)|
|1|영웅|금단의 계약자|봉인실의 계약자|`draft_neutral_15`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_15.webp)|
|1|전설|묘지기 모르|묘지기 모르|`draft_neutral_24`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_24.webp)|
|2|희귀|고대의 감시자|고대의 감시자|`ancient_watcher`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/ancient_watcher.webp)|
|2|희귀|마나 중독자|마나 중독자|`mana_addict`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/mana_addict.webp)|
|2|희귀|광기의 화염술사|광기의 화염술사|`wild_pyromancer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/wild_pyromancer.webp)|
|2|영웅|파멸의 예언자|파멸의 예언자|`doomsayer`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/doomsayer.webp)|
|3|일반|균열가의 치료사|균열가의 치료사|`field_medic`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/wayrune-card-art/field_medic.webp)|
|3|희귀|임프 소환사|임프 소환사|`imp_master`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/imp_master.webp)|
|4|일반|주문파괴자|주문파괴자|`spell_breaker`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/spell_breaker.webp)|
|4|일반|바위의 감시령|바위의 감시령|`stone_warden`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/stone_warden.webp)|
|4|일반|이교도 지도자|이교도 지도자|`cult_master`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/cult_master.webp)|
|5|영웅|봉인실의 모방자|봉인실의 모방자|`faceless_manipulator`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/faceless_manipulator.webp)|
|6|일반|월정의 여사제|월정의 여사제|`moon_priestess`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/moon_priestess.webp)|
|6|전설|불씨지기 자르엔|불씨지기 자르엔|`illidan_stormrage`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/illidan_stormrage.webp)|
|7|희귀|왕국의 구원자|왕국의 구원자|`draft_neutral_56`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_56.webp)|
|8|전설|시간의 감시자 에온|시간의 감시자 에온|`draft_neutral_69`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_69.webp)|
|9|일반|고대 왕국의 수호병|고대 왕국의 수호병|`draft_neutral_73`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_73.webp)|
|9|희귀|별빛의 수호룡|별빛의 수호룡|`draft_neutral_75`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_75.webp)|
|9|영웅|봉인에서 풀려난 자|봉인에서 풀려난 자|`draft_neutral_6`|[신규](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/original-journey-cards/draft_neutral_6.webp)|
|10|전설|마지막 봉인의 파열룡|마지막 봉인의 파열룡|`deathwing`|[기존 구도 조정](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/deathwing.webp)|
|18→20|영웅|용암 거인|용암 거인|`molten_giant`|[기존 재사용](https://github.com/Sonjuwan/card-duel/blob/2d56606837bae90730c524f331fc59a97f0075a0/apps/client/src/assets/t1100-card-art/molten_giant.webp)|
