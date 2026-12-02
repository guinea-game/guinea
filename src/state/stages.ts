import type { EnemyKind, GameState } from "../types";
import { t } from "../i18n";

// Groups stages by region/mood for BGM — several stages share one field+boss pair (see
// sound.ts's bgm lookup). Not every group has tracks yet; sound.ts falls back to
// "countryside" for any group still missing one.
export type BgmGroupId = "countryside" | "tropical" | "desert" | "china" | "korea" | "japan" | "dragonPalace" | "europe" | "hauntedHouse" | "fantasy" | "india" | "country" | "latin";

export const BGM_GROUP: Record<EnemyKind, BgmGroupId> = {
  // 뒷산~부잣집 주방
  slime: "countryside",
  mushroom: "countryside",
  carrot: "countryside",
  chicken: "countryside",
  potato: "countryside",
  mouse: "countryside",
  cauldron: "countryside",
  // 항구 해변~열대 정글
  mudskipper: "tropical",
  bluefish: "tropical",
  salamander: "tropical",
  monkey: "tropical",
  // 오아시스~밤의 실크로드
  carp: "desert",
  cactus: "desert",
  fox: "desert",
  lizard: "desert",
  // 죽운성~죽운성 누각
  mantou: "china",
  pig: "china",
  // 설산~수군 포구
  snowRabbit: "korea",
  magpie: "korea",
  drunkCat: "korea",
  flowerSnake: "korea",
  riceSack: "korea",
  mackerel: "korea",
  // 벚꽃 해변~대나무 닌자 마을
  blossomCrab: "japan",
  shrineFox: "japan",
  armorBeetle: "japan",
  onsenMonkey: "japan",
  ninjaFrog: "japan",
  // 용궁 가는 바닷길~용궁
  lanternAngler: "dragonPalace",
  clamMaid: "dragonPalace",
  // 운하의 미식 도시~빵집 골목
  gondolaDuck: "europe",
  bellCalf: "europe",
  croissantKid: "europe",
  // 기니 대도시와 수상한 집은 수상한 집 BGM을 함께 사용한다.
  sleepyGini: "hauntedHouse",
  sleepwalkerGini: "hauntedHouse",
  candyBasketSlime: "hauntedHouse",
  bee: "fantasy",
  angryCandyBasketSlime: "fantasy",
  thiefCrow: "fantasy",
  // 향신료 바자르: a new region past the dragon's lair.
  spiceElephant: "india",
  // 만년설 차밭: 바자르에서 이어지는 산길이라 같은 BGM 그룹을 함께 쓴다.
  teaYak: "india",
  saffronParrot: "india",
  coconutCrab: "tropical",
  paddyDuck: "tropical",
  hulaPineapple: "tropical",
  // 바비큐 협곡: 동남아(tropical) 다음, 아메리카 대륙으로 넘어가는 첫 지역 — 서부/컨트리 풍.
  prairieDog: "country",
  // 타코 축제부터 고산 포도밭·태양의 공중도시까지는 라틴 풍으로 쭉 이어진다.
  pinataDonkey: "latin",
  cacaoSloth: "latin",
  grapeSnail: "latin",
  llamaCook: "latin",
};

