import { useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../components/GameText";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { APP_MAX_WIDTH, colors, fonts } from "../theme";
import { FadingImage } from "../components/FadingImage";
import { CompanionSpeech } from "../components/CompanionSpeech";
import { CompanionNameTag, CompanionUpgradeButton, type CompanionTag } from "../components/CompanionNameTag";
import { COMPANION_WALLPAPER_COLOR, CompanionWallpaper } from "../components/CompanionWallpaper";
import { companionDivider, companionHomeBackground, companionSkillImages, food, goldKit, icons, kit, shardImageForLevel, skillImages, statIcons, uiImages } from "../assets";
import { getCompanionSaying, getCompanionSayingCount } from "../state/companionSayings";
import { COMPANION_SKILL_NAMES, COMPANION_SKILL_SUMMARIES } from "../state/companionSkills";
import { EnemySprite } from "../components/EnemySprite";
import { NineSlice, Panel } from "../components/NineSlice";
import { ProgressBar } from "../components/ProgressBar";
import { CharacterSprite } from "../components/CharacterSprite";
import {
  getOutfitName,
  getOutfitStats,
  isGumihoRevealed,
  KNIGHT_EXECUTE_STREAK,
  OUTFIT_FORCED_MANUAL,
  OUTFIT_NO_OFFLINE,
  OUTFIT_SURE_DROPS,
  OUTFIT_SKILL_POWER,
  SAGE_BEAM_PROC_CHANCE,
  describeEffect,
  describeEffectParts,
} from "../state/buffs";
import type { BuffEffect } from "../state/buffs";
import { tutorialRef } from "../components/tutorialTargets";
import { gridSpriteFit } from "../components/companionGridFit";
import { StrokedText } from "../components/StrokedText";
import { LockBadge } from "../components/LockBadge";
import { BOX_RESCUE_OUTFITS, getOutfitGemPrice, isOutfitUnlocked, OUTFIT_GEM_PRICE, OUTFIT_LOOP_GRANT, OUTFIT_UNLOCK_STAGE } from "../state/unlocks";
import { ConfirmModal } from "../components/ConfirmModal";
import { COMPANION_MAX_LEVEL, COMPANION_SHARD_STAGE, getCompanionLevel, getCompanionShards, getShardCost } from "../state/progression";
import { getCompanionLevelCap } from "../state/lab";
import { BOSS_NAME, getEnemyKind, getStageCode, STAGES } from "../state/stages";
import type { GameState, Outfit } from "../types";
import { t } from "../i18n";

// Each entry swaps the battle sprite to that companion's art and grants whichever of these
// quirks apply for as long as it stays equipped.
function companionDetail(outfit: Outfit, level = 0) {
  const parts: string[] = [];
  const stats = getOutfitStats(outfit, level);
  const buff = Object.keys(stats.buff).length > 0 ? stats.buff : undefined;
  if (buff) parts.push(describeEffect(buff));
  const missChance = stats.missChance;
  if (missChance)
    parts.push(
      t(`${missChance}% 확률로 공격 빗나감`, `${missChance}% chance to whiff`, `${missChance}%の確率で攻撃が外れる`, `${missChance}%概率攻击落空`),
    );
  const hitCount = stats.hitCount > 1 ? stats.hitCount : 0;
  if (hitCount) parts.push(t(`한 번에 ${hitCount}타씩 타격`, `Strikes ${hitCount} times per hit`, `一度に${hitCount}回攻撃`, `每次攻击${hitCount}连击`));
  const foodDurationBonus = stats.foodBonusSec;
  if (foodDurationBonus)
    parts.push(
      t(
        `음식 효과시간 +${foodDurationBonus}초`,
        `+${foodDurationBonus}s food buff duration`,
        `料理効果時間 +${foodDurationBonus}秒`,
        `食物效果时间 +${foodDurationBonus}秒`,
      ),
    );
  const firstStrike = stats.firstStrike;
  if (firstStrike)
    parts.push(
      t(
        `적마다 첫 공격은 일반 공격 ×${firstStrike} (치명타 없음)`,
        `First hit on each enemy is ×${firstStrike} a normal attack (no crit)`,
        `敵ごとの初撃は通常攻撃の${firstStrike}倍（クリティカルなし）`,
        `对每个敌人的首次攻击为普通攻击的${firstStrike}倍（无暴击）`,
      ),
    );
  if (OUTFIT_SURE_DROPS[outfit]) parts.push(t("재료 드랍 확률 100%", "100% ingredient drop rate", "素材ドロップ率100%", "材料掉落率100%"));
  const cooldownReduction = stats.cooldownSec;
  if (cooldownReduction)
    parts.push(
      t(
        `스킬 쿨타임 -${cooldownReduction}초`,
        `Skill cooldown -${cooldownReduction}s`,
        `スキルクールタイム -${cooldownReduction}秒`,
        `技能冷却 -${cooldownReduction}秒`,
      ),
    );
  const skillPower = OUTFIT_SKILL_POWER[outfit];
  if (skillPower)
    parts.push(
      t(
        `스킬 효과 ×${skillPower} (기니빔 보스 피해 최대 80%)`,
        `Skill power ×${skillPower} (Guinea Beam up to 80% boss damage)`,
        `スキル効果×${skillPower}（ギニービームのボスダメージ最大80%）`,
        `技能效果×${skillPower}（吉妮光束对首领伤害最高80%）`,
      ),
    );
  if (OUTFIT_FORCED_MANUAL[outfit])
    parts.push(t("항상 수동 전투 (탭해서 공격)", "Always manual combat (tap to attack)", "常に手動戦闘（タップで攻撃）", "始终手动战斗（点击攻击）"));
  if (OUTFIT_NO_OFFLINE[outfit])
    parts.push(t("휴식(오프라인) 중에는 사냥 안 함", "Doesn't hunt while resting (offline)", "休憩中（オフライン）は狩りをしない", "休息（离线）期间不进行狩猎"));
  const shotsBeforeReload = stats.shotsBeforeReload;
  if (shotsBeforeReload)
    parts.push(
      t(
        `${shotsBeforeReload}발마다 재장전 ${stats.reloadMs / 1000}초`,
        `Reloads every ${shotsBeforeReload} shots (${stats.reloadMs / 1000}s)`,
        `${shotsBeforeReload}発ごとに再装填 ${stats.reloadMs / 1000}秒`,
        `每${shotsBeforeReload}发装填 ${stats.reloadMs / 1000}秒`,
      ),
    );
  return parts.length > 0 ? parts.join(" · ") : t("동료 없이 다닐 때", "Traveling without a companion", "一人で旅する時", "独自旅行时");
}

// The same quirks as companionDetail, each with an icon — the companion cards lead with the
// icon and keep the words as a caption.
const EFFECT_ICONS: Partial<Record<keyof BuffEffect, number>> = {
  attack: statIcons.attack,
  criticalDamage: statIcons.criticalDamage,
  criticalChance: statIcons.criticalChance,
  gold: statIcons.goldBonus,
  attackSpeed: icons.energy,
  cookSpeed: food.cookPotTrim,
};

function companionEffects(outfit: Outfit, level = 0): { icon: number; text: string }[] {
  const parts: { icon: number; text: string }[] = [];
  const stats = getOutfitStats(outfit, level);
  const buff = Object.keys(stats.buff).length > 0 ? stats.buff : undefined;
  if (buff) for (const part of describeEffectParts(buff)) parts.push({ icon: EFFECT_ICONS[part.key] ?? icons.star, text: part.text });
  const missChance = stats.missChance;
  if (missChance)
    parts.push({ icon: statIcons.criticalChance, text: t(`${missChance}% 빗나감`, `${missChance}% whiff`, `${missChance}%ミス`, `${missChance}%落空`) });
  const hitCount = stats.hitCount > 1 ? stats.hitCount : 0;
  if (hitCount) parts.push({ icon: skillImages.barrage, text: t(`${hitCount}연타`, `${hitCount}-hit combo`, `${hitCount}連撃`, `${hitCount}连击`) });
  const foodDurationBonus = stats.foodBonusSec;
  if (foodDurationBonus)
    parts.push({
      icon: food.cookPotTrim,
      text: t(`음식 시간 +${foodDurationBonus}초`, `+${foodDurationBonus}s food duration`, `料理時間 +${foodDurationBonus}秒`, `食物时间 +${foodDurationBonus}秒`),
    });
  const firstStrike = stats.firstStrike;
  if (firstStrike)
    parts.push({ icon: statIcons.attack, text: t(`첫 공격 ×${firstStrike}`, `First hit ×${firstStrike}`, `初撃×${firstStrike}`, `首击×${firstStrike}`) });
  if (OUTFIT_SURE_DROPS[outfit]) parts.push({ icon: icons.chest, text: t("재료 드랍 100%", "100% ingredient drop", "素材ドロップ100%", "材料掉落100%") });
  const cooldownReduction = stats.cooldownSec;
  if (cooldownReduction)
    parts.push({
      icon: icons.energy,
      text: t(`쿨타임 -${cooldownReduction}초`, `Cooldown -${cooldownReduction}s`, `クールタイム -${cooldownReduction}秒`, `冷却 -${cooldownReduction}秒`),
    });
  const skillPower = OUTFIT_SKILL_POWER[outfit];
  if (skillPower)
    parts.push({ icon: skillImages.beam, text: t(`스킬 효과 ×${skillPower}`, `Skill power ×${skillPower}`, `スキル効果×${skillPower}`, `技能效果×${skillPower}`) });
  if (OUTFIT_FORCED_MANUAL[outfit])
    parts.push({ icon: skillImages.barrage, text: t("항상 수동 전투", "Always manual combat", "常に手動戦闘", "始终手动战斗") });
  if (OUTFIT_NO_OFFLINE[outfit])
    parts.push({ icon: icons.home, text: t("휴식 중 사냥 안 함", "Doesn't hunt while resting", "休憩中は狩りをしない", "休息期间不狩猎") });
  if (outfit === "witchGini" || outfit === "sageGini")
    parts.push({ icon: icons.potionBlue, text: t("모든 공격이 마법", "Every attack is magic", "すべての攻撃が魔法", "所有攻击皆为魔法") });
  if (stats.bossStunResist)
    parts.push({
      icon: statIcons.criticalChance,
      text: t(`보스 기절 스킬 -${stats.bossStunResist}%`, `-${stats.bossStunResist}% boss stun chance`, `ボス気絶スキル -${stats.bossStunResist}%`, `Boss眩晕技能 -${stats.bossStunResist}%`),
    });
  if (stats.beamProcChance)
    parts.push({
      icon: skillImages.beam,
      text: t(`${stats.beamProcChance}% 확률로 기니빔 발사`, `${stats.beamProcChance}% chance to fire a Guinea Beam`, `${stats.beamProcChance}%の確率でギニービーム発射`, `${stats.beamProcChance}%概率发射吉妮光束`),
    });
  if (outfit === "nurseGini")
    parts.push({ icon: food.cookPotTrim, text: t("적중마다 음식 버프 +1초", "+1s food buff per hit", "命中ごとに料理バフ +1秒", "每次命中食物buff +1秒") });
  if (outfit === "knightGini")
    parts.push({
      icon: skillImages.execute,
      text: t(`${KNIGHT_EXECUTE_STREAK}마리마다 다음 1마리 즉사`, `Every ${KNIGHT_EXECUTE_STREAK} kills, the next dies outright`, `${KNIGHT_EXECUTE_STREAK}体ごとに次の1体を即死`, `每${KNIGHT_EXECUTE_STREAK}只，下一只秒杀`),
    });
  const shotsBeforeReload = stats.shotsBeforeReload;
  if (shotsBeforeReload)
    parts.push({
      icon: icons.energy,
      text: t(`${shotsBeforeReload}발 · 재장전 ${stats.reloadMs / 1000}초`, `${shotsBeforeReload} rounds · ${stats.reloadMs / 1000}s reload`, `${shotsBeforeReload}発・リロード ${stats.reloadMs / 1000}秒`, `${shotsBeforeReload}发 · 装填 ${stats.reloadMs / 1000}秒`),
    });
  if (stats.extraHitChance)
    parts.push({
      icon: statIcons.attack,
      text: t(`${stats.extraHitChance}% 추가타`, `${stats.extraHitChance}% extra hit`, `${stats.extraHitChance}%追加打`, `${stats.extraHitChance}%追加打击`),
    });
  return parts.length > 0 ? parts : [{ icon: icons.heart, text: t("동료 없이", "No companion", "一人で", "独自一人") }];
}

// A big icon with a small caption beside it.
function IconFact({ icon, caption, children }: { icon?: number; caption: string; children?: React.ReactNode }) {
  return (
    <View style={styles.fact}>
      {children ?? <Image source={icon} style={styles.factIcon} />}
      <Text style={styles.factCaption}>{caption}</Text>
    </View>
  );
}

// `detail` isn't translated here (module-scope, evaluated once at import — baking in
// whatever language was active then) — call companionDetail(outfit) fresh at display time
// instead (see the preview panel below), which is what every other reader of this array uses.
export const COMPANIONS: { outfit: Outfit; name: string; blurb: string; detail: string; revealedName?: string; revealedBlurb?: string }[] = [
  { outfit: "default", name: "모험기니", blurb: "건초에 지쳐 새로운 끼니를 찾아 세상을 모험하는 기니.", detail: companionDetail("default") },
  {
    outfit: "explorerHamster",
    name: "탐험기니",
    blurb: "전설의 당근을 찾아 세상을 탐험하는 호기심 많은 기니.",
    detail: companionDetail("explorerHamster"),
  },
  {
    outfit: "tetoGini",
    name: "테토기니",
    blurb: "멋을 위해 선글라스를 쓴 헬창 기니. 하지만 어두워서 가끔 헛스윙을 한다.",
    detail: companionDetail("tetoGini"),
  },
  {
    outfit: "assassinGini",
    name: "암살기니",
    blurb: "두건으로 얼굴을 가리고 단검을 숨긴 그림자 속의 자객.",
    detail: companionDetail("assassinGini"),
  },
  {
    outfit: "egenGini",
    name: "꽃잎기니",
    blurb: "벚꽃 지팡이를 든 다정하고 상냥한 기니. 함께 있으면 마음이 편안해진다.",
    revealedName: "구미호기니",
    revealedBlurb: "사실은 기니가 아니라 둔갑한 구미호. 다정한 얼굴 뒤에 아홉 개의 꼬리를 숨기고 있다.",
    detail: companionDetail("egenGini"),
  },
  {
    outfit: "samuraiGini",
    name: "사무라이기니",
    blurb: "벚꽃 해변을 떠도는 과묵한 떠돌이 무사. 칼은 단 한 번 뽑으면 충분하다.",
    detail: companionDetail("samuraiGini"),
  },
  {
    outfit: "chefGini",
    name: "셰프기니",
    blurb: "빵집 골목 주방에서 반죽하던 요리사 기니. 국자 하나면 어떤 요리든 뚝딱이다.",
    detail: companionDetail("chefGini"),
  },
  {
    outfit: "witchGini",
    name: "마녀기니",
    blurb: "수상한 집의 마법을 연구하던 기니. 모든 공격이 마법이라, 제자리에서 불꽃·얼음·독·번개·빛·유령불 등 여러 마법을 쏘아 싸운다.",
    detail: `${companionDetail("witchGini")} · 모든 공격이 마법`,
  },
  // After 마녀기니 (36스테이지, loop 1): 복서기니 only joins once loop 2 is done.
  {
    outfit: "boxerGini",
    name: "복서기니",
    blurb: "글러브를 벗는 법이 없는 열혈 복서. 2회차를 마칠 때쯤 단련 끝에 합류한다.",
    detail: companionDetail("boxerGini"),
  },
  // Loop 3's free grant (OUTFIT_LOOP_GRANT), same mechanism as 복서기니 above.
  {
    outfit: "cowboyGini",
    name: "카우보이기니",
    blurb: "총을 뽑아 든 서부의 총잡이 기니. 3회차를 마치면 합류한다.",
    detail: companionDetail("cowboyGini"),
  },
  // 기니상자 전용 (BOX_RESCUE_OUTFITS). 다른 상자 전용 동료와 달리 진짜 능력이 있어서
  // transparentGiniDetail()로 따로 설명 — OUTFIT_NO_ATTACK(공격 불가) + 3초마다 일반 몹을
  // 공짜로 지나침(useGameState.ts의 스킵 타이머), 보스는 지나칠 수 없어 장착 스킬로만 잡는다.
  {
    outfit: "transparentGini",
    name: "투명기니",
    blurb: "너무 투명해서 몹들도 눈치를 못 채는 기니. 슬쩍 지나가면 몹은 자기가 왜 없어졌는지도 모른다 — 그치만 보스는 눈치가 빨라서 안 통한다. 4회차부터 기니상자에서 무작위로 나타난다.",
    detail: transparentGiniDetail(),
  },
  {
    outfit: "nurseGini",
    name: "간호사기니",
    blurb: "주사기를 든 상냥한 간호사 기니. 공격할 때마다 몰래 음식 버프 시간을 늘려준다. 기니상자에서 무작위로 나타난다.",
    detail: nurseGiniDetail(),
  },
  {
    outfit: "archerGini",
    name: "궁수기니",
    blurb: "활과 화살을 다루는 숲의 궁수 기니. 제자리에 선 채로 화살만 쏘지만 조준은 정확하다. 기니상자에서 무작위로 나타난다.",
    detail: companionDetail("archerGini"),
  },
  {
    outfit: "detectiveGini",
    name: "탐정기니",
    blurb: "돋보기를 든 명탐정 기니. 몹이 뭘 떨어뜨릴지 미리 알아채는 눈썰미가 있다. 기니상자에서 무작위로 나타난다.",
    detail: companionDetail("detectiveGini"),
  },
  {
    outfit: "plainGini",
    name: "그냥기니",
    blurb: "아무 꾸밈도 없는 그냥 기니. 특별한 건 없지만 그래서 오히려 두루두루 쓸만하다. 기니상자에서 무작위로 나타난다.",
    detail: companionDetail("plainGini"),
  },
  {
    outfit: "knightGini",
    name: "기사기니",
    blurb: "검과 방패를 든 용맹한 기사 기니. 보스의 기술을 곧잘 막아내고, 가끔 한 놈을 단칼에 끝내버린다. 기니상자에서 무작위로 나타난다.",
    detail: knightGiniDetail(),
  },
  {
    outfit: "sageGini",
    name: "현자기니",
    blurb: "지팡이와 마법서를 든 늙은 현자 기니. 모든 공격이 마법이고, 가끔 지팡이 끝에서 기니빔이 터진다. 기니상자에서 무작위로 나타난다.",
    detail: sageGiniDetail(),
  },
];

// 투명기니만의 진짜 능력 — companionDetail()이 읽는 숫자 스탯(OutfitStats)에 없는 거라 직접 쓴다.
function transparentGiniDetail() {
  return t(
    "공격을 하지 않음 — 대신 3초마다 몹이나 중간보스를 슬쩍 지나침(골드·재료 없이 처치 처리, 보스는 못 지나침)",
    "Never attacks — instead slips past a mob or mini-boss every 3s (counts as defeated, no gold or materials; can't skip a real boss)",
    "攻撃はしない — 代わりに3秒ごとにモンスターや中ボスをこっそりすり抜ける（撃破扱いだが金貨・素材はなし、ボスには通用しない）",
    "不进行攻击——取而代之，每3秒悄悄放过小怪或中boss（算作击败但没有金币和材料，对真正的boss无效）",
  );
}

// 간호사기니: companionDetail이 읽는 공격력 버프에, OutfitStats에 없는 적중당 음식 버프 연장을
// 덧붙인다 (NURSE_FOOD_EXTEND_MS, useGameState.ts).
function nurseGiniDetail() {
  return `${companionDetail("nurseGini")} · ${t(
    "공격 적중마다 음식 버프 남은 시간 +1초",
    "+1s to food buffs' remaining time per landed hit",
    "攻撃命中ごとに料理バフの残り時間 +1秒",
    "每次命中食物buff剩余时间+1秒",
  )}`;
}

// 기사기니: 둘 다 companionDetail이 못 읽는 수치라(bossStunResist는 OutfitStats에만 있고,
// 즉사 스트릭은 useGameState.ts의 별도 메커니즘) 완전히 직접 쓴다.
function knightGiniDetail() {
  const resist = getOutfitStats("knightGini").bossStunResist;
  return t(
    `보스 기절형 스킬 발동 확률 -${resist}% · 보스 제외 ${KNIGHT_EXECUTE_STREAK}마리 처치마다 다음 한 마리는 체력과 무관하게 즉사(처형 모션)`,
    `-${resist}% chance of a boss's stun skill landing · every ${KNIGHT_EXECUTE_STREAK} non-boss kills, the next one dies outright, whatever's left of it (Execute motion)`,
    `ボスの気絶スキル発動率 -${resist}% · ボス以外を${KNIGHT_EXECUTE_STREAK}体倒すごとに次の1体は体力に関係なく即死（処刑モーション）`,
    `Boss眩晕技能触发率 -${resist}% · 每击败${KNIGHT_EXECUTE_STREAK}只非boss敌人，下一只无视剩余血量直接秒杀（处刑动作）`,
  );
}

// 현자기니: companionDetail이 읽는 경험치 버프에, OutfitStats에 없는 기니빔 프록 확률을
// 덧붙인다 (beamProcChance, useAutoBattle.ts).
function sageGiniDetail() {
  return `${companionDetail("sageGini")} · ${t(
    `${SAGE_BEAM_PROC_CHANCE}% 확률로 일반공격이 기니빔으로 발사`,
    `${SAGE_BEAM_PROC_CHANCE}% chance a normal attack fires as a Guinea Beam instead`,
    `${SAGE_BEAM_PROC_CHANCE}%の確率で通常攻撃がギニービームとして発射される`,
    `${SAGE_BEAM_PROC_CHANCE}%概率普通攻击会变成吉妮光束`,
  )}`;
}

// The info panel over the room. Everything about shards in one card (the bar and upgrade
// button, where they come from, what each level gives), then the signature skill: icon and
// name as the heading, its description under it.
// How much one level changes it, as "+4.5초" or "-4.5초": the change between the first numbers in
// the two effect texts (minus when the number goes down, e.g. -60초 → -64.5초), with the unit
// that follows the number ("초", "%", "배").
function gainBetween(now: string, next: string) {
  const number = /[+\-]?\d+(?:\.\d+)?/;
  const a = now.match(number);
  const b = next.match(number);
  if (!a || !b) return "";
  const change = Number(b[0]) - Number(a[0]);
  const diff = Math.abs(change);
  const unit = next.slice((b.index ?? 0) + b[0].length).trim().split(/\s/)[0];
  return `${change < 0 ? "-" : "+"}${Number(diff.toFixed(2))}${unit}`;
}

function CompanionInfoPanel({
  outfit,
  level,
  tag,
  onUpgrade,
  reachedStage,
  onGoStage,
}: {
  outfit: Outfit;
  level: number;
  tag: CompanionTag;
  onUpgrade: () => void;
  reachedStage: number;
  onGoStage: (stage: number) => void;
}) {
  const shardStage = COMPANION_SHARD_STAGE[outfit];
  const shardKind = getEnemyKind(shardStage);
  const reached = shardStage <= reachedStage;
  // What changes between this level and the next, as [now, next] pairs.
  const nowEffects = companionEffects(outfit, level);
  const nextEffects = tag.maxed || level + 1 > COMPANION_MAX_LEVEL ? [] : companionEffects(outfit, level + 1);
  const levelChanges = nowEffects.flatMap((effect, index) => (nextEffects[index] && nextEffects[index].text !== effect.text ? [[effect, nextEffects[index]] as const] : []));
  // Two pages to swipe between (effects with the signature skill, then the shards), dots under them.
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const scroller = useRef<ScrollView>(null);
  // The pager is as tall as the taller page's content (measured), so neither page has dead space.
  const [heights, setHeights] = useState<number[]>([0, 0]);
  const measure = (index: number) => (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    setHeights((previous) => (previous[index] === next ? previous : previous.map((value, at) => (at === index ? next : value))));
  };
  const pagerHeight = Math.max(...heights, 1);
  const pageStyle = [styles.infoPage, { width, height: pagerHeight }];
  const labels = [t("모험 효과와 전용 스킬", "Effects and Skill"), t("기니의 조각", "Gini's Shards")];
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / width))}
          style={{ height: pagerHeight }}
        >
          <View style={pageStyle}>
            <View onLayout={measure(0)}>
              <View style={styles.topRow}>
                <View style={styles.sideCol}>
                          <Text style={styles.tileLabel}>{t("모험 효과", "Adventure Effects")}</Text>
                          <View style={styles.colBody}>
                            <View style={styles.tileFacts}>
                              {companionEffects(outfit, level).map((effect) => (
                                <IconFact key={effect.text} icon={effect.icon} caption={effect.text} />
                              ))}
                            </View>
                          </View>
                </View>
                <View style={styles.vRule} />
                <View style={styles.sideCol}>
                          <Text style={styles.tileLabel}>{t("전용 스킬", "Signature Skill")}</Text>
                          <View style={styles.colBody}>
                            <View style={styles.skillHeadRow}>
                              <Image source={companionSkillImages[outfit]} style={styles.skillIcon} />
                              <View style={styles.skillCopy}>
                                <Text style={styles.skillNameLeft}>{t(COMPANION_SKILL_NAMES[outfit])}</Text>
                                <Text style={styles.skillDescLeft}>{t(COMPANION_SKILL_SUMMARIES[outfit])}</Text>
                              </View>
                            </View>
                          </View>
                </View>
              </View>
            </View>
          </View>
          <View style={pageStyle}>
            <View onLayout={measure(1)}>
              <View style={styles.shardSection}>
                <View style={styles.shardMain}>
                  <View style={styles.shardTitleRow}>
                    <Image source={shardImageForLevel(tag.level)} style={styles.shardTitleIcon} />
                    <Text style={styles.shardTitle}>{t("기니의 조각", "Gini's Shards")}</Text>
                  </View>
                  <View style={styles.colBody}>
                    {/* The level lines and the bar share one width: the bar is as wide as the lines above it. */}
                    <View style={styles.shardFit}>
                      {levelChanges.length === 0 ? (
                        <Text style={styles.levelLine}>{tag.maxed ? t("최고 레벨이에요", "Max level") : t("레벨이 올라도 달라지는 효과가 없어요", "Levels change nothing")}</Text>
                      ) : (
                        levelChanges.map(([now, next]) => (
                      <View key={now.text} style={styles.levelStack}>
                <Text style={styles.levelNextTitle}>{t("레벨업", "Level Up")}</Text>
                {/* The effect as it is now, and in red how much the next level adds to it. */}
                <Text style={styles.levelNext}>
                  {now.text}
                  <Text style={styles.levelGain}>{` (${gainBetween(now.text, next.text)})`}</Text>
                </Text>
              </View>
                    ))
                      )}
                      <View style={styles.barRow}>
                        <Text style={styles.barLevel}>{`Lv.${level}`}</Text>
                        <ProgressBar progress={tag.progress} fill={tag.fill} height={24} label={tag.barLabel} style={styles.shardBar} />
                        {!tag.maxed && <CompanionUpgradeButton compact tag={tag} onUpgrade={onUpgrade} />}
                      </View>
                    </View>
                  </View>
                </View>
                <View style={styles.shardSource}>
                  <Text style={styles.subLabel}>{t(`${BOSS_NAME[shardKind]} 드랍`, `${t(BOSS_NAME[shardKind])} Drop`)}</Text>
                  <View style={styles.dropSprite}>
                    <EnemySprite boss kind={shardKind} animation="idle" size={72} restartKey={`shard-${outfit}`} />
                  </View>
                  <Pressable
                    disabled={!reached}
                    onPress={() => onGoStage(shardStage)}
                    accessibilityRole="button"
                    accessibilityLabel={reached ? t(`${STAGES[shardStage].area}(으)로 이동`, `Go to ${t(STAGES[shardStage].area)}`) : t(`${STAGES[shardStage].area}, 아직 못 가요`, `${t(STAGES[shardStage].area)}, not reached yet`)}
                    hitSlop={4}
                    style={({ pressed }) => [styles.stageChip, !reached && styles.stageChipLocked, pressed && styles.stageChipPressed]}
                  >
                    <Text style={[styles.stageChipText, !reached && styles.stageChipTextLocked]} numberOfLines={2}>
                      {getStageCode(shardStage)} {t(STAGES[shardStage].area)}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      )}
      <View style={styles.dots}>
        {labels.map((label, index) => (
          <Pressable
            key={label}
            hitSlop={8}
            onPress={() => {
              setPage(index);
              scroller.current?.scrollTo({ x: index * width, animated: true });
            }}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={[styles.dot, index === page && styles.dotActive]}
          />
        ))}
      </View>
    </View>
  );
}

