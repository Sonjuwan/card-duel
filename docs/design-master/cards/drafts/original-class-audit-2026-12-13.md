# 직업 카드 통합 검토 — 미확정 초안

D393 기존 직업 행의 원본 메타데이터 목록. before는 D393 이전 스냅샷이며 클래식 효과 원문이나 최신 승인 명세가 아님. 역할 가설은 별도 검증 필요.

|직업|장수|주문|하수인|무기|전략 검토 가설|
|---|---:|---:|---:|---:|---|
|warrior|25|15|7|3|방어도·무기·피해 연계 / 후반 능동적 승리수단|
|hunter|25|10|8|3|야수·비밀·직접 피해 / 중반 자원 유지|
|druid|25|19|6|0|마나 가속·선택 / 가속 실패 시 대안|
|warlock|25|13|12|0|희생·자해·악마 / 대형 악마 전개|
|mage|25|12|7|0|주문·빙결·비밀 / 주문 외 전장 압박|
|rogue|25|17|6|2|연계·무기·회수 / 손패 순환과 중반 전장|
|paladin|25|13|5|3|신병·강화·회복 / 전장 복구|
|priest|25|17|8|0|치유·생명력·탈취 / 능동적 마무리|
|shaman|25|15|8|2|과부하·토템·질풍 / 과부하 이후 템포|

## warrior
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|shield_wall|방패 올리기|spell|3|basic|{}|
|iron_axe|이글거리는 전쟁 도끼|weapon|2|basic|{}|
|battle_cry|돌진|spell|3|basic|{}|
|fatal_finish|마무리 일격|spell|1|basic|{}|
|great_waraxe|아케이나이트 도끼|weapon|5|basic|{}|
|blade_cyclone|소용돌이|spell|1|basic|{}|
|twin_cleave|회전베기|spell|2|basic|{}|
|champion_strike|영웅의 일격|spell|2|basic|{}|
|charge_officer|전쟁노래 사령관|minion|5|basic|{}|
|vanguard_elite|망령 선봉대|minion|4|basic|{}|
|blood_veteran|방어구 제작자|minion|2|rare|{}|
|final_stand|지휘의 외침|spell|6|rare|{}|
|test_of_steel|격돌|spell|2|common|{}|
|inner_wrath|내면의 분노|spell|0|common|{}|
|battle_frenzy|광란|spell|1|common|{}|
|battle_rage|전투 격노|spell|2|common|{}|
|harsh_overseer|갑판 감독관|minion|2|common|{}|
|war_smith|함선 대장장이|minion|4|common|{}|
|frenzy_fighter|거품 무는 광전사|minion|3|rare|{}|
|mortal_blow|필사의 일격|spell|4|rare|{}|
|weapon_upgrade|강화!|spell|1|rare|{}|
|brawl|난투|spell|5|epic|{}|
|shield_slam|방패 밀쳐내기|spell|1|epic|{}|
|gorehowl|피의 울음소리|weapon|7|epic|{}|
|grommash_hellscream|그롬마쉬 헬스크림|minion|8|legendary|{}|

## hunter
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|wild_arrow|살상 명령|spell|3|basic|{}|
|wild_tracker|굶주린 대머리수리|minion|2|basic|{"cost":3}|
|prey_mark|사냥꾼의 징표|spell|0|basic|{}|
|arcane_arrow|신비한 사격|spell|1|basic|{}|
|forest_wolf|회갈색 늑대|minion|1|basic|{}|
|companion_call|야생의 벗|spell|3|basic|{}|
|double_volley|일제 사격|spell|4|basic|{}|
|beast_tamer|사냥개조련사|minion|4|basic|{}|
|tundra_beast|툰드라 코뿔소|minion|5|basic|{}|
|tracking_trail|길잡이 매|minion|1|basic|{}|
|tripwire|저격|secret|2|common|{}|
|fire_trap|폭발의 덫|secret|2|common|{}|
|hunter_bow|독수리뿔 장궁|weapon|3|rare|{}|
|hidden_arrow|치명적인 사격|spell|3|common|{}|
|scavenger|청소부 하이에나|minion|2|common|{}|
|freeze_trap|빙결의 덫|secret|2|common|{}|
|hound_release|개들을 풀어라|spell|3|common|{}|
|misdirection|핏자국 단궁|weapon|2|rare|{}|
|highmane|사바나 사자|minion|6|rare|{}|
|explosive_shot|폭발 사격|spell|5|rare|{}|
|flare|섬광|spell|1|rare|{}|
|bestial_wrath|야수의 격노|spell|1|epic|{}|
|snake_trap|뱀 덫|secret|2|epic|{}|
|gladiators_longbow|검투사의 장궁|weapon|6|epic|{}|
|king_krush|왕 크루쉬|minion|9|legendary|{}|

