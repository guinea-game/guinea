import { useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./GameText";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { colors, fonts } from "../theme";
import { shopImages, shopKit, uiImages } from "../assets";
import { NineSlice, Panel } from "./NineSlice";
import { GameButton } from "./GameButton";
import { tutorialRef } from "./tutorialTargets";
import { formatGameNumber } from "../state/gameMath";

// Height / width of the kitchen background art (1168x880).
const BACKGROUND_ASPECT = 880 / 1168;

export type Talk = { pose: number; line: string };

// A shopkeeper reacts for a moment, then goes back to their greeting.
export function useShopTalk(greeting: Talk) {
  const [talk, setTalk] = useState(greeting);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
  }, []);

  const say = (pose: number, line: string) => {
    setTalk({ pose, line });
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setTalk(greeting), 2200);
  };

  return { talk, say };
}

export function ShopTopBar({
  kicker,
  title,
  gold,
  onBack,
  backLabel,
  other,
  dark = false,
  showGold = true,
}: {
  kicker: string;
  title: string;
  gold: number;
  onBack: () => void;
  backLabel: string;
  // The sister shop, so a shopping trip can hop between both without going back.
  other?: { label: string; keeper: number; onPress: () => void; accessibilityLabel: string };
  // Light text, for a page that lays the bar over a dark backdrop (일일 의뢰).
  dark?: boolean;
  // Off where the header's own gold chip is already in view right above (일일 의뢰).
  showGold?: boolean;
}) {
  return (
    // Only the back arrow (and gold pill) take taps: the row stretches the page's width, and
    // on pages that lay things under it (일일 의뢰's speech bubble) it mustn't swallow them.
    <View style={styles.topRow} pointerEvents="box-none">
      <Pressable ref={tutorialRef("shop-back")} onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={6}>
        {({ pressed }) => <Image source={shopImages.arrowBack} style={[styles.back, pressed && styles.pressed]} />}
      </Pressable>
      <View style={styles.titleCopy} pointerEvents="none">
        <Text style={[styles.kicker, dark && styles.kickerDark]}>{kicker}</Text>
        <Text style={[styles.title, dark && styles.titleDark]}>{title}</Text>
      </View>
      {showGold && (
        <Panel slice={shopKit.coinPill} scale={0.36} style={styles.goldPill}>
          {/* The pill's art has an older coin baked into its socket — the current one sits over it. */}
          <Image source={uiImages.coin} style={styles.goldPillCoin} />
          <Text style={styles.goldText} numberOfLines={1}>{formatGameNumber(gold)}</Text>
        </Panel>
      )}
      {other && (
        <GameButton variant="red" onPress={other.onPress} accessibilityLabel={other.accessibilityLabel} style={styles.otherButton}>
          <View style={styles.otherContent}>
            <Image source={other.keeper} style={styles.otherKeeper} />
            <Text style={styles.otherText}>{other.label}</Text>
          </View>
        </GameButton>
      )}
    </View>
  );
}

