import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform, ScrollView, StatusBar, StyleSheet, View } from "react-native";
import { useKeepAwake } from "expo-keep-awake";
import { SafeAreaView } from "react-native-safe-area-context";
import { APP_MAX_WIDTH, colors } from "./theme";
import { FIRST_CLEAR_AD_GEMS, LOOT_COIN_GAP_MS, LOOT_COINS, LOOT_FLIGHT_MS, useGameState } from "./state/useGameState";
import { GameHeader } from "./components/GameHeader";
import { BottomNavigation } from "./components/BottomNavigation";
import { ConfirmModal } from "./components/ConfirmModal";
import { ExitBannerAd } from "./components/ExitBannerAd";
import { QuestModal } from "./components/QuestModal";
import { LevelRewardModal } from "./components/LevelRewardModal";
import { LabModal } from "./components/LabModal";
import { UpdateAvailableModal } from "./components/UpdateAvailableModal";
import { checkForUpdate, type UpdateNotice } from "./state/remoteUpdate";
import { OfflineRewardModal } from "./components/OfflineRewardModal";
import { BattleScreen } from "./screens/BattleScreen";
import { CompanionsScreen, companionTag } from "./screens/CompanionsScreen";
import { InventoryScreen } from "./screens/InventoryScreen";
import { StatsScreen } from "./screens/StatsScreen";
import { GuideScreen } from "./screens/GuideScreen";
import { CreditsScreen } from "./screens/CreditsScreen";
import { BusinessInfoScreen } from "./screens/BusinessInfoScreen";
import { BackupScreen } from "./screens/BackupScreen";
import { WhatsNewModal } from "./components/WhatsNewModal";
import { CompanionIntroModal } from "./components/CompanionIntroModal";
import { CompanionGuide } from "./components/CompanionGuide";
import { ShopScreen } from "./screens/ShopScreen";
import { SkillsScreen } from "./screens/SkillsScreen";
import { MilestoneScreen } from "./screens/MilestoneScreen";
import { KitchenScreen } from "./screens/KitchenScreen";
import { GroceryScreen } from "./screens/GroceryScreen";
import { RecipeShopScreen } from "./screens/RecipeShopScreen";
import { DAILY_LOWER_COLOR, DailyScreen } from "./screens/DailyScreen";
import { COMPANION_WALLPAPER_COLOR } from "./components/CompanionWallpaper";
import { TutorialOverlay } from "./components/TutorialOverlay";
import { BagFullModal } from "./components/BagFullModal";
import { FirstClearCelebration } from "./components/FirstClearCelebration";
import { LoopBoxModal } from "./components/LoopBoxModal";
import { RecipeTutorial } from "./components/RecipeTutorial";
import { SkillTutorial } from "./components/SkillTutorial";
import { CookCompleteBurst } from "./components/CookCompleteBurst";
import { FlightLayer, launchFlight } from "./components/FlightLayer";
import { ComicViewer } from "./components/ComicViewer";
import { COMIC_ON_FIRST_CLEAR, LOOP_COMICS, type ComicId } from "./state/comics";
import { ComicsScreen } from "./screens/ComicsScreen";
import { measureTarget } from "./components/tutorialTargets";
import { getOutfitName, type CookGrade } from "./state/buffs";
import { canCook, getKnownRecipes, getRecipeOffers, hasNewRecipeOffer, RECIPES, ITEM_IMAGES } from "./state/recipes";
import { isOutfitUnlocked, OUTFIT_UNLOCK_STAGE } from "./state/unlocks";
import { BGM_GROUP, getDifficultyStage, getEnemyKind, getPeakAreaStage } from "./state/stages";
import { setBattleVisible, setBgmTrack } from "./sound";
import { UpgradeTutorial } from "./components/UpgradeTutorial";
import { getStatLevel, getUpgradeCost } from "./state/gameMath";
import { MiniGuide } from "./components/MiniGuide";
import { AttendanceModal } from "./components/AttendanceModal";
import { getSkill } from "./state/skills";
import { food, icons, navIcons, uiImages } from "./assets";
import { ReturnPill } from "./components/ReturnPill";
import type { GameState, Tab } from "./types";
import { t } from "./i18n";

// Kills on the post-intro gift: one-hit kills that pay for the first upgrade and the
// recipe tutorial's 초록 젤리.
const GIFT_KILLS = 3;
// A beat to look at the stage between closing the intro and the gift kicking in.
const GIFT_PAUSE_MS = 2000;

// Sub-screens reachable only from another screen (not the bottom bar): hardware back goes
// to whichever tab opened them, mirroring each screen's own onBack button. Root tabs
// (battle/companions/kitchen/skills/shop, absent here) have no parent — back exits the app there.
const TAB_PARENT: Partial<Record<Tab, Tab>> = {
  milestone: "battle",
  inventory: "battle",
  daily: "battle",
  comics: "milestone",
  recipes: "kitchen",
  grocery: "kitchen",
  stats: "battle",
  guide: "battle",
  credits: "battle",
  backup: "battle",
  business: "battle",
};

// `onRestoreSave`: replaces the whole save with a backup's and restarts the game on it (App
// owns that, since this screen has to unmount for it).
// One step of the back pill's trail: the page to return to (and how it looked).
type ReturnOrigin = {
  tab: Tab;
  label: string;
  icon: number;
  lab?: boolean; // the lab modal, over the battle page
  view?: "codex" | "monsters"; // the bag's ingredient codex / the map's monster codex
  kitchenQuery?: string | null; // the kitchen's search when it was left
  ingredient?: string | null; // the ingredient codex's search when it was left
};