## druid
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|wild_growth|정신 자극|spell|0|basic|{}|
|root_bloom|급속 성장|spell|2|basic|{}|
|moon_spark|달빛섬광|spell|0|basic|{}|
|thorn_claw|할퀴기|spell|1|basic|{}|
|wild_mark|야생의 징표|spell|2|basic|{}|
|verdant_touch|치유의 손길|spell|3|basic|{"cost":2}|
|forest_roar|야생의 포효|spell|3|basic|{}|
|raking_storm|휘둘러치기|spell|4|basic|{}|
|star_fall|별빛섬광|spell|6|basic|{"cost":5}|
|ironwood_guardian|무쇠껍질 수호정령|minion|8|basic|{}|
|forest_blessing|야생의 힘|spell|2|common|{}|
|nature_wave|별똥별|spell|5|rare|{}|
|nature_choice|천벌|spell|2|common|{}|
|ancient_warden|숲의 수호령|minion|4|rare|{}|
|grove_choice|자연의 징표|spell|3|common|{}|
|return_to_earth|자연화|spell|1|common|{}|
|forest_soul|숲의 영혼|spell|4|common|{}|
|shape_guardian|발톱의 드루이드|minion|5|common|{}|
|wild_surge|야생성|spell|1|rare|{}|
|fanged_bite|물기|spell|3|rare|{}|
|fertile_land|육성|spell|5|rare|{}|
|force_of_nature|자연의 군대|spell|6|epic|{}|
|ancient_of_lore|지식의 고대정령|minion|7|epic|{}|
|ancient_of_war|산림의 용|minion|7|epic|{}|
|cenarius|세나리우스|minion|9|legendary|{}|

## warlock
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|soul_flame|영혼의 불꽃|spell|0|basic|{"cost":1}|
|demon_pact|희생의 서약|spell|0|basic|{}|
|decay_mark|심연의 제물|spell|3|basic|{}|
|life_thread|필멸의 고리|spell|1|basic|{}|
|void_sentinel|공허방랑자|minion|1|basic|{}|
|tempting_fiend|지옥파수견|minion|2|basic|{}|
|life_siphon|생명력 흡수|spell|3|basic|{}|
|shadow_lance|어둠의 화살|spell|3|basic|{}|
|infernal_blast|지옥의 불길|spell|4|basic|{}|
|abyssal_colossus|공포의 지옥불악마|minion|6|basic|{}|
|imp_scout|화염 임프|minion|1|common|{}|
|blood_imp|피의 임프|minion|1|common|{}|
|overpower|압도적인 힘|spell|1|common|{}|
|demon_seek|악마 감지|spell|3|common|{}|
|demon_gate|묘역의 문지기|minion|4|common|{}|
|infernal_fire|악마의 불꽃|spell|2|common|{}|
|fel_guard|지옥수호병|minion|3|rare|{}|
|void_devourer|공허의 괴물|minion|3|rare|{}|
|shadow_flame|암흑불길|spell|4|rare|{}|
|doom_guard|파멸수호병|minion|5|rare|{}|
|soul_drain|영혼 착취|spell|6|rare|{}|
|twisting_nether|뒤틀린 황천|spell|8|epic|{}|
|bane_of_doom|균열의 군주|minion|8|epic|{}|
|pit_lord|지옥의 군주|minion|4|epic|{"health":7}|
|lord_jaraxxus|군주 자락서스|minion|9|legendary|{}|