export const ENEMY_NAME: Record<EnemyKind, string> = {
  slime: "뒷산 슬라임",
  mushroom: "습지 버섯",
  carrot: "밭 당근토끼",
  chicken: "꼬꼬알",
  potato: "꼬마감자",
  mouse: "도시 쥐",
  cauldron: "투덜이 냄비",
  mudskipper: "심술 망둥어",
  bluefish: "성난 꽁치",
  salamander: "용암 도마뱀",
  monkey: "바나숭이",
  carp: "연못 잉어",
  cactus: "꼬마 선인장",
  fox: "사막여우",
  lizard: "사막 도마뱀",
  mantou: "만두맨",
  pig: "잡졸돼지",
  magpie: "감서리 까치",
  snowRabbit: "설산토끼",
  drunkCat: "술주정 뚱뚱냥",
  flowerSnake: "꽃 뱀",
  riceSack: "심술 쌀가마",
  mackerel: "뚱한 고등어",
  blossomCrab: "벚꽃 게",
  shrineFox: "신사 여우",
  armorBeetle: "갑옷 장수풍뎅이",
  onsenMonkey: "온천 원숭이",
  ninjaFrog: "닌자 개구리",
  lanternAngler: "등롱 아귀",
  clamMaid: "조개 시녀",
  gondolaDuck: "곤돌라 오리",
  bellCalf: "방울 송아지",
  croissantKid: "크루아상 꼬마",
  sleepyGini: "꿀잠기니",
  sleepwalkerGini: "몽유병 기니",
  candyBasketSlime: "사탕바구니 슬라임",
  bee: "꿀벌",
  angryCandyBasketSlime: "분노한 사탕바구니 슬라임",
  thiefCrow: "도둑 까마귀",
  spiceElephant: "향신료 꼬마코끼리",
  teaYak: "찻잎 꼬마야크",
  saffronParrot: "사프란 앵무새",
  coconutCrab: "코코넛 게",
  paddyDuck: "논두렁 오리",
  hulaPineapple: "훌라 파인애플",
  prairieDog: "협곡 프레리도그",
  pinataDonkey: "피냐타 당나귀",
  cacaoSloth: "카카오 나무늘보",
  grapeSnail: "포도송이 달팽이",
  llamaCook: "라마 요리사",
};

export const BOSS_NAME: Record<EnemyKind, string> = {
  slime: "왕 슬라임",
  mushroom: "버섯 대왕",
  carrot: "당근 거인",
  chicken: "꼬꼬마",
  potato: "싹난감자",
  mouse: "도둑 뚱냥이",
  cauldron: "폭식 냉장고",
  mudskipper: "킹크랩",
  bluefish: "포악한 상어",
  salamander: "용암 슬라임",
  monkey: "거대식충식물",
  carp: "개천용",
  cactus: "탈수 직전 낙타",
  fox: "방울뱀",
  lizard: "귀신들린 염소",
  mantou: "죽순중독 판다",
  pig: "거북신령",
  magpie: "산군",
  snowRabbit: "얼음골렘",
  drunkCat: "주모 뚱냥",
  flowerSnake: "구미호",
  riceSack: "고춧가루 대감",
  mackerel: "문어 해적선장",
  blossomCrab: "벚꽃 상어",
  shrineFox: "너구리 행상",
  armorBeetle: "황금 샤치호코",
  onsenMonkey: "카피바라 여관 주인",
  ninjaFrog: "두루마리 쥐 두목",
  lanternAngler: "해마 장군",
  clamMaid: "용왕",
  gondolaDuck: "피자 화덕 골렘",
  bellCalf: "구조견 대장",
  croissantKid: "바게트 기사",
  sleepyGini: "장로기니",
  sleepwalkerGini: "마녀 기니",
  candyBasketSlime: "호박 골렘",
  bee: "여왕벌",
  angryCandyBasketSlime: "그리핀",
  thiefCrow: "배고픈 드래곤",
  spiceElephant: "커리 호랑이 셰프",
  teaYak: "짜이 설인",
  saffronParrot: "공작 황제",
  coconutCrab: "똠얌 악어 선장",
  paddyDuck: "바롱 사자 수호신",
  hulaPineapple: "티키 석상 골렘",
  prairieDog: "바비큐 곰 보안관",
  pinataDonkey: "아르마딜로 악단장",
  cacaoSloth: "재규어 쇼콜라티에",
  grapeSnail: "포도 밟기 퓨마",
  llamaCook: "태양신 콘도르 셰프",
};

