import { useEffect, useRef, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, View, ScrollView } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { Text } from "../components/GameText";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { colors, fonts } from "../theme";
import { frameImages, icons, kit, kitImages, shopImages, uiImages } from "../assets";
import { PageHeading } from "../components/PageHeading";
import { GameButton } from "../components/GameButton";
import { Panel } from "../components/NineSlice";
import { ModalFrame } from "../components/ModalFrame";
import { MonsterCodex } from "../components/MonsterCodex";
import { EnemySprite } from "../components/EnemySprite";
import { IconCaption } from "../components/IconCaption";
import { BOSS_NAME, ENEMY_NAME, getStageCode, getStageRegionIndex, STAGE_REGIONS, STAGES } from "../state/stages";
import { countStars, getUnclaimedStars, STAR_CLEAR, STAR_FAST, STAR_GEMS, STAR_NO_FOOD } from "../state/progression";
import { t } from "../i18n";

type Page = "map" | "monsters";

// A function (not a module-level constant) so every field re-translates on each render —
// t() needs to run at render/call time to react to a language switch.
function getHeadings(loopNumber: number): Record<Page, { title: string; badge?: string; description: string; icon: number; open: string; caption: string }> {
  return {
    map: {
      title: t("모험 지도", "Adventure Map"),
      badge: t(`${loopNumber}회차`, `Loop ${loopNumber}`),
      description: t("보스를 쓰러뜨리면 다음 스테이지가 열려요.", "Defeat the boss to open the next stage."),
      icon: icons.map,
      open: t("모험 지도로 돌아가기", "Back to Adventure Map"),
      caption: t("지도", "Map"),
    },
    monsters: {
      title: t("몬스터 도감", "Monster Codex"),
      description: t("만난 몬스터와 떨어뜨리는 재료를 모아봐요.", "Collect the monsters you've met and what they drop."),
      icon: icons.codexMonster,
      open: t("몬스터 도감 열기", "Open Monster Codex"),
      caption: t("몬스터 도감", "Monster Codex"),
    },
  };
}

