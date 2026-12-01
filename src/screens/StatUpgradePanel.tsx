import { useRef, useState, type ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Text } from "../components/GameText";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { colors, fonts } from "../theme";
import { creamSlices, statIcons, uiImages } from "../assets";
import { GameButton } from "../components/GameButton";
import { Panel } from "../components/NineSlice";
import { StrokedText } from "../components/StrokedText";
import { FloatText, useFlash, useHoldRepeat, useShake } from "../components/motion";
import { applyUpgradeLevels, formatGameNumber, GEM_STATS, getExpToLevel, getStatLevel, getStatValue, getUpgradeQuote, statInfo } from "../state/gameMath";
import { getEffectiveStatCap } from "../state/lab";
import { CoinPrice } from "../components/CoinPrice";
import { ProgressBar } from "../components/ProgressBar";
import type { GameState, StatKey, UpgradeMode } from "../types";
import { t } from "../i18n";


export function StatUpgradePanel({
  state,
  upgradeMode,
  headerRight,
  onUpgrade,
  compact = false,
  upgraded,
}: {
  state: GameState;
  upgradeMode: UpgradeMode;
  // Sits where the title row's right end is (the battle screen puts 자동 전투 / 2배속 there).
  headerRight?: ReactNode;
  onUpgrade: (key: StatKey) => void;
  compact?: boolean;
  upgraded: StatKey | null;
}) {
  return (
    <Panel slice={creamSlices.growth} scale={0.33} style={[styles.panel, compact && styles.panelCompact]}>
      <View style={[styles.heading, compact && styles.headingCompact]}>
        {/* The character's level and how far into it the exp has come. */}
        <View style={styles.levelSlot}>
        <View style={styles.levelBlock}>
          <View style={styles.levelRow}>
            <Text style={styles.levelLabel}>Lv.</Text>
            <Text style={styles.levelValue}>{formatGameNumber(state.level)}</Text>
            <Text style={styles.levelExp}>{Math.floor(Math.min(100, (state.experience / getExpToLevel(state.level)) * 100))}%</Text>
          </View>
          <ProgressBar progress={Math.min(100, (state.experience / getExpToLevel(state.level)) * 100)} height={16} fill="green" />
        </View>
        </View>
        {headerRight}
      </View>

      <View style={styles.list}>
        {(Object.keys(statInfo) as StatKey[]).map((key) => (
          <StatRow key={key} statKey={key} state={state} upgradeMode={upgradeMode} highlighted={upgraded === key} onUpgrade={onUpgrade} />
        ))}
      </View>
    </Panel>
  );
}