## mage
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|flame_sphere|화염구|spell|4|basic|{}|
|ice_shard|얼음 화살|spell|2|basic|{}|
|sheep_hex|변이|spell|4|basic|{}|
|winter_field|얼음 회오리|spell|3|basic|{}|
|starlight_barrage|신비한 화살|spell|1|basic|{}|
|mirage_patrol|별의 폭주|spell|5|basic|{}|
|mana_burst|신비한 폭발|spell|2|basic|{}|
|arcane_notes|신비한 지능|spell|3|basic|{}|
|flame_tide|불기둥|spell|7|basic|{}|
|glacial_construct|빙하의 수호령|minion|4|basic|{}|
|arcane_barrier|마법 차단|secret|3|rare|{}|
|spell_tutor|마술사의 수습생|minion|2|common|{}|
|ice_lance|얼음창|spell|1|common|{}|
|mana_wyrm|마력 불씨|minion|1|common|{}|
|cold_cone|룬 세공사|minion|3|common|{}|
|ice_barrier|마력 축적|secret|3|common|{}|
|mirror_entity|거울상|secret|3|common|{}|
|vaporize|증발시키기|secret|3|rare|{}|
|ether_mage|고대 비전 골렘|minion|12|rare|{}|
|blizzard|쌍둥이 불꽃|spell|6|rare|{"cost":7}|
|kirin_mage|키린 토 마법사|minion|3|rare|{}|
|pyroblast|대마법사의 기억|spell|10|epic|{}|
|ice_block|얼음 방패|secret|3|epic|{}|
|spellbender|주문왜곡사|secret|3|epic|{}|
|archmage_antonidas|별빛의 용 아르키온|minion|7|legendary|{}|

## rogue
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|storm_retreat|혼절시키기|spell|2|basic|{}|
|precise_stab|기습|spell|0|basic|{}|
|weapon_hone|맹독|spell|1|basic|{}|
|night_strike|사악한 일격|spell|1|basic|{}|
|needle_cut|독칼|spell|2|basic|{}|
|knife_fan|칼날 부채|spell|3|basic|{}|
|silent_execution|암살|spell|4|basic|{}|
|shadow_rapier|암살자의 검|weapon|5|basic|{}|
|smoke_escape|소멸|spell|6|basic|{}|
|rapid_mission|전력 질주|spell|6|basic|{}|
|twin_strike|절개|spell|2|common|{}|
|shadow_duelist|SI:7 요원|minion|3|rare|{}|
|ambush_dagger|전멸의 비수|weapon|3|rare|{}|
|shadow_step|그림자 밟기|spell|1|common|{}|
|cold_blade|냉혈|spell|1|common|{}|
|smoke_veil|은폐|spell|1|common|{}|
|treachery|배신|spell|2|common|{}|
|bandit_leader|도적단 두목|minion|2|common|{}|
|blade_burst|폭풍의 칼날|spell|2|rare|{}|
|skull_strike|머리 후려치기|spell|3|rare|{}|
|masked_agent|가면 요원|minion|4|rare|{}|
|preparation|마음가짐|spell|1|epic|{}|
|patient_assassin|망령 암살자|minion|2|epic|{}|
|kidnapper|납치범|minion|6|epic|{}|
|edwin_vancleef|밤길의 선장 베리스|minion|5|legendary|{}|

## paladin
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|light_guard|보호의 손길|spell|1|basic|{}|
|humbling_light|겸손|spell|1|basic|{}|
|healing_hammer|용사의 진은검|weapon|4|basic|{}|
|valor_blessing|힘의 축복|spell|1|basic|{}|
|dawn_mace|기사단의 마상창|weapon|2|basic|{}|
|restoring_ray|일기토|spell|5|basic|{}|
|judgment_hammer|천벌의 망치|spell|4|basic|{"cost":3}|
|sovereign_blessing|왕의 축복|spell|4|basic|{}|
|hallowed_ground|신성화|spell|4|basic|{}|
|crown_sentinel|왕관의 수호룡|minion|7|basic|{}|
|eye_for_eye|봉화 신호|secret|1|common|{}|
|noble_sacrifice|고귀한 희생|secret|1|common|{}|
|redemption|구원|secret|1|common|{}|
|repentance|참회|secret|1|common|{}|
|wisdom_blessing|지혜의 축복|spell|1|common|{}|
|silver_protector|은빛 새끼용|minion|2|common|{}|
|equality|평등|spell|2|rare|{}|
|divine_favor|신의 은총|spell|3|rare|{}|
|peacekeeper|알도르 평화감시단|minion|3|rare|{}|
|blessed_champion|왕실 창기병|minion|4|rare|{}|
|holy_wrath|신의 격노|spell|5|rare|{}|
|lay_on_hands|신의 축복|spell|8|epic|{}|
|avenging_wrath|응징의 격노|spell|6|epic|{}|
|sword_of_justice|정의의 칼날|weapon|3|epic|{}|
|tirion_fordring|티리온 폴드링|minion|8|legendary|{}|