// The padlock of a newly joined companion jumps, spins off and fades away.
function BreakingLock() {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(350, withTiming(1, { duration: 600, easing: Easing.out(Easing.quad) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [{ translateY: -t.value * 26 + t.value * t.value * 30 }, { translateX: t.value * 14 }, { rotate: `${t.value * 200}deg` }, { scale: 1 + t.value * 0.3 }],
  }));
  return (
    <Animated.View style={[styles.breaking, style]} pointerEvents="none">
      <LockBadge />
    </Animated.View>
  );
}

// The name tag under the companion in the room: name, level and shards toward the next level.
export function companionTag(outfit: Outfit, progress: Pick<GameState, "companionLevels" | "companionShards" | "labUnlocked" | "bossesCleared">): CompanionTag {
  const level = getCompanionLevel(progress, outfit);
  const shards = getCompanionShards(progress, outfit);
  const shardCost = getShardCost(level);
  const trueMax = level >= COMPANION_MAX_LEVEL;
  const maxed = level >= getCompanionLevelCap(progress);
  const pendingLabUnlock = maxed && !trueMax;
  return {
    name: getCompanionName(outfit, progress),
    level,
    progress: maxed ? 100 : Math.min(100, (shards / shardCost) * 100),
    fill: trueMax ? "blue" : pendingLabUnlock ? "gold" : shards >= shardCost ? "green" : "gold",
    barLabel: trueMax ? t("최고 레벨", "Max") : pendingLabUnlock ? t("연구소 필요", "Lab Needed") : `${shards} / ${shardCost}`,
    line: getCompanionSaying(outfit),
    maxed,
    canUpgrade: !maxed && shards >= shardCost,
    levelLabel: trueMax ? t(`Lv.${level} 최고`, `Lv.${level} Max`) : `Lv.${level}`,
  };
}