// The one-liner under the boss's name on its entrance banner (BossEntranceBanner) — the
// guinea pig sizing this particular boss up.
export const BOSS_TAGLINE: Record<EnemyKind, string> = {
  slime: "말랑해 보여도 왕은 왕이야!",
  mushroom: "포자 들이마시지 않게 숨 참아!",
  carrot: "밭을 통째로 짊어진 거인이다!",
  chicken: "작다고 얕보면 쪼인다!",
  potato: "싹 난 감자는 먹으면 안 돼, 때려야 돼!",
  mouse: "생선 도둑, 오늘 잡는다!",
  cauldron: "냉장고 문이 열린다... 다 먹히기 전에!",
  mudskipper: "집게에 걸리면 끝장이야!",
  bluefish: "이빨 조심, 물리면 아프다!",
  salamander: "뜨거워! 녹기 전에 끝내자!",
  monkey: "먹히기 전에 뿌리째 뽑아버려!",
  carp: "개천에서 난 용이라니, 상대해 주지!",
  cactus: "목마른 낙타는 성질이 고약하대!",
  fox: "방울 소리가 들리면 이미 늦은 거야!",
  lizard: "등골이 오싹... 귀신이 씌었어!",
  mantou: "죽순 앞에서 저 판다를 막아야 해!",
  pig: "천 년 묵은 등껍질, 쉽게 안 뚫릴 거야!",
  magpie: "산의 주인이 내려왔다... 무릎 꿇지 마!",
  snowRabbit: "얼어붙기 전에 부숴버리자!",
  drunkCat: "주모가 취했다! 술병 날아온다!",
  flowerSnake: "꼬리가 아홉 개... 홀리지 마!",
  riceSack: "고춧가루 폭탄이다, 눈 감지 마!",
  mackerel: "해적선장이 나타났다! 먹물 조심!",
  blossomCrab: "벚꽃잎 속에 이빨이 숨어 있어!",
  shrineFox: "흥정은 없다, 싸워서 깎는다!",
  armorBeetle: "온몸이 금이야... 눈부셔!",
  onsenMonkey: "여관 주인이 화났다! 숙박비 떼먹은 사람?",
  ninjaFrog: "두루마리를 펼치기 전에 쳐야 해!",
  lanternAngler: "바닷속 장군님 납신다, 진형 갖춰!",
  clamMaid: "용왕님이 직접... 전력으로 간다!",
  gondolaDuck: "화덕이 달아올랐다, 구워지기 싫으면 빨리!",
  bellCalf: "구조견 대장한테 구조당하기 전에 이겨!",
  croissantKid: "바삭한 바게트 검, 부러뜨려 주마!",
  sleepyGini: "장로님이라도 봐주지 않아!",
  sleepwalkerGini: "수면 물약의 범인이다! 졸지 마!",
  candyBasketSlime: "호박 속까지 단단해... 각오해!",
  bee: "호박 냄새를 맡았구나! 한 방울도 못 가져가!",
  angryCandyBasketSlime: "날개 바람에 날아가기 전에 끝내자!",
  thiefCrow: "그리핀만 한 위엄이야! 그래도 음식은 돌려받자!",
  spiceElephant: "웍을 휘두르는 호랑이라니, 매운맛 좀 보자!",
  teaYak: "찻물 맞기 전에 끝내자, 저거 엄청 뜨거워!",
  saffronParrot: "꼬리 펼치기 전에 쳐! 눈부셔서 못 봐!",
  coconutCrab: "국자 휘두르기 전에 끝내자, 국물 튄다!",
  paddyDuck: "탈춤에 홀리지 마! 박자 맞춰 때려!",
  hulaPineapple: "몸속에 용암이 끓어! 식기 전에 부숴!",
  prairieDog: "보안관 배지가 번쩍! 집게에 잡히지 마!",
  pinataDonkey: "기타 소리에 맞춰 굴러온다! 등껍질 조심!",
  cacaoSloth: "초콜릿 거품기다! 녹아내리기 전에 쳐!",
  grapeSnail: "포도즙이 튄다! 미끄러지지 마!",
  llamaCook: "냄비에 들어가기 전에 이겨야 해!",
};

