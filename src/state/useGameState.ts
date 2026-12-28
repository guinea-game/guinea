import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { EnemyKind, GameState, Outfit, SkillId, StatKey, UpgradeMode } from "../types";
import { ATTENDANCE_REWARDS, getAttendance, todayKey } from "./attendance";
import { setAdsRemoved, showInterstitial, subscribeAdShowing } from "../ads";
import { initIap, subscribeAdsRemovedDelivery, subscribeGemDelivery } from "../iap";
import { GEM_PACK_AMOUNTS } from "./iapCatalog";
import { LATEST_UPDATE } from "./updates";
import { GLUTTON_FOOD_MULTIPLIER, INITIAL_SKILL_TIMERS, SKILL_SWAP_LOCK_MS, getSkill } from "./skills";
import { initialState } from "./initialState";
import {
  addCompanionShards,
  applyCompanionUpgrade,
  claimStageStars,
  countStars,
  getCodexGoldBonus,
  getCompanionLevel,
  getShardCompanion,
  SHARDS_PER_BOSS,
  STAR_CLEAR,
  STAR_FAST,
  STAR_NO_FOOD,
} from "./progression";
import { applyUpgradeLevels, BOSS_PHASE_TWO_TIME_LIMIT_MS, GEM_STATS, getBossTimeLimitMs, getExpReward, getGoldReward, getExpToLevel, getStatLevel, getStatValue, getUpgradeQuote } from "./gameMath";
import { useAutoBattle } from "./useAutoBattle";
import { clearSave, loadSave, writeSave } from "./storage";
import { claimHiddenQuest, claimMission, migrateQuestClaims } from "./quests";
import { claimLevelReward as payLevelReward } from "./levelRewards";
import { completeLabResearch, getEffectiveStatCap, getLabBagStackSize, getLabCookSpeedBonus, getLabBossDoubleBonus, getLabBossTimeBonusMs, getLabMobHpScale, getLabGoldenChance, getLabSkillCooldownSec, getOfflineCapMs, startLabResearch, type LabResearchId } from "./lab";
import { deliverOrder, needsNewDaily, startDaily } from "./daily";
import { BOX_RESCUE_OUTFITS, getOutfitGemPrice, getOutfitsGrantedByLoop, getOutfitsUnlockedByStage, getUnlocksAtLevel, isOutfitUnlocked, isSkillUnlocked, syncStageUnlockedOutfits } from "./unlocks";
import { fitItems, getBagCapacity, getBagExpandCost, BAG_MAX_SLOTS, slotsUsed } from "./bag";
import { BOSS_NAME, getClearedBosses, BOSS_PHASE_TWO_HP_MULTIPLIER, getDifficultyStage, getEffectiveDifficultyStage, getEnemyKind, getEnemyMaxHp, getEnemyRewardHp, getStageLabel, LAST_STAGE_NUMBER, isMiniBossDue, isGoldenMiniBoss, getMiniBossSalt, GOLDEN_GEMS, GOLDEN_MINI_CHANCE, GOLDEN_GOLD_MULTIPLIER, STRAY_MOB_CHANCE, MINI_BOSS_COUNT, MINI_BOSS_EXP_MULTIPLIER, MINI_BOSS_HP_MULTIPLIER, STAGE_KILL_TARGET } from "./stages";
import { rollDrops, type DropModifiers } from "./drops";
import {
  COMPANION_CHEF_CRIT_BONUS,
  COMPANION_CHEF_DROP_DOUBLE_BONUS,
  COMPANION_FOOD_BOOST_MULTIPLIER,
  COMPANION_NURSE_ACTIVE_FOOD_EXTEND_MS,
  COMPANION_PLAIN_TRANSFORM_BONUS_PERCENT,
  COMPANION_PLAIN_TRANSFORM_COOLDOWN_MS,
  COMPANION_PLAIN_TRANSFORM_WINDOW_MS,
  COMPANION_REDUCE_COOLDOWN_MS,
  COMPANION_SKILL_COOLDOWN_MS,
  COMPANION_SKILL_WINDOW_MS,
} from "./companionSkills";
import { BUFF_SLOT_PRICES, BUFFS, DISH_BUFF_DURATION_MS, getOutfitName, GRADE_GOLD_MULTIPLIER, INSTANT_DISHES, KNIGHT_EXECUTE_STREAK, OUTFIT_FORCED_MANUAL, OUTFIT_NAMES, OUTFIT_NO_ATTACK, OUTFIT_SKILL_POWER, OUTFIT_SURE_DROPS, emptyBuffSlots, getOutfitStats, getBuffTotals, peekGrade, pushGrade, shiftGrade, type CookGrade } from "./buffs";
import { GROCERY, applyDiscount, getSellPrice, getShortfall } from "./grocery";
import { canCook, consumeIngredients, getKnownRecipes, isRecipeForSale, RECIPES } from "./recipes";
import { canQueuePotJob, collectPotJob, normalizePotQueue, queuePotJob, rushPotJob } from "./pot";
import { playSfx } from "../sound";
import { playHaptic } from "../haptics";
import { simulateOfflineProgress, type OfflineSummary } from "./offline";
import {
  BOSS_SKILL_CHECKPOINTS,
  ENRAGED_BOSS_SKILL_CHECKPOINTS,
  BOSS_SKILL_HEAL_RATIO,
  BOSS_SKILL_STUN_MS,
  getBossSkill,
  GHOST_GOAT_REVIVE_HP_RATIO,
  GHOST_GOAT_REVIVE_KIND,
  type BossSkill,
} from "./bossSkills";

export type DropEvent = { id: number; name: string; delay: number };
// How long the "새 스킬 해금!" toast stays on screen, slow fade-out included.
export const UNLOCK_TOAST_MS = 5000;

// No ad SDK wired up yet — watching one grants this instantly, same as a completed view would.
const SPEED_BOOST_DURATION_MS = 15 * 60_000; // 15 minutes
// The shop's "광고 보고 보석 받기" button.
export const AD_GEMS_REWARD = 10;
// No boss gets a second (enraged) phase at or before this stage — see startBossFight.
const NO_BOSS_PHASE_TWO_UNTIL_STAGE = 5;
// The boss entrance banner's "광고 보고 공격력 버프" option.
export const BOSS_AD_BUFF_ATTACK_PERCENT = 50;
const BOSS_AD_BUFF_DURATION_MS = 3 * 60_000; // 3 minutes
// The shop's other ad pays gold worth this many of the current stage's mobs.
export const AD_GOLD_MOBS = 100;
// Each of the shop's two ads (gems, gold) can be watched this many times a day.
export const SHOP_ADS_PER_DAY = 5;
// The shop's gold packs — bought with gems instead of real money, until that's wired up too.
// Each pays gold worth this many of the current stage's mobs (same stage-scaled unit as
// AD_GOLD_MOBS/attendanceGold), at a flat gem price with a mild bulk discount per tier.
export const GOLD_PACK_MOBS = [500, 2000, 6000, 20000] as const;
export const GOLD_PACK_GEM_COST = [100, 350, 900, 2500] as const;
// The "기니상자 열기" button (CompanionsScreen): guarantees a still-missing BOX_RESCUE_OUTFITS
// companion for gems, same reveal as the free loop-4+ box, any time — not gated behind
// reaching loop 4. Priced below the 3,000-gem guaranteed-pick price (unlocks.ts's
// OUTFIT_GEM_PRICE) since which companion you get is left to chance.
export const GEM_BOX_PRICE = 1500;
// 기니상자 자체가 열리기 시작하는 회차. 4회차(loopsCompleted가 4 이상이 될 예정)부터, 한 회차당
// 2번(25스테이지 클리어 + 50스테이지/회차 끝 클리어) 무료 상자 기회가 생긴다.
const LOOP_BOX_STARTS_AT = 4;
// 25스테이지(표시 기준) 클리어 = stageNumber 24(0-indexed) 클리어.
const STAGE25_BOX_STAGE_NUMBER = 24;
// The winged gem: the catch itself pays this much immediately, and the ad it then offers
// pays this many more on top; ads a day before only coins fly.
export const FLYING_GEM_CATCH_REWARD = 1;
export const FLYING_GEM_AD_REWARD = 4;
export const FLYING_GEM_ADS_PER_DAY = 8;
// A preloaded interstitial every this many newly-reached stages (see the highestStageNumber
// effect below) — skipped entirely once 광고 제거 is owned.
export const STAGE_AD_INTERVAL = 4;
const flyingGemAdsToday = (state: GameState) => (state.flyingGemAds?.day === todayKey() ? state.flyingGemAds.count : 0);
// Gold each of the three post-intro gift kills pays at the least (the first attack
// upgrade costs 120).
const GIFT_KILL_GOLD = 50;
// How long the explained demo loot takes to drift up to the gold counter / bag.
export const LOOT_FLIGHT_MS = 1200;
// The held gold goes up as this many coins, one every LOOT_COIN_GAP_MS.
export const LOOT_COINS = 5;
export const LOOT_COIN_GAP_MS = 280;
// Gems for beating a stage's boss for the very first time — always paid — and the extra the
// celebration's ad adds on top.
export const FIRST_CLEAR_GEMS = 25;
export const FIRST_CLEAR_AD_GEMS = 25;
// 회차 전환(applyLoopAdvance) 때 공격력 등은 초기값으로 리셋되지만 골드는 그대로 두면 모아둔
// 돈으로 바로 강화를 질러 초반 스테이지를 원킬내 버리므로, 넘어갈 때 이 금액까지만 유지한다.
// 간호사기니: 공격이 적중할 때마다 지금 돌고 있는 음식 버프들의 남은 시간이 이만큼 늘어난다.
export const NURSE_FOOD_EXTEND_MS = 1000;
// 투명기니 (OUTFIT_NO_ATTACK, buffs.ts): how long each regular mob gets before it's passed by.
export const TRANSPARENT_SKIP_MS = 3000;
// A retry after the boss fled (watching an ad) gets this share of the usual time limit: the
// boss keeps its remaining HP, so a near miss still has plenty, while one far off is better
// served by getting stronger first.
export const BOSS_RETRY_TIME_RATIO = 0.5;


// Grocery category of each ingredient, for the category drop buffs (vegetableDrop, seafoodDrop).
const ITEM_CATEGORY = new Map(GROCERY.map((item) => [item.name, item.category]));

// Ingredient names ever obtained, for the ingredient codex — kept even after they're used up.
function discover(known: string[] | undefined, names: string[]) {
  const list = known ?? [];
  const fresh = names.filter((name) => !list.includes(name));
  return fresh.length > 0 ? [...list, ...new Set(fresh)] : list;
}

// Adds dropped/bought items to the bag, stacking onto what's already there.
function addItems(inventory: GameState["inventory"], items: { name: string; quantity: number }[]) {
  return items.reduce((bag, item) => {
    const owned = bag.find((entry) => entry.name === item.name);
    return owned
      ? bag.map((entry) => (entry === owned ? { ...entry, quantity: entry.quantity + item.quantity } : entry))
      : [...bag, { name: item.name, quantity: item.quantity, type: "food" }];
  }, inventory);
}