export function MilestoneScreen({
  stageNumber,
  highestStageNumber,
  onSelectStage,
  onGoStageFromCodex,
  initialView,
  seenStage,
  onSeen,
  onOpenComics,
  codexStageNumber,
  stageStars,
  stageStarsClaimed,
  onClaimStars,
  loopsCompleted,
}: {
  // Each stage's stars (STAR_* bits in state/progression.ts).
  stageStars: Record<string, number> | undefined;
  stageNumber: number;
  highestStageNumber: number;
  // Furthest stage shown last visit (undefined = never tracked), and the report on leaving.
  seenStage: number | undefined;
  onSeen: (stage: number) => void;
  // Opens the comic album (추억 앨범).
  onOpenComics: () => void;
  // Furthest stage ever reached: monsters already met stay in the codex.
  codexStageNumber: number;
  onSelectStage: (stageNumber: number) => void;
  // A monster story's stage tag (so the back pill can return to the codex), and which view
  // to open on.
  onGoStageFromCodex: (stageNumber: number) => void;
  initialView?: Page;
  // Which stars' gems were already collected, and collecting a stage's waiting ones.
  stageStarsClaimed: Record<string, number> | undefined;
  onClaimStars: (stage: number) => void;
  // loopsCompleted starts at 0 (the first time through) — the map's title counts from 1.
  loopsCompleted: number | undefined;
}) {
  const [view, setView] = useState<Page>(initialView ?? "map");
  // The map's own sub-screen: a region's own card list (lands directly on the one holding
  // the current stage, same as the old single long list always opened on it), or "list" —
  // the region picker, reached via the "‹ 지역 목록" link below.
  const [regionScreen, setRegionScreen] = useState<"list" | number>(() => getStageRegionIndex(stageNumber));
  // The stage whose three challenges are open in the "i" popup.
  const [starInfo, setStarInfo] = useState<number | null>(null);
  const headings = getHeadings((loopsCompleted ?? 0) + 1);
  const heading = headings[view];
  // A stage opened since the last visit: its path draws in and its badge drops onto the map.
  const [newStage] = useState(() => (seenStage !== undefined && highestStageNumber > seenStage ? highestStageNumber : null));
  const latest = useRef({ highestStageNumber, onSeen });
  useEffect(() => {
    latest.current = { highestStageNumber, onSeen };
  });
  useEffect(() => () => latest.current.onSeen(latest.current.highestStageNumber), []);
  // The current stage's card, nested page → list → card: each offset is reported by its own
  // layout; once all three are in, the page is scrolled to it (just the first time).
  // This page scrolls itself (so its heading can stay pinned on top): its own scroller, the
  // window's height, and the pinned heading's height feed the "open on the current stage" jump.
  const scroll = useRef<ScrollView>(null);
  // The pinned header's own measured height — used both to keep the scroller's content clear
  // of it (paddingTop below) and in tryFocus's offset math.
  const [headerHeight, setHeaderHeight] = useState(0);
  const focus = useRef<{ view?: number; header?: number; list?: number; card?: { y: number; height: number }; done?: boolean }>({});
  const tryFocus = () => {
    const { view: viewHeight, header, list, card, done } = focus.current;
    if (done || viewHeight === undefined || header === undefined || list === undefined || !card) return;
    focus.current.done = true;
    // The card sits below the pinned heading, so it's centred in the space left under it.
    const y = header + list + card.y;
    const target = Math.max(0, y + card.height / 2 - header - (viewHeight - header) / 2);
    // Deferred a couple of frames: jumping in the same frame the page mounts scrolled before
    // the pinned heading had measured itself, and on iOS it then rode up with the stages
    // until the first manual scroll (arriving from the battle screen hit this every time).
    requestAnimationFrame(() => requestAnimationFrame(() => scroll.current?.scrollTo({ y: target, animated: false })));
  };

  return (
    <View style={styles.pageWrap}>
    <ScrollView
      ref={scroll}
      style={styles.scroller}
      contentContainerStyle={[styles.page, { paddingTop: headerHeight }]}
      showsVerticalScrollIndicator={false}
      onLayout={(event) => {
        focus.current.view = event.nativeEvent.layout.height;
        tryFocus();
      }}
    >
      <View style={styles.body}>
      {view === "monsters" ? (
        <MonsterCodex highestStageNumber={codexStageNumber} reachedStage={highestStageNumber} onGoStage={onGoStageFromCodex} />
      ) : regionScreen === "list" ? (
        <RegionList stageNumber={stageNumber} highestStageNumber={highestStageNumber} onOpen={setRegionScreen} />
      ) : (
      <View
        style={styles.list}
        onLayout={(event) => {
          focus.current.list = event.nativeEvent.layout.y;
          tryFocus();
        }}
      >
        {STAGES.slice(STAGE_REGIONS[regionScreen].start, STAGE_REGIONS[regionScreen].end + 1).map((stage, offset) => {
          const index = STAGE_REGIONS[regionScreen].start + offset;
          const current = index === stageNumber;
          const unlocked = index <= highestStageNumber;
          // The region's own last card, not the whole game's — no trail to a next stage
          // that this screen doesn't render.
          const isLast = index === STAGE_REGIONS[regionScreen].end;
          return (
            <View
              key={stage.area}
              onLayout={
                current
                  ? (event) => {
                      focus.current.card = { y: event.nativeEvent.layout.y, height: event.nativeEvent.layout.height };
                      tryFocus();
                    }
                  : undefined
              }
            >
              {/* The whole card is the "go there" button for a reached stage (the "i" inside
                  keeps its own tap); the stage being fought and locked ones don't move. */}
              <Pressable
                disabled={!unlocked || current}
                onPress={() => onSelectStage(index)}
                accessibilityRole="button"
                accessibilityLabel={unlocked && !current ? t(`${stage.area}(으)로 이동`, `Go to ${t(stage.area)}`) : undefined}
                style={({ pressed }) => [pressed && styles.cardPressed]}
              >
              <Panel slice={unlocked ? kit.panel : kit.inset} style={styles.card}>
                <StageBadge current={current} drop={index === newStage}>
                  <View style={[styles.badge, !unlocked && styles.badgeLocked]}>
                    <Image source={current ? frameImages.ringGold : frameImages.ringWood} style={styles.badgeRing} />
                    <Text style={[styles.badgeText, current && styles.badgeTextCurrent]}>{getStageCode(index)}</Text>
                  </View>
                </StageBadge>
                <View style={styles.cardCopy}>
                  <View style={styles.titleRow}>
                    {/* Not reached yet: a mystery — no name, no stars. */}
                    <Text style={[styles.cardStrong, !unlocked && styles.cardStrongLocked]}>{unlocked ? t(stage.area) : "???"}</Text>
                  </View>
                  {unlocked && (
                    <View style={styles.starRow}>
                      <ChallengeStars mask={stageStars?.[String(index)] ?? 0} wave={current} />
                    </View>
                  )}
                  {/* Only the stage being fought tells its story; the rest stay folded to keep the map short. */}
                  {current && <Text style={styles.cardSpan}>{t(stage.story)}</Text>}
                </View>
                {/* The stage being fought needs no button (its gold ring says so); the others
                    reached take a plain "이동 ›" in the bottom-right corner. */}
                {!unlocked && <Image source={icons.key} style={styles.lockIcon} accessibilityLabel={t("잠김", "Locked")} />}
                {unlocked && !current && (
                  <View style={styles.moveLink} pointerEvents="none">
                    <Text style={styles.moveLinkText}>{t("이동", "Go")}</Text>
                    <Svg width={10} height={14} viewBox="0 0 10 14">
                      <Polyline points="2.5,2 7.5,7 2.5,12" fill="none" stroke={colors.green} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  </View>
                )}
                {/* Its challenges and monsters, in the card's top-right corner like the kitchen's. */}
                {unlocked && (
                  <Pressable
                    onPress={() => setStarInfo(index)}
                    accessibilityRole="button"
                    accessibilityLabel={t(`${stage.area} 정보`, `${t(stage.area)} info`)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.infoButton, pressed && styles.togglePressed]}
                  >
                    {/* With star gems waiting it turns bold and bright, so it reads as "tap me"
                        rather than a faint, disabled-looking ring. */}
                    <View style={[styles.infoRing, getUnclaimedStars({ stageStars, stageStarsClaimed }, index) !== 0 && styles.infoRingReady]}>
                      <Text style={[styles.infoText, getUnclaimedStars({ stageStars, stageStarsClaimed }, index) !== 0 && styles.infoTextReady]}>i</Text>
                    </View>
                  </Pressable>
                )}
                {/* Star gems waiting to be collected (from the "i"): the red notice dot on the
                    card's top-right corner. */}
                {unlocked && getUnclaimedStars({ stageStars, stageStarsClaimed }, index) !== 0 && (
                  <Image source={kitImages.dotRed} style={styles.cardDot} accessibilityLabel={t("받을 별 보상 있음", "Star reward waiting")} />
                )}
              </Panel>
              </Pressable>
              {!isLast && <TrailPath locked={index >= highestStageNumber} draw={index + 1 === newStage} />}
            </View>
          );
        })}
      </View>
      )}
      </View>
    </ScrollView>
    {/* Rendered as the ScrollView's sibling, not its (stickyHeaderIndices-pinned) child — a
        sticky header is just a repositioned child on native, and on Android specifically the
        later-scrolled card list could still end up catching taps meant for the 만화보기/몬스터
        도감 buttons underneath it. A real sibling painted after the ScrollView is unambiguously
        on top for both drawing and touch dispatch on every platform, no zIndex guesswork
        needed. headerHeight (measured below) pads the ScrollView's own content so nothing
        starts out hidden under it. */}
    <View
      style={styles.stickyArea}
      onLayout={(event) => {
        const height = event.nativeEvent.layout.height;
        setHeaderHeight(height);
        focus.current.header = height;
        tryFocus();
      }}
    >
      <View style={styles.headingRow}>
        <View style={styles.heading}>
          <PageHeading title={heading.title} badge={heading.badge} description={heading.description} />
        </View>
        {/* Bare icon: the purple book opens the monster codex, the map brings you back. */}
        <View style={styles.toggles}>
          {(["map", "monsters"] as Page[])
            .filter((item) => item !== view)
            .map((item) => (
              <Pressable
                key={item}
                onPress={() => setView(item)}
                accessibilityRole="button"
                accessibilityLabel={headings[item].open}
                hitSlop={6}
                style={({ pressed }) => [styles.toggle, pressed && styles.togglePressed]}
              >
                <Image source={headings[item].icon} style={styles.toggleIcon} />
                <IconCaption shift={item === "map" ? 4 : 0}>{headings[item].caption}</IconCaption>
              </Pressable>
            ))}
          <Pressable
            onPress={onOpenComics}
            accessibilityRole="button"
            accessibilityLabel={t("추억 앨범 열기", "Open Memory Album")}
            hitSlop={6}
            style={({ pressed }) => [styles.toggle, pressed && styles.togglePressed]}
          >
            <Image source={icons.scroll} style={styles.toggleIcon} />
            <IconCaption>{t("만화보기", "View Comics")}</IconCaption>
          </Pressable>
        </View>
      </View>
      {/* Pinned together with the title above, not left inside the scrolling body — the
          map opens centred on the current stage's card (tryFocus below), which would
          otherwise scroll this right off the top before a player ever saw it. */}
      {view === "map" && regionScreen !== "list" && (
        <RegionNav
          region={regionScreen}
          highestStageNumber={highestStageNumber}
          onBack={() => setRegionScreen("list")}
          onPrev={regionScreen > 0 ? () => setRegionScreen(regionScreen - 1) : undefined}
          onNext={regionScreen < STAGE_REGIONS.length - 1 ? () => setRegionScreen(regionScreen + 1) : undefined}
        />
      )}
    </View>
    {starInfo !== null && (
      <ChallengeInfoModal
        stage={starInfo}
        mask={stageStars?.[String(starInfo)] ?? 0}
        unclaimed={getUnclaimedStars({ stageStars, stageStarsClaimed }, starInfo)}
        onClaim={() => onClaimStars(starInfo)}
        onClose={() => setStarInfo(null)}
      />
    )}
    </View>
  );
}