export function GameScreen({ onRestoreSave }: { onRestoreSave: (state: GameState) => void }) {
  // Declared ahead of useGameState so it can tell that hook to pause battle while a comic
  // (a real cutscene — full-screen, has to be read/dismissed) is up; this is
  // presentation/navigation state GameScreen already owns, not something useGameState itself
  // needs to track. comicPaused is synced a beat later (see the effect below it needs
  // game.loaded/game.state to compute "is the opening comic showing", which don't exist
  // until after this first useGameState call), rather than read directly here — passing
  // playingComic alone would miss the opening comic.
  useKeepAwake();
  const [playingComic, setPlayingComic] = useState<ComicId | null>(null);
  const [comicPaused, setComicPaused] = useState(false);
  const game = useGameState({ externallyPaused: comicPaused });
  const { state, setState, questOpen, setQuestOpen, claimQuest, levelRewardOpen, setLevelRewardOpen, claimLevelReward, labOpen, setLabOpen, startResearch } = game;
  // Grocery/recipe/sell prices (see useGameState's own priceStage) keyed off the furthest
  // stage of this loop, so prices stay put across a loop instead of resetting cheap.
  const priceStage = getDifficultyStage(state.highestStageNumber ?? state.stageNumber, state.loopsCompleted ?? 0);

  // Lives here rather than in BattleScreen so the right track keeps playing on other tabs.
  // Keyed off displayBoss (not the raw 25th-kill moment) so the switch lands with the
  // boss-entrance sfx, and off the same "stage during a boss's death clip" stage number
  // BattleScreen's own display uses, so the region doesn't flip mid-transition.
  const bgmStageNumber = game.isBossDefeatFlash ? game.defeatedStageNumber : state.stageNumber;
  const bgmGroup = BGM_GROUP[getEnemyKind(bgmStageNumber)];
  useEffect(() => {
    setBgmTrack(bgmGroup, game.displayBoss);
  }, [bgmGroup, game.displayBoss]);

  // A dish 일일 의뢰 sent the player to cook: the kitchen opens searched to it. Any ordinary
  // tab change clears it, so the next normal visit opens unfiltered.
  const [kitchenQuery, setKitchenQuery] = useState<string | null>(null);
  const kitchenQueryRef = useRef<string | null>(null);
  useEffect(() => {
    kitchenQueryRef.current = kitchenQuery;
  }, [kitchenQuery]);
  // A sub-view the back pill reopens (the bag's codex, the map's monster codex), read once.
  const [openView, setOpenView] = useState<"codex" | "monsters" | null>(null);
  const onSelectTab = useCallback(
    (selectedTab: Tab) => {
      setKitchenQuery(null);
      setOpenView(null);
      setState((previous) => ({ ...previous, selectedTab }));
    },
    [setState],
  );
  // Where a tag jump came from, for the floating "back" pill (ReturnPill): the page to go
  // back to, and whether that was the lab (a modal over the battle page).
  // A stack, so two jumps in a row (일일 의뢰 → 요리 → 식재료 도감) step back one at a time;
  // each entry also carries the search it had, so going back lands on the filtered page.
  const [returnStack, setReturnStack] = useState<ReturnOrigin[]>([]);
  const returnTo = returnStack.length > 0 ? returnStack[returnStack.length - 1] : null;
  // The ingredient the codex was last opened searched to, for an entry pushed from the codex.
  const codexQuery = useRef<string | null>(null);
  const pushReturn = (origin: ReturnOrigin) => setReturnStack((stack) => [...stack.slice(-7), origin]);
  const openKitchenFor = (recipeName: string, from?: ReturnOrigin) => {
    setKitchenQuery(recipeName);
    if (from) pushReturn(from);
    setState((previous) => ({ ...previous, selectedTab: "kitchen" }));
  };
  // An ingredient tapped somewhere in cooking (a recipe card, its "i" info) — jumps straight to
  // the bag's ingredient codex, searched down to it. One-shot: InventoryScreen reads it once on
  // mount and immediately hands it back via onFocusHandled, so a later plain "가방" tap opens normally.
  const [ingredientFocus, setIngredientFocus] = useState<string | null>(null);
  const openIngredientCodex = useCallback(
    (name: string) => {
      setIngredientFocus(name);
      codexQuery.current = name;
      pushReturn({ tab: "kitchen", label: "요리", icon: food.cookPot, kitchenQuery: kitchenQueryRef.current });
      onSelectTab("inventory");
    },
    [onSelectTab],
  );
  // Hit sounds stay on the battle page (see setBattleVisible).
  useEffect(() => {
    setBattleVisible(state.selectedTab === "battle");
  }, [state.selectedTab]);

  // New recipe on sale (a stage clear opened it): red dot on the 요리 tab and the kitchen's
  // recipe-shop button, until the recipe shop is opened once.
  const recipeOffers = getRecipeOffers(state.knownRecipes, game.clearedStages);
  const recipeOffersKey = recipeOffers.join(",");
  const newRecipeOffer = hasNewRecipeOffer(state.knownRecipes, game.clearedStages, state.seenRecipeOffers);
  useEffect(() => {
    if (!game.loaded) return;
    // Opening the recipe shop marks everything on sale as seen. A save from before this
    // existed starts with what's on sale now marked seen, so only later unlocks light up.
    if (state.selectedTab === "recipes" || state.seenRecipeOffers === undefined) {
      const offers = recipeOffersKey ? recipeOffersKey.split(",") : [];
      setState((previous) => {
        const seen = previous.seenRecipeOffers ?? [];
        if (offers.every((id) => seen.includes(id)) && previous.seenRecipeOffers !== undefined) return previous;
        return { ...previous, seenRecipeOffers: [...new Set([...seen, ...offers])] };
      });
    }
  }, [game.loaded, state.selectedTab, state.seenRecipeOffers, recipeOffersKey, setState]);

  // The recipe tutorial opens after a beat (so the last drop finishes flying into the bag)
  // once the player has gathered 3 초록 젤리 from slimes — exactly one 말랑 초록 젤리's
  // worth, so the tutorial ends in a dish they can actually cook.
  const hasJelly = (state.inventory.find((item) => item.name === "초록 젤리")?.quantity ?? 0) >= 3;
  const [recipeTutorialArmed, setRecipeTutorialArmed] = useState(false);
  const recipeTutorialDue = hasJelly && Boolean(state.upgradeTutorialDone) && !state.recipeTutorialDone;
  useEffect(() => {
    if (!recipeTutorialDue || recipeTutorialArmed) return;
    const timer = setTimeout(() => {
      setRecipeTutorialArmed(true);
      // On the house: the first recipe's price in gold (there's no starting gold) and one
      // gem to finish the dish in its pot on the spot.
      setState((previous) => {
        if (previous.recipeGiftGiven) return previous;
        const price = RECIPES.find((recipe) => recipe.id === "green-jelly")?.price ?? 0;
        return { ...previous, gold: previous.gold + price, gems: previous.gems + 1, recipeGiftGiven: true };
      });
    }, 1600);
    return () => clearTimeout(timer);
  }, [recipeTutorialDue, recipeTutorialArmed, setState]);

  // The upgrade tutorial follows the gift kills, after a beat for the last gold to land.
  const giftDone = Boolean(state.tutorialDone) && (state.giftKills ?? 0) === 0;
  const [upgradeTutorialArmed, setUpgradeTutorialArmed] = useState(false);
  useEffect(() => {
    if (!giftDone || upgradeTutorialArmed) return;
    const timer = setTimeout(() => setUpgradeTutorialArmed(true), 1500);
    return () => clearTimeout(timer);
  }, [giftDone, upgradeTutorialArmed]);

  // The skill tutorial opens once 훔치기 unlocks — after a beat, so it doesn't collide with
  // the level-up burst and "새 스킬 해금!" toast (held 2800ms, see useGameState).
  // Every tutorial below also waits out the first-clear celebration: it stays up until the
  // player picks "watch an ad" or "skip", and a tutorial's dim on top would block both.
  const [skillTutorialArmed, setSkillTutorialArmed] = useState(false);
  const [stealHint, setStealHint] = useState(false);
  // The attendance card shows once per launch while today's reward is unclaimed.
  const [attendanceClosed, setAttendanceClosed] = useState(false);
  // Set on claiming, so the card stays up for its stamp and the ad bonus even though today's
  // reward is no longer "ready" once taken.
  const [attendanceClaimed, setAttendanceClaimed] = useState(false);
  // The update list reopened from the settings (its first, gift-bearing showing is automatic).
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  // The 동료 intro: players who already have companions when they update get the "update" wording;
  // a new player gets "unlock" once their first companion opens (the kind is fixed at load).
  const companionsOpen = (state.highestStageNumber ?? state.stageNumber) >= OUTFIT_UNLOCK_STAGE.explorerHamster - 1;
  const [companionIntroKind, setCompanionIntroKind] = useState<"update" | "unlock" | null>(null);
  if (game.loaded && companionIntroKind === null) setCompanionIntroKind(companionsOpen ? "update" : "unlock");
  const updateDue = Boolean(game.loaded && game.updateUnseen && state.tutorialDone && Boolean(state.recipeTutorialDone) && !game.offlineSummary && !game.firstClear);
  const companionIntroDue = Boolean(game.loaded && companionIntroKind && companionsOpen && !state.companionIntroSeen && state.tutorialDone && Boolean(state.recipeTutorialDone) && !updateDue && !whatsNewOpen && !game.offlineSummary && !game.firstClear);
  // A newer app build than this one, per state/remoteUpdate.ts's remote check — separate from
  // updateDue above, which only announces in-app content baked into this same build.
  const [updateNotice, setUpdateNotice] = useState<UpdateNotice | null>(null);
  useEffect(() => {
    let cancelled = false;
    checkForUpdate(Platform.OS).then((notice) => {
      if (!cancelled && notice) setUpdateNotice(notice);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const dismissUpdateNotice = () => {
    setUpdateNotice(null);
  };
  useEffect(() => {
    if (!stealHint) return;
    const timer = setTimeout(() => setStealHint(false), getSkill("steal").durationMs ?? 5000);
    return () => clearTimeout(timer);
  }, [stealHint]);
  useEffect(() => {
    if (!game.skillTutorialActive || skillTutorialArmed) return;
    const timer = setTimeout(() => setSkillTutorialArmed(true), 3000);
    return () => clearTimeout(timer);
  }, [game.skillTutorialActive, skillTutorialArmed]);

  // The dish whose "완성!" burst is playing (keyed so each finish replays it), and whether
  // the cook bounced off a full bag.
  const [collected, setCollected] = useState<{ key: number; recipeId: string; great: boolean; grade: CookGrade; isNew: boolean } | null>(null);
  // The opening comic plays once on a new game; story comics follow a boss's first clear
  // (COMIC_ON_FIRST_CLEAR); any reached one can be replayed from settings.
  const openingSeen = (state.seenComics ?? []).includes("opening");
  // Mirrors the opening ComicViewer's own render condition below — kept in sync via effect
  // (see comicPaused's declaration) rather than computed inline, so useGameState can be told
  // about it without a circular dependency on the game state it itself owns. Deferred via
  // setTimeout (react-hooks/set-state-in-effect), same as useGameState's own boss-timer and
  // boss-skill effects — the condition is still evaluated synchronously every render, only
  // the resulting state change is pushed to a fresh macrotask.
  const openingComicShowing = game.loaded && !state.tutorialDone && !openingSeen && !game.offlineSummary && !playingComic;
  useEffect(() => {
    const next = openingComicShowing || playingComic !== null;
    const timer = setTimeout(() => setComicPaused(next), 0);
    return () => clearTimeout(timer);
  }, [openingComicShowing, playingComic]);
  // Loop-gated story beats (comics.ts's LOOP_COMICS table: apprenticeWeak, apprenticeGuard,
  // boxerEvolution, and whatever's added for later loops) — the first entry whose loop/stage
  // condition is currently met and hasn't played yet. Derived straight from persisted state
  // (loopsCompleted/stageNumber/seenComics), so it survives an app restart like every other
  // derived "showing" flag here, and a new loop's beat is just another row in that table.
  const dueLoopComic =
    LOOP_COMICS.find(
      (entry) =>
        (state.loopsCompleted ?? 0) === entry.afterLoop &&
        (entry.afterStage === undefined || state.stageNumber > entry.afterStage) &&
        !(state.seenComics ?? []).includes(entry.comic),
    )?.comic ?? null;
  useEffect(() => {
    if (!dueLoopComic || playingComic || openingComicShowing || game.firstClear) return;
    const timer = setTimeout(() => setPlayingComic(dueLoopComic), 0);
    return () => clearTimeout(timer);
  }, [dueLoopComic, playingComic, openingComicShowing, game.firstClear]);
  const markComicSeen = (id: ComicId) =>
    setState((previous) => ({ ...previous, seenComics: [...new Set([...(previous.seenComics ?? []), id])] }));
  const collectCount = useRef(0);
  // The cooking minigame resolved with `grade` (see CookingMinigame/KitchenScreen) — takes
  // the dish out at that grade and plays the "완성!" burst (nothing on a 망함).
  const onCollect = (recipeId: string, grade: CookGrade) => {
    const isNew = !(state.cookedRecipes ?? []).includes(recipeId);
    const result = game.finishCooking(recipeId, grade);
    if (result === "ok" || result === "great") {
      collectCount.current += 1;
      setCollected({ key: collectCount.current, recipeId, great: result === "great", grade, isNew });
    }
    if (result === "full") game.notifyBagFull();
  };
  const collectedRecipe = collected && RECIPES.find((recipe) => recipe.id === collected.recipeId);
  // 냄비: both just flag a full bag the same way the minigame cook above does; rushPot already
  // falls back to a free collect by itself once its job is actually ready.
  const onCollectPot = () => {
    if (game.collectPot() === "full") game.notifyBagFull();
  };
  const onRushPot = () => {
    if (game.rushPot() === "full") game.notifyBagFull();
  };

  // Once the burst closes, the dish flies from the middle of the screen into its recipe card.
  const finishCollect = () => {
    const recipe = collectedRecipe;
    setCollected(null);
    if (!recipe) return;
    measureTarget(`cook-${recipe.id}`).then((to) => {
      if (to) launchFlight({ image: recipe.image, from: "center", to, size: 44, duration: 560, arc: 40 });
    });
  };

  // Named so the hardware-back handler below and the overlays' own render checks agree on
  // exactly what's "showing" — these overlays aren't RN <Modal>s (unlike the quest/reward/
  // settings popups, which already close themselves on back via their own onRequestClose),
  // so back would otherwise fall through to the OS and background/exit the app mid-tutorial.
  const introTutorialShowing = game.loaded && !state.tutorialDone && openingSeen && !game.offlineSummary;
  const upgradeTutorialShowing = game.loaded && state.tutorialDone && !state.upgradeTutorialDone && upgradeTutorialArmed && !game.offlineSummary && !game.firstClear && state.selectedTab === "battle";
  const recipeTutorialShowing = game.loaded && state.tutorialDone && state.upgradeTutorialDone && !state.recipeTutorialDone && recipeTutorialArmed && !game.offlineSummary && !game.firstClear;
  const skillTutorialShowing = game.loaded && game.skillTutorialActive && skillTutorialArmed && !game.offlineSummary && !game.firstClear;
  const stealHintShowing = stealHint && state.selectedTab === "battle";
  const heldLootGuideShowing = Boolean(game.heldLoot && (game.heldLoot.stage === "gold" || game.heldLoot.stage === "items") && state.selectedTab === "battle");
  const firstClearShowing = Boolean(game.firstClear);
  // A short dimmed walk through the redone 동료 page, once, after the first-time cinematic is done.
  const companionTipShowing = game.loaded && state.selectedTab === "companions" && Boolean(state.companionIntroSeen) && !state.companionTipSeen && !companionIntroDue && !game.offlineSummary && !game.firstClear;
  const cookCompleteBurstShowing = Boolean(collected && collectedRecipe);
  const backBlockedByOverlay =
    introTutorialShowing ||
    upgradeTutorialShowing ||
    recipeTutorialShowing ||
    skillTutorialShowing ||
    stealHintShowing ||
    heldLootGuideShowing ||
    firstClearShowing ||
    companionTipShowing ||
    cookCompleteBurstShowing;

  // The "나가시겠어요?" check a root-tab back press opens (a <Modal>, so back again closes it).
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      // A plain overlay (not a <Modal>) is up — swallow back rather than let it exit/background
      // the app, or close a Modal further down the stack that isn't actually on top.
      if (backBlockedByOverlay) return true;
      const parentTab = TAB_PARENT[state.selectedTab];
      if (parentTab) {
        onSelectTab(parentTab);
        return true;
      }
      // On a root tab (battle/companions/kitchen/skills/shop) with nothing else showing: ask
      // before quitting, so a stray back press doesn't close the game.
      setExitConfirmOpen(true);
      return true;
    });
    return () => subscription.remove();
  }, [backBlockedByOverlay, state.selectedTab, onSelectTab]);

  const renderContent = () => {
    switch (state.selectedTab) {
      case "stats":
        return <StatsScreen state={state} />;
      case "guide":
        return <GuideScreen />;
      case "credits":
        return <CreditsScreen />;
      case "business":
        return <BusinessInfoScreen />;
      case "backup":
        return <BackupScreen state={state} onRestore={onRestoreSave} />;
      case "companions":
        return (
          <CompanionsScreen
            equippedOutfit={state.equippedOutfit}
            highestStageNumber={state.highestStageNumber ?? state.stageNumber}
            outfitsSeen={state.outfitsSeen}
            onSeen={(outfitsSeen) => setState((previous) => ({ ...previous, outfitsSeen }))}
            onEquip={(equippedOutfit) =>
              setState((previous) =>
                isOutfitUnlocked(equippedOutfit, previous.highestStageNumber ?? previous.stageNumber, previous.purchasedOutfits) ? { ...previous, equippedOutfit } : previous,
              )
            }
            gems={state.gems}
            gold={state.gold}
            reachedStage={state.highestStageNumber ?? state.stageNumber}
            onGoStage={(stage) => {
              // The companions page is a nav tab: offer the way back after jumping to the boss stage.
              pushReturn({ tab: "companions", label: "동료", icon: navIcons.companions });
              game.selectStage(stage);
            }}
            purchasedOutfits={state.purchasedOutfits}
            onPurchase={game.purchaseOutfit}
            progress={state}
            onUpgrade={game.upgradeCompanion}
            onOpenShop={() => onSelectTab("shop")}
          />
        );
      case "inventory":
        return (
          <InventoryScreen
            inventory={state.inventory}
            discoveredItems={state.discoveredItems ?? []}
            droppedItems={state.droppedItems}
            priceStage={priceStage}
            gems={state.gems}
            expansions={state.bagExpansions ?? 0}
            stackSize={game.bagStackSize}
            onExpand={game.expandBag}
            bagSeen={state.bagSeen}
            codexSeen={state.codexSeen}
            onSeen={({ bag, codex }) => setState((previous) => ({ ...previous, bagSeen: bag, codexSeen: codex }))}
            onOpenShop={() => onSelectTab("shop")}
            canSell={Boolean(state.tutorialDone && state.recipeTutorialDone)}
            onSell={game.sellIngredient}
            focusItemName={ingredientFocus}
            onFocusHandled={() => setIngredientFocus(null)}
            openCodex={openView === "codex"}
            reachedStage={state.highestStageNumber ?? state.stageNumber}
            onGoStage={(stage) => {
              // The bag is reached from the battle row, not the nav: offer the way back.
              pushReturn({ tab: "inventory", label: "식재료 도감", icon: icons.codexIngredient, view: "codex", ingredient: codexQuery.current });
              game.selectStage(stage);
            }}
          />
        );
      case "skills":
        return (
          <SkillsScreen
            equippedSkill={state.equippedSkill ?? null}
            level={state.level}
            onEquip={game.equipSkill}
            swapReadyAt={game.skillSwapReadyAt}
            now={game.now}
            enemyKind={getEnemyKind(state.stageNumber)}
            outfit={state.equippedOutfit}
            playerName={t(getOutfitName(state.equippedOutfit, state))}
          />
        );
      case "shop":
        return <ShopScreen game={game} />;
      case "kitchen":
        return (
          <KitchenScreen
            inventory={state.inventory}
            knownRecipes={state.knownRecipes}
            cookSpeedPercent={game.foodBuffs.cookSpeed}
            gold={state.gold}
            gems={state.gems}
            groceryDiscount={game.foodBuffs.groceryDiscount}
            priceStage={priceStage}
            onCook={game.cook}
            onBuyAndCook={game.buyMissingAndCook}
            onCollect={onCollect}
            guideRecipeId={state.tutorialDone && !state.recipeTutorialDone ? "green-jelly" : undefined}
            onOpenGrocery={() => onSelectTab("grocery")}
            initialQuery={kitchenQuery ?? undefined}
            onOpenRecipes={() => onSelectTab("recipes")}
            recipesBadge={newRecipeOffer}
            potQueue={state.potQueue}
            now={game.now}
            onQueuePot={game.queuePot}
            onCollectPot={onCollectPot}
            onRushPot={onRushPot}
            onOpenIngredient={openIngredientCodex}
          />
        );
      case "daily":
        return (
          <DailyScreen
            state={state}
            priceStage={priceStage}
            onBack={() => onSelectTab("battle")}
            onDeliver={game.deliverDailyOrder}
            onFindDish={(recipeName) => openKitchenFor(recipeName, { tab: "daily", label: "일일 의뢰", icon: icons.dailyNew })}
            header={headerElement}
          />
        );
      case "recipes":
        return (
          <RecipeShopScreen
            knownRecipes={state.knownRecipes}
            clearedStages={game.clearedStages}
            gold={state.gold}
            onLearn={game.learnRecipe}
            onBack={() => onSelectTab("kitchen")}
            onOpenGrocery={() => onSelectTab("grocery")}
          />
        );
      case "grocery":
        return (
          <GroceryScreen
            inventory={state.inventory}
            gold={state.gold}
            onBuy={game.buyIngredient}
            discount={game.foodBuffs.groceryDiscount}
            stageNumber={state.highestStageNumber ?? state.stageNumber}
            priceStage={priceStage}
            onBack={() => onSelectTab("kitchen")}
            onOpenRecipes={() => onSelectTab("recipes")}
          />
        );
      case "milestone":
        return (
          <MilestoneScreen
            stageNumber={state.stageNumber}
            highestStageNumber={state.highestStageNumber ?? state.stageNumber}
            onSelectStage={game.selectStage}
            onGoStageFromCodex={(stage) => {
              // The codex sits behind the map's toggle, not the nav: offer the way back.
              pushReturn({ tab: "milestone", label: "몬스터 도감", icon: icons.codexMonster, view: "monsters" });
              game.selectStage(stage);
            }}
            initialView={openView === "monsters" ? "monsters" : undefined}
            seenStage={state.mapSeenStage}
            onSeen={(mapSeenStage) => setState((previous) => ({ ...previous, mapSeenStage }))}
            onOpenComics={() => onSelectTab("comics")}
            codexStageNumber={getPeakAreaStage(state)}
            stageStars={state.stageStars}
            stageStarsClaimed={state.stageStarsClaimed}
            onClaimStars={game.claimStars}
            loopsCompleted={state.loopsCompleted}
          />
        );
      case "comics":
        return (
          <ComicsScreen
            clearedStages={game.clearedStages}
            allUnlocked={state.allComicsUnlocked ?? false}
            seenComics={state.seenComics}
            onPlay={setPlayingComic}
            onBack={() => onSelectTab("milestone")}
          />
        );
      default:
        return <BattleScreen game={game} />;
    }
  };

  const headerElement = (
    <GameHeader
        state={state}
        onReset={game.resetSave}
        onSkipToBoss={game.skipToBoss}
        onSpawnGoldenMini={() => {
          game.spawnGoldenMiniBoss();
          onSelectTab("battle");
        }}
        onKillEnemy={game.battle.killEnemy}
        onAddLevels={() => game.cheatAddLevels(50)}
        onUnlockAllStages={game.cheatUnlockAllStages}
        onAddGems={() => game.cheatAddGems(10000)}
        onUnlockAllOutfits={game.cheatUnlockAllOutfits}
        onOpenLoopBox={game.forceOpenLoopBox}
        onOpenShop={() => onSelectTab("shop")}
        onReplayTutorial={() => setState((previous) => ({ ...previous, selectedTab: "battle", tutorialDone: false }))}
        onOpenComics={() => onSelectTab("comics")}
        onUnlockAllComics={() => setState((previous) => ({ ...previous, allComicsUnlocked: true, selectedTab: "comics" }))}
        onOpenPage={onSelectTab}
        onOpenWhatsNew={() => setWhatsNewOpen(true)}
      />
  );

  return (
    <View style={styles.shell}>
      {/* Dark clock/battery over the battle page's cream band, light everywhere else. */}
      <StatusBar barStyle={state.selectedTab === "battle" ? "dark-content" : "light-content"} />
      {/* Only the top inset is padded here: the bottom nav runs down into the home-indicator
          area itself (see BottomNavigation), so no strip of bare background shows under it. */}
      {/* The shop draws its own backdrop up under the status bar, so it takes the top inset itself. */}
      <SafeAreaView style={styles.frame} edges={state.selectedTab === "shop" || state.selectedTab === "companions" ? [] : ["top"]}>

        {/* 일일 의뢰 draws the header inside its own page, over the restaurant (see below); the shop shows only gold and gems beside its title. */}
        {state.selectedTab !== "daily" && state.selectedTab !== "shop" && state.selectedTab !== "companions" && (
          <View style={state.selectedTab === "battle" && [styles.battleHeader, styles.battleHeaderWrap]}>
            {headerElement}
          </View>
        )}
        {/* The map scrolls itself, to keep its heading pinned on top (MilestoneScreen). */}
        {state.selectedTab === "milestone" ? (
          <View key={state.selectedTab} style={styles.content}>
            {renderContent()}
          </View>
        ) : (
          <ScrollView
            key={state.selectedTab}
            showsVerticalScrollIndicator={false}
            // A tap on a button while a search box's keyboard is up presses the button (and the
            // keyboard closes) — instead of the first tap only dismissing the keyboard.
            keyboardShouldPersistTaps="handled"
            style={[styles.content, state.selectedTab === "daily" && { backgroundColor: DAILY_LOWER_COLOR }, (state.selectedTab === "companions" || state.selectedTab === "shop") && { backgroundColor: COMPANION_WALLPAPER_COLOR }]}
            contentContainerStyle={styles.contentContainer}
          >
            {renderContent()}
          </ScrollView>
        )}
        {/* The way back after a tag jump, until used, dismissed, or the page is reached anyway. */}
        {returnTo && !(state.selectedTab === returnTo.tab && (!returnTo.lab || labOpen)) && (
          <View style={styles.returnSlot} pointerEvents="box-none">
            <ReturnPill
              icon={returnTo.icon}
              label={returnTo.label}
              onReturn={() => {
                const target = returnTo;
                setReturnStack((stack) => stack.slice(0, -1));
                onSelectTab(target.tab);
                setOpenView(target.view ?? null);
                if (target.kitchenQuery) setKitchenQuery(target.kitchenQuery);
                if (target.ingredient) {
                  setIngredientFocus(target.ingredient);
                  codexQuery.current = target.ingredient;
                }
                if (target.lab) setLabOpen(true);
              }}
              onDismiss={() => setReturnStack([])}
            />
          </View>
        )}
        {companionTipShowing && <CompanionGuide onFinish={() => setState((previous) => ({ ...previous, companionTipSeen: true }))} />}
        <BottomNavigation selected={state.selectedTab} onSelect={onSelectTab} badges={{ kitchen: newRecipeOffer }} />
        {exitConfirmOpen && (
          <ConfirmModal
            title={t("게임을 나가시겠어요?", "Leave the game?")}
            message={t("기니는 자는 동안에도 조금씩 모험을 계속해요.", "Gini keeps adventuring a little, even while asleep.")}
            confirmLabel={t("예", "Yes")}
            cancelLabel={t("아니요", "No")}
            onConfirm={() => {
              setExitConfirmOpen(false);
              BackHandler.exitApp();
            }}
            onCancel={() => setExitConfirmOpen(false)}
          >
            <ExitBannerAd />
          </ConfirmModal>
        )}
        {questOpen && (
          <QuestModal state={state} gems={state.gems} onClose={() => setQuestOpen(false)} onClaim={claimQuest} />
        )}
        {levelRewardOpen && (
          <LevelRewardModal state={state} onClose={() => setLevelRewardOpen(false)} onClaim={claimLevelReward} />
        )}
        {labOpen && (
          <LabModal
            state={state}
            now={game.now}
            onClose={() => setLabOpen(false)}
            onStartResearch={startResearch}
            onFindDish={(recipeName) => {
              setLabOpen(false);
              openKitchenFor(recipeName, { tab: "battle", label: "연구소", icon: icons.lab, lab: true });
            }}
          />
        )}
        {game.offlineSummary && (
          <OfflineRewardModal
            summary={game.offlineSummary}
            onClaim={game.dismissOfflineSummary}
            onClaimDouble={game.claimOfflineDouble}
          />
        )}
        {(updateDue || whatsNewOpen) && (
          <WhatsNewModal
            gift={updateDue}
            onClose={() => {
              if (updateDue) game.claimUpdateGift();
              setWhatsNewOpen(false);
            }}
          />
        )}
        {companionIntroDue && companionIntroKind && (
          <CompanionIntroModal
            kind={companionIntroKind}
            tag={companionTag(state.equippedOutfit, state)}
            outfit={state.equippedOutfit}
            onSwitchTab={() => onSelectTab("companions")}
            onDone={() => {
              setState((previous) => ({ ...previous, companionIntroSeen: true }));
            }}
          />
        )}
        {updateNotice && !updateDue && !whatsNewOpen && !companionIntroDue && state.tutorialDone && Boolean(state.recipeTutorialDone) && !game.offlineSummary && !game.firstClear && (
          <UpdateAvailableModal notice={updateNotice} onClose={dismissUpdateNotice} />
        )}
        {game.loaded && (game.attendanceReady || attendanceClaimed) && !attendanceClosed && !updateDue && !whatsNewOpen && !companionIntroDue && !updateNotice && state.tutorialDone && state.recipeTutorialDone && !game.offlineSummary && !game.firstClear && (
          <AttendanceModal
            dayIndex={game.attendanceDay}
            goldFor={game.attendanceGold}
            onClaim={() => {
              setAttendanceClaimed(true);
              return game.claimAttendance();
            }}
            onBonus={game.claimAttendanceBonus}
            onClose={() => setAttendanceClosed(true)}
          />
        )}
        {game.firstClear && (
          <FirstClearCelebration
            key={game.firstClear.key}
            bossName={game.firstClear.bossName}
            gems={game.firstClear.gems}
            adGems={FIRST_CLEAR_AD_GEMS}
            companions={game.firstClear.companions}
            onClaimAd={game.claimFirstClearGems}
            onDone={() => {
              // A story comic waiting on this boss plays once the celebration closes.
              const comic = COMIC_ON_FIRST_CLEAR[game.firstClear!.stageNumber];
              game.dismissFirstClear();
              if (comic && !(state.seenComics ?? []).includes(comic)) setPlayingComic(comic);
            }}
          />
        )}
        {/* Waits for the first-clear celebration to close first — they can land on the same
            kill (looping past the very first time clearing this boss), and FirstClearCelebration
            isn't an RN Modal (unlike this), so stacking them bare would show this on top of it
            mid-animation. */}
        {!game.firstClear && game.loopPrompt && (
          <ConfirmModal
            title={t("다음 회차로 넘어갈까요?", "Move on to the next loop?")}
            message={t(
              "공격력·치명타 피해·치명타 확률·골드 획득이 처음 값으로 돌아가고, 몬스터도 1스테이지만큼 약해져요. 대신 몇몇 동료·이야기는 회차를 넘어야 열려요.",
              "Attack, crit damage, crit chance and gold gain all reset to their starting values, and the monsters go back to stage-1 strength too. Some companions and story beats only open once you move on, though.",
            )}
            confirmLabel={t("예", "Yes")}
            cancelLabel={t("아니요", "No")}
            onConfirm={() => game.confirmLoopAdvance(true)}
            onCancel={() => game.confirmLoopAdvance(false)}
          />
        )}
        {game.loopBox && (
          <LoopBoxModal
            opened={game.loopBox.opened}
            companionName={game.loopBox.outfit ? t(getOutfitName(game.loopBox.outfit, state)) : null}
            companionOutfit={game.loopBox.outfit}
            onOpen={game.openLoopBox}
            onDismiss={game.dismissLoopBox}
          />
        )}
        {game.bagFullAt !== null && (
          <BagFullModal onOpenBag={() => onSelectTab("inventory")} onClose={game.dismissBagFull} />
        )}
        {/* Waits for the save to load (so returning players never see it flash) and for the offline popup. */}
        {/* A brand-new game opens on the story comic, then the tutorial picks up after it. */}
        {openingComicShowing && (
          <ComicViewer id="opening" onClose={() => markComicSeen("opening")} />
        )}
        {playingComic && (
          <ComicViewer
            key={playingComic}
            id={playingComic}
            onClose={() => {
              markComicSeen(playingComic);
              // "ending" and "apprenticeGini" both fire off the same last-boss kill (the
              // loop back to stage 1) — chain straight into the second one rather than
              // relying on a second independent trigger landing in the same tick. "ending"
              // itself is keyed dynamically to LAST_STAGE_NUMBER (comics.ts), so this needs
              // no edits when a new stage takes over the frontier — only comics.ts's mapping
              // (and that new stage's own bridge comic, the next bazaarBound) does.
              const next = playingComic === "ending" && !(state.seenComics ?? []).includes("apprenticeGini") ? "apprenticeGini" : null;
              setPlayingComic(next);
            }}
          />
        )}
        {introTutorialShowing && (
          <TutorialOverlay onFinish={() => setState((previous) => ({ ...previous, tutorialDone: true, giftKills: GIFT_KILLS, giftStartsAt: Date.now() + GIFT_PAUSE_MS }))} />
        )}
        {/* First gift kill (after the intro): the loot sits frozen on the stage while 모험기니
            explains it — gold first, then ingredients — and each tap sends that part flying
            where it belongs. The gold pile gets a bouncing arrow over it; the flight shows where it goes. */}
        {game.heldLoot && (game.heldLoot.stage === "gold" || game.heldLoot.stage === "items") && state.selectedTab === "battle" && (
          <MiniGuide
            key={game.heldLoot.stage}
            // The loot itself sits on the stage under this guide — tapping it (or anywhere)
            // picks it up, not just the speech bubble.
            tapAnywhere
            topic={
              game.heldLoot.stage === "gold"
                ? { feature: t("전리품", "Loot"), detail: t("골드 줍기", "Picking Up Gold") }
                : { feature: t("전리품", "Loot"), detail: t("재료 모으기", "Collecting Ingredients") }
            }
            line={
              game.heldLoot.stage === "gold"
                ? t(
                    "쓰러뜨렸다! 몬스터가 **골드**를 떨어뜨렸어.\n눌러서 **골드 칸**에 담아 보자!",
                    "Defeated! The monster dropped **gold**.\nTap it to put it in your **gold counter**!",
                  )
                : t(
                    "**초록 젤리**도 떨어졌어! 이런 **재료**는\n**가방**에 모아 뒀다가 요리에 써.",
                    "**Green Jelly** dropped too! Keep **ingredients**\nlike this in your **bag** for cooking later.",
                  )
            }
            onTap={() => {
              const loot = game.heldLoot;
              if (!loot) return;
              const gold = loot.stage === "gold";
              // Slow, deliberate flights so the player can follow where it goes.
              Promise.all([measureTarget(gold ? "loot-gold" : "loot-items"), measureTarget(gold ? "header-gold" : "bag")]).then(([from, to]) => {
                if (from && to) {
                  // Coins go up one at a time (each credited as it lands); ingredients follow suit.
                  const images = gold ? Array.from({ length: LOOT_COINS }, () => uiImages.coin) : loot.items.map((item) => ITEM_IMAGES[item.name]);
                  images.forEach((image, index) => launchFlight({ image, from, to, delay: index * LOOT_COIN_GAP_MS, size: gold ? 26 : 34, duration: LOOT_FLIGHT_MS, arc: 70 }));
                }
              });
              if (gold) game.collectHeldGold();
              else game.collectHeldItems();
            }}
          />
        )}
        {upgradeTutorialShowing && (
          <UpgradeTutorial
            attackUpgrades={state.attackUpgrades}
            canAfford={state.gold >= getUpgradeCost("attack", getStatLevel(state, "attack"))}
            onFinish={() => setState((previous) => ({ ...previous, upgradeTutorialDone: true }))}
          />
        )}
        {recipeTutorialShowing && (
          <RecipeTutorial
            tab={state.selectedTab}
            knowsFirstRecipe={getKnownRecipes(state.knownRecipes).includes("green-jelly")}
            canCookFirst={canCook(state.inventory, RECIPES.find((recipe) => recipe.id === "green-jelly")!)}
            dishesCooked={state.dishesCooked ?? 0}
            dishesEaten={state.dishesEaten ?? 0}
            freeSlotIndex={Math.max(0, game.buffSlots.findIndex((slot, index) => index < (state.buffSlotsUnlocked ?? 1) && (!slot || slot.expiresAt <= game.now)))}
            onGoTo={onSelectTab}
            onFinish={() => setState((previous) => ({ ...previous, recipeTutorialDone: true }))}
          />
        )}
        {skillTutorialShowing && (
          <SkillTutorial
            tab={state.selectedTab}
            equippedSkill={state.equippedSkill ?? null}
            skillTimers={game.battle.skillTimers}
            onGoTo={onSelectTab}
            onFinish={(cast) => {
              setState((previous) => ({ ...previous, skillTutorialDone: true }));
              if (cast) setStealHint(true);
            }}
          />
        )}
        {/* After the skill tutorial's cast: a light hint (no dim — taps still reach the fight)
            for as long as 훔치기's tap window runs. */}
        {stealHintShowing && (
          <MiniGuide
            topic={{ feature: t("스킬", "Skill"), detail: t("훔치기 쓰는 중", "Using Steal") }}
            line={t(
              "지금 **화면을 연타**해서 공격해 봐!\n때릴 때마다 **골드**가 튀어나와. 다 쓰면\n3분 뒤에 다시 쓸 수 있어.",
              "**Tap the screen rapidly** to attack right now!\nEach hit drops **gold**. Once it's used up,\nit'll be ready again in 3 minutes.",
            )}
            onTap={() => setStealHint(false)}
          />
        )}
        {collected && collectedRecipe && (
          <CookCompleteBurst
            key={collected.key}
            dishName={t(collectedRecipe.name)}
            dishImage={collectedRecipe.image}
            great={collected.great}
            grade={collected.grade}
            isNew={collected.isNew}
            onDone={finishCollect}
          />
        )}
        <FlightLayer />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.appBackground },
  // Matches every screen's own page background (colors.page) so the header strip behind it
  // doesn't show as a lighter seam above the content.
  // Zero-height row right above the bottom nav that the return pill hangs up from.
  returnSlot: { height: 0, zIndex: 40 },
  // Match the page exactly, while the framed stage remains visually distinct below.
  battleHeader: { backgroundColor: colors.page },
  battleHeaderWrap: { zIndex: 5 },
  frame: { flex: 1, maxWidth: APP_MAX_WIDTH, width: "100%", alignSelf: "center", backgroundColor: colors.page },
  content: { flex: 1 },
  contentContainer: { flexGrow: 1, paddingBottom: 12 },
});