export function getCompanionName(outfit: Outfit, state: Pick<GameState, "bossesCleared">) {
  return t(getOutfitName(outfit, state));
}

export function CompanionsScreen({
  equippedOutfit,
  highestStageNumber,
  onEquip,
  outfitsSeen,
  onSeen,
  gems,
  gold,
  reachedStage,
  onGoStage,
  purchasedOutfits,
  onPurchase,
  onOpenShop,
  progress,
  onUpgrade,
}: {
  // 동료 승급 (state/progression.ts); labUnlocked for the 연구소-gated cap past Lv.5;
  // bossesCleared for egenGini's 꽃잎기니→구미호기니 name/blurb reveal (getCompanionInfo).
  progress: Pick<GameState, "companionLevels" | "companionShards" | "labUnlocked" | "bossesCleared">;
  onUpgrade: (outfit: Outfit) => void;
  equippedOutfit: Outfit;
  // Furthest stage reached (0-based) — companions join on arriving at their stage.
  highestStageNumber: number;
  onEquip: (outfit: Outfit) => void;
  // Companions shown unlocked last visit (undefined = never tracked), and the report on leaving.
  outfitsSeen: Outfit[] | undefined;
  onSeen: (outfits: Outfit[]) => void;
  // For gem-bought companions — any stage one unlocked early (OUTFIT_EARLY_UNLOCK_GEMS).
  gems: number;
  gold: number;
  // The furthest stage reached (0-based), and going to one: the info panel's shard-drop chip jumps to that boss stage.
  reachedStage: number;
  onGoStage: (stage: number) => void;
  purchasedOutfits: Outfit[] | undefined;
  onPurchase: (outfit: Outfit) => void;
  onOpenShop: () => void;
}) {
  // egenGini shows as "꽃잎기니" until her own stage's boss falls, then "구미호기니" — see buffs.ts's getOutfitName.
  const companionDisplay = (item: (typeof COMPANIONS)[number]) =>
    item.revealedName && isGumihoRevealed(progress) ? { name: item.revealedName, blurb: item.revealedBlurb ?? item.blurb } : { name: item.name, blurb: item.blurb };
  // A locked companion whose gem button was tapped: confirm before spending.
  const [buying, setBuying] = useState<Outfit | null>(null);
  const unlockedNow = COMPANIONS.filter((item) => isOutfitUnlocked(item.outfit, highestStageNumber, purchasedOutfits)).map((item) => item.outfit);
  // Unlocked since the last visit: their padlock breaks open this time.
  const [freshlyUnlocked] = useState(() => (outfitsSeen ? unlockedNow.filter((outfit) => !outfitsSeen.includes(outfit)) : []));
  const latest = useRef({ unlockedNow, onSeen });
  useEffect(() => {
    latest.current = { unlockedNow, onSeen };
  });
  useEffect(() => () => latest.current.onSeen(latest.current.unlockedNow), []);

  const [pageHeight, setPageHeight] = useState(0);
  // The room flips from the companion standing on the rug to a panel of its details.
  const [infoOpen, setInfoOpen] = useState(false);
  // Which of the companion's three lines is in the bubble: tapping it (or the companion) moves on
  // to the next; a different companion starts from its first again.
  const [lineAt, setLineAt] = useState<{ outfit: Outfit; index: number }>({ outfit: equippedOutfit, index: 0 });
  const lineIndex = lineAt.outfit === equippedOutfit ? lineAt.index : 0;
  const nextLine = () => setLineAt({ outfit: equippedOutfit, index: (lineIndex + 1) % getCompanionSayingCount(equippedOutfit) });
  const topInset = useSafeAreaInsets().top;
  const sceneWidth = Math.min(useWindowDimensions().width, APP_MAX_WIDTH);
  // The whole room, down to the rug the equipped companion stands on.
  // Three companion tiles per row inside the page's 16px side padding.
  const tileSize = Math.floor((sceneWidth - 32 - GRID_GAP * 2) / 3);
  const { height: sceneHeight, spriteLeft, spriteTop, plateTop, barTop, headTop, imageTop, imageHeight, imageBottom, wallpaperTop } = companionRoomLayout(sceneWidth, topInset);
  const dividerHeight = (sceneWidth * companionDivider.height) / companionDivider.width;
  // The list's heading sits a quarter as far under the divider plank as it used to (the page
  // starts its content 20px down, so the spacer above it is this minus 20), and the same gap
  // again between it and the companions, so it is centred between the plank and the grid.
  const dividerBottom = imageBottom + dividerHeight / 2;
  const titleGap = (sceneHeight + 4 - dividerBottom) / 4;
  const titleTop = dividerBottom + titleGap;

  return (
    <View style={styles.page} onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}>
      {pageHeight > wallpaperTop && <CompanionWallpaper width={sceneWidth} top={wallpaperTop} height={pageHeight - wallpaperTop} />}
      {/* Like the shop: the room illustration runs edge to edge up under the status bar behind the
          heading, darkened on top for the text and dissolving into the page colour below. */}
      <View style={{ height: titleTop - 20 }} />
      <View style={[styles.scene, { width: sceneWidth, height: sceneHeight, paddingTop: 20 + topInset }]}>
        <FadingImage source={companionHomeBackground} width={sceneWidth} height={imageHeight} top={imageTop} fade={ROOM_FADE} />
        <LinearGradient colors={["rgba(28, 16, 8, 0.95)", "rgba(28, 16, 8, 0.8)", "rgba(28, 16, 8, 0)"]} locations={[0, 0.6, 1]} style={styles.sceneTopWash} pointerEvents="none" />
        <View style={styles.titleRow}>
          <View style={styles.titleCopy}>
            <Text style={styles.kicker}>FRIENDS</Text>
            <Text style={styles.title}>{t("동료", "Companions")}</Text>
          </View>
        </View>
        {!infoOpen && (
          <Pressable onPress={nextLine} accessibilityRole="button" accessibilityLabel={t("대사 넘기기", "Next line")} style={{ position: "absolute", left: spriteLeft, top: spriteTop }}>
            <CharacterSprite outfit={equippedOutfit} animation="idle" size={SCENE_SPRITE} restartKey={equippedOutfit} />
          </Pressable>
        )}
        {infoOpen && (
          // A full-height slot over the room, so the panel sits at the middle of the illustration.
          <View style={styles.infoSlot} pointerEvents="box-none">
            <View style={styles.infoPanel}>
              <View style={styles.infoPanelBg} pointerEvents="none">
                <NineSlice slice={kit.panel} scale={0.4} />
              </View>
              <CompanionInfoPanel outfit={equippedOutfit} level={getCompanionLevel(progress, equippedOutfit)} tag={companionTag(equippedOutfit, progress)} onUpgrade={() => onUpgrade(equippedOutfit)} reachedStage={reachedStage} onGoStage={onGoStage} />
            </View>
          </View>
        )}
        <CompanionNameTag
          tag={companionTag(equippedOutfit, progress)}
          plateTop={plateTop}
          barTop={barTop}
          onUpgrade={() => onUpgrade(equippedOutfit)}
          onInfo={() => setInfoOpen((open) => !open)}
          infoOpen={infoOpen}
          withBar={!infoOpen}
        />
        {!infoOpen && <CompanionSpeech line={getCompanionSaying(equippedOutfit, lineIndex)} maxWidth={sceneWidth - 24} tailTipY={headTop} onPress={nextLine} tutorialId="companion-bubble" />}
      </View>
      {/* The wooden plank where the room ends and the wallpaper begins, centred on that edge. Drawn wider than the screen so its two metal rivets fall off the ends. */}
      <View style={{ position: "absolute", left: 0, top: imageBottom - dividerHeight / 2, width: sceneWidth, height: dividerHeight, overflow: "hidden" }} pointerEvents="none">
        <Image source={companionDivider.source} style={{ position: "absolute", left: -sceneWidth * 0.1, width: sceneWidth * 1.2, height: dividerHeight }} />
      </View>

      {/* Every companion, three to a row, as a gold-trimmed square with just the companion in it.
          The one along on the journey sits in a darker (brown) square marked "모험 중"; tap any
          other to bring it along. A still-locked one is a black silhouette, and a gem-bought one
          asks first. */}
      <Text ref={tutorialRef("companion-grid")} style={[styles.gridTitle, { marginBottom: titleGap }]}>{t("동료 기니", "Companion Ginis")}</Text>
      <View style={styles.list}>
        {COMPANIONS.map((item) => {
          const equipped = item.outfit === equippedOutfit;
          const gemPrice = getOutfitGemPrice(item.outfit);
          const locked = !equipped && !isOutfitUnlocked(item.outfit, highestStageNumber, purchasedOutfits);
          const affordable = gemPrice !== undefined && gems >= gemPrice;
          // A locked tile is always tappable when it has a gem price, even unaffordable —
          // otherwise tapping just does nothing with no feedback at all. The confirm dialog
          // explains the price either way, and greys out its own button when short on gems.
          const canTap = !equipped && (!locked || gemPrice !== undefined);
          return (
            <Pressable
              key={item.outfit}
              disabled={!canTap}
              onPress={() => (locked ? setBuying(item.outfit) : onEquip(item.outfit))}
              accessibilityRole="button"
              accessibilityLabel={
                equipped ? t(`${companionDisplay(item).name}, 모험 중`, `${t(companionDisplay(item).name)}, on the journey`) : locked ? t("아직 모르는 동료", "Locked companion") : t(`${companionDisplay(item).name} 모험 합류`, `Bring ${t(companionDisplay(item).name)} along`)
              }
              style={({ pressed }) => [{ width: tileSize, height: tileSize }, pressed && styles.gridTilePressed]}
            >
              <Panel slice={equipped ? goldKit.squareBrown : goldKit.squareCream} scale={GRID_FRAME_SCALE} style={styles.gridFrame}>
                <CharacterSprite outfit={item.outfit} animation="idle" size={tileSize - GRID_PAD * 2} still tintColor={locked ? "#000" : undefined} {...gridSpriteFit(item.outfit, tileSize - GRID_PAD * 2)} />
                {/* The cream frame's top-centre diamond, back at its own size (it stretched as part of the frame). */}
                {!equipped && (
                  <Image
                    source={goldKit.squareCreamDiamond.source}
                    style={{ position: "absolute", top: goldKit.squareCreamDiamond.y * GRID_FRAME_SCALE, left: tileSize / 2 - (goldKit.squareCreamDiamond.width * GRID_FRAME_SCALE) / 2, width: goldKit.squareCreamDiamond.width * GRID_FRAME_SCALE, height: goldKit.squareCreamDiamond.height * GRID_FRAME_SCALE }}
                  />
                )}
                {/* Along on the journey: marked at the top. A gem-bought one still locked shows its price there. */}
                {equipped && (
                  <View style={styles.gridTop}>
                    <StrokedText style={styles.gridTag} strokeColor="#5a2f0e" strokeWidth={1.5}>
                      {t("모험 중", "On Journey")}
                    </StrokedText>
                  </View>
                )}
                {locked && gemPrice !== undefined && (
                  <View style={styles.gridTop}>
                    <Image source={uiImages.crystal} style={styles.gemIcon} />
                    <Text style={[styles.gemButtonText, !affordable && styles.gemButtonTextOff]}>{gemPrice}</Text>
                  </View>
                )}
                {/* The name under every companion ("???" while it's still locked). */}
                <View style={styles.gridName}>
                  {equipped ? (
                    <StrokedText style={styles.gridNameText} strokeColor="#5a2f0e" strokeWidth={1.5}>
                      {t(companionDisplay(item).name)}
                    </StrokedText>
                  ) : (
                    locked ? (
                      // Over the black silhouette, so the ??? stands apart from it.
                      <StrokedText style={[styles.gridNameText, styles.gridNameInk]} strokeColor="#fff4d6" strokeWidth={1.5}>
                        ???
                      </StrokedText>
                    ) : (
                      // A light outline on every name, so it reads where it crosses the companion.
                      <StrokedText style={[styles.gridNameText, styles.gridNameInk]} strokeColor="#fff4d6" strokeWidth={1.5}>
                        {t(companionDisplay(item).name)}
                      </StrokedText>
                    )
                  )}
                </View>
                {locked && gemPrice === undefined && <LockBadge />}
              </Panel>
              {freshlyUnlocked.includes(item.outfit) && <BreakingLock />}
            </Pressable>
          );
        })}
      </View>
      {buying && (() => {
        const price = getOutfitGemPrice(buying) ?? 0;
        const gemOnly = buying in OUTFIT_GEM_PRICE;
        const affordable = gems >= price;
        // Every way to get this companion besides spending gems right now, so the dialog never
        // leaves gems looking like the only option — a loop-grant one (복서/카우보이기니) also
        // joins free on clearing its loop, a 기니상자 one can turn up free from the box, and a
        // plain stage one unlocks free just by reaching its stage.
        const loopGrantAt = OUTFIT_LOOP_GRANT[buying];
        const fromBox = BOX_RESCUE_OUTFITS.includes(buying);
        const altRoute = loopGrantAt
          ? t(`${loopGrantAt}회차를 클리어하면 무료로 합류해요.`, `Also joins free on clearing loop ${loopGrantAt}.`)
          : fromBox
            ? t("4회차부터는 기니상자에서 무작위로 나올 수도 있어요 (상점 탭).", "Can also turn up free from the Gini Box from loop 4 on (Shop tab).")
            : !gemOnly
              ? t(`${OUTFIT_UNLOCK_STAGE[buying]}스테이지에 도착하면 무료로 합류해요.`, `Joins free on reaching stage ${OUTFIT_UNLOCK_STAGE[buying]}.`)
              : null;
        const askLine = affordable
          ? t(`보석 ${price}개로 이 동료를 데려올까요?`, `Bring this companion along for ${price} gems?`)
          : t(`보석이 ${price - gems}개 모자라요. 상점에서 보석을 모아 올까요?`, `You're ${price - gems} gems short. Head to the shop to get more?`);
        return (
          <ConfirmModal
            // Still locked, so the name stays hidden here too.
            title={t("??? 데려오기", "Bring Along ???")}
            message={altRoute ? `${askLine}\n${altRoute}` : askLine}
            confirmLabel={affordable ? t(`보석 ${price}개 쓰기`, `Spend ${price} Gems`) : t("상점으로", "Go to Shop")}
            onConfirm={() => {
              if (affordable) onPurchase(buying);
              else onOpenShop();
              setBuying(null);
            }}
            onCancel={() => setBuying(null)}
          />
        );
      })()}
    </View>
  );
}