// A region's display name: its first and last stage's area, each already translated via
// the stages dict — not re-wrapped in t() itself, since that would look up the (already
// localized) combined string as if it were a fresh Korean key.
function regionLabel(region: number) {
  const { start, end } = STAGE_REGIONS[region];
  return `${t(STAGES[start].area)} ~ ${t(STAGES[end].area)}`;
}

function regionReached(region: number, highestStageNumber: number) {
  const { start, end } = STAGE_REGIONS[region];
  return { reached: Math.max(0, Math.min(highestStageNumber, end) - start + 1), total: end - start + 1 };
}

// The map's region picker — one row per region, opened on first visiting "지역 목록" from
// the region screen's back link. Every region is always tappable (same as a locked stage
// card further down shows "???" instead of being unreachable): there's nothing chapter-like
// to unlock here, this list only exists to avoid rendering all 50 stage cards at once.
function RegionList({ stageNumber, highestStageNumber, onOpen }: { stageNumber: number; highestStageNumber: number; onOpen: (region: number) => void }) {
  const currentRegion = getStageRegionIndex(stageNumber);
  return (
    <View style={styles.regionList}>
      {STAGE_REGIONS.map((_, region) => {
        const { reached, total } = regionReached(region, highestStageNumber);
        const label = regionLabel(region);
        return (
          <Pressable
            key={region}
            onPress={() => onOpen(region)}
            accessibilityRole="button"
            accessibilityLabel={`${label} ${t("지역 열기", "Open region")}`}
            style={({ pressed }) => [pressed && styles.cardPressed]}
          >
            <Panel slice={kit.panel} style={styles.regionRow}>
              <View style={styles.regionBadge}>
                <Text style={styles.regionBadgeText}>{region + 1}</Text>
              </View>
              <View style={styles.regionCopy}>
                <Text style={styles.cardStrong}>{label}</Text>
                <Text style={styles.cardSpan}>{t(`도달 ${reached} / ${total}`, `Reached ${reached} / ${total}`, `到達 ${reached} / ${total}`, `到达 ${reached} / ${total}`)}</Text>
              </View>
              {region === currentRegion && <Text style={styles.regionHereTag}>{t("지금 여기", "Here")}</Text>}
              <Svg width={10} height={14} viewBox="0 0 10 14">
                <Polyline points="2.5,2 7.5,7 2.5,12" fill="none" stroke={colors.green} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </Panel>
          </Pressable>
        );
      })}
    </View>
  );
}