## priest
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|healing_scholar|북녘골 성직자|minion|1|basic|{}|
|mind_claim|정신 지배|spell|10|basic|{"cost":9}|
|weakpoint_sentence|어둠의 권능: 고통|spell|2|basic|{}|
|giant_sentence|어둠의 권능: 죽음|spell|3|basic|{}|
|sacred_spark|성스러운 일격|spell|1|basic|{}|
|mental_glimpse|영혼의 투영|spell|3|common|{}|
|life_barrier|신의 권능: 보호막|spell|1|basic|{}|
|spirit_doubling|천상의 정신|spell|2|basic|{}|
|mind_burst|정신 분열|spell|2|basic|{}|
|radiant_wave|신성한 폭발|spell|5|basic|{}|
|silencing_rune|침묵|spell|0|basic|{}|
|thought_echo|생각 훔치기|spell|3|common|{}|
|shadow_lease|망령 결투사|minion|1|rare|{}|
|healing_circle|치유의 마법진|spell|0|common|{}|
|light_entity|빛의 정령|minion|4|common|{}|
|temple_guardian|성전의 진혼룡|minion|3|common|{}|
|inner_light|내면의 열정|spell|1|common|{}|
|light_well|묘역의 치유등|minion|2|rare|{}|
|shadow_healer|아키나이 영혼사제|minion|4|rare|{}|
|mass_dispel|부활|spell|2|rare|{}|
|holy_flame|암흑의 광기|spell|4|rare|{}|
|shadowform|어둠의 형상|spell|3|epic|{}|
|cabal_shadow_priest|망자의 집행자|minion|6|epic|{}|
|mindgames|영혼의 형상|spell|4|epic|{}|
|prophet_velen|예언자 벨렌|minion|7|legendary|{}|

## shaman
|ID|이름|종류|비용|희귀도|D393 변경|
|---|---|---|---:|---|---|
|wind_blessing|질풍|spell|2|basic|{}|
|ancestral_renewal|선인의 치유력|spell|0|basic|{}|
|totem_resilience|선조 강림 의식|spell|8|basic|{}|
|frost_jolt|냉기 충격|spell|1|basic|{}|
|stone_edge|대지의 무기|spell|1|basic|{}|
|ember_totem|불꽃의 토템|minion|2|basic|{}|
|toad_curse|사술|spell|3|basic|{}|
|wind_oracle|산호의 전령|minion|4|basic|{"health":4}|
|blood_ritual|피의 욕망|spell|5|basic|{}|
|flame_spirit|불의 정령|minion|6|basic|{}|
|lightning_debt|번개 화살|spell|1|common|{}|
|thunderstorm|번개 폭풍|spell|3|rare|{}|
|storm_mace|폭풍으로 벼려낸 도끼|weapon|2|common|{}|
|dust_wraith|먼지 악령|minion|1|common|{}|
|earth_shock|대지 충격|spell|1|common|{}|
|forked_bolt|갈래 번개|spell|1|common|{}|
|storm_elemental|속박 풀린 정령|minion|3|common|{}|
|lava_burst|용암 폭발|spell|3|rare|{}|
|spirit_pack|야수 정령|spell|3|rare|{}|
|mana_tide|마나 해일 토템|minion|3|rare|{}|
|ancestor_spirit|고대의 영혼|spell|2|rare|{}|
|far_sight|천리안|spell|3|epic|{}|
|doomhammer|둠해머|weapon|5|epic|{}|
|earth_elemental|대지의 정령|minion|5|epic|{}|
|alakir|바람의 군주 알아키르|minion|8|legendary|{}|

## 교차 검토 우선순위
- 전사 무기 강화와 공용 선원: 중복 대신 공격 순서/방어도 활용 검토.
- 사냥꾼 야수와 공용 야수: 직업 보상과 공용 개별 성능 분리.
- 주술사 토템과 공용 토템: 지속 지원 중심, 과부하 회복의 과도한 보상 방지.
- 흑마 악마와 공용 악마: 공용 페널티가 직업 고유 희생 수단을 대체하지 않도록 검토.
- 사제 회복과 공용 회복: 사제의 능동적 승리 전략 검토.
- 도적/마법사 주문 연계와 공용 주문 지원: 비용 감소 중첩 검토.

34장/직업 및 571장 목표 유지. 신규 카드 개별 승인 없음. 효과 원문 및 실제 덱 검증 미완료.