// One stat: its value, what the next purchase brings, and the buy button. Buying floats
// the gain over the value and flashes the icon; holding the button keeps buying; pressing
// it without enough gold rattles the row and blinks the price red.
function StatRow({
  statKey: key,
  state,
  upgradeMode,
  highlighted,
  onUpgrade,
}: {
  statKey: StatKey;
  state: GameState;
  upgradeMode: UpgradeMode;
  highlighted: boolean;
  onUpgrade: (key: StatKey) => void;
}) {
  const info = statInfo[key];
  const value = getStatValue(state, key);
  const level = getStatLevel(state, key);
  // Gem stats (attackSpeed) spend gems at a flat per-level cost instead of gold.
  const usesGems = GEM_STATS.includes(key);
  const balance = usesGems ? state.gems : state.gold;
  const cap = getEffectiveStatCap(state, key);
  const quote = getUpgradeQuote(key, level, balance, upgradeMode, value, cap);
  const nextValue = applyUpgradeLevels(key, value, quote.levels);
  const suffix = key === "attack" ? "" : "%";
  // 공격력 only: formatGameNumber shows up to 3 decimals under 1000 — too noisy here,
  // capped to 1 instead of switching every other screen that reads attack. From 1,000 up
  // formatGameNumber already drops decimals, and past six digits it adds the a/b/c units.
  const formatStat = (n: number) => (key === "attack" && Math.abs(n) < 1000 ? n.toLocaleString("ko-KR", { maximumFractionDigits: 1 }) : formatGameNumber(n));
  const atCap = cap !== undefined && getStatValue(state, key) >= cap;
  const affordable = quote.levels > 0 && balance >= quote.cost;
  const short = !atCap && !affordable;

  const [gains, setGains] = useState<{ id: number; text: string }[]>([]);
  const gainId = useRef(0);
  const { style: shakeStyle, shake } = useShake();
  const { value: flash, flash: flashIcon } = useFlash();
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value * 0.8, transform: [{ scale: 1 + flash.value * 0.3 }] }));

  // Kept fresh every render so a held button always buys at the current quote.
  const latest = { affordable, gain: nextValue - value };
  const buy = () => {
    if (!latest.affordable) {
      shake();
      return;
    }
    onUpgrade(key);
    flashIcon();
    const id = ++gainId.current;
    setGains((current) => [...current.slice(-3), { id, text: `+${formatStat(latest.gain)}${suffix}` }]);
    setTimeout(() => setGains((current) => current.filter((gain) => gain.id !== id)), 800);
  };
  // Holding only keeps buying while it can — running dry just stops, no rattling.
  const hold = useHoldRepeat(() => {
    if (latest.affordable) buy();
  });

  // "치명타 피해" / "치명타 확률" are written without the space on this panel (the dictionaries
  // carry the spaceless keys too).
  const statName = t(info.label.replace(/ /g, ""));
  return (
    <Animated.View style={shakeStyle}>
      <Panel slice={creamSlices.growthRow} scale={0.22} style={[styles.row, highlighted && styles.rowHighlighted]}>
        <View style={styles.mark}>
          <Image source={statIcons[key]} style={styles.markIcon} accessibilityLabel={statName} />
          {/* In the flow under the icon (tucked up over its foot), so the row centres the
              icon-and-name pair as one block rather than the icon alone. */}
          <View style={styles.markCaptionWrap}>
            <StrokedText style={styles.markCaption} strokeColor={colors.line} strokeWidth={2}>
              {statName}
            </StrokedText>
          </View>
          <Animated.View style={[styles.markFlash, flashStyle]} pointerEvents="none" />
        </View>
        <View style={styles.rowCopy}>
          <Text style={styles.rowSmall}>{t(`Lv.${formatGameNumber(level)}`, `Lv.${formatGameNumber(level)}`)}</Text>
          <Text style={styles.rowValue}>{formatStat(value)}{suffix}</Text>
          {gains.map((gain) => (
            <FloatText key={gain.id} text={gain.text} style={styles.gainFloat} />
          ))}
        </View>
        {/* Short of gold looks just like a maxed-out stat: the same faded button (it stays
            pressable so a tap still gives the "can't afford" shake). */}
        <GameButton
          variant="green"
          disabled={atCap || quote.levels === 0}
          tutorialId={`upgrade-${key}`}
          onPress={buy}
          onPressIn={hold.onPressIn}
          onPressOut={hold.onPressOut}
          style={[styles.upgradeButton, short && styles.upgradeButtonShort]}
        >
          <View>
            <Text style={styles.upgradeButtonText}>
              {atCap ? t("최대", "Max") : upgradeMode === "max" ? `MAX +${quote.levels}` : t(`+${quote.levels} 강화`, `+${quote.levels}`)}
            </Text>
            {!atCap && (
              <CoinPrice
                amount={quote.cost}
                icon={usesGems ? uiImages.crystal : undefined}
                textStyle={styles.upgradeButtonCost}
                style={styles.upgradeButtonCostRow}
              />
            )}
          </View>
        </GameButton>
      </Panel>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginTop: 4,
    marginBottom: 6,
    // Match the stage window's 16px screen-side gutter (same as the other pages).
    marginHorizontal: 16,
    // Clear of the cream frame's rounded edge.
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 20,
  },
  panelCompact: {},
  // Equal top and bottom spacing places the title midway before the first stat frame.
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  headingCompact: { marginBottom: 14 },
  // Matches the small English kicker used above 동료 / FRIENDS.
  kicker: { color: colors.green, fontWeight: "800", fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.12, marginBottom: 4, transform: [{ translateY: 4 }] },
  // Spans the whole title row now that the ad boost buttons live in the menu row.
  // The level takes the room the row leaves it; inside, it is 95% of that, centred.
  levelSlot: { flex: 1, alignItems: "center" },
  levelBlock: { width: "95%", gap: 2 },
  levelRow: { flexDirection: "row", alignItems: "baseline", gap: 3 },
  levelLabel: { fontSize: 13, fontWeight: "900", fontFamily: fonts.bold, color: colors.green },
  // The number matches the stat values below (rowValue); only "Lv." stays small.
  levelValue: { fontSize: 19, lineHeight: 23, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  levelExp: { marginLeft: "auto", fontSize: 12, fontWeight: "800", fontFamily: fonts.bold, color: colors.brown },
  title: { fontSize: 22, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink, transform: [{ translateY: 2 }] },
  list: { gap: 6 },
  row: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    // The icon and name sit a few px further left than before.
    paddingLeft: 4,
    paddingRight: 10,
  },
  rowHighlighted: { transform: [{ scale: 1.01 }] },
  // Matches the quest / level-reward menu buttons: a 52×44 icon box with its caption below.
  mark: { width: 66, marginRight: -4, alignItems: "center", justifyContent: "center" },
  // Wider than the icon so a long name ("치명타 확률") stays on one line.
  markCaptionWrap: { marginTop: -9, width: 72, alignItems: "center" },
  markCaption: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream, textAlign: "center" },
  markIcon: { width: 40, height: 40 },
  // A little air between the Lv line and the big value under it.
  rowCopy: { flex: 1, minHeight: 40, marginLeft: 4, justifyContent: "center", gap: 3 },
  rowSmall: { fontFamily: fonts.light, letterSpacing: -0.36, color: colors.brown, fontSize: 12, lineHeight: 15 },
  rowValue: { fontSize: 19, lineHeight: 23, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  upgradeButton: { minWidth: 74, minHeight: 50, paddingHorizontal: 7 },
  upgradeButtonText: { color: colors.cream, fontWeight: "900", fontFamily: fonts.bold, fontSize: 15, textAlign: "center" },
  upgradeButtonCost: { fontFamily: fonts.light, letterSpacing: -0.36, color: colors.cream, fontSize: 12, lineHeight: 16, textAlign: "center" },
  upgradeButtonCostRow: { marginTop: 1, gap: 2 },
  // Matches GameButton's own disabled fade, which a maxed-out stat gets.
  upgradeButtonShort: { opacity: 0.55 },
  markFlash: { position: "absolute", top: 2, left: 6, right: 6, bottom: 2, borderRadius: 8, backgroundColor: "#fff3b0" },
  gainFloat: { left: 0, top: 4, fontSize: 15, fontFamily: fonts.bold, color: colors.green },
});