// Indexed by stageNumber. Only these stages have a theme, mob, and boss implemented —
// clearing the last one's boss loops back to the first. `story` is a one-line blurb shown
// on the milestone map — what the area is plus a touch of its monster's story, not the full
// codex entry (see bestiary.ts's MOB_LORE/BOSS_LORE for that).
export const STAGES: { area: string; enemyKind: EnemyKind; story: string }[] = [
  { area: "뒷산", enemyKind: "slime", story: "비 온 다음 날이면 말랑한 슬라임들이 양배추 잎을 몰래 녹여 먹는 뒷산 풀숲." },
  { area: "버섯 늪", enemyKind: "mushroom", story: "축축한 버섯들이 느긋하게 자라나는, 포자 냄새 가득한 그늘진 늪지." },
  { area: "거대 채소 농장", enemyKind: "carrot", story: "당근과 양배추가 집채만큼 자란 농장, 토끼들이 몰래 갉아먹는 중." },
  { area: "꼬꼬 농장", enemyKind: "chicken", story: "짚더미 속 병아리들이 계란과 닭다리살을 흘리며 뛰노는 농장." },
  { area: "감자 동굴", enemyKind: "potato", story: "햇빛을 피해 싹을 틔우지 않으려는 감자들이 숨어 사는 어두운 동굴." },
  { area: "평범한 마을", enemyKind: "mouse", story: "빵집과 치즈 가게 골목을 누비는 쥐들이 활개 치는 작은 마을." },
  { area: "부잣집 주방", enemyKind: "cauldron", story: "백 년 묵은 냄비가 투덜대며 음식을 끓이는 부잣집의 거대한 주방." },
  { area: "항구 해변", enemyKind: "mudskipper", story: "망둥어가 진흙을 튀기며 뛰노는, 어부들의 활기찬 항구 해변." },
  { area: "침몰선 산호초", enemyKind: "bluefish", story: "가라앉은 보물선 주위를 꽁치 떼가 맴도는 화려한 산호초." },
  { area: "화산섬", enemyKind: "salamander", story: "식은 용암 위에서 일광욕하는 도마뱀들이 사는 뜨거운 화산섬." },
  { area: "열대 정글", enemyKind: "monkey", story: "바나나 껍질 장난이 끊이지 않는, 원숭이들의 무성한 열대 정글." },
  { area: "오아시스", enemyKind: "carp", story: "용이 되길 꿈꾸는 잉어가 매일 점프 연습을 하는 사막 한가운데 오아시스." },
  { area: "사막", enemyKind: "cactus", story: "물이 급한 낙타와 다정한 선인장들이 신기루 사이를 헤매는 사막." },
  { area: "사막시장", enemyKind: "fox", story: "흥정 소리 요란한 천막 시장, 여우들이 떨어진 물건을 주워 되파는 곳." },
  { area: "밤의 실크로드", enemyKind: "lizard", story: "달빛 아래 대상의 등불이 늘어선, 유령 들린 염소가 떠도는 밤의 사막길." },
  { area: "죽운성", enemyKind: "mantou", story: "구름에 닿은 누각과 다리 사이로, 솥에서 몰래 빠져나온 만두맨들이 돌아다니는 대나무 도시." },
  { area: "죽운성 누각", enemyKind: "pig", story: "붉은 깃발과 등불이 늘어선 달밤의 대전, 톱니 낫을 든 졸개 돼지들이 거북 신령의 궁을 지킨다." },
  { area: "설산", enemyKind: "snowRabbit", story: "달빛 아래 눈 덮인 산문, 얼음 당근 창을 든 설산토끼들이 돌사자 곁을 지나는 이들을 노린다." },
  { area: "설화골", enemyKind: "magpie", story: "눈꽃 쌓인 초가와 돌다리가 이어진 산골 마을, 감서리 까치들이 처마 밑 감을 훔쳐 달아난다." },
  { area: "주막", enemyKind: "drunkCat", story: "눈 쌓인 산길의 주막, 거나하게 취한 뚱뚱냥이들이 술독을 끌어안고 비틀대는 곳." },
  { area: "진달래길", enemyKind: "flowerSnake", story: "진달래가 흐드러지게 핀 산길, 꽃 사이에 똬리를 튼 꽃뱀 너머로 구미호가 사는 정자가 보인다." },
  { area: "궁궐 앞 장터", enemyKind: "riceSack", story: "궁궐 문 앞 너른 마당에 장이 선 날, 팔려 가기 싫은 쌀가마들이 씩씩대며 좌판 사이를 돌아다닌다." },
  { area: "수군 포구", enemyKind: "mackerel", story: "돛배가 드나드는 성곽 아래 포구, 그물을 빠져나온 고등어들이 부둣가를 뚱한 얼굴로 어슬렁거린다." },
  { area: "벚꽃 해변", enemyKind: "blossomCrab", story: "벚꽃잎이 파도에 실려 오는 섬마을 해변, 꽃잎을 등에 인 게들이 모래사장을 옆으로 옆으로 누빈다." },
  { area: "여우 신사", enemyKind: "shrineFox", story: "보름달 아래 등롱이 줄지어 밝힌 대나무 숲 신사, 여우불을 띄운 신사 여우들이 돌계단을 지킨다." },
  { area: "벚꽃 성 천수각", enemyKind: "armorBeetle", story: "노을빛에 물든 흰 성벽과 겹겹 지붕의 천수각, 갑옷을 걸친 장수풍뎅이들이 돌 마당을 순찰한다." },
  { area: "눈 내리는 온천 마을", enemyKind: "onsenMonkey", story: "함박눈이 소복이 쌓인 산속 온천 마을, 머리에 수건을 얹은 원숭이들이 김 오르는 노천탕 자리를 지킨다." },
  { area: "대나무 닌자 마을", enemyKind: "ninjaFrog", story: "안개 낀 대나무 숲 깊숙이 숨은 닌자 마을, 두건을 쓴 개구리들이 수리검을 들고 수련장을 뛰어다닌다." },
  { area: "용궁 가는 바닷길", enemyKind: "lanternAngler", story: "빛나는 산호가 길을 이루는 깊은 바닷속, 등롱을 매단 아귀들이 저 멀리 용궁으로 가는 길을 밝힌다." },
  { area: "용궁", enemyKind: "clamMaid", story: "산호 기둥과 진주 장식이 빛나는 바닷속 궁궐, 쟁반을 든 조개 시녀들이 잔칫상 사이를 바쁘게 오간다." },
  { area: "운하의 미식 도시", enemyKind: "gondolaDuck", story: "알록달록한 집들 사이로 운하가 흐르는 미식 도시, 줄무늬 셔츠를 입은 오리들이 곤돌라를 저으며 손님을 부른다." },
  { area: "초록 목장 마을", enemyKind: "bellCalf", story: "눈 덮인 봉우리 아래 초록 목장이 펼쳐진 산골 마을, 방울을 단 송아지들이 딸랑딸랑 풀밭을 누빈다." },
  { area: "빵집 골목", enemyKind: "croissantKid", story: "갓 구운 빵 냄새가 골목을 가득 채운 돌길 거리, 베레모를 쓴 크루아상들이 진열장 앞을 뽐내며 걸어 다닌다." },
  { area: "기니 대도시", enemyKind: "sleepyGini", story: "기니들만 모여 사는 번화한 대도시, 당근 분수 광장 너머로 낮잠과 안마가 일상인 느긋한 기니들이 거리를 오간다." },
  { area: "수상한 집", enemyKind: "sleepwalkerGini", story: "달빛 아래 보랏빛 커튼이 드리운 수상한 집, 몽유병에 걸린 기니들이 밤마다 홀린 듯 계단을 오르내린다." },
  { area: "호박등 숲", enemyKind: "candyBasketSlime", story: "달빛과 호박등이 길을 밝히는 숲, 사탕바구니 슬라임들이 가을 식재료를 지키며 숲속 깊은 골렘의 잠을 깨운다." },
  { area: "꿀향기 귀갓길", enemyKind: "bee", story: "호박등 숲에서 챙긴 호박을 들고 돌아가던 기니들. 달콤한 호박 냄새를 맡은 꿀벌 떼가 벌집을 나와 바짝 뒤쫓고, 길목에는 여왕벌이 날아든다." },
  { area: "기니 대도시 귀환길", enemyKind: "angryCandyBasketSlime", story: "기니 대도시로 돌아온 일행 앞에 호박죽 냄새를 따라온 분노한 사탕바구니 슬라임이 나타난다. 죽 냄비를 노리고 광장에 내려앉은 그리핀까지 막아야 한다." },
  { area: "무너진 성채", enemyKind: "thiefCrow", story: "그리핀의 등에 올라 용을 찾아 떠난 기니들. 무너진 성채에는 훔친 식재료를 나르는 도둑 까마귀들과 음식을 숨겨 둔 배고픈 드래곤이 기다리고 있다." },
  { area: "향신료 바자르", enemyKind: "spiceElephant", story: "용에게서 숨겨 둔 재료를 되찾은 기니들이 요리책 커리에 들어갈 향신료를 찾아 닿은 시끌벅적한 바자르. 터번 두른 꼬마코끼리들이 향신료 자루를 코로 슬쩍하고 다닌다." },
  { area: "만년설 차밭", enemyKind: "teaYak", story: "만년설 봉우리 아래 계단식 차밭이 펼쳐진 산마을, 룽다 깃발이 펄럭이는 사이로 찻잎 바구니를 멘 꼬마야크들이 찻잎을 따다 말고 낮잠을 잔다." },
  { area: "사프란 대리석 정원", enemyKind: "saffronParrot", story: "새벽 안개 속 하얀 대리석 궁전 앞, 분수 물길 따라 보랏빛 사프란 꽃이 핀 무굴 정원. 터번 쓴 앵무새들이 붉은 꽃실을 물어다 황제의 창고로 나른다." },
  { area: "수상시장", enemyKind: "coconutCrab", story: "운하 위로 긴 꼬리배가 빼곡히 떠 있는 아침 수상시장. 코코넛 껍질을 등에 진 게들이 레몬그라스를 물고 배 사이를 옆걸음으로 건너다닌다." },
  { area: "계단식 논", enemyKind: "paddyDuck", story: "화산 기슭을 따라 초록 계단처럼 층층이 내려가는 논. 삿갓을 쓴 오리 떼가 논두렁을 줄지어 걸으며 떨어진 벼 이삭과 팜슈가를 주워 모은다." },
  { area: "노을 지는 화산 해변", enemyKind: "hulaPineapple", story: "검은 모래 위로 노을이 지는 화산섬 해변. 꽃목걸이를 건 파인애플들이 훌라를 추고, 용암 빛이 새어 나오는 나무 석상이 마카다미아 바구니를 지킨다." },
  { area: "바비큐 협곡", enemyKind: "prairieDog", story: "붉은 바위 절벽 사이로 훈연 냄새가 피어오르는 목장 협곡. 카우보이 모자를 쓴 프레리도그들이 피칸 나무 아래 굴을 파고, 곰 보안관이 바비큐 화로를 지킨다." },
  { area: "타코 축제", enemyKind: "pinataDonkey", story: "알록달록한 종이 깃발이 하늘을 덮은 축제 광장. 피냐타 당나귀들이 사탕을 흘리며 뛰어다니고, 마리아치 악단장이 토르티야를 끼고 노래한다." },
  { area: "카카오 정글", enemyKind: "cacaoSloth", story: "거대한 나무 줄기마다 카카오 열매가 주렁주렁 매달린 깊은 밀림. 나무늘보들이 열매를 끌어안고 졸고, 재규어 쇼콜라티에가 초콜릿 냄비를 젓는다." },
  { area: "고산 포도밭", enemyKind: "grapeSnail", story: "눈 덮인 봉우리 아래 포도 넝쿨이 언덕을 덮은 수확철 포도밭. 포도송이 껍데기를 진 달팽이들이 이랑 사이를 기어가고, 퓨마가 통 속에서 포도를 밟는다." },
  { area: "태양의 공중도시", enemyKind: "llamaCook", story: "구름 바다 위에 솟은 잉카의 돌 도시. 돌벽마다 동그란 기니피그 조각이 새겨져 있고, 앞치마를 두른 라마들이 손님을 볼 때마다 군침을 흘린다." },
];

