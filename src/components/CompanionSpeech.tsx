import { Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./GameText";
import { companionBubble } from "../assets";
import { tutorialRef } from "./tutorialTargets";
import { colors, fonts } from "../theme";

const SCALE = 0.22;
const CAP_W = companionBubble.capWidth * SCALE;
const TAIL_W = companionBubble.tail.width * SCALE;
const TAIL_H = companionBubble.tail.height * SCALE;
// How far the tail hangs below the pill's bottom edge.
const OVERHANG = (companionBubble.tail.height - companionBubble.tail.rim) * SCALE;

// The companion's line in a speech bubble centred over its head, tail pointing down at it.
// `tailTipY` is where the tail's tip lands; the pill grows upward from there and takes only the
// width its words need, up to `maxWidth`. The pill is two end caps with a stretched strip
// between them, and the tail piece laid over the middle of the bottom edge, so the tail never gets squashed.
export function CompanionSpeech({ line, maxWidth, tailTipY, onPress, tutorialId }: { line: string; maxWidth: number; tailTipY: number; onPress?: () => void; tutorialId?: string }) {
  return (
    <View style={[styles.anchor, { top: tailTipY - OVERHANG }]} pointerEvents="box-none">
      <Pressable ref={tutorialRef(tutorialId)} onPress={onPress} disabled={!onPress} accessibilityRole="button" style={[styles.bubble, { maxWidth }]}>
        <View style={styles.halves}>
          <Image source={companionBubble.capLeft} style={{ width: CAP_W, height: "100%" }} resizeMode="stretch" />
          <Image source={companionBubble.mid} style={styles.mid} resizeMode="stretch" />
          <Image source={companionBubble.capRight} style={{ width: CAP_W, height: "100%" }} resizeMode="stretch" />
        </View>
        <View style={[styles.tail, { bottom: -OVERHANG }]}>
          <Image source={companionBubble.tail.source} style={{ width: TAIL_W, height: TAIL_H }} />
        </View>
        <Text style={styles.text}>{line}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // Zero-height row across the scene: the bubble centres in it, then is lifted by its own height.
  anchor: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  bubble: { paddingHorizontal: 28, paddingTop: 10, paddingBottom: 11, minWidth: 130, minHeight: companionBubble.bodyHeight * SCALE, justifyContent: "center", transform: [{ translateY: "-100%" }] },
  halves: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, flexDirection: "row" },
  // A hair of overlap under the caps hides subpixel gaps.
  mid: { flex: 1, height: "100%", marginHorizontal: -0.5 },
  tail: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  text: { fontSize: 12, lineHeight: 16, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink, textAlign: "center" },
});

// The same round pill with no tail, in the flow of the layout — for a line of dialogue sitting
// beside a portrait (the 동료 page guide). `flex: 1` in its row; it grows with its text.
const PILL_SCALE = 0.3;
const PILL_CAP_W = companionBubble.capWidth * PILL_SCALE;
export function CompanionPill({ line, onPress }: { line: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" style={pill.box}>
      <View style={styles.halves}>
        <Image source={companionBubble.capLeft} style={{ width: PILL_CAP_W, height: "100%" }} resizeMode="stretch" />
        <Image source={companionBubble.mid} style={styles.mid} resizeMode="stretch" />
        <Image source={companionBubble.capRight} style={{ width: PILL_CAP_W, height: "100%" }} resizeMode="stretch" />
      </View>
      <Text style={pill.text}>{line}</Text>
    </Pressable>
  );
}

const pill = StyleSheet.create({
  box: { flex: 1, minHeight: companionBubble.bodyHeight * PILL_SCALE, paddingHorizontal: PILL_CAP_W * 0.9, paddingVertical: 8, justifyContent: "center" },
  text: { fontSize: 14, lineHeight: 19, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink },
});
