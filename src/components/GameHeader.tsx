import { useState } from "react";
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { colors, fonts } from "../theme";
import { icons, levelFrames } from "../assets";
import { Text } from "./GameText";
import { formatGameNumber } from "../state/gameMath";
import { CHIP_WIDTH, ResourceBar } from "./ResourceBar";
import { ConfirmModal } from "./ConfirmModal";
import { SettingsModal } from "./SettingsModal";
import { StrokedText } from "./StrokedText";
import { NineSlice } from "./NineSlice";
import type { GameState } from "../types";
import { t } from "../i18n";

// The header row is laid out for the 430px app frame (406px inside its padding):
// profile 158 + two 100px chips + gear and gaps. On narrower phones everything scales
// down together so the row never overflows; the widths stay fixed regardless of values.
const FRAME_WIDTH = 430;
const HEADER_PADDING = 12;
const DESIGN_ROW = FRAME_WIDTH - HEADER_PADDING * 2;

export function GameHeader({
  state,
  onReset,
  onSkipToBoss,
  onSpawnGoldenMini,
  onKillEnemy,
  onAddLevels,
  onUnlockAllStages,
  onAddGems,
  onUnlockAllOutfits,
  onOpenLoopBox,
  onOpenShop,
  onReplayTutorial,
  onOpenComics,
  onUnlockAllComics,
  onOpenPage,
  onOpenWhatsNew,
}: {
  state: GameState;
  onReset: () => void;
  onSkipToBoss: () => void;
  onSpawnGoldenMini: () => void;
  onKillEnemy: () => void;
  onAddLevels: () => void;
  onUnlockAllStages: () => void;
  onAddGems: () => void;
  onUnlockAllOutfits: () => void;
  onOpenLoopBox: () => void;
  onOpenShop: () => void;
  onReplayTutorial: () => void;
  onOpenComics: () => void;
  onUnlockAllComics: () => void;
  onOpenPage: (page: "stats" | "guide" | "backup" | "credits") => void;
  onOpenWhatsNew: () => void;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const fit = Math.min(1, (Math.min(screenWidth, FRAME_WIDTH) - HEADER_PADDING * 2) / DESIGN_ROW);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  return (
    <View style={styles.header}>
      <View style={styles.statusRow}>
        {/* Gold and gems on the left, the settings gear on the right. */}
        <ResourceBar gold={state.gold} gems={state.gems} onOpenShop={onOpenShop} width={Math.round(CHIP_WIDTH * fit)} />
        {/* The level, in its tier's frame, beside the settings gear. */}
        <View style={styles.rightGroup}>
          <LevelBadge level={state.level} pillHeight={26.4 * fit} />
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("설정", "Settings")}
            onPress={() => setSettingsOpen(true)}
            hitSlop={6}
            style={({ pressed }) => [styles.gearButton, { width: 36 * fit }, pressed && styles.pressed]}
          >
            {/* Icon and caption stacked as one block (the caption tucked up over the icon's
                foot, at the bag button's caption size), so the row centres the pair — not
                the icon alone — on the gold/gem chips. */}
            <Image source={icons.settingsGear} style={{ width: 27 * fit, height: 27 * fit }} />
            <StrokedText style={styles.gearCaption} strokeColor={colors.line} strokeWidth={1.6}>
              {t("설정", "Settings")}
            </StrokedText>
          </Pressable>
        </View>
      </View>
      {settingsOpen && (
        <SettingsModal
          onSkipToBoss={onSkipToBoss}
          onSpawnGoldenMini={onSpawnGoldenMini}
          onKillEnemy={onKillEnemy}
          onAddLevels={onAddLevels}
          onUnlockAllStages={onUnlockAllStages}
          onAddGems={onAddGems}
          onUnlockAllOutfits={onUnlockAllOutfits}
          onOpenLoopBox={onOpenLoopBox}
          onReplayTutorial={onReplayTutorial}
          onOpenComics={onOpenComics}
          onUnlockAllComics={onUnlockAllComics}
          onOpenPage={onOpenPage}
          onOpenWhatsNew={onOpenWhatsNew}
          onResetRequest={() => {
            setSettingsOpen(false);
            setConfirmingReset(true);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {confirmingReset && (
        <ConfirmModal
          title={t("세이브 초기화", "Reset Save")}
          message={t(
            "지금까지 쌓은 진행도가 전부 사라지고 처음부터 다시 시작해요. 정말 초기화할까요?",
            "All your progress so far will be erased and you'll start over from the beginning. Are you sure you want to reset?",
          )}
          confirmLabel={t("초기화", "Reset")}
          onConfirm={() => {
            setConfirmingReset(false);
            onReset();
          }}
          onCancel={() => setConfirmingReset(false)}
        />
      )}
    </View>
  );
}

// Which frame a level wears: a new one from each of these levels on (the last one keeps going).
const LEVEL_FRAME_TIERS = [1, 50, 100, 200, 300, 500, 1000];

// Sized by its cream pill (the same height on every tier) and stretched sideways to a set
// inner width; the box is the pill itself, so the header row centres the pill — not the
// ornament reaching above it — on the gold/gem chips.
const LEVEL_PILL_INNER = 46;
// The level's ink per tier, picked from each frame's ornament (leaf green, silver wing, gold,
// amethyst, royal red, blue gem, rainbow violet).
const LEVEL_TIER_INK = ["#3f7a23", "#6b6a86", "#b8730a", "#7a35b8", "#b8261e", "#1f5fb8", "#a0409a"];

function LevelBadge({ level, pillHeight }: { level: number; pillHeight: number }) {
  let tier = 0;
  LEVEL_FRAME_TIERS.forEach((from, index) => {
    if (level >= from) tier = index;
  });
  const frame = levelFrames[tier];
  const [left, top, right, bottom] = frame.pill;
  const scale = pillHeight / ((bottom - top) * frame.height);
  const height = frame.height * scale;
  const radius = ((bottom - top) * frame.height) / 2;
  const capLeft = left * frame.width + radius;
  const capRight = frame.width - (right * frame.width - radius);
  const stretch = Math.max(0, LEVEL_PILL_INNER * (pillHeight / 26.4) - (right - left) * frame.width * scale);
  const width = frame.width * scale + stretch;
  const rows = Math.floor(frame.height * 0.47);
  const slice = { source: frame.source, width: frame.width, height: frame.height, insets: [rows, Math.ceil(capRight), rows, Math.ceil(capLeft)] as [number, number, number, number] };
  const value = formatGameNumber(level);
  return (
    <View style={{ width, height: pillHeight }} accessible accessibilityLabel={t(`레벨 ${level}`, `Level ${level}`)}>
      <View style={{ position: "absolute", left: 0, top: -top * height, width, height }}>
        <NineSlice slice={slice} scale={scale} />
      </View>
      {/* Nudged down a touch: the font's glyphs ride high in their line box, so a plainly
          centred number looked lifted off the pill's middle. */}
      <View style={[styles.levelPill, { left: left * frame.width * scale, width: (right - left) * frame.width * scale + stretch, height: pillHeight, paddingTop: pillHeight * 0.12 }]}>
        {/* Chunky and compact: a small "Lv" tucked against a fat, tightly set number. */}
        <Text style={[styles.levelLabel, { color: LEVEL_TIER_INK[tier] }]}>Lv</Text>
        <Text style={[styles.levelValue, value.length > 4 && styles.levelValueLong, { color: LEVEL_TIER_INK[tier] }]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the page below it, so the level bubble can hang over the content.
  header: { paddingTop: 2, paddingHorizontal: 12, paddingBottom: 6, zIndex: 10 },
  rightGroup: { flexDirection: "row", alignItems: "center", gap: 4 },
  levelPill: { position: "absolute", top: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 0 },
  levelLabel: { marginTop: 3, fontSize: 9, letterSpacing: -0.3, fontWeight: "900", fontFamily: fonts.bold, color: colors.green },
  levelValue: { fontSize: 15, lineHeight: 17, letterSpacing: -0.8, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  levelValueLong: { fontSize: 13, letterSpacing: -0.9 },
  gearButton: { alignItems: "center", justifyContent: "center" },
  gearCaption: { marginTop: -7, fontSize: 11, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },
  pressed: { transform: [{ scale: 0.92 }] },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
});