export function useGameState({ externallyPaused = false }: { externallyPaused?: boolean } = {}) {
  const [state, setState] = useState(initialState);
  // True while the app/tab is actually in front of the player — backgrounding it (home
  // button, hardware back, switching browser tabs, minimizing the window) flips this false
  // so `paused` below stops auto-battle immediately, the same way a cutscene does. Without
  // this, battle kept simulating unseen while backgrounded, on top of the offline-reward
  // catch-up that already covers the time away once they come back.
  const [appActive, setAppActive] = useState(() => AppState.currentState === "active");
  // A full-screen ad is up: the battle (and the boss clock) wait for it like for a backgrounded app.
  const [adShowing, setAdShowing] = useState(false);
  useEffect(() => subscribeAdShowing(setAdShowing), []);
  const [questOpen, setQuestOpen] = useState(false);
  const [levelRewardOpen, setLevelRewardOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [boss, setBoss] = useState(false);
  // Which of the boss's two lives is up. Not saved, like the rest of the fight: a reload
  // starts the boss over from its first.
  const [bossPhase, setBossPhase] = useState<1 | 2>(1);
  // Rolled fresh per boss fight (see startBossFight): only half of them get back up enraged
  // for a second life. The last implemented stage's boss always does.
  const [bossHasPhaseTwo, setBossHasPhaseTwo] = useState(true);
  // An enraged mid-boss (the stage's mob, bigger and tougher) is up. The fight itself isn't
  // saved, but which ones are beaten is (stageMiniBosses) — so a reload brings it back.
  const [miniBoss, setMiniBoss] = useState(false);
  const [defeatedMiniBoss, setDefeatedMiniBoss] = useState(false);
  // A regular mob wandered over from the stage before (STRAY_MOB_CHANCE) is the one up now —
  // null for the stage's own. The defeated one is kept for its death clip, like the boss.
  const [strayKind, setStrayKind] = useState<EnemyKind | null>(null);
  // The mid-boss up now is a golden one (isGoldenMiniBoss), and the one just beaten was.
  const [goldenMini, setGoldenMini] = useState(false);
  const [defeatedGolden, setDefeatedGolden] = useState(false);
  // Bumped when a golden mid-boss falls, with what it paid, for the battle's reward toast.
  const [goldenReward, setGoldenReward] = useState<{ id: number; gold: number; gems: number } | null>(null);
  // What the last boss cleared paid beyond its drops, for the battle's reward toast.
  const [bossReward, setBossReward] = useState<{ id: number; stars: number; companion: string | null } | null>(null);
  const [defeatedStrayKind, setDefeatedStrayKind] = useState<EnemyKind | null>(null);
  const [defeatedBoss, setDefeatedBoss] = useState(false);
  // When the current boss fight started (wall-clock) and how long it gets before the boss
  // flees — snapshotted together the moment `boss` turns true (see startBossFight below),
  // not recomputed live, so casting a skill or eating a buff mid-fight can't retroactively
  // stretch the very deadline it's meant to help beat.
  const [bossTimerStartedAt, setBossTimerStartedAt] = useState<number | null>(null);
  const [bossTimeLimitMs, setBossTimeLimitMs] = useState(0);
  // Bumped each time the boss flees (timer ran out) so the battle scene can flash a message
  // even if the player is looking at the same stage/boss as last time.
  const [bossFledKey, setBossFledKey] = useState(0);
  const [bossRetryAvailable, setBossRetryAvailable] = useState(false);
  // A freshly spawned boss waits behind BossEntranceBanner until the player taps it —
  // battle is paused and the timer hasn't started until then (see beginBossFight).
  const [bossIntroPending, setBossIntroPending] = useState(false);
  // A boss skill mid-fight (src/state/bossSkills.ts) — at most once per fight, see the
  // scheduling effect below. Stun pauses auto-battle only (manual tapping stays open);
  // bossSkillCastId/bossSkillConfig just drive BattleScene's VFX.
  const [bossStunnedUntil, setBossStunnedUntil] = useState(0);
  const [bossSkillCastId, setBossSkillCastId] = useState(0);
  const [bossSkillConfig, setBossSkillConfig] = useState<BossSkill | null>(null);
  // The stage theme (and therefore boss sprite) a dying boss should keep showing until
  // its death animation finishes — stageNumber itself advances immediately on defeat,
  // which would otherwise swap the die animation to the *next* stage's boss mid-clip.
  const [defeatedStageNumber, setDefeatedStageNumber] = useState(0);
  const [stageAnnouncement, setStageAnnouncement] = useState<string | null>(null);
  // The first gift kill's loot, held on the ground while the tutorial explains it.
  // Stages: "gold" (coins on the ground, explained) → "goldFlying" → "items" → "itemsFlying".
  const [heldLoot, setHeldLoot] = useState<{
    gold: number;
    items: { name: string; quantity: number }[];
    stage: "gold" | "goldFlying" | "items" | "itemsFlying";
  } | null>(null);
  const [firstClear, setFirstClear] = useState<{ key: number; stageNumber: number; bossName: string; gems: number; companions: string[] } | null>(null);
  // Beating the very last stage's boss while already there doesn't auto-loop any more — it
  // asks first (see handleEnemyDefeat's atLastStage branch and confirmLoopAdvance below).
  // Declining just leaves the state exactly as a normal boss kill with nowhere new to go
  // would: still on the last stage, free to keep fighting it.
  const [loopPrompt, setLoopPrompt] = useState(false);
  const [upgradeMode, setUpgradeMode] = useState<UpgradeMode>(1);
  const [upgraded, setUpgraded] = useState<StatKey | null>(null);
  // Set when the player jumps stages from the milestone map, so the stageNumber change
  // below doesn't flash the "STAGE CLEAR" banner for a stage they didn't clear.
  const [skipStageAnnouncement, setSkipStageAnnouncement] = useState(false);
  const [announcedStageNumber, setAnnouncedStageNumber] = useState(state.stageNumber);
  // Enemies get tougher each stage so progression isn't flat — tuned in stages.ts. Scaled
  // off difficultyStage rather than the raw (looping) stageNumber, so a second lap around
  // the map doesn't knock enemies back down to stage-1 strength — unless you deliberately
  // walked back there yourself (MilestoneScreen's "이동"), which getEffectiveDifficultyStage
  // treats as an intentional 양학 farming trip instead. See its own comment in stages.ts.
  const difficultyStage = getEffectiveDifficultyStage(state);
  // Grocery/recipe/sell prices key off the furthest stage of this loop (so walking back
  // to an earlier stage can't buy things cheap) rather than wherever you're currently
  // standing — same idea as difficultyStage, just against highestStageNumber instead.
  const priceStage = getDifficultyStage(state.highestStageNumber ?? state.stageNumber, state.loopsCompleted ?? 0);
  // 몹 약화 연구 (lab.ts): regular mobs only — not mid-bosses or bosses.
  const mobHpScale = getLabMobHpScale(state);
  const enemyMaxHp =
    strayKind && !boss && !miniBoss
      ? Math.round(getEnemyMaxHp(Math.max(0, difficultyStage - 1), false) * mobHpScale)
      : Math.round(getEnemyMaxHp(difficultyStage, boss) * (miniBoss && !boss ? MINI_BOSS_HP_MULTIPLIER : boss && bossPhase === 2 ? BOSS_PHASE_TWO_HP_MULTIPLIER : boss ? 1 : mobHpScale));
  const enemyRewardHp =
    strayKind && !boss && !miniBoss
      ? getEnemyRewardHp(Math.max(0, difficultyStage - 1), false)
      : getEnemyRewardHp(difficultyStage, boss) * (miniBoss && !boss ? MINI_BOSS_HP_MULTIPLIER : 1);
  // Ticks once a second so buff timers count down and expire on time.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // Every companion's own active skill (companionSkills.ts) — 10s cooldown, tapped next to
  // the equipped skill slot. Not saved: a short cooldown like this doesn't need to survive a
  // reload, and switching outfits resets it to ready (below) since each outfit's skill differs.
  const [companionSkillReadyAt, setCompanionSkillReadyAt] = useState(0);
  // End of the current buff-style companion skill's window (default/tetoGini/chefGini/
  // cowboyGini only — the rest are instant, see castCompanionSkill). 0 = none running.
  const [companionSkillActiveUntil, setCompanionSkillActiveUntil] = useState(0);
  // Bumped on every companion skill cast, so the battle scene can play its SkillCallout
  // banner (name slammed across the top), same as every equipped active skill does.
  const [companionSkillCastId, setCompanionSkillCastId] = useState(0);
  // Switching outfits resets the companion skill to ready (adjusted during render, not an
  // effect — see https://react.dev/learn/you-might-not-need-an-effect#adjusting-state-when-a-prop-changes).
  const companionSkillOutfitRef = useRef(state.equippedOutfit);
  if (companionSkillOutfitRef.current !== state.equippedOutfit) {
    companionSkillOutfitRef.current = state.equippedOutfit;
    setCompanionSkillReadyAt(0);
    setCompanionSkillActiveUntil(0);
  }
  // 탐험기니's companion skill (보물 탐지): doubles the very next non-boss kill's gold. A plain
  // ref, not state — it's consumed (and gone) well before any render would need to show it.
  const explorerGoldX2Ref = useRef(false);
  // 기사기니: KNIGHT_EXECUTE_STREAK normal (non-boss) kills while equipped arm the next one to
  // die outright, whatever's left of it — see handleEnemyDefeat below and useAutoBattle's
  // knightExecuteArmed. Not saved — losing a partial streak on app restart doesn't matter.
  const knightKillStreakRef = useRef(0);
  const [knightExecuteArmed, setKnightExecuteArmed] = useState(false);
  // 탐정기니's companion skill (탐문): guarantees the very next kill's drop, same lifetime
  // rules as explorerGoldX2Ref above.
  const detectiveSureDropRef = useRef(false);
  const companionSkillWindowActive = now < companionSkillActiveUntil;
  const companionFoodBoost = state.equippedOutfit === "default" && companionSkillWindowActive ? COMPANION_FOOD_BOOST_MULTIPLIER : 1;
  const companionChefCritBonus = state.equippedOutfit === "chefGini" && companionSkillWindowActive ? COMPANION_CHEF_CRIT_BONUS : 0;
  const companionChefDropBoost = state.equippedOutfit === "chefGini" && companionSkillWindowActive ? COMPANION_CHEF_DROP_DOUBLE_BONUS : 0;
  const companionTetoNoMiss = state.equippedOutfit === "tetoGini" && companionSkillWindowActive;
  const companionCowboyNoReload = state.equippedOutfit === "cowboyGini" && companionSkillWindowActive;
  // 그냥기니의 각성: own cooldown/window (COMPANION_PLAIN_TRANSFORM_*), not the shared
  // 10s/3s every other companion skill uses — see castCompanionSkill below.
  const companionPlainTransformed = state.equippedOutfit === "plainGini" && companionSkillWindowActive;

  const buffSlots = state.buffSlots ?? emptyBuffSlots();
  const outfitStats = getOutfitStats(state.equippedOutfit, getCompanionLevel(state, state.equippedOutfit));
  const outfitBuff = outfitStats.buff;
  const dishBuffs = getBuffTotals(buffSlots, now);
  // The companion's cooking/drop/exp quirks (셰프기니, 탐험기니's milestone, 현자기니) ride along
  // with the dish totals, since that's where the kitchen/drop/exp calcs read them.
  const foodBuffs = {
    ...dishBuffs,
    cookSpeed: dishBuffs.cookSpeed + (outfitBuff.cookSpeed ?? 0) + getLabCookSpeedBonus(state),
    dropRate: dishBuffs.dropRate + (outfitBuff.dropRate ?? 0),
    exp: dishBuffs.exp + (outfitBuff.exp ?? 0),
  };
  // 가방 연구 (lab.ts): how many of one item a slot holds right now.
  const bagStackSize = getLabBagStackSize(state);
  // 보스 재료 연구 (lab.ts): boss-only ingredients come in twos more often.
  const labBossDoubleBonus = getLabBossDoubleBonus(state);
  // 보스 시간 연구: extra seconds on every boss clock. 황금몹 연구: more golden mid-bosses.
  const labBossTimeMs = getLabBossTimeBonusMs(state);
  const goldenChance = getLabGoldenChance(state, GOLDEN_MINI_CHANCE);
  // Boss entrance's ad-for-attack-buff — same wall-clock-epoch shape as speedBoostUntil below,
  // so it keeps counting down while the app is closed.
  const bossBuffRemainingMs = state.bossBuffUntil ? Math.max(0, state.bossBuffUntil - now) : 0;
  const buffs = {
    attack:
      foodBuffs.attack * companionFoodBoost +
      (outfitBuff?.attack ?? 0) +
      (bossBuffRemainingMs > 0 ? BOSS_AD_BUFF_ATTACK_PERCENT : 0) +
      (companionPlainTransformed ? COMPANION_PLAIN_TRANSFORM_BONUS_PERCENT : 0),
    // The chef's companion skill (불맛) adds a flat window bonus on top, same as food would.
    criticalChance: foodBuffs.criticalChance * companionFoodBoost + (outfitBuff?.criticalChance ?? 0) + companionChefCritBonus,
    criticalDamage: foodBuffs.criticalDamage * companionFoodBoost + (outfitBuff?.criticalDamage ?? 0),
    gold: foodBuffs.gold * companionFoodBoost + (outfitBuff?.gold ?? 0) + getCodexGoldBonus(state.droppedItems),
  };
  // Ingredient drops currently flying from the defeated monster into the bag button.
  const [dropEvents, setDropEvents] = useState<DropEvent[]>([]);
  const dropEventId = useRef(0);

  // Watching an ad doubles auto-battle's pace for an hour. Saved with the game and run on
  // wall-clock time like the food buffs, so it keeps counting down while the app is closed.
  const speedBoostRemainingMs = state.speedBoostUntil ? Math.max(0, state.speedBoostUntil - now) : 0;
  const speedMultiplier = speedBoostRemainingMs > 0 ? 2 : 1;
  // The ad boost, attack-speed food, a companion's own pace (사무라이기니 -35%) and the
  // permanent gem-bought attack-speed stat (statInfo.attackSpeed) all stack.
  const battleSpeed =
    speedMultiplier *
    (1 + (foodBuffs.attackSpeed * companionFoodBoost) / 100) *
    (1 + (outfitBuff.attackSpeed ?? 0) / 100) *
    (1 + (state.attackSpeed ?? 0) / 100) *
    (1 + (companionPlainTransformed ? COMPANION_PLAIN_TRANSFORM_BONUS_PERCENT : 0) / 100);
  const watchAdForSpeedBoost = () => {
    if (speedBoostRemainingMs > 0) return;
    const startedAt = Date.now();
    setState((previous) => ({ ...previous, speedBoostUntil: startedAt + SPEED_BOOST_DURATION_MS }));
    setNow(startedAt);
  };
  // 스테이지 반복 (a boss clear keeps you on the stage) — the same 15-minute ad boost as the
  // speed one, run on wall-clock time too.
  const repeatStageRemainingMs = state.repeatStageUntil ? Math.max(0, state.repeatStageUntil - now) : 0;
  const watchAdForRepeatStage = () => {
    if (repeatStageRemainingMs > 0) return;
    const startedAt = Date.now();
    setState((previous) => ({ ...previous, repeatStageUntil: startedAt + SPEED_BOOST_DURATION_MS }));
    setNow(startedAt);
  };
  const watchAdForBossBuff = () => {
    if (bossBuffRemainingMs > 0) return;
    const startedAt = Date.now();
    setState((previous) => ({ ...previous, bossBuffUntil: startedAt + BOSS_AD_BUFF_DURATION_MS }));
    setNow(startedAt);
  };

  // The shop's rewarded ads: gems or gold, SHOP_ADS_PER_DAY of each a day (counted by local
  // day, reset at midnight). The count is checked again inside the update so a double tap
  // can't go over.
  const shopAdsUsed = (kind: "gems" | "gold") => (state.shopAds?.day === todayKey() ? state.shopAds[kind] : 0);

  // Gates the autosave effect below until the saved-game load (or its absence) has
  // resolved — otherwise the fresh `initialState` would autosave over a real save
  // during the brief window before AsyncStorage responds.
  const [loaded, setLoaded] = useState(false);
  // Real-money gem packages (see src/iap): connects to the store once the save is loaded, and
  // credits gems for every delivered purchase — including one recovered from last session, not
  // just ones made through this session's own ShopScreen.
  useEffect(() => {
    if (!loaded) return;
    initIap();
    return subscribeGemDelivery((sku) => {
      const amount = GEM_PACK_AMOUNTS[sku];
      setState((previous) => ({ ...previous, gems: previous.gems + amount }));
    });
  }, [loaded]);
  // 광고 제거 (non-consumable, see src/iap): once granted, every "watch an ad for X" button in
  // the game just hands its reward out with no actual ad — see src/ads's adsRemoved flag. The
  // save's own adsRemoved flag is kept in sync with it below (not gated on `loaded`, so the
  // module starts out matching the fresh-save default of false too).
  useEffect(() => {
    if (!loaded) return;
    return subscribeAdsRemovedDelivery(() => {
      setState((previous) => (previous.adsRemoved ? previous : { ...previous, adsRemoved: true }));
    });
  }, [loaded]);
  useEffect(() => {
    setAdsRemoved(state.adsRemoved ?? false);
  }, [state.adsRemoved]);
  // Shown once after a load that found meaningful time away; dismissed by the player.
  const [offlineSummary, setOfflineSummary] = useState<OfflineSummary | null>(null);
  // Carries the save's lastSeenAt forward on every autosave so a later background event
  // can diff against it — only that event actually advances it to "now".
  const lastSeenAtRef = useRef<number | undefined>(undefined);
  // Last level the level-up burst has already fired for — synced here (not reactively)
  // so loading a save at a higher level, or an offline-progress jump, never triggers it.
  const previousLevelRef = useRef(state.level);
  // Same idea, for the every-STAGE_AD_INTERVAL-stage-clears interstitial below — synced from
  // the load the same way previousLevelRef is, so loading a save already well into a loop
  // never fires a spurious ad on mount.
  const previousHighestStageRef = useRef(state.highestStageNumber ?? state.stageNumber);

  useEffect(() => {
    loadSave().then((save) => {
      if (save) {
        // Guards against a save written before an outfit was retired (e.g. "forest") —
        // falls back to default rather than crashing when looking up its sprite sheet.
        const validOutfits = ["default", "explorerHamster", "tetoGini", "assassinGini", "egenGini", "samuraiGini", "chefGini", "boxerGini", "witchGini", "cowboyGini", "transparentGini", "nurseGini", "archerGini", "detectiveGini", "plainGini", "knightGini", "sageGini"];
        const equippedOutfit = validOutfits.includes(save.state.equippedOutfit)
          ? save.state.equippedOutfit
          : "default";
        // Same guard for a save written before a skill (e.g. the old "freeze"/"swords"/"meteor"
        // magic trio) was retired — getSkill() would otherwise throw looking it up.
        const validSkills = ["beam", "steal", "focus", "execute", "shout", "diligent", "glutton", "barrage", "teleport", "carrotThrow", "chiliThrow", "meteor"];
        const equippedSkill = save.state.equippedSkill && validSkills.includes(save.state.equippedSkill) ? save.state.equippedSkill : null;
        // Placeholder starter materials that were never used by any recipe — strip them
        // from older saves so they stop cluttering the bag.
        const retiredItems = ["낡은 천", "작은 돌"];
        // Items renamed since the save was written keep their count under the new name.
        const renamedItems: Record<string, string> = { "들풀 다발": "고수" };
        const inventory = save.state.inventory
          .filter((item) => !retiredItems.includes(item.name))
          .map((item) => (renamedItems[item.name] ? { ...item, name: renamedItems[item.name] } : item));
        // Quest claims now live in questClaimed (older saves kept them on quest rows).
        const questClaimed = migrateQuestClaims(save.state);
        // 당근 수프 used to be the free starter recipe; there is none now (the first one is
        // bought in the recipe tutorial), so saves from before that drop the freebie — once.
        // Those saves are the ones with no recipeTutorialDone field yet; it's filled in below,
        // so a 당근 수프 bought afterwards is never stripped again on the next load.
        const fromBeforeRecipeTutorial = save.state.recipeTutorialDone === undefined;
        const knownRecipes = fromBeforeRecipeTutorial
          ? (save.state.knownRecipes ?? []).filter((id) => id !== "carrot-soup")
          : save.state.knownRecipes;
        const recipeTutorialDone = save.state.recipeTutorialDone ?? false;
        const skillTutorialDone = save.state.skillTutorialDone ?? false;
        // Saves already past the intro predate the upgrade tutorial — they skip it.
        const upgradeTutorialDone = save.state.upgradeTutorialDone ?? Boolean(save.state.tutorialDone);
        // The 처음 설치 전용 무료 기니상자 offer (see FreeBoxOfferModal below): this field is
        // only ever missing on a save that already existed before the feature shipped, so a
        // missing value here means "already past the point where this would make sense" —
        // treated as already claimed. A truly fresh install never reaches this branch at all
        // (there's no save to load), so its initialState default (undefined = unclaimed) is
        // what actually leaves the offer available.
        const freeBoxAdClaimed = save.state.freeBoxAdClaimed ?? true;
        // Saves from before the ingredient codex start it from whatever's in the bag now.
        const discoveredItems = save.state.discoveredItems ?? inventory.filter((item) => item.type === "food").map((item) => item.name);
        // Saves from before the cookbook have no cooked-recipe record; anything already sitting
        // in the bag as a dish was clearly cooked, so that's the starting page count.
        const cookedRecipes =
          save.state.cookedRecipes ?? RECIPES.filter((recipe) => inventory.some((item) => item.name === recipe.name)).map((recipe) => recipe.id);
        let loadedState: GameState = {
          ...save.state,
          equippedOutfit,
          equippedSkill,
          inventory,
          questClaimed,
          knownRecipes,
          recipeTutorialDone,
          skillTutorialDone,
          upgradeTutorialDone,
          freeBoxAdClaimed,
          discoveredItems,
          droppedItems: save.state.droppedItems ?? discoveredItems,
          cookedRecipes,
          // A save from before every queued pot job got its own timer up front — give any
          // job still missing one a real readyAt, chained off whatever's ahead of it.
          potQueue: normalizePotQueue(save.state.potQueue, Date.now()),
        };
        // The game is running again from now on — so a reload (which never fires the
        // background event below) can't hand the same offline stretch out a second time.
        lastSeenAtRef.current = Date.now();
        if (save.lastSeenAt) {
          const awayMs = Date.now() - save.lastSeenAt;
          const result = simulateOfflineProgress(loadedState, awayMs);
          if (result) {
            loadedState = result.state;
            // Away the full offline cap or longer: a "slept the whole time" for the hidden quest.
            if (awayMs >= getOfflineCapMs(loadedState)) loadedState = { ...loadedState, longNaps: (loadedState.longNaps ?? 0) + 1 };
            setOfflineSummary(result.summary);
            if (result.summary.goldEarned > (loadedState.records?.bestOfflineGold ?? 0)) {
              loadedState = { ...loadedState, records: { ...loadedState.records, bestOfflineGold: result.summary.goldEarned } };
            }
          }
        }
        previousLevelRef.current = loadedState.level;
        previousHighestStageRef.current = loadedState.highestStageNumber ?? loadedState.stageNumber;
        // The saved stage is where the player already is, not one they just reached — mark it
        // announced in the same update so loading it doesn't pop the stage-clear banner.
        setAnnouncedStageNumber(loadedState.stageNumber);
        // The enemy on screen was built for the fresh game's stage 1 before the save came in —
        // replace it with a full-HP mob of the loaded stage, or it walks in nearly dead.
        // A save left mid boss fight (the stage's mob quota already full) brings the boss
        // straight back, entrance and all — the fight itself isn't saved, only the quota.
        const miniDue = isMiniBossDue(loadedState.stageKills, loadedState.stageMiniBosses ?? 0, loadedState.stageNumber, getMiniBossSalt(loadedState));
        const bossDue = !miniDue && loadedState.stageKills >= STAGE_KILL_TARGET;
        if (bossDue) startBossFight(loadedState.stageNumber);
        if (miniDue) {
          setMiniBoss(true);
          setGoldenMini(isGoldenMiniBoss(loadedState.stageNumber, loadedState.stageMiniBosses ?? 0, getMiniBossSalt(loadedState), getLabGoldenChance(loadedState, GOLDEN_MINI_CHANCE)));
        }
        battle.resetEnemy(getEnemyMaxHp(getEffectiveDifficultyStage(loadedState), bossDue) * (miniDue ? MINI_BOSS_HP_MULTIPLIER : bossDue ? 1 : getLabMobHpScale(loadedState)));
        // A first-clear celebration that was still open when the game closed comes back.
        // Always today's amount — a celebration saved before the reward changed still carries
        // its old gem count.
        if (loadedState.pendingFirstClear) setFirstClear({ ...loadedState.pendingFirstClear, gems: FIRST_CLEAR_GEMS, key: Date.now() });
        setState(loadedState);
      }
      setLoaded(true);
    });
    // Runs once, on mount — the load itself; `battle` is only used for that one reset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => {
      lastSeenAtRef.current = Date.now();
      writeSave({ state, lastSeenAt: lastSeenAtRef.current });
    }, 800);

    // Flush immediately if the app is backgrounded/closed before the debounce fires,
    // so the last few seconds of progress aren't lost — and stamp lastSeenAt here (only
    // here) so the next load can tell how long the app was actually away.
    const subscription = AppState.addEventListener("change", (status) => {
      if (status !== "active") {
        lastSeenAtRef.current = Date.now();
        writeSave({ state, lastSeenAt: lastSeenAtRef.current });
      }
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [state, loaded]);

  // Separate from the save-flushing listener above (that one resubscribes on every state
  // change; this just needs to exist once for the hook's lifetime) — flips `paused` the
  // instant the app/tab stops being the one in front of the player.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => setAppActive(status === "active"));
    return () => subscription.remove();
  }, []);

  // Heartbeat: keeps lastSeenAt current while nothing in the save changes (a paused screen,
  // a banner waiting for its tap), so offline time is only ever time the game wasn't running.
  const latestStateRef = useRef(state);
  useEffect(() => {
    latestStateRef.current = state;
  });
  useEffect(() => {
    if (!loaded) return;
    let lastTick = Date.now();
    const id = setInterval(() => {
      // Play time: the real gap since the last tick, capped so a suspended tab or a sleeping
      // phone doesn't count as play.
      const tick = Date.now();
      const played = Math.min(tick - lastTick, 20_000);
      lastTick = tick;
      setState((previous) => ({ ...previous, playTimeMs: (previous.playTimeMs ?? 0) + played, startedAt: previous.startedAt ?? tick }));
      lastSeenAtRef.current = Date.now();
      writeSave({ state: latestStateRef.current, lastSeenAt: lastSeenAtRef.current });
    }, 15_000);
    return () => clearInterval(id);
  }, [loaded]);

  // Reacts to stageNumber changes during render (not in an effect) so the banner shows up
  // in the same pass as the new stage instead of one cascaded render later.
  if (state.stageNumber !== announcedStageNumber) {
    setAnnouncedStageNumber(state.stageNumber);
    if (skipStageAnnouncement) {
      setSkipStageAnnouncement(false);
    } else if (state.stageNumber !== 0) {
      setStageAnnouncement(getStageLabel(state.stageNumber));
    }
  }

  // The stage-clear banner stays up (battle paused) until the player taps on to the next
  // stage — see continueStage.

  // Fires the level-up burst whenever level actually goes up during live play. Gated on
  // `loaded` and previousLevelRef is synced inside the load effect above, so loading a
  // save at a higher level (or an offline-progress jump) never triggers a spurious burst.
  const [levelUpAnnouncement, setLevelUpAnnouncement] = useState<number | null>(null);
  useEffect(() => {
    if (!loaded) return;
    if (state.level > previousLevelRef.current) {
      setLevelUpAnnouncement(state.level);
      playSfx("levelup");
      playHaptic("claim");
      // Held a bit past when LevelUpBurst's own fade-out finishes (~1.25s in, see its
      // contentOpacity timeline) so the component unmounts only once it's already fully
      // invisible — cutting this too close (tried 1300) unmounted it mid-fade, popping it off
      // abruptly instead of letting it finish dissolving.
      // A skill opening at this level holds it much longer, so the "새 스킬 해금!" toast
      // (UNLOCK_TOAST_MS, BattleScene) can be read and then fade out slowly.
      const holdMs = getUnlocksAtLevel(state.level).skills.length > 0 ? UNLOCK_TOAST_MS + 100 : 1500;
      const timer = setTimeout(() => setLevelUpAnnouncement(null), holdMs);
      previousLevelRef.current = state.level;
      return () => clearTimeout(timer);
    }
    previousLevelRef.current = state.level;
  }, [state.level, loaded]);

  // An interstitial every STAGE_AD_INTERVAL stage clears — highestStageNumber (not the
  // displayed stageNumber) is the right signal: it climbs once per newly-reached stage even
  // during a 광고 보고 2배속 stage-repeat (where stageNumber itself doesn't move), and resets to
  // 0 on a loop advance, so the count restarts cleanly each loop instead of drifting off a
  // multiple of 4. Fire-and-forget: showInterstitial() itself no-ops quietly if ads are
  // removed, or there's simply no ad preloaded at that exact moment.
  useEffect(() => {
    if (!loaded) return;
    const current = state.highestStageNumber ?? state.stageNumber;
    const previous = previousHighestStageRef.current;
    previousHighestStageRef.current = current;
    if (current > previous && current % STAGE_AD_INTERVAL === 0) showInterstitial();
  }, [state.highestStageNumber, state.stageNumber, loaded]);

  // Golden/boss reward toasts never un-set themselves — they just fade out visually inside
  // their own component. Without this, leaving the battle tab and coming back remounts
  // GoldenRewardToast/BossRewardToast (still holding the last reward) and replays the whole
  // reveal-then-fade from scratch. Clearing it once its fade has actually finished (toast
  // durations: 2200ms / 2600ms) avoids that.
  useEffect(() => {
    if (!goldenReward) return;
    const timer = setTimeout(() => setGoldenReward(null), 2300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goldenReward?.id]);
  useEffect(() => {
    if (!bossReward) return;
    const timer = setTimeout(() => setBossReward(null), 2700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossReward?.id]);

  // Spawns the boss and snapshots its deadline — a fixed per-stage value (see
  // getBossTimeLimitMs) — but the clock itself waits for the player to tap the entrance
  // banner (beginBossFight), so the boss can be sized up first.
  // `stageNumber`: for a save just loaded, whose stage isn't in `state` yet this render.
  const startBossFight = useCallback((stageNumber: number = state.stageNumber) => {
    setMiniBoss(false);
    setBossPhase(1);
    // No second phase yet for the first few stages — still-learning players shouldn't meet an
    // enraged boss comeback this early.
    setBossHasPhaseTwo(stageNumber > NO_BOSS_PHASE_TWO_UNTIL_STAGE && (stageNumber >= LAST_STAGE_NUMBER || Math.random() < 0.5));
    setBossTimerStartedAt(null);
    setBossTimeLimitMs(getBossTimeLimitMs(stageNumber, 1, labBossTimeMs));
    setBossIntroPending(true);
    setBoss(true);
  }, [state.stageNumber, labBossTimeMs]);
  const beginBossFight = useCallback(() => {
    if (!bossIntroPending) return;
    setBossIntroPending(false);
    setBossTimerStartedAt(Date.now());
    setNow(Date.now());
  }, [bossIntroPending]);
  const endBossFight = () => {
    setBoss(false);
    setBossPhase(1);
    setMiniBoss(false);
    setStrayKind(null);
    setBossIntroPending(false);
    setBossTimerStartedAt(null);
  };

  const { dropRate, vegetableDrop, seafoodDrop, dropDouble, bossDropSure, exp: expBonus } = foodBuffs;
  const handleEnemyDefeat = useCallback((rawGold: number, free = false) => {
    // 투명기니's periodic pass-by (skipEnemy, only ever called for a regular mob or mini-boss —
    // never a real boss): counts toward stage progress exactly like that same kill would
    // normally (mini-bosses don't advance stageKills, just stageMiniBosses), but nothing is
    // paid out at all — no gold, no exp, no drops, no shards.
    if (free) {
      const wasMiniBoss = miniBoss && !boss;
      setState((previous) => ({
        ...previous,
        kills: previous.kills + 1,
        stageKills: wasMiniBoss ? previous.stageKills : previous.stageKills + 1,
        stageMiniBosses: wasMiniBoss ? (previous.stageMiniBosses ?? 0) + 1 : previous.stageMiniBosses,
      }));
      return;
    }
    // 기사기니's execute streak (KNIGHT_EXECUTE_STREAK, see above): this closure's own
    // `knightExecuteArmed` is still whatever it was going into this kill (the setState below
    // only takes effect next render), so true here means this very kill was the forced one —
    // consume it and start fresh, rather than also counting it toward the next streak.
    if (!boss) {
      if (knightExecuteArmed) {
        setKnightExecuteArmed(false);
      } else if (state.equippedOutfit === "knightGini") {
        const streak = knightKillStreakRef.current + 1;
        if (streak >= KNIGHT_EXECUTE_STREAK) {
          knightKillStreakRef.current = 0;
          setKnightExecuteArmed(true);
        } else {
          knightKillStreakRef.current = streak;
        }
      }
    }
    // A gift kill (right after the intro) pays at least enough for the first upgrade over
    // the three of them, and always drops one 초록 젤리 for the recipe tutorial.
    const gift = (state.giftKills ?? 0) > 0 && !boss;
    // 탐험기니's companion skill (보물 탐지): doubles this kill's gold, boss fights excluded.
    const explorerBoosted = explorerGoldX2Ref.current && !boss;
    if (explorerBoosted) explorerGoldX2Ref.current = false;
    const goldReward = Math.round((gift ? Math.max(rawGold, GIFT_KILL_GOLD) : rawGold) * (explorerBoosted ? 2 : 1));
    // 탐정기니's companion skill (탐문): guarantees this kill's drop, same read-once-and-consume
    // shape as explorerBoosted above.
    const detectiveSureDrop = detectiveSureDropRef.current;
    if (detectiveSureDrop) detectiveSureDropRef.current = false;
    // The boss's first life: it pays its share and gets back up enraged. Its second life gets
    // a fresh clock once it's on its feet (see the effect by the flee timer). Skipped entirely
    // for the half of boss fights rolled with no second phase (see startBossFight) — that
    // first kill falls straight through to the real defeat below.
    if (boss && bossPhase === 1 && bossHasPhaseTwo) {
      setDefeatedBoss(true);
      setDefeatedMiniBoss(false);
      setDefeatedStrayKind(null);
      setDefeatedStageNumber(state.stageNumber);
      setBossPhase(2);
      setBossTimerStartedAt(null);
      setState((previous) => {
        let level = previous.level;
        let experience = previous.experience + Math.round(getExpReward(getEffectiveDifficultyStage(previous), true) * (1 + expBonus / 100));
        while (experience >= getExpToLevel(level)) {
          experience -= getExpToLevel(level);
          level += 1;
        }
        return { ...previous, gold: previous.gold + goldReward, totalGoldEarned: previous.totalGoldEarned + goldReward, level, experience };
      });
      return;
    }
    setDefeatedBoss(boss);
    // A mid-boss going down doesn't count toward the stage's mob quota.
    const wasMiniBoss = miniBoss && !boss;
    setDefeatedMiniBoss(wasMiniBoss);
    const wasGolden = wasMiniBoss && goldenMini;
    setDefeatedGolden(wasGolden);
    if (wasMiniBoss) setGoldenMini(false);
    // A golden mid-boss: its gold many times over, and gems on top.
    const goldenGold = wasGolden ? Math.round(rawGold * (GOLDEN_GOLD_MULTIPLIER - 1)) : 0;
    if (wasGolden) setGoldenReward((previous) => ({ id: (previous?.id ?? 0) + 1, gold: rawGold + goldenGold, gems: GOLDEN_GEMS }));
    if (wasMiniBoss) setMiniBoss(false);
    // How long the boss fight ran (from the tap that started it), for the fastest-boss record.
    const bossFightMs = boss && bossClockStartRef.current !== null ? Date.now() - bossClockStartRef.current : null;
    // The stage's stars: the clear itself, the enraged boss inside half its full clock (a retry
    // after an ad runs a shorter clock, and doesn't count), and no food running.
    const beatTheClock = bossFightMs !== null && bossTimeLimitMs === BOSS_PHASE_TWO_TIME_LIMIT_MS + labBossTimeMs && bossFightMs <= BOSS_PHASE_TWO_TIME_LIMIT_MS / 2;
    const foodRunning = (state.buffSlots ?? []).some((slot) => slot !== null && slot.expiresAt > Date.now());
    const earnedStars = boss ? STAR_CLEAR | (beatTheClock ? STAR_FAST : 0) | (foodRunning ? 0 : STAR_NO_FOOD) : 0;
    if (boss) {
      const stars = countStars(earnedStars & ~(state.stageStars?.[String(state.stageNumber)] ?? 0));
      const shardCompanion = getShardCompanion(state.stageNumber);
      if (stars > 0 || shardCompanion) {
        setBossReward((previous) => ({
          id: (previous?.id ?? 0) + 1,
          stars,
          companion: shardCompanion ? getOutfitName(shardCompanion, { bossesCleared: state.bossesCleared }) : null,
        }));
      }
    }
    if (boss) endBossFight();
    // What comes next: a mid-boss whenever one is owed (every MINI_BOSS_EVERY mobs, and one
    // more straight away if a save carried in more kills than mid-bosses beaten), else the
    // boss once the quota's full and all three are down.
    const killsAfter = boss ? 0 : wasMiniBoss ? state.stageKills : state.stageKills + 1;
    const miniBeatenAfter = boss ? 0 : (state.stageMiniBosses ?? 0) + (wasMiniBoss ? 1 : 0);
    const miniDue = !boss && isMiniBossDue(killsAfter, miniBeatenAfter, state.stageNumber, getMiniBossSalt({ bossKills: state.bossKills, runSeed: state.runSeed }));
    const reachesBossThreshold = !boss && !miniDue && !wasMiniBoss && killsAfter >= STAGE_KILL_TARGET;
    if (miniDue) {
      setMiniBoss(true);
      setGoldenMini(isGoldenMiniBoss(state.stageNumber, miniBeatenAfter, getMiniBossSalt({ bossKills: state.bossKills, runSeed: state.runSeed }), goldenChance));
    } else if (reachesBossThreshold || (wasMiniBoss && killsAfter >= STAGE_KILL_TARGET)) startBossFight();
    // The one just beaten, and whether the next regular mob is a stray from the stage before.
    const wasStray = !boss && !wasMiniBoss ? strayKind : null;
    setDefeatedStrayKind(wasStray);
    const nextIsRegular = !boss && !miniDue && !reachesBossThreshold && !(wasMiniBoss && killsAfter >= STAGE_KILL_TARGET);
    setStrayKind(nextIsRegular && state.stageNumber > 0 && Math.random() < STRAY_MOB_CHANCE ? getEnemyKind(state.stageNumber - 1) : null);

    // Rolled out here, not inside the state updater, so a re-run updater can't re-roll.
    // A full bag turns away whatever has no room left (no free slot, no space in its
    // last stack of 64) — those just don't drop.
    const dropOptions: DropModifiers = {
      chanceBonus: (name) =>
        dropRate +
        (ITEM_CATEGORY.get(name) === "vegetable" ? vegetableDrop : 0) +
        (ITEM_CATEGORY.get(name) === "seafood" ? seafoodDrop : 0),
      doubleChance: dropDouble + companionChefDropBoost,
      bossOnlyDouble: labBossDoubleBonus,
      bossSure: bossDropSure > 0,
      allSure: (OUTFIT_SURE_DROPS[state.equippedOutfit] ?? false) || detectiveSureDrop,
    };
    // A mid-boss drops what its kind does, twice over.
    const rolled = [
      ...rollDrops(wasStray ?? getEnemyKind(state.stageNumber), boss, dropOptions),
      ...(wasMiniBoss ? rollDrops(getEnemyKind(state.stageNumber), false, dropOptions) : []),
    ];
    const withGift = gift ? [...rolled.filter((drop) => drop.name !== "초록 젤리"), { name: "초록 젤리", quantity: 1 }] : rolled;
    const fitted = fitItems(state.inventory, withGift, getBagCapacity(state.bagExpansions), bagStackSize);
    const drops = fitted.kept;
    if (fitted.overflow.length > 0) notifyBagFull(true);
    // The very first gift kill's loot stays put on the ground — the battle pauses and the
    // tutorial explains the gold, then the ingredients, sending each in as it's explained.
    const holdLoot = gift && !state.giftLootExplained;
    if (holdLoot) setHeldLoot({ gold: goldReward, items: drops, stage: "gold" });
    if (drops.length > 0 && !holdLoot) {
      // One flying icon per item, staggered so a boss's pile spills out one by one.
      const events = drops
        .flatMap((drop) => Array.from({ length: drop.quantity }, () => drop.name))
        .map((name, index) => ({ id: ++dropEventId.current, name, delay: index * 110 }));
      setDropEvents((current) => [...current, ...events]);
      const ids = events.map((event) => event.id);
      setTimeout(() => setDropEvents((current) => current.filter((event) => !ids.includes(event.id))), 2000 + events.length * 110);
    }

    // First time this stage's boss goes down: a big celebration paying FIRST_CLEAR_GEMS on
    // close, plus FIRST_CLEAR_AD_GEMS more for watching its ad (claimFirstClearGems).
    const firstClear = boss && !getClearedBosses({
      bossesCleared: state.bossesCleared,
      highestStageNumber: state.highestStageNumber,
      stageNumber: state.stageNumber,
      loopsCompleted: state.loopsCompleted,
    }).includes(state.stageNumber);
    if (firstClear) {
      const pending = {
        stageNumber: state.stageNumber,
        bossName: BOSS_NAME[getEnemyKind(state.stageNumber)],
        gems: FIRST_CLEAR_GEMS,
        // Beating this boss for the first time is what opens the next stage, so a companion
        // waiting there is announced with it — unless that stage was already reached.
        companions:
          (state.highestStageNumber ?? state.stageNumber) > state.stageNumber
            ? []
            : getOutfitsUnlockedByStage(state.stageNumber + 1)
                // Already brought along early with gems — nothing new to announce.
                .filter((outfit) => !(state.purchasedOutfits ?? []).includes(outfit))
                .map((outfit) => getOutfitName(outfit, { bossesCleared: state.bossesCleared })),
      };
      setFirstClear({ ...pending, key: Date.now() });
      setState((previous) => ({ ...previous, pendingFirstClear: pending }));
    }

    setState((previous) => {
      if (boss) setDefeatedStageNumber(previous.stageNumber);
      const cleared = getClearedBosses(previous);
      const paysFirstClear = firstClear && !cleared.includes(previous.stageNumber);

      const kills = previous.kills + 1;
      let level = previous.level;
      const killDifficultyStage = getEffectiveDifficultyStage(previous);
      const expReward = Math.round(getExpReward(Math.max(0, killDifficultyStage - (wasStray ? 1 : 0)), boss) * (1 + expBonus / 100) * (wasMiniBoss ? MINI_BOSS_EXP_MULTIPLIER : 1));
      let experience = previous.experience + expReward;
      while (experience >= getExpToLevel(level)) {
        experience -= getExpToLevel(level);
        level += 1;
      }
      const creditedGold = holdLoot ? 0 : goldReward;
      const totalGoldEarned = previous.totalGoldEarned + creditedGold + goldenGold;
      const bossKills = (previous.bossKills ?? 0) + (boss ? 1 : 0);
      // Clearing the last implemented boss doesn't auto-loop any more — it asks first
      // (confirmLoopAdvance, below), so a kill right here just stands still: stageNumber,
      // loopsCompleted and highestStageNumber all stay put, same as beating a boss with
      // nowhere new to walk into would. Saying 예 there is what actually loops it.
      const atLastStage = boss && previous.stageNumber >= LAST_STAGE_NUMBER;
      if (atLastStage) setLoopPrompt(true);
      // 25스테이지(표시) 클리어: 기니상자가 열리는 회차(4회차~)부터는 50스테이지/회차 끝 때와
      // 별도로, 회차당 한 번 더 무료 기니상자 기회를 준다 (loopBox 아래 참고).
      const stage25BoxUnlocked = (previous.loopsCompleted ?? 0) + 1 >= LOOP_BOX_STARTS_AT;
      const triggerStage25Box =
        boss && previous.stageNumber === STAGE25_BOX_STAGE_NUMBER && stage25BoxUnlocked && !previous.stage25BoxClaimed;
      if (triggerStage25Box) setLoopBox({ opened: false, outfit: null, fromLoop: false });
      const advancedStageNumber = boss && !atLastStage ? previous.stageNumber + 1 : previous.stageNumber;
      // 스테이지 반복 (ad boost): the clear still opens the next stage, but you stay here.
      const repeating = (previous.repeatStageUntil ?? 0) > Date.now();
      const stageNumber = repeating ? previous.stageNumber : advancedStageNumber;
      const loopsCompleted = previous.loopsCompleted ?? 0;
      // Saves from before the milestone map have no record — what they're on is the floor.
      const reachedStageNumber = Math.max(previous.highestStageNumber ?? previous.stageNumber, advancedStageNumber);
      const highestStageNumber = reachedStageNumber;
      const purchasedOutfits = syncStageUnlockedOutfits(reachedStageNumber, previous.purchasedOutfits);
      const starKey = String(previous.stageNumber);
      const starsBefore = previous.stageStars?.[starKey] ?? 0;
      const shardOwner = boss ? getShardCompanion(previous.stageNumber) : undefined;
      const withShard = shardOwner ? addCompanionShards(previous, shardOwner, SHARDS_PER_BOSS) : previous;
      return {
        ...withShard,
        stageStars: boss ? { ...previous.stageStars, [starKey]: starsBefore | earnedStars } : previous.stageStars,
        // New stars wait on the map to be collected; pin what was already paid (older saves
        // had every star paid on the spot) before the first new one lands.
        stageStarsClaimed: boss ? (previous.stageStarsClaimed ?? previous.stageStars ?? {}) : previous.stageStarsClaimed,
        gold: previous.gold + creditedGold + goldenGold,
        gems: previous.gems + (wasGolden ? GOLDEN_GEMS : 0),
        giftKills: gift ? Math.max(0, (previous.giftKills ?? 0) - 1) : previous.giftKills,
        bossesCleared: paysFirstClear ? [...cleared, previous.stageNumber] : previous.bossesCleared,
        stageKillsSaved: boss && previous.stageKillsSaved?.[String(previous.stageNumber)] ? { ...previous.stageKillsSaved, [String(previous.stageNumber)]: 0 } : previous.stageKillsSaved,
        stageMiniBossesSaved: boss && previous.stageMiniBossesSaved?.[String(previous.stageNumber)] ? { ...previous.stageMiniBossesSaved, [String(previous.stageNumber)]: 0 } : previous.stageMiniBossesSaved,
        records: bossFightMs !== null && bossFightMs < (previous.records?.fastestBossMs ?? Infinity) ? { ...previous.records, fastestBossMs: bossFightMs } : previous.records,
        inventory: holdLoot ? previous.inventory : addItems(previous.inventory, drops),
        discoveredItems: holdLoot ? previous.discoveredItems : discover(previous.discoveredItems, drops.map((drop) => drop.name)),
        droppedItems: holdLoot ? previous.droppedItems : discover(previous.droppedItems, drops.map((drop) => drop.name)),
        kills,
        currentStage: boss ? getStageLabel(stageNumber) : previous.currentStage,
        stageNumber,
        highestStageNumber,
        loopsCompleted,
        purchasedOutfits,
        stageKills: boss ? 0 : wasMiniBoss ? previous.stageKills : previous.stageKills + 1,
        stageMiniBosses: boss ? 0 : (previous.stageMiniBosses ?? 0) + (wasMiniBoss ? 1 : 0),
        stage25BoxClaimed: triggerStage25Box ? true : previous.stage25BoxClaimed,
        totalGoldEarned,
        bossKills,
        level,
        experience,
      };
    });
  }, [boss, bossPhase, bossHasPhaseTwo, miniBoss, goldenMini, strayKind, state.stageKills, state.stageMiniBosses, state.bossKills, state.runSeed, state.stageNumber, state.inventory, state.bagExpansions, state.bossesCleared, state.highestStageNumber, state.loopsCompleted, state.purchasedOutfits, state.equippedOutfit, dropRate, vegetableDrop, seafoodDrop, dropDouble, bossDropSure, expBonus, startBossFight, state.giftKills, state.giftLootExplained, bossTimeLimitMs, state.buffSlots, state.stageStars, companionChefDropBoost, bagStackSize, labBossDoubleBonus, goldenChance, labBossTimeMs, knightExecuteArmed]);

  // The loop-4+ 기니상자 reveal (see loopBox below) holds the actual transition back a beat
  // so the box can be opened first; this is the part that was previously confirmLoopAdvance's
  // whole body — stage 1, highestStageNumber re-locked, loopsCompleted +1 (still climbing
  // forever, for the loop-gated outfits/comics below — only the difficulty curve itself no
  // longer scales off it, see getDifficultyStage), and 공격력/치명타 피해/치명타 확률/골드
  // 획득 reset to their fresh-save values so every loop climbs the exact same curve instead
  // of starting instantly overpowered — 공속(보석 스탯)은 그대로 둠. 골드는 그대로 들고 간다
  // (리셋 없음). `wonOutfit` is whatever openLoopBox found in the box (or null, including
  // every loop before 4 — there's no box then).
  const applyLoopAdvance = (wonOutfit: Outfit | null) => {
    setState((previous) => {
      const loopsCompleted = (previous.loopsCompleted ?? 0) + 1;
      // Loop-granted outfits (currently just 복서기니, see unlocks.ts's OUTFIT_LOOP_GRANT)
      // join outright the instant loopsCompleted first reaches their number — same beat as
      // comics.ts's LOOP_COMICS plays their evolution/reveal comic.
      const loopGrantedOutfits = getOutfitsGrantedByLoop(loopsCompleted).filter((outfit) => !(previous.purchasedOutfits ?? []).includes(outfit));
      const newOutfits = [...loopGrantedOutfits, ...(wonOutfit && !(previous.purchasedOutfits ?? []).includes(wonOutfit) ? [wonOutfit] : [])];
      const purchasedOutfits = newOutfits.length > 0 ? [...(previous.purchasedOutfits ?? []), ...newOutfits] : previous.purchasedOutfits;
      return {
        ...previous,
        stageNumber: 0,
        highestStageNumber: 0,
        loopsCompleted,
        purchasedOutfits,
        // New loop, new 25스테이지 상자 chance.
        stage25BoxClaimed: false,
        currentStage: getStageLabel(0),
        attack: initialState.attack,
        criticalDamage: initialState.criticalDamage,
        criticalChance: initialState.criticalChance,
        goldBonus: initialState.goldBonus,
        statLevels: { ...previous.statLevels, attack: 1, criticalDamage: 1, criticalChance: 1, goldBonus: 1 },
      };
    });
    // The enemy already on screen (the last stage's own mob, respawned right after the final
    // boss died, before this prompt was even answered) only has its *sprite* react to the
    // stageNumber reset above — its HP was set from the old stage's difficulty and doesn't
    // rescale on its own. Force a fresh one at stage 1's real HP, the same way selectStage/
    // leaveBossFight do after any other stage jump that isn't a natural kill-chain respawn.
    battle.resetEnemy(getEnemyMaxHp(0, false) * mobHpScale);
  };

  // Loop 4 is when 기니상자 starts showing up for free (see comics.ts's giniBoxRescue — this is
  // the actual feature that comic was setting up the story for): closed until tapped open
  // (`opened: false`), then holds whichever companion it found (or null once every
  // BOX_RESCUE_OUTFITS companion is already owned). `fromLoop` tells dismissLoopBox whether
  // this box is the one holding back a real loop advance (confirmLoopAdvance/forceOpenLoopBox)
  // or a standalone gem purchase (buyGemBox) that shouldn't touch the loop at all.
  const [loopBox, setLoopBox] = useState<{ opened: boolean; outfit: Outfit | null; fromLoop: boolean } | null>(null);

  // Answers loopPrompt (see handleEnemyDefeat's atLastStage branch). 아니요 just closes it —
  // the state's already sitting on the last stage, same as a boss kill with nowhere new to go
  // would leave it. 예 either loops straight away (loop 2/3) or, from loop 4 on, shows the
  // closed box first — openLoopBox/dismissLoopBox carry the actual transition the rest of
  // the way from there instead of this doing it directly.
  const confirmLoopAdvance = (proceed: boolean) => {
    setLoopPrompt(false);
    if (!proceed) return;
    if ((state.loopsCompleted ?? 0) + 1 >= LOOP_BOX_STARTS_AT) {
      setLoopBox({ opened: false, outfit: null, fromLoop: true });
      return;
    }
    applyLoopAdvance(null);
  };

  // Taps the closed box: picks a random not-yet-owned companion out of BOX_RESCUE_OUTFITS (or
  // null if every one of them is already owned).
  const openLoopBox = () => {
    if (!loopBox || loopBox.opened) return;
    const owned = state.purchasedOutfits ?? [];
    const pool = BOX_RESCUE_OUTFITS.filter((outfit) => !owned.includes(outfit));
    const won = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : null;
    setLoopBox({ opened: true, outfit: won, fromLoop: loopBox.fromLoop });
  };

  // Closes the open box. A real loop box finally applies the loop advance it was holding
  // back, handing whatever it found (or null) to applyLoopAdvance so a real win actually
  // joins the roster; a gem-bought box just grants its companion outright, nothing else changes.
  const dismissLoopBox = () => {
    if (!loopBox) return;
    const { outfit: won, fromLoop } = loopBox;
    setLoopBox(null);
    if (fromLoop) {
      applyLoopAdvance(won);
    } else if (won) {
      setState((previous) => ({ ...previous, purchasedOutfits: [...(previous.purchasedOutfits ?? []), won] }));
    }
  };

  // Dev cheat (SettingsModal, __DEV__ only): pops the closed box on demand, purely to preview
  // its art/animation — fromLoop: false, same as buyGemBox, so dismissing it just grants
  // whatever companion it found (if any) and nothing else changes. It used to mirror the real
  // loop-4+ box exactly (fromLoop: true), which meant testing it also silently advanced the
  // save's actual loop count — not what a "let me just look at the box" cheat should do.
  const forceOpenLoopBox = () => {
    if (loopBox) return;
    setLoopBox({ opened: false, outfit: null, fromLoop: false });
  };

  // Spends gems for a guaranteed-still-missing BOX_RESCUE_OUTFITS companion, any time — not
  // gated behind reaching loop 4 like the free box. Returns false (no state change) if the
  // player can't afford it or every box companion is already owned.
  const buyGemBox = () => {
    if (loopBox) return false;
    const owned = state.purchasedOutfits ?? [];
    if (BOX_RESCUE_OUTFITS.every((outfit) => owned.includes(outfit))) return false;
    if (state.gems < GEM_BOX_PRICE) return false;
    setState((previous) => (previous.gems < GEM_BOX_PRICE ? previous : { ...previous, gems: previous.gems - GEM_BOX_PRICE }));
    setLoopBox({ opened: false, outfit: null, fromLoop: false });
    return true;
  };

  // The first-install-only free box offer (FreeBoxOfferModal, GameScreen): called as a
  // RewardedAdModal's onClaim, same as watchAdForSpeedBoost etc. below — the ad itself has
  // already played by the time this runs. One-shot: freeBoxAdClaimed flips true the instant
  // it's used, win or not, so there's never a second free pull even if BOX_RESCUE_OUTFITS is
  // already exhausted by the time this fires (shouldn't happen this early, but openLoopBox's
  // own pool check already degrades to "no companion" gracefully either way).
  const watchAdForFreeBox = () => {
    if (state.freeBoxAdClaimed || loopBox) return;
    setState((previous) => ({ ...previous, freeBoxAdClaimed: true }));
    setLoopBox({ opened: false, outfit: null, fromLoop: false });
  };

  // 간호사기니: pushes every still-running food buff's expiry out by `ms` — her passive (every
  // landed hit, NURSE_FOOD_EXTEND_MS, gated to while she's actually equipped since onHit fires
  // off whatever's equipped at the moment) and her companion skill (응급처치,
  // COMPANION_NURSE_ACTIVE_FOOD_EXTEND_MS, no gate needed — the cast itself only happens while
  // she's equipped) both go through this.
  const extendFoodBuffs = useCallback((ms: number, requireOutfit?: Outfit) => {
    setState((previous) => {
      if (requireOutfit && previous.equippedOutfit !== requireOutfit) return previous;
      const slots = previous.buffSlots ?? emptyBuffSlots();
      const hitAt = Date.now();
      let changed = false;
      const nextSlots = slots.map((slot) => {
        if (slot && slot.expiresAt > hitAt) {
          changed = true;
          return { ...slot, expiresAt: slot.expiresAt + ms };
        }
        return slot;
      });
      return changed ? { ...previous, buffSlots: nextSlots } : previous;
    });
  }, []);
  const extendFoodBuffsOnHit = useCallback(() => {
    extendFoodBuffs(NURSE_FOOD_EXTEND_MS, "nurseGini");
  }, [extendFoodBuffs]);

  // Gold that isn't a kill reward (the Steal skill) still counts toward the gold quest.
  const addBonusGold = useCallback((amount: number) => {
    setState((previous) => {
      const totalGoldEarned = previous.totalGoldEarned + amount;
      return {
        ...previous,
        gold: previous.gold + amount,
        totalGoldEarned,
      };
    });
  }, []);

  // Flying coins grant stage-scaled gold (5x the stage's regular mob); a winged gem pays
  // FLYING_GEM_CATCH_REWARD on the catch itself, plus FLYING_GEM_AD_REWARD more from the ad
  // it then offers.
  // What one of the current stage's regular mobs pays right now (buffs included) — the unit
  // the flying coin and the attendance gold days are measured in.
  const currentMobGold = () => {
    const attack = Math.round(state.attack * (1 + buffs.attack / 100));
    return getGoldReward(attack, state.goldBonus + buffs.gold, getEnemyRewardHp(difficultyStage, false), false);
  };

  // Today's attendance reward; returns what it paid (nothing if already claimed today).
  const attendance = getAttendance(state, todayKey(new Date(now)));
  const claimAttendance = () => {
    const today = todayKey();
    const { dayIndex, ready } = getAttendance(state, today);
    if (!ready) return { gems: 0, gold: 0 };
    const reward = ATTENDANCE_REWARDS[dayIndex];
    const gems = reward.kind === "gems" ? reward.amount : 0;
    const gold = reward.kind === "gold" ? Math.max(1, Math.round(currentMobGold() * reward.mobs)) : 0;
    if (gold > 0) addBonusGold(gold);
    setState((previous) => {
      if (previous.attendance?.lastDay === today) return previous;
      return { ...previous, gems: previous.gems + gems, attendance: { claimed: (previous.attendance?.claimed ?? 0) + 1, lastDay: today } };
    });
    return { gems, gold };
  };

  // The attendance card's "watch an ad for it again": pays today's reward a second time, once.
  const claimAttendanceBonus = (reward: { gems: number; gold: number }) => {
    const today = todayKey();
    if (state.attendance?.lastDay !== today || state.attendanceBonusDay === today) return;
    if (reward.gold > 0) addBonusGold(reward.gold);
    setState((previous) => {
      if (previous.attendanceBonusDay === today) return previous;
      return { ...previous, gems: previous.gems + reward.gems, attendanceBonusDay: today };
    });
  };

  const catchFlyingCoin = (kind: "coin" | "gem", watchAd = false) => {
    if (kind === "gem") {
      if (!watchAd) {
        setState((previous) => ({ ...previous, gems: previous.gems + FLYING_GEM_CATCH_REWARD }));
        return { gold: 0, gems: FLYING_GEM_CATCH_REWARD };
      }
      if (flyingGemAdsToday(state) >= FLYING_GEM_ADS_PER_DAY) return { gold: 0, gems: 0 };
      setState((previous) => {
        const count = flyingGemAdsToday(previous);
        if (count >= FLYING_GEM_ADS_PER_DAY) return previous;
        return { ...previous, gems: previous.gems + FLYING_GEM_AD_REWARD, flyingGemAds: { day: todayKey(), count: count + 1 } };
      });
      return { gold: 0, gems: FLYING_GEM_AD_REWARD };
    }
    const attack = Math.round(state.attack * (1 + buffs.attack / 100));
    const mobGold = getGoldReward(attack, state.goldBonus + buffs.gold, getEnemyRewardHp(difficultyStage, false), false);
    const gold = Math.max(1, Math.round(mobGold * 5));
    addBonusGold(gold);
    setState((previous) => ({ ...previous, coinsCaught: (previous.coinsCaught ?? 0) + 1 }));
    return { gold, gems: 0 };
  };

  // SkillTutorial is up: reading a dialog shouldn't let swings land (or the stage
  // progress/exp it explains) change out from under the player. Gated on !boss like
  // tutorialJelly below, so it never collides with the boss-flee timer.
  // Waits its turn behind the first-run tutorials (upgrade, recipe) so they never overlap.
  const skillTutorialActive = state.tutorialDone && Boolean(state.recipeTutorialDone) && !state.skillTutorialDone && isSkillUnlocked("steal", state.level) && !boss;

  // The fight stands still: an overlay or cutscene is up, the app is in the background, or an
  // ad is playing. FirstClearCelebration is one actual cutscene (full-screen, blocks input, has
  // to be dismissed) — without pausing for it, auto-battle kept fighting invisibly behind it the
  // whole ~4.2s it's up, so closing it could land you mid-swing against an enemy (or several
  // kills) you never saw happen. externallyPaused covers the other one (ComicViewer) —
  // GameScreen owns that state (it's presentation/navigation, not game state), so it passes it
  // in rather than this hook reaching out to know about it. The very first fight starts from
  // the tutorial: nothing happens during the story and intro, and none while the first gift
  // kill's loot is being explained. !appActive covers the app/tab being backgrounded — see its
  // declaration above.
  const battlePaused =
    skillTutorialActive ||
    bossRetryAvailable ||
    bossIntroPending ||
    stageAnnouncement !== null ||
    firstClear !== null ||
    loopPrompt ||
    loopBox !== null ||
    externallyPaused ||
    !state.tutorialDone ||
    heldLoot !== null ||
    !appActive ||
    adShowing;

  // The boss clock stands still with the fight: time spent paused (an ad for 2x speed, the app
  // in the background, ...) is added back onto the fight's start. Kept per fight — keyed by
  // the raw bossTimerStartedAt, which the boss-skill plan relies on staying put.
  const [bossPause, setBossPause] = useState<{ start: number | null; total: number; since: number | null }>({ start: null, total: 0, since: null });
  useEffect(() => {
    if (!boss || bossTimerStartedAt === null) return;
    // Deferred out of the effect body (react-hooks/set-state-in-effect), like the boss clock below.
    const timer = setTimeout(() => {
      setBossPause((previous) => {
        const current = previous.start === bossTimerStartedAt ? previous : { start: bossTimerStartedAt, total: 0, since: null };
        if (battlePaused && current.since === null) return { ...current, since: Date.now() };
        if (!battlePaused && current.since !== null) return { ...current, total: current.total + (Date.now() - current.since), since: null };
        return current;
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [battlePaused, boss, bossTimerStartedAt]);
  const bossPausedMs =
    bossTimerStartedAt !== null && bossPause.start === bossTimerStartedAt ? bossPause.total + (bossPause.since !== null ? Math.max(0, now - bossPause.since) : 0) : 0;
  // When the running fight "started" once its paused time is taken out — what the countdown,
  // the flee check and the fastest-boss record go by.
  const bossClockStart = bossTimerStartedAt === null ? null : bossTimerStartedAt + bossPausedMs;
  const bossClockStartRef = useRef(bossClockStart);
  useEffect(() => {
    bossClockStartRef.current = bossClockStart;
  });

  const battle = useAutoBattle({
    // Food buffs and the equipped companion's bonus apply on top of the upgraded stats.
    attack: Math.round(state.attack * (1 + buffs.attack / 100)),
    criticalDamage: state.criticalDamage + buffs.criticalDamage,
    criticalChance: (state.criticalChance ?? 5) + buffs.criticalChance,
    goldBonus: state.goldBonus + buffs.gold,
    // 테토기니's companion skill (전력 질주): forces 0% for the window, food reduction included.
    missChance: companionTetoNoMiss ? 0 : Math.max(0, outfitStats.missChance - foodBuffs.missReduction),
    hitCount: outfitStats.hitCount,
    cooldownReductionMs: (outfitStats.cooldownSec + foodBuffs.skillCooldown + getLabSkillCooldownSec(state)) * 1000,
    bossDamage: foodBuffs.bossDamage,
    skillPower: OUTFIT_SKILL_POWER[state.equippedOutfit] ?? 1,
    firstStrikeMultiplier: outfitStats.firstStrike,
    forcedManual: OUTFIT_FORCED_MANUAL[state.equippedOutfit] ?? false,
    // 카우보이기니's companion skill (연속 사격): 0 disables the reload mechanic for the window.
    shotsBeforeReload: companionCowboyNoReload ? 0 : outfitStats.shotsBeforeReload,
    reloadMs: outfitStats.reloadMs,
    beamProcChance: outfitStats.beamProcChance,
    knightExecuteArmed: state.equippedOutfit === "knightGini" ? knightExecuteArmed : false,
    extraHitChance: foodBuffs.extraHit + outfitStats.extraHitChance,
    executeBonus: foodBuffs.execute,
    enemyMaxHp,
    enemyRewardHp,
    boss,
    speedMultiplier: battleSpeed,
    onDefeat: handleEnemyDefeat,
    onBonusGold: addBonusGold,
    onHit: extendFoodBuffsOnHit,
    // Only 테토기니 whiffs; each one counts toward the hidden 헛스윙 quests.
    onMiss: () => setState((previous) => (previous.equippedOutfit === "tetoGini" ? { ...previous, tetoMisses: (previous.tetoMisses ?? 0) + 1 } : previous)),
    equippedSkill: state.equippedSkill ?? null,
    now,
    // See battlePaused above.
    paused: battlePaused,
    autoStunned: now < bossStunnedUntil,
    reviveHpRatio: boss && getEnemyKind(state.stageNumber) === GHOST_GOAT_REVIVE_KIND ? GHOST_GOAT_REVIVE_HP_RATIO : undefined,
    instantKill: (state.giftKills ?? 0) > 0 && !boss && now >= (state.giftStartsAt ?? 0) && heldLoot === null,
    attacksDisabled: OUTFIT_NO_ATTACK[state.equippedOutfit] ?? false,
  });

  // 투명기니: TRANSPARENT_SKIP_MS after each regular mob or mini-boss shows up, it's passed by
  // for free (skipEnemy — see useAutoBattle.ts and handleEnemyDefeat's `free` branch). Never a
  // real boss, and re-armed per enemy (battle.enemyId) so every fresh one gets its own full
  // window rather than inheriting whatever was left of the last one's.
  useEffect(() => {
    if (!OUTFIT_NO_ATTACK[state.equippedOutfit] || boss || battlePaused || battle.phase !== "idle") return;
    const timer = setTimeout(() => battle.skipEnemy(), TRANSPARENT_SKIP_MS / battleSpeed);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.equippedOutfit, boss, battlePaused, battle.phase, battle.enemyId, battle.skipEnemy, battleSpeed]);

  // Whether the companion skill button can be tapped right now — off cooldown, and not
  // mid-cutscene/intro (same gate the equipped skill slot uses).
  const canCastCompanionSkill = (checkNow: number) =>
    checkNow >= companionSkillReadyAt && !battlePaused && !bossIntroPending && battle.phase !== "defeated" && battle.phase !== "entering";

  // Every companion's own active (companionSkills.ts) — one dispatcher, since what it does
  // depends entirely on the equipped outfit. Buff-style ones (default/tetoGini/chefGini/
  // cowboyGini) just open companionSkillActiveUntil's window; the props above read it on
  // their own each render. The rest reach straight into useAutoBattle for an instant effect.
  const castCompanionSkill = useCallback(() => {
    if (!canCastCompanionSkill(Date.now())) return;
    const castAt = Date.now();
    const cooldownMs = state.equippedOutfit === "plainGini" ? COMPANION_PLAIN_TRANSFORM_COOLDOWN_MS : COMPANION_SKILL_COOLDOWN_MS;
    setCompanionSkillReadyAt(castAt + cooldownMs);
    // Bumped on every cast regardless of outfit — the battle scene shows a SkillCallout
    // banner off this, same as every equipped active skill already does.
    setCompanionSkillCastId((value) => value + 1);
    switch (state.equippedOutfit) {
      case "default":
      case "tetoGini":
      case "chefGini":
      case "cowboyGini":
        setCompanionSkillActiveUntil(castAt + COMPANION_SKILL_WINDOW_MS);
        break;
      case "explorerHamster":
        explorerGoldX2Ref.current = true;
        break;
      case "assassinGini":
        battle.flagAmbush();
        break;
      case "egenGini":
        battle.reduceSkillCooldown(COMPANION_REDUCE_COOLDOWN_MS);
        break;
      case "samuraiGini":
        battle.strikeIaido();
        break;
      case "witchGini":
        battle.strikeArcaneBurst();
        break;
      case "boxerGini":
        battle.strikeUppercut();
        break;
      case "transparentGini":
        // 사라지기: an on-demand version of the passive skip (OUTFIT_NO_ATTACK) — clears
        // whatever mob or mini-boss is up right now instead of waiting out the usual
        // TRANSPARENT_SKIP_MS. Does nothing against a real boss, same as the passive.
        if (!boss) battle.skipEnemy();
        break;
      case "nurseGini":
        extendFoodBuffs(COMPANION_NURSE_ACTIVE_FOOD_EXTEND_MS);
        break;
      case "archerGini":
        battle.armGuaranteedCrit();
        break;
      case "detectiveGini":
        detectiveSureDropRef.current = true;
        break;
      case "plainGini":
        // 각성: own window length (COMPANION_PLAIN_TRANSFORM_WINDOW_MS), the
        // cooldown override above already gave it its own 1분 readyAt too.
        setCompanionSkillActiveUntil(castAt + COMPANION_PLAIN_TRANSFORM_WINDOW_MS);
        break;
      case "knightGini":
        battle.strikeKnightBash();
        break;
      case "sageGini":
        battle.strikeArcaneBurst();
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.equippedOutfit, companionSkillReadyAt, battlePaused, bossIntroPending, battle.phase, battle, boss, extendFoodBuffs]);

  // Personal best: the biggest single hit.
  useEffect(() => {
    const top = battle.damageEvents.reduce((max, event) => (event.missed ? max : Math.max(max, event.amount)), 0);
    if (top <= (state.records?.maxHit ?? 0)) return;
    const timer = setTimeout(() => setState((previous) => (top > (previous.records?.maxHit ?? 0) ? { ...previous, records: { ...previous.records, maxHit: top } } : previous)), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle.damageEvents]);

  // Every save gets its own random seed for the mid-boss rolls, once (see runSeed).
  useEffect(() => {
    if (!loaded || state.runSeed !== undefined) return;
    const timer = setTimeout(() => setState((previous) => (previous.runSeed !== undefined ? previous : { ...previous, runSeed: Math.floor(Math.random() * 1_000_000_000) })), 0);
    return () => clearTimeout(timer);
  }, [loaded, state.runSeed]);

  // Skill cooldowns survive a reload: put the saved ones back once the save is in, then keep
  // the save in step with every cast (deferred out of the effect body, like the others here).
  const skillTimersRestored = useRef(false);
  useEffect(() => {
    if (!loaded || skillTimersRestored.current) return;
    skillTimersRestored.current = true;
    if (state.skillTimers) battle.restoreSkillTimers(state.skillTimers, state.lastSkillCastAt ?? 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  useEffect(() => {
    // Still the untouched initial timers (nothing cast, nothing restored yet): nothing to save.
    if (!loaded || battle.skillTimers === INITIAL_SKILL_TIMERS) return;
    const timer = setTimeout(() => {
      setState((previous) =>
        previous.skillTimers === battle.skillTimers && previous.lastSkillCastAt === battle.lastSkillCastAt
          ? previous
          : { ...previous, skillTimers: battle.skillTimers, lastSkillCastAt: battle.lastSkillCastAt },
      );
    }, 0);
    return () => clearTimeout(timer);
  }, [loaded, battle.skillTimers, battle.lastSkillCastAt]);

  // The boss fight's clock: once bossTimeLimitMs elapses without a kill, it flees — back to
  // square one on this stage's regular mobs, not just a free re-fight. `now` only ticks
  // once a second (see its own effect above), so this fires within a second of the real
  // deadline rather than needing its own interval.
  useEffect(() => {
    if (!boss || bossClockStart === null) return;
    if (battlePaused || now - bossClockStart < bossTimeLimitMs) return;
    // Deferred out of the effect body itself (react-hooks/set-state-in-effect) — the
    // condition above is still evaluated synchronously on every `now` tick, only the
    // resulting state change is pushed to a fresh macrotask.
    const timer = setTimeout(() => {
      // Keep the boss and its remaining HP in place while the retry prompt is open.
      // Only its countdown stops; accepting the rewarded retry starts a fresh window.
      setBossTimerStartedAt(null);
      setStageAnnouncement(null);
      setBossFledKey((key) => key + 1);
      setBossRetryAvailable(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [now, boss, bossClockStart, bossTimeLimitMs, battlePaused]);

  // The enraged second life's clock starts once it's back on its feet, not at the moment the
  // first died: the boss-skill plan below needs the new enemy in place to count as a fresh spawn.
  useEffect(() => {
    if (!boss || bossPhase !== 2 || bossTimerStartedAt !== null || bossRetryAvailable || battle.phase === "defeated") return;
    const timer = setTimeout(() => {
      setBossTimeLimitMs(getBossTimeLimitMs(state.stageNumber, 2, labBossTimeMs));
      setBossTimerStartedAt(Date.now());
      setNow(Date.now());
    }, 0);
    return () => clearTimeout(timer);
  }, [boss, bossPhase, bossTimerStartedAt, bossRetryAvailable, battle.phase, state.stageNumber, labBossTimeMs]);

  // Boss skill (src/state/bossSkills.ts): up to 3 casts per fight, one per BOSS_SKILL_CHECKPOINTS
  // entry (75%/50%/30% of the boss's own hp), each resolved — rolled and spent, hit or miss —
  // the moment hp first drops to that checkpoint's threshold, as a last-stand move rather
  // than a random mid-fight event. bossSkillPlanRef (not state) holds which checkpoints are
  // already resolved so re-renders can't re-roll them; reset fresh on every new
  // bossTimerStartedAt. If one giant hit crosses more than one threshold at once, every
  // newly-crossed checkpoint is still resolved (so none of them lingers to fire later off a
  // smaller hit), but only the first one that actually rolls a hit casts — never two at once.
  //
  // `synced`: right as a *fresh* boss spawns, enemyMaxHp (derived from `boss`) jumps to the
  // boss's own max hp a render before battle.enemyHp actually catches up to it — the old
  // regular mob's leftover (much smaller) hp is still sitting there until useAutoBattle's
  // respawn timer lands the boss at full hp a beat later. Comparing ratios during that gap
  // reads as the boss already critically low, which burned through all 3 checkpoints the
  // instant the boss appeared and left none for its real hp drops. Wait for
  // battle.enemyHp >= enemyMaxHp (truly at full hp) before trusting any ratio against it —
  // but only for a fresh spawn (battle.enemyId just changed): retryBossAfterAd starts a new
  // bossTimerStartedAt on the *same* enemy, at whatever hp the timeout left it at (never
  // reset to max), so demanding a sync there would wait forever and disable the boss's
  // skill for the rest of that attempt.
  //
  // `maxHp` is *snapshotted* once (when synced), and checkpoint evaluation below keeps
  // running off `plan.enemyId === battle.enemyId` rather than the live `boss` flag — a
  // killing blow sets battle.enemyHp to 0 and flips `boss` back to false in the very same
  // state batch (dealDamage -> defeatEnemy -> onDefeat -> endBossFight all run
  // synchronously), so a one-hit kill (Execute, Beam, or just enough raw damage) would
  // otherwise never land on a render where `boss` is still true to catch hp hitting 0.
  // That render is now used only to skip: a killing blow casts nothing — a boss knocked out
  // in one hit (or finished off past a checkpoint) doesn't get a parting shot. The
  // checkpoints are left unresolved rather than spent, so a boss that comes back from 0
  // (the lizard's revive) still has them for the rest of the fight. Reading
  // the live enemyMaxHp at that point wouldn't work either: by then it's already reverted to
  // the regular-mob formula. battle.enemyId itself doesn't bump until the *later* respawn
  // timer, so it's still safe to trust for this one render.
  const bossSkillPlanRef = useRef<{ startedAt: number | null; enemyId: number; maxHp: number; resolved: boolean[]; synced: boolean }>({
    startedAt: null,
    enemyId: -1,
    maxHp: 0,
    resolved: [],
    synced: false,
  });
  const bossSkillCheckpoints = bossPhase === 2 ? ENRAGED_BOSS_SKILL_CHECKPOINTS : BOSS_SKILL_CHECKPOINTS;
  useEffect(() => {
    const plan = bossSkillPlanRef.current;
    if (boss && bossTimerStartedAt !== null && plan.startedAt !== bossTimerStartedAt) {
      const freshSpawn = plan.enemyId !== battle.enemyId;
      plan.startedAt = bossTimerStartedAt;
      plan.enemyId = battle.enemyId;
      plan.maxHp = enemyMaxHp;
      // A retry-after-ad (same enemy, new bossTimerStartedAt — see freshSpawn's own comment
      // above) picks the same fight back up: checkpoints it already used stay used, or every
      // failed attempt would hand back up to 3 fresh skill rolls for free.
      if (freshSpawn) plan.resolved = bossSkillCheckpoints.map(() => false);
      plan.synced = !freshSpawn;
    }
    if (plan.startedAt === null || plan.enemyId !== battle.enemyId) return;
    if (!plan.synced) {
      if (battle.enemyHp < plan.maxHp) return;
      plan.synced = true;
    }
    if (battle.enemyHp <= 0) return;
    // 기사기니: known ahead of the roll (fixed per monster, see bossSkills.ts), so a "stun"
    // kind's own checkpoint chance can be shaved down before rolling it — a "heal" kind
    // rolls at its usual chance either way.
    const skill = getBossSkill(getEnemyKind(state.stageNumber));
    const stunResist = state.equippedOutfit === "knightGini" && skill.kind === "stun" ? outfitStats.bossStunResist : 0;
    let castIndex = -1;
    bossSkillCheckpoints.forEach((checkpoint, index) => {
      if (plan.resolved[index] || battle.enemyHp > plan.maxHp * checkpoint.hpRatio) return;
      plan.resolved[index] = true;
      const chance = checkpoint.chance * (1 - stunResist / 100);
      if (castIndex === -1 && Math.random() < chance) castIndex = index;
    });
    if (castIndex === -1) return;
    // Deferred out of the effect body itself (react-hooks/set-state-in-effect), same as the
    // boss timer effect above — the condition is still evaluated synchronously on every hp
    // change, only the resulting state changes are pushed to a fresh macrotask.
    const timer = setTimeout(() => {
      setBossSkillConfig(skill);
      setBossSkillCastId((id) => id + 1);
      if (skill.kind === "stun") {
        setBossStunnedUntil(Date.now() + BOSS_SKILL_STUN_MS);
        // `now` (read by autoStunned below) only ticks once a second, so just comparing
        // against bossStunnedUntil could leave auto-battle paused up to ~1s after the
        // stun's own visual (StunOverlay, timed precisely via Reanimated) has already
        // faded out. This clears it exactly on time regardless of that tick's timing.
        setTimeout(() => setBossStunnedUntil(0), BOSS_SKILL_STUN_MS);
      } else {
        battle.healEnemy(Math.round(battle.enemyHp * BOSS_SKILL_HEAL_RATIO));
      }
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boss, bossPhase, bossTimerStartedAt, state.stageNumber, state.equippedOutfit, outfitStats.bossStunResist, battle.enemyHp, battle.enemyId, enemyMaxHp]);

  const continueStage = () => {
    setStageAnnouncement(null);
  };

  // The first-clear celebration's "watch an ad" reward. Clears `firstClear` in the same
  // update so a second tap can't pay twice.
  // Pays inside the updater off pendingFirstClear, so the ad claim and the close that
  // follows it can't both pay: whichever runs first clears it.
  const claimFirstClearGems = () => {
    if (!firstClear) return;
    setFirstClear(null);
    setState((previous) =>
      previous.pendingFirstClear ? { ...previous, gems: previous.gems + FIRST_CLEAR_GEMS + FIRST_CLEAR_AD_GEMS, pendingFirstClear: undefined } : previous,
    );
  };

  const retryBossAfterAd = useCallback(() => {
    if (!bossRetryAvailable) return;
    setBossRetryAvailable(false);
    // Same enemy, a fresh but shorter window (BOSS_RETRY_TIME_RATIO) — no entrance banner.
    setBossTimerStartedAt(Date.now());
    setBossTimeLimitMs(Math.round(getBossTimeLimitMs(state.stageNumber, bossPhase, labBossTimeMs) * BOSS_RETRY_TIME_RATIO));
    setNow(Date.now());
  }, [bossRetryAvailable, state.stageNumber, bossPhase, labBossTimeMs]);

  // The retry prompt's no-ad option: the boss gets away — back to this stage's regular mobs
  // from zero kills (the mid-bosses already beaten stay beaten), to earn the boss again.
  const leaveBossFight = () => {
    if (!bossRetryAvailable) return;
    setBossRetryAvailable(false);
    endBossFight();
    setDefeatedBoss(false);
    setState((previous) => ({ ...previous, stageKills: 0 }));
    battle.resetEnemy(getEnemyMaxHp(difficultyStage, false) * mobHpScale);
  };

  // Whether the boss sprite is actually on screen — lags `boss` by the death clip on both
  // ends. The 25th regular-mob kill flips `boss` true immediately (so the next spawn is
  // the boss), but that mob's own ~650ms death clip is still playing; likewise a dying
  // boss flips `boss` false while its die animation is still running.
  const isMobToBossTransition = battle.phase === "defeated" && !defeatedBoss && boss;
  const isBossDefeatFlash = battle.phase === "defeated" && defeatedBoss;
  const displayBoss = (boss && !isMobToBossTransition) || isBossDefeatFlash;
  const isMobToMiniTransition = battle.phase === "defeated" && !defeatedMiniBoss && miniBoss;
  const isMiniDefeatFlash = battle.phase === "defeated" && defeatedMiniBoss;
  // The regular mob on screen, if it's a stray: the one dying through its death clip, else
  // the one up now.
  const displayStrayKind = battle.phase === "defeated" ? defeatedStrayKind : strayKind;
  const displayMiniBoss = !displayBoss && ((miniBoss && !isMobToMiniTransition) || isMiniDefeatFlash);

  // Only one skill fits the battle slot — equipping one replaces whatever was there.
  // A new skill can only go in once SKILL_SWAP_LOCK_MS has passed since the last cast.
  // Execute is never cast, so while it's equipped the lock runs out and swapping away is
  // free; emptying the slot is always allowed.
  // The slot is locked for SKILL_SWAP_LOCK_MS after either the last cast or putting a
  // passive in — passives are never cast, so without the latter they could be flicked on
  // and off freely. The lock covers every change, emptying the slot included.
  const castLockEnd = battle.lastSkillCastAt > 0 ? battle.lastSkillCastAt + SKILL_SWAP_LOCK_MS : 0;
  const equippedPassive = state.equippedSkill ? getSkill(state.equippedSkill).passive : false;
  const passiveLockEnd = equippedPassive && state.skillEquippedAt ? state.skillEquippedAt + SKILL_SWAP_LOCK_MS : 0;
  const skillSwapReadyAt = Math.max(castLockEnd, passiveLockEnd);
  const equipSkill = (equippedSkill: SkillId | null) => {
    if (Date.now() < skillSwapReadyAt) return;
    if (equippedSkill && !isSkillUnlocked(equippedSkill, state.level)) return;
    setState((previous) => ({ ...previous, equippedSkill, skillEquippedAt: Date.now() }));
  };

  const upgradeStat = (key: StatKey) => {
    setState((previous) => {
      const usesGems = GEM_STATS.includes(key);
      const balance = usesGems ? previous.gems : previous.gold;
      const quote = getUpgradeQuote(key, getStatLevel(previous, key), balance, upgradeMode, getStatValue(previous, key), getEffectiveStatCap(previous, key));
      if (quote.levels === 0 || balance < quote.cost) return previous;
      const attackUpgrades =
        key === "attack"
          ? previous.attackUpgrades + quote.levels
          : previous.attackUpgrades;
      const previousLevels: Record<StatKey, number> = {
        attack: getStatLevel(previous, "attack"),
        criticalDamage: getStatLevel(previous, "criticalDamage"),
        criticalChance: getStatLevel(previous, "criticalChance"),
        goldBonus: getStatLevel(previous, "goldBonus"),
        attackSpeed: getStatLevel(previous, "attackSpeed"),
      };
      return {
        ...previous,
        ...(usesGems ? { gems: previous.gems - quote.cost } : { gold: previous.gold - quote.cost }),
        [key]: applyUpgradeLevels(key, getStatValue(previous, key), quote.levels),
        statLevels: {
          ...previousLevels,
          [key]: previousLevels[key] + quote.levels,
        },
        attackUpgrades,
      };
    });
    setUpgraded(key);
    setTimeout(() => setUpgraded(null), 400);
  };

  // 일일 의뢰: new customers' orders once the save is loaded and whenever the local day turns
  // over (checked on the 1s tick, so a midnight passing mid-play resets too) — or as soon as
  // a fresh player learns their first recipe.
  const dailyDay = todayKey(new Date(now));
  useEffect(() => {
    if (!loaded) return;
    // Deferred out of the effect body (react-hooks/set-state-in-effect), like the boss clock.
    const timer = setTimeout(() => setState((previous) => (needsNewDaily(previous, dailyDay) ? { ...previous, daily: startDaily(previous, dailyDay) } : previous)), 0);
    return () => clearTimeout(timer);
  }, [loaded, dailyDay, state.knownRecipes]);
  const deliverDailyOrder = (index: number) => {
    setState((previous) => deliverOrder(previous, index, priceStage));
    playSfx("levelup");
    playHaptic("claim");
  };

  const claimQuest = (id: string) =>
    setState((previous) => (/^c\d+-/.test(id) ? claimMission(previous, id) : claimHiddenQuest(previous, id)));

  const claimLevelReward = (level: number) => setState((previous) => payLevelReward(previous, level));
  // A stage's challenge-star gems, collected from the map's "i".
  const claimStars = (stage: number) => setState((previous) => claimStageStars(previous, stage));

  // What one of the current stage's mobs pays this player, food buffs left out — 연구소's gold
  // prices are counted in these, so they stay steady while a buff runs.
  const startResearch = (id: LabResearchId) => setState((previous) => startLabResearch(previous, id));
  // Ticks alongside the once-a-second `now` clock (see above) — the moment a research's
  // readyAt passes, this lands it (open or not; it's an absolute timestamp, not a simulation).
  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => setState((previous) => completeLabResearch(previous, Date.now())), 0);
    return () => clearTimeout(timer);
  }, [loaded, now]);

  const selectStage = (stageNumber: number) => {
    const highestStageNumber = state.highestStageNumber ?? state.stageNumber;
    if (stageNumber > highestStageNumber) return;
    // Already here: just back to the fight, which carries on untouched (mob, boss and all).
    if (stageNumber === state.stageNumber) {
      setState((previous) => ({ ...previous, selectedTab: "battle" }));
      return;
    }
    setSkipStageAnnouncement(true);
    setStageAnnouncement(null);
    endBossFight();
    setDefeatedBoss(false);
    setState((previous) => {
      // Leave this stage's kills behind for when you come back, and pick up the target's.
      // Capped one short of the boss: a fight left mid-boss isn't kept, so you come back to
      // one last mob and then the boss.
      const saved = { ...previous.stageKillsSaved, [String(previous.stageNumber)]: previous.stageKills };
      const savedMinis = { ...previous.stageMiniBossesSaved, [String(previous.stageNumber)]: previous.stageMiniBosses ?? 0 };
      const resumed = Math.min(saved[String(stageNumber)] ?? 0, STAGE_KILL_TARGET - 1);
      const resumedMinis = savedMinis[String(stageNumber)] ?? 0;
      return {
        ...previous,
        currentStage: getStageLabel(stageNumber),
        stageNumber,
        stageKills: resumed,
        stageKillsSaved: saved,
        stageMiniBosses: resumedMinis,
        stageMiniBossesSaved: savedMinis,
        highestStageNumber,
        selectedTab: "battle",
      };
    });
    // Coming back to a stage with a mid-boss still owed meets it right away.
    const targetKills = Math.min(state.stageKillsSaved?.[String(stageNumber)] ?? 0, STAGE_KILL_TARGET - 1);
    const targetMinis = state.stageMiniBossesSaved?.[String(stageNumber)] ?? 0;
    const miniDue = isMiniBossDue(targetKills, targetMinis, stageNumber, getMiniBossSalt(state));
    if (miniDue) {
      setMiniBoss(true);
      setGoldenMini(isGoldenMiniBoss(stageNumber, targetMinis, getMiniBossSalt(state), goldenChance));
    }
    battle.resetEnemy(
      getEnemyMaxHp(getEffectiveDifficultyStage({ stageNumber, highestStageNumber, loopsCompleted: state.loopsCompleted }), false) *
        (miniDue ? MINI_BOSS_HP_MULTIPLIER : mobHpScale),
    );
  };

  // Dev-convenience shortcut from the settings menu: a golden mid-boss right now, in place of
  // the current regular mob, to see it without waiting on its 5% roll. Beating it counts like
  // any mid-boss.
  const spawnGoldenMiniBoss = () => {
    if (boss) return;
    setStageAnnouncement(null);
    setStrayKind(null);
    setMiniBoss(true);
    setGoldenMini(true);
    battle.resetEnemy(getEnemyMaxHp(difficultyStage, false) * MINI_BOSS_HP_MULTIPLIER);
  };

  // Dev-convenience shortcut from the settings menu — skips straight to the current
  // stage's boss instead of grinding out the regular-mob kills first.
  const skipToBoss = () => {
    if (boss) return;
    setStageAnnouncement(null);
    setDefeatedBoss(false);
    startBossFight();
    setState((previous) => ({ ...previous, stageKills: STAGE_KILL_TARGET, stageMiniBosses: MINI_BOSS_COUNT }));
    battle.resetEnemy(getEnemyMaxHp(difficultyStage, true));
  };

  // 텔레포트: the player-facing version of the shortcut above — only on a stage whose boss
  // has already fallen at least once (re-grinding an old stage, not skipping new content a
  // first-loop player has never seen), gated by the skill's own cooldown like any other cast.
  // Once a loop has actually been completed (loopsCompleted > 0), every stage up to the
  // current frontier is effectively a repeat for this player even if a content update since
  // added a stage past where loop 1 ended — so that per-stage check is skipped from then on.
  const canTeleportToBoss = (now: number) =>
    state.equippedSkill === "teleport" &&
    !boss &&
    (getClearedBosses(state).includes(state.stageNumber) || (state.loopsCompleted ?? 0) > 0) &&
    battle.canCastSkill(now);
  const teleportToBoss = () => {
    if (!canTeleportToBoss(Date.now())) return;
    battle.castSkill();
    setStageAnnouncement(null);
    setDefeatedBoss(false);
    startBossFight();
    setState((previous) => ({ ...previous, stageKills: STAGE_KILL_TARGET, stageMiniBosses: MINI_BOSS_COUNT }));
    battle.resetEnemy(getEnemyMaxHp(difficultyStage, true));
  };

  // Dev-convenience shortcut from the settings menu — bumps the level by a flat amount
  // without touching experience. Done live (not loaded), so it fires the normal level-up
  // burst same as leveling up for real.
  const cheatAddLevels = (amount: number) => {
    setState((previous) => ({ ...previous, level: previous.level + amount }));
  };

  // Dev-convenience shortcut from the settings menu — unlocks every stage on the
  // milestone map for selection, without marking them cleared or moving the player.
  const cheatUnlockAllStages = () => {
    setState((previous) => ({ ...previous, highestStageNumber: LAST_STAGE_NUMBER }));
  };

  // Dev-convenience shortcut from the settings menu — adds gems outright.
  const cheatAddGems = (amount: number) => {
    setState((previous) => ({ ...previous, gems: previous.gems + amount }));
  };

  // Dev cheat: every companion owned, including the gem-only and loop-reward ones.
  const cheatUnlockAllOutfits = () => {
    setState((previous) => ({ ...previous, purchasedOutfits: Object.keys(OUTFIT_NAMES) as Outfit[] }));
  };

  // Pops the "bag is full" dialog when an action needed a fresh bag slot and there wasn't
  // one. Drops come every kill during auto-battle, so those raise it only once per time the
  // bag fills up — not again until it has had room in between.
  const [bagFullAt, setBagFullAt] = useState<number | null>(null);
  const dropNoticeShownRef = useRef(false);
  const bagHasRoom = slotsUsed(state.inventory, bagStackSize) < getBagCapacity(state.bagExpansions);
  useEffect(() => {
    if (bagHasRoom) dropNoticeShownRef.current = false;
  }, [bagHasRoom]);
  function notifyBagFull(fromDrop = false) {
    if (fromDrop) {
      if (dropNoticeShownRef.current) return;
      dropNoticeShownRef.current = true;
    }
    setBagFullAt(Date.now());
    setState((previous) => ({ ...previous, bagFullCount: (previous.bagFullCount ?? 0) + 1 }));
  }

  // Cooking goes straight into the timing minigame — no pot to leave waiting. `cook` /
  // `buyMissingAndCook` spend the ingredients (and grocery gold) up front and hand back "ok",
  // at which point the caller opens CookingMinigame with that recipe held in its own local
  // state; `finishCooking` takes the dish at the grade the minigame scored. A 망함 grade
  // yields nothing (the ingredients were already spent when cooking started).

  // Spends a recipe's ingredients immediately. Null when it can't start (not known,
  // ingredients short) — ingredientSave may spare one of each ingredient.
  function spendIngredients(previous: GameState, recipe: (typeof RECIPES)[number]): GameState | null {
    if (!getKnownRecipes(previous.knownRecipes).includes(recipe.id) || !canCook(previous.inventory, recipe)) return null;
    const used = {
      ...recipe,
      ingredients: recipe.ingredients.map((ingredient) => ({
        ...ingredient,
        quantity: ingredient.quantity - (Math.random() * 100 < foodBuffs.ingredientSave ? 1 : 0),
      })),
    };
    return { ...previous, inventory: consumeIngredients(previous.inventory, used) };
  }

  const cook = (recipeId: string): "ok" | "unavailable" => {
    const recipe = RECIPES.find((item) => item.id === recipeId);
    if (!recipe || !getKnownRecipes(state.knownRecipes).includes(recipeId) || !canCook(state.inventory, recipe)) return "unavailable";
    setState((previous) => spendIngredients(previous, recipe) ?? previous);
    return "ok";
  };

  // "재료 사서 요리": pays the grocery for whatever the bag is short of (getShortfall) and
  // starts the dish in the same stroke. Nothing is spent unless the dish actually starts.
  const buyMissingAndCook = (recipeId: string): "ok" | "gold" | "unavailable" => {
    const recipe = RECIPES.find((item) => item.id === recipeId);
    if (!recipe || !getKnownRecipes(state.knownRecipes).includes(recipeId)) return "unavailable";
    const shortfall = getShortfall(state.inventory, recipe.ingredients, foodBuffs.groceryDiscount, priceStage);
    if (!shortfall) return "unavailable"; // nothing missing — the plain cook button covers this
    if (state.gold < shortfall.cost) return "gold";
    setState((previous) => {
      const missing = getShortfall(previous.inventory, recipe.ingredients, foodBuffs.groceryDiscount, priceStage);
      if (!missing || previous.gold < missing.cost) return previous;
      const stocked: GameState = {
        ...previous,
        gold: previous.gold - missing.cost,
        inventory: addItems(previous.inventory, missing.items),
        discoveredItems: discover(previous.discoveredItems, missing.items.map((item) => item.name)),
      };
      return spendIngredients(stocked, recipe) ?? previous;
    });
    return "ok";
  };

  // Takes the dish at the minigame's `grade`, which now also decides how many units come out:
  // 대성공 2개, 보통 1개, 망함 0개 (the ingredients were already spent when cooking started,
  // so a 망함 just yields nothing). Anything else needs bag room — a free slot, or space left
  // in its last stack — and lands with its grade in `dishQuality` (a FIFO queue per recipe,
  // see buffs.ts).
  const finishCooking = (recipeId: string, grade: CookGrade): "ok" | "great" | "failed" | "full" => {
    const recipe = RECIPES.find((item) => item.id === recipeId);
    if (!recipe) return "failed";
    const failed = grade === "fail";
    if (!failed && fitItems(state.inventory, [{ name: recipe.name, quantity: 1 }], getBagCapacity(state.bagExpansions), bagStackSize).overflow.length > 0) return "full";
    // A 대성공 that doesn't have room for both units still lands the one it has room for,
    // same as the bag-full check above already does for a single unit.
    const great =
      grade === "great" &&
      fitItems(state.inventory, [{ name: recipe.name, quantity: 2 }], getBagCapacity(state.bagExpansions), bagStackSize).overflow.length === 0;
    const count = failed ? 0 : great ? 2 : 1;
    if (!failed) {
      setState((previous) => {
        const dish = previous.inventory.find((item) => item.name === recipe.name);
        const cookedRecipes = previous.cookedRecipes?.includes(recipe.id) ? previous.cookedRecipes : [...(previous.cookedRecipes ?? []), recipe.id];
        return {
          ...previous,
          inventory: dish
            ? previous.inventory.map((item) => (item === dish ? { ...item, quantity: item.quantity + count } : item))
            : [...previous.inventory, { name: recipe.name, quantity: count, type: "dish" }],
          dishQuality: pushGrade(previous.dishQuality, recipe.id, grade, count),
          cookedRecipes,
          dishesCooked: (previous.dishesCooked ?? 0) + count,
        };
      });
    }
    return failed ? "failed" : great ? "great" : "ok";
  };

  // 냄비 (state/pot.ts): a separate idle batch cooker from the instant minigame cook above —
  // queue a known recipe, pay 10x its ingredients up front, and it turns into 10 dishes after
  // simmering on its own for a tier-based stretch of wall-clock time.
  const queuePot = (recipeId: string): "ok" | "unavailable" => {
    if (!canQueuePotJob(state, recipeId)) return "unavailable";
    setState((previous) => queuePotJob(previous, recipeId));
    return "ok";
  };
  const collectPot = (): "ok" | "full" | "none" => {
    const { result } = collectPotJob(state, bagStackSize, now);
    if (result === "ok") {
      setState((previous) => collectPotJob(previous, bagStackSize, Date.now()).state);
      playSfx("cookDone");
      playHaptic("claim");
    }
    return result;
  };
  const rushPot = (): "ok" | "gems" | "full" | "none" => {
    const { result } = rushPotJob(state, bagStackSize, now);
    if (result === "ok") {
      setState((previous) => rushPotJob(previous, bagStackSize, Date.now()).state);
      playSfx("cookDone");
      playHaptic("claim");
    }
    return result;
  };

  // Reports why a purchase failed (or "ok"), so the shop can react either way.
  const buyIngredient = (name: string, listPrice: number): "ok" | "gold" | "full" => {
    const price = applyDiscount(listPrice, foodBuffs.groceryDiscount);
    if (state.gold < price) return "gold";
    if (fitItems(state.inventory, [{ name, quantity: 1 }], getBagCapacity(state.bagExpansions), bagStackSize).overflow.length > 0) {
      notifyBagFull();
      return "full";
    }
    setState((previous) => {
      if (previous.gold < price) return previous;
      const { kept } = fitItems(previous.inventory, [{ name, quantity: 1 }], getBagCapacity(previous.bagExpansions), getLabBagStackSize(previous));
      return {
        ...previous,
        gold: previous.gold - price,
        inventory: addItems(previous.inventory, kept),
        discoveredItems: discover(previous.discoveredItems, kept.map((item) => item.name)),
      };
    });
    return "ok";
  };

  // Sells `quantity` of an ingredient from the bag for getSellPrice each (dishes aren't sold).
  const sellIngredient = (name: string, quantity: number) => {
    setState((previous) => {
      const item = previous.inventory.find((entry) => entry.name === name && entry.type === "food");
      if (!item) return previous;
      const count = Math.max(0, Math.min(Math.floor(quantity), item.quantity));
      if (count === 0) return previous;
      return {
        ...previous,
        gold: previous.gold + getSellPrice(name, getDifficultyStage(previous.highestStageNumber ?? previous.stageNumber, previous.loopsCompleted ?? 0)) * count,
        inventory: previous.inventory
          .map((entry) => (entry === item ? { ...entry, quantity: entry.quantity - count } : entry))
          .filter((entry) => entry.quantity > 0),
      };
    });
  };

  // Opens the next locked food slot for gems; returns whether it went through.
  const unlockBuffSlot = () => {
    const index = state.buffSlotsUnlocked ?? 1;
    const price = BUFF_SLOT_PRICES[index];
    if (price === undefined || state.gems < price) return false;
    setState((previous) => {
      const current = previous.buffSlotsUnlocked ?? 1;
      const cost = BUFF_SLOT_PRICES[current];
      if (cost === undefined || previous.gems < cost) return previous;
      return { ...previous, gems: previous.gems - cost, buffSlotsUnlocked: current + 1 };
    });
    return true;
  };

  // Buys a gem-priced companion (e.g. 복서기니) outright; returns whether it went through.
  const purchaseOutfit = (outfit: Outfit) => {
    const price = getOutfitGemPrice(outfit);
    const unlocked = (previous: GameState) => isOutfitUnlocked(outfit, previous.highestStageNumber ?? previous.stageNumber, previous.purchasedOutfits);
    if (price === undefined || state.gems < price || unlocked(state)) return false;
    setState((previous) => {
      if (previous.gems < price || unlocked(previous)) return previous;
      return { ...previous, gems: previous.gems - price, purchasedOutfits: [...(previous.purchasedOutfits ?? []), outfit] };
    });
    return true;
  };

  // Spends gems for more bag slots; returns whether it went through.
  const expandBag = () => {
    const expansions = state.bagExpansions ?? 0;
    const cost = getBagExpandCost(expansions);
    if (state.gems < cost || getBagCapacity(expansions) >= BAG_MAX_SLOTS) return false;
    setState((previous) => {
      const current = previous.bagExpansions ?? 0;
      const price = getBagExpandCost(current);
      if (previous.gems < price || getBagCapacity(current) >= BAG_MAX_SLOTS) return previous;
      return { ...previous, gems: previous.gems - price, bagExpansions: current + 1 };
    });
    return true;
  };

  // Returns whether the recipe was learned, so the shop can react either way. A recipe is
  // only for sale once the boss of its stage has fallen (isRecipeForSale).
  const learnRecipe = (recipeId: string) => {
    const recipe = RECIPES.find((item) => item.id === recipeId);
    const known = getKnownRecipes(state.knownRecipes);
    if (!recipe || known.includes(recipeId) || state.gold < recipe.price || !isRecipeForSale(recipe, getClearedBosses(state))) return false;
    setState((previous) => {
      const previousKnown = getKnownRecipes(previous.knownRecipes);
      if (previousKnown.includes(recipeId) || previous.gold < recipe.price) return previous;
      const knownRecipes = [...previousKnown, recipeId];
      return {
        ...previous,
        gold: previous.gold - recipe.price,
        knownRecipes,
      };
    });
    return true;
  };

  // Eats one of a cooked dish from the bag into an empty buff slot.
  // A snack is eaten on the spot: no slot, just this many regular kills' gold right now.
  const eatSnack = (name: string, goldKills: number, recipeId: string) => {
    const killGold = getGoldReward(
      state.attack,
      state.goldBonus + buffs.gold,
      getEnemyRewardHp(difficultyStage, false),
      false,
    );
    const amount = killGold * goldKills;
    setState((previous) => {
      const dish = previous.inventory.find((item) => item.name === name);
      if (!dish) return previous;
      const dishesEaten = (previous.dishesEaten ?? 0) + 1;
      const totalGoldEarned = previous.totalGoldEarned + amount;
      return {
        ...previous,
        gold: previous.gold + amount,
        totalGoldEarned,
        inventory: previous.inventory
          .map((item) => (item === dish ? { ...item, quantity: item.quantity - 1 } : item))
          .filter((item) => item.quantity > 0),
        dishQuality: shiftGrade(previous.dishQuality, recipeId),
        dishesEaten,
      };
    });
    playSfx("levelup");
    playHaptic("claim");
  };

  const eatDish = (slotIndex: number, recipeId: string) => {
    const recipe = RECIPES.find((item) => item.id === recipeId);
    const buff = BUFFS[recipeId];
    if (!recipe || !buff) return;
    const instant = INSTANT_DISHES[recipeId];
    if (instant) {
      // INSTANT_DISHES never occupy a buff slot, so the minigame's grade scales the one-off
      // gold payout instead of a duration (GRADE_GOLD_MULTIPLIER, see buffs.ts).
      const grade = peekGrade(state.dishQuality, recipeId);
      eatSnack(recipe.name, Math.round(instant.goldKills * GRADE_GOLD_MULTIPLIER[grade]), recipeId);
      return;
    }
    if (buff.effect.skillReset) battle.resetSkillCooldown();
    const startedAt = Date.now();
    setState((previous) => {
      // Every unit lasts the same flat DISH_BUFF_DURATION_MS now — the cook's grade decides
      // how many units it yielded instead (finishCooking); glutton still stretches it,
      // 모험기니 still tacks on a flat bonus.
      const foodDurationBonusMs = getOutfitStats(previous.equippedOutfit, getCompanionLevel(previous, previous.equippedOutfit)).foodBonusSec * 1000;
      const durationMs = DISH_BUFF_DURATION_MS * (previous.equippedSkill === "glutton" ? GLUTTON_FOOD_MULTIPLIER : 1) + foodDurationBonusMs;
      const slots = previous.buffSlots ?? emptyBuffSlots();
      const running = (slot: (typeof slots)[number]) => slot && slot.expiresAt > startedAt;
      if (running(slots[slotIndex])) return previous;
      if (slotIndex >= (previous.buffSlotsUnlocked ?? 1)) return previous;
      // One of each dish at a time — its buff wouldn't stack meaningfully anyway.
      if (slots.some((slot) => running(slot) && slot?.recipeId === recipeId)) return previous;
      const dish = previous.inventory.find((item) => item.name === recipe.name);
      if (!dish) return previous;
      const dishesEaten = (previous.dishesEaten ?? 0) + 1;
      return {
        ...previous,
        inventory: previous.inventory
          .map((item) => (item === dish ? { ...item, quantity: item.quantity - 1 } : item))
          .filter((item) => item.quantity > 0),
        buffSlots: slots.map((slot, index) =>
          index === slotIndex ? { recipeId, expiresAt: startedAt + durationMs, durationMs } : slot,
        ),
        dishQuality: shiftGrade(previous.dishQuality, recipeId),
        dishesEaten,
      };
    });
    setNow(startedAt);
  };

  // Wipes the save and every piece of in-memory battle state, back to a brand-new game.
  const resetSave = async () => {
    await clearSave();
    lastSeenAtRef.current = undefined;
    setOfflineSummary(null);
    endBossFight();
    setDefeatedBoss(false);
    setStageAnnouncement(null);
    setState(initialState);
    battle.resetEnemy(getEnemyMaxHp(0, false));
  };

  return {
    state,
    loaded,
    setState,
    questOpen,
    setQuestOpen,
    levelRewardOpen,
    setLevelRewardOpen,
    labOpen,
    setLabOpen,
    startResearch,
    boss,
    defeatedBoss,
    defeatedStageNumber,
    displayBoss,
    displayMiniBoss,
    isMiniDefeatFlash,
    displayStrayKind,
    // Golden mid-boss on screen (through its death clip), and its payout for the toast.
    displayGolden: battle.phase === "defeated" ? defeatedGolden : goldenMini && miniBoss,
    goldenReward,
    isBossDefeatFlash,
    // The UI counts down from the pause-adjusted start (see bossClockStart).
    bossTimerStartedAt: bossClockStart,
    bossTimeLimitMs,
    bossFledKey,
    bossRetryAvailable,
    retryBossAfterAd,
    leaveBossFight,
    bossIntroPending,
    beginBossFight,
    companionSkillReadyAt,
    companionSkillActiveUntil,
    companionSkillCastId,
    companionPlainTransformed,
    canCastCompanionSkill,
    castCompanionSkill,
    bossSkillCastId,
    bossSkillConfig,
    bossStunned: now < bossStunnedUntil,
    bossReviveId: battle.reviveId,
    stageAnnouncement,
    continueStage,
    firstClear,
    loopPrompt,
    confirmLoopAdvance,
    loopBox,
    openLoopBox,
    dismissLoopBox,
    forceOpenLoopBox,
    buyGemBox,
    // Whether buyGemBox has anything left to find — every BOX_RESCUE_OUTFITS companion
    // already owned disables the shop button instead of selling a guaranteed-empty pull.
    gemBoxHasStock: BOX_RESCUE_OUTFITS.some((outfit) => !(state.purchasedOutfits ?? []).includes(outfit)),
    watchAdForFreeBox,
    // Whether the first-install free box offer is still there to show at all (unclaimed, and
    // — same fairness rule as gemBoxHasStock — there's actually a companion left to find).
    freeBoxOfferAvailable: !state.freeBoxAdClaimed && BOX_RESCUE_OUTFITS.some((outfit) => !(state.purchasedOutfits ?? []).includes(outfit)),
    // What's been opened in the album and the recipe shop stays open.
    clearedStages: getClearedBosses(state),
    // Closing without the ad still pays the base gems.
    dismissFirstClear: () => {
      setFirstClear(null);
      setState((previous) => (previous.pendingFirstClear ? { ...previous, gems: previous.gems + FIRST_CLEAR_GEMS, pendingFirstClear: undefined } : previous));
    },
    bossEnraged: boss && bossPhase === 2 && battle.phase !== "defeated",
    // Held back while the first-clear celebration covers the screen.
    bossReward: firstClear ? null : bossReward,
    upgradeCompanion: (outfit: Outfit) => setState((previous) => applyCompanionUpgrade(previous, outfit)),
    claimFirstClearGems,
    levelUpAnnouncement,
    upgradeMode,
    setUpgradeMode,
    upgraded,
    enemyMaxHp,
    battle,
    skillTutorialActive,
    upgradeStat,
    claimQuest,
    claimLevelReward,
    claimStars,
    bagStackSize,
    deliverDailyOrder,
    priceStage,
    catchFlyingCoin,
    attendanceDay: attendance.dayIndex,
    attendanceReady: attendance.ready,
    attendanceGold: (mobs: number) => Math.max(1, Math.round(currentMobGold() * mobs)),
    claimAttendance,
    claimAttendanceBonus,
    // 업데이트 소식: unseen until closed once; closing it the first time pays its gift.
    updateUnseen: state.seenUpdate !== LATEST_UPDATE.id,
    claimUpdateGift: () =>
      setState((previous) =>
        previous.seenUpdate === LATEST_UPDATE.id ? previous : { ...previous, gems: previous.gems + LATEST_UPDATE.gems, seenUpdate: LATEST_UPDATE.id },
      ),
    // Winged-gem ads still left today; at 0 only coins fly.
    flyingGemAdsLeft: Math.max(0, FLYING_GEM_ADS_PER_DAY - flyingGemAdsToday(state)),
    heldLoot,
    // Sends the held gold slowly up to the counter (credited as it lands), then — on the next
    // call — the ingredients into the bag, after which the intro carries on.
    collectHeldGold: () => {
      if (!heldLoot || heldLoot.stage !== "gold") return;
      setHeldLoot({ ...heldLoot, stage: "goldFlying" });
      // Credited coin by coin as each one lands, so the counter visibly stacks up.
      const shares = Array.from({ length: LOOT_COINS }, (_, index) =>
        Math.floor((heldLoot.gold * (index + 1)) / LOOT_COINS) - Math.floor((heldLoot.gold * index) / LOOT_COINS),
      );
      shares.forEach((share, index) => {
        setTimeout(() => {
          setState((previous) => ({ ...previous, gold: previous.gold + share, totalGoldEarned: previous.totalGoldEarned + share }));
        }, index * LOOT_COIN_GAP_MS + LOOT_FLIGHT_MS);
      });
      setTimeout(() => {
        setHeldLoot((current) => (current ? { ...current, stage: "items" } : current));
      }, (LOOT_COINS - 1) * LOOT_COIN_GAP_MS + LOOT_FLIGHT_MS + 400);
    },
    collectHeldItems: () => {
      if (!heldLoot || heldLoot.stage !== "items") return;
      const items = heldLoot.items;
      setHeldLoot({ ...heldLoot, stage: "itemsFlying" });
      setTimeout(() => {
        setHeldLoot(null);
        setState((previous) => ({
          ...previous,
          inventory: addItems(previous.inventory, items),
          discoveredItems: discover(previous.discoveredItems, items.map((item) => item.name)),
          droppedItems: discover(previous.droppedItems, items.map((item) => item.name)),
          giftLootExplained: true,
        }));
      }, LOOT_FLIGHT_MS + 300);
    },
    expandBag,
    unlockBuffSlot,
    purchaseOutfit,
    bagFullAt,
    notifyBagFull: () => notifyBagFull(),
    dismissBagFull: () => setBagFullAt(null),
    selectStage,
    skipToBoss,
    spawnGoldenMiniBoss,
    teleportToBoss,
    canTeleportToBoss,
    cheatAddLevels,
    cheatUnlockAllStages,
    cheatAddGems,
    cheatUnlockAllOutfits,
    equipSkill,
    skillSwapReadyAt,
    resetSave,
    offlineSummary,
    dismissOfflineSummary: () => setOfflineSummary(null),
    // The offline gold is already in the bag when the popup shows; doubling pays it once more.
    claimOfflineDouble: () => {
      if (!offlineSummary) return;
      const bonus = offlineSummary.goldEarned;
      setState((previous) => {
        const totalGoldEarned = previous.totalGoldEarned + bonus;
        return {
          ...previous,
          gold: previous.gold + bonus,
          totalGoldEarned,
        };
      });
      setOfflineSummary(null);
    },
    cook,
    foodBuffs,
    finishCooking,
    queuePot,
    collectPot,
    rushPot,
    buyIngredient,
    sellIngredient,
    buyMissingAndCook,
    learnRecipe,
    dropEvents,
    buffSlots,
    now,
    eatDish,
    speedMultiplier,
    // The fight's actual pace (boost x attack-speed buffs), as useAutoBattle runs it.
    battleSpeed,
    speedBoostRemainingMs,
    watchAdForSpeedBoost,
    repeatStageRemainingMs,
    watchAdForRepeatStage,
    bossBuffRemainingMs,
    watchAdForBossBuff,
    shopAdsLeft: { gems: Math.max(0, SHOP_ADS_PER_DAY - shopAdsUsed("gems")), gold: Math.max(0, SHOP_ADS_PER_DAY - shopAdsUsed("gold")) },
    adGoldReward: Math.max(1, Math.round(currentMobGold() * AD_GOLD_MOBS)),
    watchShopAd: (kind: "gems" | "gold") => {
      const gold = Math.max(1, Math.round(currentMobGold() * AD_GOLD_MOBS));
      setState((previous) => {
        const day = todayKey();
        const used = previous.shopAds?.day === day ? previous.shopAds : { day, gems: 0, gold: 0 };
        if (used[kind] >= SHOP_ADS_PER_DAY) return previous;
        const paid = kind === "gems" ? { gems: previous.gems + AD_GEMS_REWARD } : { gold: previous.gold + gold, totalGoldEarned: (previous.totalGoldEarned ?? 0) + gold };
        return { ...previous, ...paid, shopAds: { ...used, [kind]: used[kind] + 1 } };
      });
    },
    // What a gold pack (see GOLD_PACK_MOBS) pays right now, for the shop to show before buying.
    goldPackAmount: (tier: number) => Math.max(1, Math.round(currentMobGold() * GOLD_PACK_MOBS[tier])),
    // Spends gems for a stage-scaled chunk of gold (GOLD_PACK_MOBS/GOLD_PACK_GEM_COST, by
    // tier index). Returns false without changing state if the player can't afford it.
    buyGoldWithGems: (tier: number) => {
      const cost = GOLD_PACK_GEM_COST[tier];
      if (state.gems < cost) return false;
      const gold = Math.max(1, Math.round(currentMobGold() * GOLD_PACK_MOBS[tier]));
      setState((previous) => ({
        ...previous,
        gems: previous.gems - cost,
        gold: previous.gold + gold,
        totalGoldEarned: (previous.totalGoldEarned ?? 0) + gold,
      }));
      return true;
    },
  };
}

export type UseGameState = ReturnType<typeof useGameState>;