// The equipped companion standing on the rug in the room illustration. Shared with the intro
// cinematic (CompanionIntroModal), which has to line up with the page pixel for pixel.
export const SCENE_SPRITE = 120;
// The illustration is drawn this far up (the companion stays put), which lifts the rug away from the name below it.
const ROOM_SHIFT = 6;
// How much of the picture's foot dissolves (to transparent) into the wallpaper behind it — none now: a wooden plank divides them instead.
const ROOM_FADE = 0;
// The picture is drawn only slightly larger than width-fit (no stretching to fill the scene).
const ROOM_ZOOM = 1.03;
// The whole room (and so the list below it) sits this much higher, trimming the ceiling off the top.
const ROOM_UP = 24;
const GRID_GAP = 8;
// Inside a companion tile, everything keeps this far in from the frame's edge (about the frame's own border width).
const GRID_PAD = 20;
const GRID_FRAME_SCALE = 0.4;
export function companionRoomLayout(sceneWidth: number, topInset: number) {
  // The room is portrait (1122x1402): full width. The rug's edge is ~85% down; the shard bar sits on the floor just below it, the name plaque sits on the title row, centred beside "동료".
  const height = topInset + (sceneWidth * 1402) / 1122 - ROOM_UP;
  const imageTop = -ROOM_SHIFT - ROOM_UP;
  const imageHeight = ((sceneWidth * 1402) / 1122) * ROOM_ZOOM;
  // The rug's centre is ~76% down the picture; the companion stands on it.
  const rugCenter = imageTop + imageHeight * 0.76;
  const imageBottom = imageTop + imageHeight;
  return {
    height,
    spriteLeft: (sceneWidth - SCENE_SPRITE) / 2,
    // Its feet (about a fifth of the frame above the bottom) land on the rug's centre.
    spriteTop: rugCenter - SCENE_SPRITE * 0.8,
    imageTop,
    imageHeight,
    fade: ROOM_FADE,
    fadeTop: imageBottom - ROOM_FADE,
    imageBottom,
    // The pattern starts where the picture ends, under the divider plank.
    wallpaperTop: imageBottom,
    plateTop: topInset + 16,
    // Where the speech bubble's tail tip lands: a bit above the head.
    headTop: rugCenter - SCENE_SPRITE * 0.8 + SCENE_SPRITE * 0.22 - 24,
    barTop: imageTop + imageHeight * 0.85 + 6,
  };
}