export const LAST_STAGE_NUMBER = STAGES.length - 1;

// The milestone map splits its 50 cards into a handful of regions instead of one long
// scroll — lighter to render, and mirrors the quest ladder's chapter list. Boundaries follow
// the natural theme breaks already used in this file's comments above (countryside/desert,
// the Asian arc, then Europe through the Americas); nothing about unlocking changes — a
// region is just a slice of STAGES, every stage inside still gates on highestStageNumber same
// as before.
export const STAGE_REGIONS: { start: number; end: number }[] = [
  { start: 0, end: 14 },
  { start: 15, end: 29 },
  { start: 30, end: 49 },
];

export function getStageRegionIndex(stageNumber: number) {
  const index = STAGE_REGIONS.findIndex((region) => stageNumber <= region.end);
  return index === -1 ? STAGE_REGIONS.length - 1 : index;
}

// Stages whose boss has been beaten at least once. Saves from before this was tracked count
// every stage below the furthest one reached — those bosses had to fall to get there. Past
// the first loop, that "furthest one reached" has to be every stage there is (same reasoning
// as getPeakAreaStage below): highestStageNumber re-locks to 0 on each loop's wrap, so reading
// it straight here would make a legacy save's first-clear rewards/comics replay every loop.
export function getClearedBosses(state: Pick<GameState, "bossesCleared" | "highestStageNumber" | "stageNumber" | "loopsCompleted">) {
  if (state.bossesCleared) return state.bossesCleared;
  const peak = (state.loopsCompleted ?? 0) > 0 ? LAST_STAGE_NUMBER : (state.highestStageNumber ?? state.stageNumber);
  return Array.from({ length: peak }, (_, index) => index);
}

