import { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { effects } from "../assets";
import { SpriteStrip } from "./SpriteStrip";
import type { Point } from "./ExecuteEffect";

// 궁수기니 fights from where she stands: every swing looses one arrow at the enemy, timed
// (like WitchSpell's bolt) to land just before useAutoBattle's 260ms attack→hit beat lands
// the damage number.
export const ARCHER_ARROW_TRAVEL_MS = 230;
export const ARCHER_ARROW_LIFE_MS = ARCHER_ARROW_TRAVEL_MS + 80;

const ARROW_SIZE = 80;
// Share of the display box from its left edge to the arrowhead — projectiles/arrow sits
// toward the right of its (now square-padded) frame, trailing fletching behind it.
const ARROW_HEAD = 0.8;

export function ArcherArrow({ from, to, critical, travelMs = ARCHER_ARROW_TRAVEL_MS }: { from: Point; to: Point; critical: boolean; travelMs?: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: travelMs, easing: Easing.linear });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const size = ARROW_SIZE * (critical ? 1.2 : 1);
  const dx = to.left - from.left;
  const dy = to.bottom - from.bottom;
  const angle = Math.atan2(-dy, dx); // screen y grows downward, `bottom` grows up
  const headX = size * ARROW_HEAD;
  const style = useAnimatedStyle(() => ({
    // Fades out right at arrival instead of popping — the hit itself (damage number, crit
    // flash) carries the actual impact.
    opacity: progress.value >= 1 ? 0 : 1,
    transform: [
      { translateX: dx * progress.value - headX * Math.cos(angle) },
      { translateY: -dy * progress.value - headX * Math.sin(angle) },
      { rotate: `${angle}rad` },
    ],
  }));

  return (
    <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} pointerEvents="none">
      <Animated.View style={[{ position: "absolute", left: from.left - size / 2, bottom: from.bottom - size / 2, width: size, height: size }, style]}>
        <SpriteStrip source={effects.arrow} frameSize={112} frameCount={18} displaySize={size} durationMs={567} mode="loop" />
      </Animated.View>
    </View>
  );
}