// The kitchen backdrop (or the shop's own, same 1168x880 size) in a wooden frame, with the
// shopkeeper and their speech bubble. With `bare` there is no backdrop or frame: just the
// keeper and bubble, laid over whatever scene the page draws behind them.
// Splits a long line at the space nearest its middle, so a wrapped bubble reads as two even
// lines instead of one full line and a stray word.
function balanceLines(text: string) {
  if (text.includes("\n") || text.length <= 16) return text;
  const middle = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === " " && (best < 0 || Math.abs(i - middle) < Math.abs(best - middle))) best = i;
  return best < 0 ? text : `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

export function ShopHero({ speaker, talk, background = shopImages.background, bare }: { speaker: string; talk: Talk; background?: number; bare?: boolean }) {
  const [heroWidth, setHeroWidth] = useState(0);
  const bubble = (
    <View style={[styles.bubble, bare && styles.bubbleBare]}>
      <NineSlice slice={shopKit.bubble} scale={0.32} />
      <Text style={styles.bubbleName}>{speaker}</Text>
      <Text style={styles.bubbleText}>{bare ? balanceLines(talk.line) : talk.line}</Text>
    </View>
  );
  if (bare) {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <HoppingKeeper pose={talk.pose} line={talk.line} small />
        {bubble}
      </View>
    );
  }
  return (
    <Panel slice={shopKit.frameWide} scale={0.32} style={styles.heroFrame}>
      <View style={styles.hero} onLayout={(event) => setHeroWidth(event.nativeEvent.layout.width)}>
        {heroWidth > 0 && (
          <Image
            source={background}
            resizeMode="stretch"
            style={[styles.heroImage, { width: heroWidth, height: heroWidth * BACKGROUND_ASPECT }]}
          />
        )}
        <HoppingKeeper pose={talk.pose} line={talk.line} />
        {bubble}
      </View>
    </Panel>
  );
}

// The shopkeeper hops each time they say something (a sale, a tab switch). Tagged
// "shop-keeper" so bought goods can fly out from them.
function HoppingKeeper({ pose, line, small }: { pose: number; line: string; small?: boolean }) {
  const hop = useSharedValue(0);
  useEffect(() => {
    hop.value = withSequence(withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 160, easing: Easing.in(Easing.quad) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -hop.value * 8 }, { scale: 1 + hop.value * 0.05 }] }));
  return (
    <Animated.View ref={tutorialRef("shop-keeper")} style={[styles.keeper, small && styles.keeperSmall, style]}>
      <Image source={pose} style={styles.keeperImage} resizeMode="contain" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 },
  back: { width: 50, height: 32 },
  pressed: { transform: [{ scale: 0.94 }] },
  titleCopy: { flex: 1 },
  kicker: { color: colors.red, fontWeight: "800", fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.5 },
  kickerDark: { color: "#ffcf7a" },
  titleDark: { color: colors.cream },
  title: { fontSize: 20, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink, letterSpacing: -0.5 },
  // Text starts past the coin baked into the pill's left end.
  goldPill: { height: 36, minWidth: 92, paddingLeft: 38, paddingRight: 12, justifyContent: "center" },
  goldPillCoin: { position: "absolute", left: 3, top: 3, width: 30, height: 30 },
  otherButton: { minHeight: 38, paddingLeft: 3, paddingRight: 10 },
  otherContent: { flexDirection: "row", alignItems: "center", gap: 2 },
  // Pokes up out of the pill, like the other shopkeeper is peeking over it.
  otherKeeper: { width: 30, height: 30, marginTop: -10 },
  otherText: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },
  goldText: { fontSize: 14, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink, textAlign: "right" },
  heroFrame: { padding: 11, marginBottom: 8 },
  hero: { height: 210, overflow: "hidden", borderRadius: 4 },
  // Full width, pinned to the bottom so the counter (lower half of the art) stays in view.
  heroImage: { position: "absolute", left: 0, bottom: 0 },
  keeper: { position: "absolute", left: 10, bottom: 4, width: 140, height: 140 },
  // The back-alley merchant stands a little smaller, with the whole backdrop showing.
  keeperSmall: { left: 16, bottom: 12, width: 108, height: 108 },
  bubbleBare: { top: 100, left: 92, right: undefined },
  keeperImage: { width: "100%", height: "100%" },
  // Anchored to the shopkeeper (its tail sits just past their head), not to the far edge,
  // so on a wide tablet frame the bubble stays beside them instead of drifting right.
  bubble: { position: "absolute", top: 14, left: 128, right: 12, maxWidth: 280, paddingLeft: 16, paddingRight: 14, paddingTop: 11, paddingBottom: 24 },
  bubbleName: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.red, letterSpacing: 0.5 },
  bubbleText: { marginTop: 3, fontSize: 12, lineHeight: 16, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
});