// Clearing the last stage's boss no longer auto-loops straight into harder territory — the
// player is asked first (useGameState's confirmLoopAdvance), and saying 예 resets 공격력/
// 치명타 피해/치명타 확률/골드 획득 back to their fresh-save values in the same stroke. So
// mob HP/exp/gold stay keyed on `stageNumber` alone now: a reset player meeting stage 1 of
// loop 5 faces exactly the same fight stage 1 of loop 1 did, not something 5 laps tougher.
// `loopsCompleted` is kept as a parameter (ignored) rather than touching every call site —
// it still matters to loop-gated unlocks (getOutfitsGrantedByLoop) and comics, just not here.
export function getDifficultyStage(stageNumber: number, _loopsCompleted: number) {
  return stageNumber;
}

// The difficulty actually used for combat/rewards right now. Now that getDifficultyStage
// ignores loopsCompleted, this collapses to just stageNumber either way — kept as its own
// function so every caller (and the frontier concept: farming behind highestStageNumber
// doesn't get harder for it) still reads the same as before.
export function getEffectiveDifficultyStage(state: Pick<GameState, "stageNumber" | "highestStageNumber" | "loopsCompleted">) {
  const frontier = state.highestStageNumber ?? state.stageNumber;
  return getDifficultyStage(state.stageNumber, state.stageNumber < frontier ? 0 : (state.loopsCompleted ?? 0));
}

