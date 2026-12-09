import { useState } from "react";
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { colors, fonts } from "../theme";
import { icons } from "../assets";
import { CHIP_WIDTH, ResourceBar } from "./ResourceBar";
import { ConfirmModal } from "./ConfirmModal";
import { SettingsModal } from "./SettingsModal";
import { StrokedText } from "./StrokedText";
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
  onOpenPage: (page: "stats" | "guide" | "backup" | "credits" | "business") => void;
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

const styles = StyleSheet.create({
  // Above the page below it, so the level bubble can hang over the content.
  header: { paddingTop: 2, paddingHorizontal: 12, paddingBottom: 6, zIndex: 10 },
  gearButton: { alignItems: "center", justifyContent: "center" },
  gearCaption: { marginTop: -7, fontSize: 11, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },
  pressed: { transform: [{ scale: 0.92 }] },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
});