// Sits above a region's own card list: the way back to the region picker, plus arrows to
// step to the region before/after (always enabled — previewing an unreached region is fine,
// same as the quest ladder's chapter arrows letting you peek at a locked chapter).
function RegionNav({ region, highestStageNumber, onBack, onPrev, onNext }: { region: number; highestStageNumber: number; onBack: () => void; onPrev?: () => void; onNext?: () => void }) {
  const { reached, total } = regionReached(region, highestStageNumber);
  return (
    <View style={styles.regionNav}>
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("지역 목록으로", "To Region List")} hitSlop={6} style={({ pressed }) => [styles.regionBackRow, pressed && styles.togglePressed]}>
        <Text style={styles.regionBackText}>{t("‹ 지역 목록", "‹ Regions")}</Text>
      </Pressable>
      <View style={styles.regionNavRow}>
        <Pressable onPress={onPrev} disabled={!onPrev} accessibilityRole="button" accessibilityLabel={t("이전 지역", "Previous region")} hitSlop={6} style={({ pressed }) => [pressed && styles.arrowPressed]}>
          <Image source={onPrev ? shopImages.arrowBack : shopImages.arrowBackGray} style={styles.regionArrow} />
        </Pressable>
        <View style={styles.regionNavCopy}>
          <Text style={styles.cardStrong}>{regionLabel(region)}</Text>
          <Text style={styles.cardSpan}>{t(`도달 ${reached} / ${total}`, `Reached ${reached} / ${total}`, `到達 ${reached} / ${total}`, `到达 ${reached} / ${total}`)}</Text>
        </View>
        <Pressable onPress={onNext} disabled={!onNext} accessibilityRole="button" accessibilityLabel={t("다음 지역", "Next region")} hitSlop={6} style={({ pressed }) => [pressed && styles.arrowPressed]}>
          <Image source={onNext ? shopImages.arrowBack : shopImages.arrowBackGray} style={[styles.regionArrow, styles.regionArrowFlip]} />
        </Pressable>
      </View>
    </View>
  );
}