const styles = StyleSheet.create({
  scene: { position: "absolute", top: 0, left: 0, overflow: "hidden", paddingHorizontal: 16 },
  sceneTopWash: { position: "absolute", top: 0, left: 0, right: 0, height: 150 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titleCopy: {},
  // The details panel laid over the room: the cream panel art at partial opacity, tiles on top.
  infoSlot: { position: "absolute", top: 0, left: 16, right: 16, bottom: 0, justifyContent: "center" },
  infoPanel: { overflow: "hidden", paddingHorizontal: 12, paddingTop: 12, paddingBottom: 10 },
  infoPage: { paddingHorizontal: 2, justifyContent: "center" },
  dots: { marginTop: 6, flexDirection: "row", justifyContent: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#c9a86e", opacity: 0.5 },
  dotActive: { opacity: 1, backgroundColor: "#b0632a" },
  infoPanelBg: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.88 },
  subLabel: { marginTop: 8, marginBottom: 4, fontSize: 12, fontWeight: "800", fontFamily: fonts.bold, color: "#8a6a4a" },
  dropSprite: { width: 80, height: 76, alignItems: "center", justifyContent: "flex-end", overflow: "hidden" },
  stageChip: { marginTop: 6, alignSelf: "center", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: "#f6e6c2", borderWidth: 1.5, borderColor: "#c9a86e" },
  stageChipLocked: { opacity: 0.5 },
  stageChipPressed: { transform: [{ scale: 0.95 }] },
  stageChipText: { fontSize: 12, fontWeight: "800", fontFamily: fonts.bold, color: colors.brown, textAlign: "center" },
  stageChipTextLocked: { color: colors.muted },
  // Effects and signature skill side by side on the first info page.
  topRow: { flexDirection: "row", gap: 8 },
  sideCol: { flex: 1, paddingHorizontal: 4 },
  vRule: { width: 1.5, borderRadius: 1, backgroundColor: "#c9a86e", opacity: 0.55 },
  // Under its title, a column's content sits in the middle of whatever height is left.
  // flexGrow (not flex: 1) so a column sized by its content never collapses.
  colBody: { flexGrow: 1, justifyContent: "center" },
  shardSection: { flexDirection: "row", gap: 10 },
  shardMain: { flex: 1 },
  shardTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  shardTitleIcon: { width: 28, height: 27, resizeMode: "contain" },
  shardTitle: { fontSize: 15, fontWeight: "900", fontFamily: fonts.bold, color: "#b0632a" },
  levelLine: { marginTop: 6, fontSize: 12, lineHeight: 16, fontFamily: fonts.light, letterSpacing: -0.36, color: colors.brown },
  // "Next level", the effect now, a down arrow, then the effect after the upgrade in bold — centred.
  levelStack: { marginTop: 0, alignItems: "center" },
  levelNextTitle: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  levelNext: { fontSize: 13, lineHeight: 17, fontWeight: "900", fontFamily: fonts.bold, textAlign: "center", color: colors.ink },
  levelGain: { color: colors.red },
  shardFit: { alignSelf: "center" },
  barRow: { marginTop: 14, flexDirection: "row", alignItems: "center", gap: 5 },
  shardBar: { flex: 1, minWidth: 130 },
  barLevel: { fontSize: 13, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  // Outline only (a rounded square, no fill) around where the shards come from.
  shardSource: { width: 116, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, paddingTop: 2, paddingBottom: 8, borderWidth: 1.5, borderColor: "#c9a86e", borderRadius: 14 },
  skillHeadRow: { marginTop: 5, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  skillNameLeft: { flexShrink: 1, fontSize: 15, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  skillDescLeft: { marginTop: 2, fontFamily: fonts.light, letterSpacing: -0.36, fontSize: 12, lineHeight: 16, color: colors.brown },
  skillIcon: { width: 52, height: 52, resizeMode: "contain" },
  skillCopy: { flex: 1 },
  kicker: { color: "#ffcf7a", fontWeight: "800", fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.5 },
  title: { fontSize: 20, fontWeight: "800", fontFamily: fonts.bold, color: colors.cream, letterSpacing: -0.5 },
  // marginBottom -12 pulls the page over GameScreen's contentContainer paddingBottom (12), so the wallpaper runs to the very end of the scroll with no gap under it.
  page: { backgroundColor: COMPANION_WALLPAPER_COLOR, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 25, marginBottom: -12 },
  gridTitle: { fontSize: 22, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink, textAlign: "center" },
  list: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP },
  gridFrame: { flex: 1, alignItems: "center", justifyContent: "center", padding: GRID_PAD },
  gridTop: { position: "absolute", left: 0, right: 0, top: GRID_PAD - 2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  gridName: { position: "absolute", left: GRID_PAD - 6, right: GRID_PAD - 6, bottom: GRID_PAD - 4, alignItems: "center" },
  gridNameText: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: "#fff4d6", textAlign: "center" },
  gridNameInk: { color: colors.ink },
  gridTag: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: "#fff4d6" },
  gridTilePressed: { transform: [{ scale: 0.96 }] },
  breaking: { position: "absolute", right: 0, bottom: 0, width: 24, height: 24 },
  tileLabel: { fontSize: 12, fontWeight: "800", fontFamily: fonts.bold, color: "#b0632a" },
  tileFacts: { marginTop: 5, gap: 6 },
  // Icon first, its caption to the right.
  fact: { flexDirection: "row", alignItems: "center", gap: 6 },
  factIcon: { width: 34, height: 34, resizeMode: "contain" },
  factCaption: { flexShrink: 1, fontFamily: fonts.light, letterSpacing: -0.36, fontSize: 12, lineHeight: 15, color: colors.brown },
  gemButtonText: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  gemButtonTextOff: { color: "#4f463c" },
  gemIcon: { width: 12, height: 12, resizeMode: "contain" },
});
