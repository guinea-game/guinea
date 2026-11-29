import { useRef, useState, type ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Text } from "../components/GameText";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { colors, fonts } from "../theme";
import { frameKit, kit, panelSlices, statIcons, uiImages } from "../assets";
import { GameButton } from "../components/GameButton";
import { Panel } from "../components/NineSlice";
import { FloatText, useFlash, useHoldRepeat, useShake } from "../components/motion";
import { applyUpgradeLevels, formatGameNumber, GEM_STATS, getStatLevel, getStatValue, getUpgradeQuote, statInfo } from "../state/gameMath";
import { getEffectiveStatCap } from "../state/lab";
import { CoinPrice } from "../components/CoinPrice";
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
    <Panel slice={panelSlices.woodBolts} scale={0.5} style={[styles.panel, compact && styles.panelCompact]}>
      <View style={[styles.heading, compact && styles.headingCompact]}>
        <View>
          <Text style={styles.kicker}>POWER UP</Text>
          <Text style={styles.title}>{t("기니 성장", "Gini's Growth")}</Text>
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

  return (
    <Animated.View style={shakeStyle}>
      <Panel slice={highlighted ? kit.panel : kit.inset} scale={0.4} style={styles.row}>
        <Panel slice={frameKit.squareWood} scale={0.4} style={styles.mark}>
          <Image source={statIcons[key]} style={styles.markIcon} accessibilityLabel={t(info.label)} />
          <Animated.View style={[styles.markFlash, flashStyle]} pointerEvents="none" />
        </Panel>
        <View style={styles.rowCopy}>
          <Text style={styles.rowSmall}>{t(`Lv.${formatGameNumber(level)} ${info.label}`, `Lv.${formatGameNumber(level)} ${t(info.label)}`)}</Text>
          <Text style={styles.rowValue}>{formatStat(value)}{suffix}</Text>
          {gains.map((gain) => (
            <FloatText key={gain.id} text={gain.text} style={styles.gainFloat} />
          ))}
        </View>
        {/* Short of gold looks just like a maxed-out stat: the same faded button (it stays
            pressable so a tap still gives the "can't afford" shake). */}
        <GameButton
          variant="brown"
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
    marginTop: 2,
    marginBottom: 6,
    marginHorizontal: 10,
    // Clear of the thick wood frame and its corner bolts.
    paddingHorizontal: 30,
    paddingTop: 26,
    paddingBottom: 28,
  },
  panelCompact: {},
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 9 },
  headingCompact: { marginBottom: 7 },
  kicker: { color: colors.green, fontWeight: "800", fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.5, marginBottom: 2 },
  title: { fontSize: 22, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink },
  list: { gap: 6 },
  row: {
    minHeight: 49,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingLeft: 6,
    paddingRight: 6,
  },
  mark: { width: 40, height: 40, paddingBottom: 2, alignItems: "center", justifyContent: "center" },
  markIcon: { width: 28, height: 28 },
  rowCopy: { flex: 1 },
  rowSmall: { fontFamily: fonts.light, letterSpacing: -0.36, color: colors.brown, fontSize: 12, lineHeight: 16 },
  rowValue: { fontSize: 19, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  upgradeButton: { minWidth: 74, minHeight: 50, paddingHorizontal: 7 },
  upgradeButtonText: { color: colors.ink, fontWeight: "900", fontFamily: fonts.bold, fontSize: 15, textAlign: "center" },
  upgradeButtonCost: { fontFamily: fonts.light, letterSpacing: -0.36, color: colors.brown, fontSize: 12, lineHeight: 16, textAlign: "center" },
  upgradeButtonCostRow: { marginTop: 1, gap: 2 },
  // Matches GameButton's own disabled fade, which a maxed-out stat gets.
  upgradeButtonShort: { opacity: 0.55 },
  markFlash: { position: "absolute", top: 4, left: 4, right: 4, bottom: 4, borderRadius: 6, backgroundColor: "#fff3b0" },
  gainFloat: { left: 0, top: 4, fontSize: 15, fontFamily: fonts.bold, color: colors.green },
});