// The furthest story stage ever reached, across every loop. highestStageNumber itself
// re-locks each loop (see above), but completing a loop at least once necessarily means
// every stage has been passed through — so from then on this is pinned to the last one,
// for things that should stay fully revealed once seen (the monster codex, lifetime quests).
export function getPeakAreaStage(state: Pick<GameState, "loopsCompleted" | "highestStageNumber" | "stageNumber">) {
  return (state.loopsCompleted ?? 0) > 0 ? LAST_STAGE_NUMBER : state.highestStageNumber ?? state.stageNumber;
}

// Regular-mob kills needed in a stage before the boss spawns automatically.
// Regular mobs per stage before its boss. Once in each of the first MINI_BOSS_COUNT blocks of
// MINI_BOSS_EVERY mobs, at a random point in it, a mid-boss turns up; the last block leads
// straight to the boss.
export const STAGE_KILL_TARGET = 50;
export const MINI_BOSS_EVERY = 10;
export const MINI_BOSS_COUNT = 4;
// A mid-boss is the stage's own mob, enraged: this many times its HP, and this much exp.
export const MINI_BOSS_HP_MULTIPLIER = 4;
export const MINI_BOSS_EXP_MULTIPLIER = 3;
// Territories overlap: now and then (this share of regular spawns) the mob that turns up is
// one from the stage before, wandered over — with its own HP, drops and rewards.
export const STRAY_MOB_CHANCE = 0.05;

// Where in its block of MINI_BOSS_EVERY mobs each mid-boss turns up: somewhere from the 1st
// to the 10th kill of the block, picked by a hash of the stage, the block and `salt` (the
// player's boss kill count, so each run of a stage lands them differently). Deterministic, so
// a reload or a trip away and back finds them where they were.
export function getMiniBossKill(stageNumber: number, block: number, salt: number) {
  // The +1s keep a brand-new game (all zeros) from hashing to 0 — that pinned its very first
  // mid-boss to the very first kill.
  let hash = ((stageNumber + 1) * 73856093) ^ ((block + 1) * 19349663) ^ ((salt + 1) * 83492791);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash ^= hash >>> 16;
  return block * MINI_BOSS_EVERY + 1 + ((hash >>> 0) % MINI_BOSS_EVERY);
}