// The current stage's badge bobs; a newly opened one drops in from above (after its path).
function StageBadge({ current, drop, children }: { current: boolean; drop: boolean; children: React.ReactNode }) {
  const bob = useSharedValue(0);
  const fall = useSharedValue(drop ? 0 : 1);
  useEffect(() => {
    bob.value = current ? withRepeat(withTiming(1, { duration: 650, easing: Easing.inOut(Easing.sin) }), -1, true) : withTiming(0, { duration: 150 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);
  useEffect(() => {
    if (drop) fall.value = withDelay(650, withTiming(1, { duration: 500, easing: Easing.out(Easing.bounce) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, fall.value * 3),
    transform: [{ translateY: -bob.value * 5 - (1 - fall.value) * 60 }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// The dashed trail to the next stage — drawn in top to bottom when that stage just opened.
// The trail between two stage cards runs on under both of them (tucked PATH_TUCK
// in at each end, the cards drawn over it), so it never shows a gap at a card's edge.
const PATH_GAP = 22;
const PATH_TUCK = 24;
const PATH_LENGTH = PATH_GAP + PATH_TUCK * 2;

function TrailPath({ locked, draw }: { locked: boolean; draw: boolean }) {
  const grow = useSharedValue(draw ? 0 : 1);
  useEffect(() => {
    if (draw) grow.value = withDelay(200, withTiming(1, { duration: 450, easing: Easing.inOut(Easing.quad) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ height: PATH_LENGTH * grow.value }));
  return (
    <View style={styles.pathSlot}>
      <Animated.View style={[styles.path, locked && styles.pathLocked, style]} />
    </View>
  );
}

// The stage's three challenges, as stars filled from the left by how many are done (in
// colour; the rest black and white) — which ones is behind the "i". On the stage being
// fought they ripple in turn, each swelling a little and settling back, like a wave.
function ChallengeStars({ mask, wave }: { mask: number; wave: boolean }) {
  const earned = [0, 1, 2].map((index) => index < countStars(mask));
  return (
    <View style={styles.stars} accessible accessibilityLabel={t(`별 ${countStars(mask)}개`, `${countStars(mask)} stars`)}>
      {earned.map((on, index) => (
        <WaveStar key={index} on={on} order={index} wave={wave} />
      ))}
    </View>
  );
}

const WAVE_STEP_MS = 140;
const WAVE_SWELL_MS = 220;
const WAVE_REST_MS = 1400;

function WaveStar({ on, order, wave }: { on: boolean; order: number; wave: boolean }) {
  const swell = useSharedValue(0);
  useEffect(() => {
    if (!wave) {
      swell.value = 0;
      return;
    }
    // Each star waits its turn, swells and settles, then rests until the next round —
    // every round the same length, so the three stay in step.
    const before = order * WAVE_STEP_MS;
    const after = WAVE_REST_MS + (2 - order) * WAVE_STEP_MS;
    swell.value = withRepeat(
      withSequence(
        withDelay(before, withTiming(1, { duration: WAVE_SWELL_MS, easing: Easing.out(Easing.quad) })),
        withTiming(0, { duration: WAVE_SWELL_MS, easing: Easing.in(Easing.quad) }),
        withDelay(after, withTiming(0, { duration: 0 })),
      ),
      -1,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wave]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + swell.value * 0.15 }] }));
  return <Animated.Image source={on ? icons.star : icons.starGray} style={[styles.starIcon, style]} />;
}

const CHALLENGES: { bit: number; label: string; labelEn: string }[] = [
  { bit: STAR_CLEAR, label: "보스 처치", labelEn: "Defeat the boss" },
  { bit: STAR_FAST, label: "분노한 보스를 40초 안에 처치", labelEn: "Defeat the enraged boss within 40s" },
  { bit: STAR_NO_FOOD, label: "음식 없이 보스 처치", labelEn: "Defeat the boss with no food buff" },
];

// The "i" on a stage's card: its monster and boss, and its three challenges, each marked
// done or not.
function ChallengeInfoModal({ stage, mask, unclaimed, onClaim, onClose }: { stage: number; mask: number; unclaimed: number; onClaim: () => void; onClose: () => void }) {
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("닫기", "Close")} />
        <View style={styles.modalPanel}>
          <ModalFrame />
          <Text style={styles.modalTitle}>{`${getStageCode(stage)} ${t(STAGES[stage].area)}`}</Text>
          {/* Who lives here: the regular monster and the boss, standing still. */}
          <View style={styles.modalMonsters}>
            {[false, true].map((boss) => (
              <View key={String(boss)} style={styles.modalMonster}>
                <View style={styles.modalSprite}>
                  <EnemySprite boss={boss} kind={STAGES[stage].enemyKind} animation="idle" size={boss ? 76 : 64} still />
                </View>
                <Text style={styles.modalMonsterTag}>{boss ? t("보스", "Boss") : t("일반", "Normal")}</Text>
                <Text style={styles.modalMonsterName} numberOfLines={1}>
                  {t(boss ? BOSS_NAME[STAGES[stage].enemyKind] : ENEMY_NAME[STAGES[stage].enemyKind])}
                </Text>
              </View>
            ))}
          </View>
          <Text style={styles.modalSub}>{t(`도전 과제 · 별마다 보석 ${STAR_GEMS}개`, `Challenges · ${STAR_GEMS} gems per star`)}</Text>
          <Panel slice={kit.panelParchment} scale={0.4} style={styles.modalList}>
            {CHALLENGES.map((item) => {
              const done = (mask & item.bit) !== 0;
              return (
                <View key={item.bit} style={styles.modalRow}>
                  <Image source={done ? icons.star : icons.starGray} style={styles.modalStar} />
                  <Text style={[styles.modalLabel, !done && styles.modalLabelOpen]}>{t(item.label, item.labelEn)}</Text>
                  <Text style={[styles.modalState, done ? styles.modalStateDone : styles.modalStateOpen]}>{done ? t("달성", "Done") : t("미달성", "Not yet")}</Text>
                </View>
              );
            })}
          </Panel>
          {/* Stars earned but not collected yet: their gems come from here. */}
          {unclaimed !== 0 ? (
            <GameButton variant="green" onPress={onClaim} style={styles.modalClose}>
              <View style={styles.claimLabel}>
                <Text style={styles.claimText}>{t("보상 받기", "Collect")}</Text>
                <Image source={uiImages.crystal} style={styles.claimGem} />
                <Text style={styles.claimText}>{countStars(unclaimed) * STAR_GEMS}</Text>
              </View>
            </GameButton>
          ) : (
            <GameButton variant="beige" onPress={onClose} style={styles.modalClose}>
              {t("닫기", "Close")}
            </GameButton>
          )}
        </View>
      </View>
    </Modal>
  );
}

// A stage card's padding, shared by its content and its corner controls (the "i", "이동").
const CARD_PAD_X = 17;
const CARD_PAD_TOP = 14;
const CARD_PAD_BOTTOM = 16;

const styles = StyleSheet.create({
  pageWrap: { flex: 1 },
  pathSlot: { height: PATH_GAP, zIndex: 0 },
  // A real sibling of the ScrollView (see the render above), pinned here with position:
  // absolute instead of the ScrollView's own stickyHeaderIndices — that used to leave the
  // header as just a repositioned child of the scroll content, which painted (and on Android,
  // even ate taps for) the 만화보기/몬스터 도감 buttons whenever a card scrolled up underneath it.
  stickyArea: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: colors.page, paddingTop: 20 },
  headingRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingHorizontal: 16 },
  // Leaves room on the right for the two corner icons.
  heading: { flex: 1, paddingRight: 128 },
  // Pinned to the heading's top-right corner (absolute, so the title's wrapping or the sticky
  // header's own wrapper can't push them around).
  toggles: { position: "absolute", top: 14, right: 16, flexDirection: "row", gap: 14 },
  toggle: {},
  togglePressed: { transform: [{ scale: 0.92 }] },
  toggleIcon: { width: 46, height: 46 },
  scroller: { flex: 1, backgroundColor: colors.page },
  page: { paddingBottom: 37 },
  // The pinned heading carries the page colour so the stages scroll under it, not through it.
  body: { paddingHorizontal: 16 },
  list: {},
  regionList: { gap: 10 },
  regionRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: CARD_PAD_X, paddingVertical: 14 },
  regionBadge: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.gold, borderWidth: 2, borderColor: colors.line },
  regionBadgeText: { fontSize: 16, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },
  regionCopy: { flex: 1 },
  regionHereTag: { fontSize: 11, fontWeight: "900", fontFamily: fonts.bold, color: colors.green, borderWidth: 1.5, borderColor: colors.green, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  regionNav: { marginTop: 14, paddingHorizontal: 16, paddingBottom: 14 },
  regionBackRow: { alignSelf: "flex-start", marginBottom: 8 },
  regionBackText: { fontSize: 13, fontWeight: "900", fontFamily: fonts.bold, color: colors.brown },
  regionNavRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  regionNavCopy: { flex: 1, alignItems: "center" },
  regionArrow: { width: 40, height: 26 },
  regionArrowFlip: { transform: [{ scaleX: -1 }] },
  arrowPressed: { transform: [{ scale: 0.92 }] },
  stars: { flexDirection: "row", alignItems: "center", gap: 1 },
  starRow: { marginTop: 3, marginBottom: 2, flexDirection: "row", alignItems: "center", gap: 8 },
  // Corner controls sit on the card's own padding (CARD_PAD_*), lined up with its content.
  infoButton: { position: "absolute", top: CARD_PAD_TOP, right: CARD_PAD_X, zIndex: 2 },
  cardStrongLocked: { color: colors.muted },
  infoRing: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: "#b9a487", alignItems: "center", justifyContent: "center" },
  // Star gems waiting: the same outline ring, just bold and bright (gold) instead of faint.
  infoRingReady: { borderWidth: 2.5, borderColor: colors.gold },
  infoTextReady: { fontSize: 13, color: colors.gold },
  cardDot: { position: "absolute", top: -5, right: -5, width: 18, height: 18, zIndex: 3 },
  cardPressed: { transform: [{ scale: 0.98 }] },
  moveLink: { position: "absolute", right: CARD_PAD_X, bottom: CARD_PAD_BOTTOM, flexDirection: "row", alignItems: "center", gap: 3 },
  moveLinkText: { fontSize: 13, fontWeight: "900", fontFamily: fonts.bold, color: colors.green },
  claimLabel: { flexDirection: "row", alignItems: "center", gap: 4 },
  claimText: { fontSize: 15, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },
  claimGem: { width: 18, height: 18, resizeMode: "contain" },
  infoText: { fontSize: 12, lineHeight: 14, fontWeight: "900", fontFamily: fonts.bold, color: "#a48d6c" },
  modalBackdrop: { flex: 1, padding: 24, justifyContent: "center", backgroundColor: "#263024cf" },
  modalPanel: { alignItems: "center", paddingHorizontal: 34, paddingTop: 48, paddingBottom: 36 },
  modalTitle: { fontSize: 19, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink, textAlign: "center" },
  modalMonsters: { flexDirection: "row", justifyContent: "center", gap: 18, marginTop: 10, marginBottom: 4 },
  modalMonster: { alignItems: "center", width: 110 },
  modalSprite: { height: 80, justifyContent: "flex-end", alignItems: "center" },
  modalMonsterTag: { marginTop: 2, fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.muted },
  modalMonsterName: { fontSize: 13, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  modalSub: { marginTop: 8, fontSize: 13, fontFamily: fonts.light, color: colors.brown, textAlign: "center" },
  modalList: { alignSelf: "stretch", marginTop: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  modalRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  modalStar: { width: 22, height: 22 },
  modalLabel: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  modalLabelOpen: { color: colors.muted },
  modalState: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold },
  modalStateDone: { color: colors.green },
  modalStateOpen: { color: colors.muted },
  modalClose: { marginTop: 16, minWidth: 120 },
  starIcon: { width: 16, height: 16 },
  card: {
    position: "relative",
    zIndex: 1,
    paddingHorizontal: CARD_PAD_X,
    paddingTop: CARD_PAD_TOP,
    paddingBottom: CARD_PAD_BOTTOM,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  badge: {
    width: 54,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeRing: { position: "absolute", width: 54, height: 54 },
  badgeLocked: { opacity: 0.5 },
  badgeText: { color: "#71491b", fontSize: 18, fontWeight: "900", fontFamily: fonts.bold },
  badgeTextCurrent: { color: colors.red },
  cardCopy: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  cardStrong: { marginVertical: 2, fontSize: 16, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink },
  cardSpan: { fontFamily: fonts.light, letterSpacing: -0.36, color: colors.muted, fontSize: 12, lineHeight: 16 },
  lockIcon: { width: 34, height: 34, opacity: 0.6 },
  // Dashed trail between stage cards, lined up under the round stage badge.
  // A solid line (like 연구소's links), so no dash gap lands at a card's edge.
  path: { position: "absolute", top: -PATH_TUCK, left: 38, width: 4, height: PATH_LENGTH, backgroundColor: colors.gold },
  pathLocked: { backgroundColor: "#b6a78e" },
});
