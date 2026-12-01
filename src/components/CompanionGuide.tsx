import { useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { companionGuideIcon } from "../assets";
import { CompanionPill } from "./CompanionSpeech";
import { GameButton } from "./GameButton";
import { Spotlight } from "./TutorialOverlay";
import { measureTarget, type TargetRect } from "./tutorialTargets";
import { t } from "../i18n";

// A short walk through the redone 동료 page, once — not the full guided tutorial: the screen
// dims, the feature in question is lit up, and the explorer-hat Gini says one short sentence
// about it in a round speech bubble. Tap anywhere for the next sentence.
const STEPS: { targetId?: string; line: string }[] = [
  { line: t("동료 페이지가 새로워졌어!", "The Companions page is new!") },
  { targetId: "companion-bubble", line: t("기니를 누르면 대사가 바뀌어.", "Tap Gini to hear another line.") },
  { targetId: "companion-info", line: t("이 버튼으로 효과와 스킬을 볼 수 있어.", "This button shows effects and skill.") },
  { targetId: "companion-shard", line: t("조각을 모아 승급하면 더 강해져!", "Collect shards and upgrade to get stronger!") },
  { targetId: "companion-grid", line: t("아래에서 같이 모험할 동료를 골라 봐.", "Pick who goes adventuring below.") },
];
const ICON_W = 92;
const ICON_H = 78;

export function CompanionGuide({ onFinish }: { onFinish: () => void }) {
  const [index, setIndex] = useState(0);
  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  const overlayRef = useRef<View>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  // The last measurement, with the target it was for (so a stale one never shows on the next step).
  const [measured, setMeasured] = useState<{ id: string; rect: TargetRect | null } | null>(null);
  const hole = measured && measured.id === step.targetId ? measured.rect : null;

  // The lit-up target, re-measured on a short poll (the page settles under the guide).
  useEffect(() => {
    const id = step.targetId;
    if (!id) return;
    let alive = true;
    const measure = async () => {
      const overlay = overlayRef.current;
      const target = await measureTarget(id);
      if (!alive || !overlay) return;
      overlay.measureInWindow((ox, oy) => {
        if (!alive) return;
        const next = target ? { x: target.x - ox, y: target.y - oy, width: target.width, height: target.height } : null;
        setMeasured((previous) => (previous && previous.id === id && previous.rect && next && Math.abs(previous.rect.x - next.x) < 1 && Math.abs(previous.rect.y - next.y) < 1 && previous.rect.width === next.width ? previous : { id, rect: next }));
      });
    };
    measure();
    const timer = setInterval(measure, 250);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [step.targetId]);

  const advance = () => (last ? onFinish() : setIndex(index + 1));
  // The guide stands on the side of the screen away from what is lit up.
  const targetLow = hole !== null && hole.y + hole.height / 2 > size.height * 0.5;
  const rowTop = targetLow ? 110 : Math.max(110, size.height - 220);

  return (
    <View ref={overlayRef} style={styles.overlay} onLayout={(event) => setSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
      {step.targetId && hole ? (
        <Spotlight hole={hole} size={size} showcase onTap={advance} />
      ) : (
        <Pressable style={styles.scrim} onPress={advance} accessibilityRole="button" accessibilityLabel={t("다음 설명", "Next tip")} />
      )}
      {/* The portrait on the left and the line in a round bubble beside it, like a chat. */}
      <View style={[styles.row, { top: rowTop }]} pointerEvents="box-none">
        <Image source={companionGuideIcon} style={styles.icon} />
        <CompanionPill line={step.line} onPress={advance} />
      </View>
      {!last && (
        <GameButton variant="pillGray" onPress={onFinish} style={styles.skip} accessibilityLabel={t("건너뛰기", "Skip")}>
          {t("건너뛰기 ▸▸", "Skip ▸▸")}
        </GameButton>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20, 16, 12, 0.6)" },
  row: { position: "absolute", left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { width: ICON_W, height: ICON_H, resizeMode: "contain" },
  skip: { position: "absolute", top: 54, right: 16, minHeight: 30, paddingHorizontal: 12 },
});