// A rare golden mid-boss: this share of mid-bosses turn up gilded, paying GOLDEN_GOLD_MULTIPLIER
// times the gold plus GOLDEN_GEMS. Rolled off the same stage/block/salt as getMiniBossKill (a
// different mix), so a reload finds the same one golden.
export const GOLDEN_MINI_CHANCE = 0.05;
export const GOLDEN_GOLD_MULTIPLIER = 10;
export const GOLDEN_GEMS = 10;
// `chance` is the share that come golden — GOLDEN_MINI_CHANCE, or higher with 황금몹 연구.
export function isGoldenMiniBoss(stageNumber: number, block: number, salt: number, chance = GOLDEN_MINI_CHANCE) {
  // Same +1s as getMiniBossKill: all zeros hashed to 0, which read as golden every time.
  let hash = ((stageNumber + 1) * 2654435761) ^ ((block + 1) * 40503) ^ ((salt + 1) * 2246822519);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39);
  hash ^= hash >>> 15;
  return ((hash >>> 0) % 10000) / 10000 < chance;
}

// The `salt` the mid-boss rolls use: this save's own seed, changed with each boss beaten.
export function getMiniBossSalt(state: { bossKills?: number; runSeed?: number }) {
  return ((state.bossKills ?? 0) * 7919 + (state.runSeed ?? 0)) >>> 0;
}

// Whether a mid-boss is owed: the next unbeaten one's kill (getMiniBossKill) has been
// reached. Read off saved numbers, so a reload or a trip away and back brings an unbeaten one
// straight back.
export function isMiniBossDue(stageKills: number, miniBossesBeaten: number, stageNumber: number, salt: number) {
  return miniBossesBeaten < MINI_BOSS_COUNT && stageKills >= getMiniBossKill(stageNumber, miniBossesBeaten, salt);
}

// Un-scaled HP at stage 1 — getEnemyMaxHp below grows this per stage. The boss sits at
// 10x a regular mob, the usual range for a stage-gate boss (vs. ~30-100x for a raid-tier
// one) — enough that grinding 25 kills to reach it actually pays off in a real fight.
export const MOB_BASE_HP = 120;
export const BOSS_BASE_HP = MOB_BASE_HP * 15;

// Every stage's monsters are this many times tougher than the previous stage's.
const STAGE_HP_GROWTH = 1.8;
// Past this stage (0-based; 25 on screen) HP climbs faster, so the late game is a real wall.
const LATE_STAGE_START = 24;
const LATE_STAGE_HP_GROWTH = 2.0;
// A boss fights twice: beaten once it comes back enraged at this share of its HP, on a shorter
// clock (BOSS_PHASE_TWO_TIME_LIMIT_MS) and casting more (ENRAGED_BOSS_SKILL_CHECKPOINTS).
export const BOSS_PHASE_TWO_HP_MULTIPLIER = 0.75;

export function getEnemyMaxHp(stageNumber: number, boss: boolean) {
  const early = STAGE_HP_GROWTH ** Math.min(stageNumber, LATE_STAGE_START);
  const late = LATE_STAGE_HP_GROWTH ** Math.max(0, stageNumber - LATE_STAGE_START);
  return Math.round((boss ? BOSS_BASE_HP : MOB_BASE_HP) * early * late);
}

// The HP gold rewards are priced on: STAGE_HP_GROWTH all the way, ignoring the late-game
// surcharge. Gold grows faster than HP (STAGE_GOLD_CURVE in gameMath.ts), so paying out on the
// real HP would buy back the extra toughness: simulated, that left the late game only ~10%
// longer, against 2-4x with the payout held to this curve.
export function getEnemyRewardHp(stageNumber: number, boss: boolean) {
  return Math.round((boss ? BOSS_BASE_HP : MOB_BASE_HP) * STAGE_HP_GROWTH ** stageNumber);
}

export function getStageCode(stageNumber: number) {
  return `${stageNumber + 1}`;
}

// "1 뒷산" — the code plus its area name, for the battle header/stage-advance banner.
// getStageCode alone is still used for the milestone map's compact round badge, where the
// area name is already shown separately right next to it.
export function getStageLabel(stageNumber: number) {
  const area = STAGES[Math.min(stageNumber, LAST_STAGE_NUMBER)].area;
  return `${getStageCode(stageNumber)} ${t(area)}`;
}

export function getEnemyKind(stageNumber: number): EnemyKind {
  return STAGES[Math.min(stageNumber, LAST_STAGE_NUMBER)].enemyKind;
}
