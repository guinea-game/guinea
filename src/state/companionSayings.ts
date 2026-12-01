import type { Outfit } from "../types";
import { t } from "../i18n";

// What each companion says in the speech bubble over its head on the 동료 page — lines in its
// own voice (the card's blurb describes it from outside). Three each; tapping the companion
// moves on to the next. [Korean, English].
const SAYINGS: Record<Outfit, [string, string][]> = {
  default: [
    ["오늘은 어떤 맛있는 걸 찾아볼까?", "What tasty thing will we find today?"],
    ["건초는 이제 질렸어. 새로운 음식을 찾으러 가자!", "I'm sick of hay. Let's go find a new meal!"],
    ["든든하게 먹어야 멀리 갈 수 있지.", "A full belly takes you far."],
  ],
  explorerHamster: [
    ["전설의 당근이 이 근처에 있을 것 같아!", "I bet the legendary carrot is nearby!"],
    ["지도에 없는 길이 제일 재밌어.", "The roads that aren't on the map are the fun ones."],
    ["반짝이는 게 보이면 일단 파 봐야지!", "If something sparkles, dig first, ask later!"],
  ],
  tetoGini: [
    ["오늘도 득근! 어… 앞이 잘 안 보이네.", "Gains today too! Uh... it's a bit dark."],
    ["선글라스는 멋이지. 안 보이는 건 별개고.", "Shades are style. Not seeing is a separate issue."],
    ["단백질! 단백질! 당근도 단백질이야!", "Protein! Protein! Carrots count too!"],
  ],
  assassinGini: [
    ["…조용히. 그림자 속에 있으니까.", "...Quiet. I'm in the shadows."],
    ["내가 여기 있는 건 비밀이야.", "Me being here is a secret."],
    ["단검은 마지막 수단이지. 일단 숨는다.", "The dagger's a last resort. Hide first."],
  ],
  egenGini: [
    ["후후, 오늘도 잘 부탁해요.", "Hehe, take care of me again today."],
    ["꼬리는… 못 본 걸로 해줄래요?", "About the tails... could you pretend you didn't see?"],
    ["벚꽃이 질 때까지는 곁에 있을게요.", "I'll stay by you until the blossoms fall."],
  ],
  samuraiGini: [
    ["칼은 한 번이면 충분하다.", "One draw of the blade is enough."],
    ["말은 적을수록 좋다.", "The fewer the words, the better."],
    ["바람이 좋군. 한 수 두자.", "A fine wind. Let us cross blades."],
  ],
  chefGini: [
    ["국자 하나면 어떤 요리든 뚝딱이지!", "With one ladle, any dish is a snap!"],
    ["불맛은 타협이 없어. 센 불로 간다!", "Wok flavor never compromises. High heat!"],
    ["맛있게 먹어 주는 게 최고의 소스야.", "The best sauce is someone enjoying it."],
  ],
  witchGini: [
    ["히히, 오늘은 무슨 마법을 써볼까?", "Hehe, which spell shall we try today?"],
    ["불꽃이냐 얼음이냐, 그것이 문제로다.", "Fire or ice, that is the question."],
    ["폭발은 가끔 실수야. 가끔만!", "Explosions are mistakes. Only sometimes!"],
  ],
  boxerGini: [
    ["원투, 원투! 몸 풀 준비 끝!", "One-two, one-two! Warmed up!"],
    ["글러브는 절대 안 벗어. 잘 때도!", "The gloves never come off. Even asleep!"],
    ["쓰러져도 카운트 9에 일어난다!", "Down? I'm up by the count of nine!"],
  ],
  cowboyGini: [
    ["자, 가자구 파트너!", "Let's ride, partner!"],
    ["이 마을은 둘이 살기엔 좁아.", "This town ain't big enough for two."],
    ["총은 뽑는 것보다 아끼는 게 멋이지.", "The cool part is not drawing it."],
  ],
  transparentGini: [
    ["…나 여기 있는데, 안 보여?", "...I'm right here. Can't you see me?"],
    ["투명하다고 없는 건 아니야.", "Being see-through doesn't mean I'm not here."],
    ["슬쩍 지나가면 아무도 몰라. 보스만 빼고.", "Slip past and no one knows. Except the boss."],
  ],
  nurseGini: [
    ["아픈 데 있으면 바로 말해요!", "Tell me right away if anything hurts!"],
    ["주사는 안 아파요. 아주 조금만요.", "The shot won't hurt. Just a tiny bit."],
    ["다친 건 제가 낫게 해 줄게요.", "I'll patch up whatever gets hurt."],
  ],
  archerGini: [
    ["바람이 좋네. 화살이 멀리 가겠어.", "Nice wind. My arrows will fly far."],
    ["숨을 멈추고… 지금!", "Hold your breath... now!"],
    ["화살은 한 발이면 돼. 노려보면 알지.", "One arrow's all it takes. You just have to aim."],
  ],
  detectiveGini: [
    ["흠, 수상한 냄새가 나는군.", "Hmm, I smell something suspicious."],
    ["단서는 늘 눈앞에 있지. 돋보기만 있으면.", "Clues are always right there. With a magnifier."],
    ["범인은… 이 안에 있어!", "The culprit... is in here!"],
  ],
  plainGini: [
    ["그냥 기니예요. 그냥 좋아요.", "Just a plain Gini. Just fine with that."],
    ["아무것도 안 걸쳐도 나는 나야.", "Wearing nothing, I'm still me."],
    ["꾸밈없는 게 제일 편해요.", "Plain is the most comfortable."],
  ],
  knightGini: [
    ["내 검과 방패가 기니를 지킨다!", "My sword and shield protect Gini!"],
    ["기사의 맹세에 두 말은 없다.", "A knight's oath has no second thoughts."],
    ["방패 뒤에 숨어도 좋아. 내가 막을게.", "Hide behind my shield. I've got you."],
  ],
  sageGini: [
    ["허허, 오래 살다 보니 별일이 다 있군.", "Heh heh, in my long life I've seen it all."],
    ["마법서는 읽는 게 아니라 느끼는 거란다.", "A spellbook isn't read, it's felt."],
    ["젊은이, 차나 한 잔 하겠나?", "Young one, care for some tea?"],
  ],
};

export function getCompanionSayingCount(outfit: Outfit) {
  return SAYINGS[outfit].length;
}

export function getCompanionSaying(outfit: Outfit, index = 0) {
  const lines = SAYINGS[outfit];
  const [ko, en] = lines[index % lines.length];
  return t(ko, en);
}
