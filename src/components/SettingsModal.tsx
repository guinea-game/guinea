import { Image, Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./GameText";
import { colors, fonts } from "../theme";
import { buttonImages } from "../assets";
import { ModalFrame } from "./ModalFrame";
import { FadedScroll } from "./FadedScroll";
import { GameButton } from "./GameButton";
import { VolumeSlider } from "./VolumeSlider";
import { playSfx, setBgmVolume, setCalmBgm, setSfxVolume, useBgmVolume, useCalmBgm, useSfxVolume } from "../sound";
import { playHaptic, setHapticsEnabled, useHapticsEnabled } from "../haptics";
import { setLanguage, t, useLanguage, type Lang } from "../i18n";
import { launchAdTestSuite } from "../ads";

const LANGUAGES: [Lang, string][] = [
  ["ko", "한국어"],
  ["en", "EN"],
  ["ja", "日本語"],
  ["zh", "中文"],
];

export function SettingsModal({
  onSkipToBoss,
  onSpawnGoldenMini,
  onKillEnemy,
  onAddLevels,
  onUnlockAllStages,
  onAddGems,
  onUnlockAllOutfits,
  onOpenLoopBox,
  onReplayTutorial,
  onOpenComics,
  onUnlockAllComics,
  onResetRequest,
  onOpenPage,
  onOpenWhatsNew,
  onClose,
}: {
  onSkipToBoss: () => void;
  onSpawnGoldenMini: () => void;
  onKillEnemy: () => void;
  onAddLevels: () => void;
  onUnlockAllStages: () => void;
  onAddGems: () => void;
  onUnlockAllOutfits: () => void;
  onOpenLoopBox: () => void;
  onReplayTutorial: () => void;
  // Opens the comic album (추억 앨범).
  onOpenComics: () => void;
  // Opens every story comic in the album, then shows the album.
  onUnlockAllComics: () => void;
  onResetRequest: () => void;
  // Full pages opened from here (guide / backup / credits / business info) and the update list.
  onOpenPage: (page: "stats" | "guide" | "backup" | "credits" | "business") => void;
  onOpenWhatsNew: () => void;
  onClose: () => void;
}) {
  const sfxVolume = useSfxVolume();
  const bgmVolume = useBgmVolume();
  const calmBgm = useCalmBgm();
  const hapticsEnabled = useHapticsEnabled();
  const language = useLanguage();
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        {/* A sibling behind the panel (not wrapped around it), so the panel's list can scroll. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("닫기", "Close")} />
        <View style={styles.panel}>
          <ModalFrame />
          <Text style={styles.title}>{t("설정", "Settings")}</Text>
          <Pressable
            onPress={() => {
              playSfx("uiClick");
              onClose();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("설정 닫기", "Close settings")}
            style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
          >
            <Image source={buttonImages.closeRed} style={styles.closeIcon} />
          </Pressable>
          {/* Everything below the title scrolls, so the developer tools can't push it off-screen. */}
          <FadedScroll style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View style={styles.sfxRow}>
            <Text style={styles.sfxLabel}>{t("언어", "Language")}</Text>
            <View style={styles.langRow}>
              {LANGUAGES.map(([lang, label]) => (
                <Pressable
                  key={lang}
                  onPress={() => {
                    if (lang === language) return;
                    setLanguage(lang);
                    playSfx("uiToggle");
                  }}
                  style={[styles.langChip, lang === language && styles.langChipActive]}
                >
                  <Text style={[styles.langChipText, lang === language && styles.langChipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.sfxRow, styles.bgmRow]}>
            <Text style={styles.sfxLabel}>{t("효과음", "SFX")}</Text>
            <View style={styles.sliderWrap}>
              <VolumeSlider
                value={sfxVolume}
                accessibilityLabel={t("효과음 음량", "SFX volume")}
                onChange={(value) => {
                  const wasZero = sfxVolume <= 0;
                  setSfxVolume(value);
                  // A tap that un-mutes plays a confirm click; dragging while already
                  // audible doesn't spam it on every move event.
                  if (wasZero && value > 0) playSfx("uiToggle");
                }}
              />
            </View>
          </View>
          <View style={[styles.sfxRow, styles.bgmRow]}>
            <Text style={styles.sfxLabel}>{t("배경음", "Music")}</Text>
            <View style={styles.sliderWrap}>
              <VolumeSlider value={bgmVolume} accessibilityLabel={t("배경음 음량", "Music volume")} onChange={setBgmVolume} />
            </View>
          </View>
          <View style={[styles.sfxRow, styles.bgmRow]}>
            <Text style={styles.sfxLabel}>{t("차분한 배경음", "Calm Music")}</Text>
            <GameButton
              variant={calmBgm ? "green" : "beige"}
              onPress={() => {
                setCalmBgm(!calmBgm);
                playSfx("uiToggle");
              }}
              style={styles.hapticButton}
              textStyle={styles.hapticButtonText}
            >
              {calmBgm ? t("켜짐", "On") : t("꺼짐", "Off")}
            </GameButton>
          </View>
          <View style={[styles.sfxRow, styles.bgmRow]}>
            <Text style={styles.sfxLabel}>{t("진동", "Vibration")}</Text>
            <GameButton
              variant={hapticsEnabled ? "green" : "beige"}
              onPress={() => {
                const next = !hapticsEnabled;
                setHapticsEnabled(next);
                playSfx("uiToggle");
                if (next) playHaptic("claim");
              }}
              style={styles.hapticButton}
              textStyle={styles.hapticButtonText}
            >
              {hapticsEnabled ? t("켜짐", "On") : t("꺼짐", "Off")}
            </GameButton>
          </View>
          <View style={styles.list}>
            {(
              [
                ["stats", t("기니의 발자취", "Gini's Footprints")],
                ["guide", t("게임 가이드", "Game Guide")],
                ["backup", t("세이브 백업", "Save Backup")],
                ["credits", t("크레딧", "Credits")],
                ["business", t("사업자 정보", "Business Information")],
              ] as const
            ).map(([page, label]) => (
              <GameButton
                key={page}
                variant="cream"
                onPress={() => {
                  onOpenPage(page);
                  onClose();
                }}
                style={styles.button}
              >
                {label}
              </GameButton>
            ))}
            <GameButton
              variant="cream"
              onPress={() => {
                onOpenWhatsNew();
                onClose();
              }}
              style={styles.button}
            >
              {t("업데이트 소식", "What's New")}
            </GameButton>
            <GameButton
              variant="cream"
              onPress={() => {
                onReplayTutorial();
                onClose();
              }}
              style={styles.button}
            >
              {t("튜토리얼 다시 보기", "Replay Tutorial")}
            </GameButton>
            <GameButton
              variant="cream"
              onPress={() => {
                onOpenComics();
                onClose();
              }}
              style={styles.button}
            >
              {t("만화 다시 보기 (추억 앨범)", "Rewatch Comics (Memory Album)")}
            </GameButton>
            <GameButton variant="red" onPress={onResetRequest} style={styles.button}>
              {t("세이브 초기화", "Reset Save")}
            </GameButton>
            {/* Cheats for testing: only in development builds (__DEV__), never in a release. */}
            {__DEV__ && (
              <>
                <Text style={styles.devLabel}>{t("개발용", "Dev")}</Text>
              <GameButton
                variant="green"
                onPress={() => {
                  onSkipToBoss();
                  onClose();
                }}
                style={styles.button}
              >
                {t("보스로 바로 가기", "Skip to Boss")}
              </GameButton>
              <GameButton
                variant="green"
                onPress={() => {
                  onSpawnGoldenMini();
                  onClose();
                }}
                style={styles.button}
              >
                {t("황금 중간보스 소환", "Spawn Golden Mid-Boss")}
              </GameButton>
              <GameButton
                variant="green"
                onPress={() => {
                  onKillEnemy();
                  onClose();
                }}
                style={styles.button}
              >
                {t("몹 즉사", "Instant-Kill Mob")}
              </GameButton>
              <GameButton
                variant="green"
                onPress={() => {
                  onAddLevels();
                  onClose();
                }}
                style={styles.button}
              >
                {t("+50레벨", "+50 Levels")}
              </GameButton>
              <GameButton
                variant="green"
                onPress={() => {
                  onUnlockAllStages();
                  onClose();
                }}
                style={styles.button}
              >
                {t("맵 다 깨기", "Clear Whole Map")}
              </GameButton>
              <GameButton
                variant="green"
                onPress={() => {
                  onAddGems();
                  onClose();
                }}
                style={styles.button}
              >
                {t("보석 +10000", "+10000 Gems")}
              </GameButton>
              <GameButton
                variant="green"
                onPress={() => {
                  onUnlockAllOutfits();
                  onClose();
                }}
                style={styles.button}
              >
                {t("동료 다 해금", "Unlock All Companions")}
              </GameButton>
              <GameButton
                variant="green"
                onPress={() => {
                  onOpenLoopBox();
                  onClose();
                }}
                style={styles.button}
              >
                {t("기니상자 열기", "Open Gini Box")}
              </GameButton>
              <GameButton
                variant="green"
                onPress={() => {
                  onUnlockAllComics();
                  onClose();
                }}
                style={styles.button}
              >
                {t("만화 다 열기", "Unlock All Comics")}
              </GameButton>
              <GameButton variant="green" onPress={launchAdTestSuite} style={styles.button}>
                광고 테스트 스위트 (가짜 광고만, 안전함)
              </GameButton>
              </>
            )}
          </View>
          </FadedScroll>
          <GameButton
            variant="beige"
            onPress={() => {
              playSfx("uiClick");
              onClose();
            }}
            style={styles.closeButton}
          >
            {t("닫기", "Close")}
          </GameButton>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  devLabel: { marginTop: 6, textAlign: "center", fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.muted, letterSpacing: 2 },
  backdrop: {
    flex: 1,
    padding: 22,
    paddingHorizontal: 14,
    justifyContent: "center",
    backgroundColor: "#263024cf",
  },
  // Hangs off the panel's top-right corner.
  close: { position: "absolute", top: -10, right: -8, zIndex: 2 },
  closePressed: { transform: [{ scale: 0.9 }] },
  closeIcon: { width: 36, height: 36 },
  panel: {
    maxHeight: "90%",
    paddingHorizontal: 34,
    paddingTop: 48,
    paddingBottom: 36,
    alignItems: "center",
  },
  scroll: { flexGrow: 0, alignSelf: "stretch" },
  scrollContent: { alignItems: "center" },
  closeButton: { marginTop: 14, minWidth: 120 },
  title: { fontSize: 19, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink, textAlign: "center" },
  sfxRow: {
    marginTop: 14,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  bgmRow: { marginTop: 10 },
  sfxLabel: { fontSize: 15, fontWeight: "700", fontFamily: fonts.bold, color: colors.ink },
  sliderWrap: { width: 140 },
  hapticButton: { minHeight: 28, paddingHorizontal: 16 },
  langRow: { flexDirection: "row", gap: 5 },
  langChip: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, backgroundColor: "#e4d6b8", borderWidth: 1.5, borderColor: colors.line },
  langChipActive: { backgroundColor: colors.green },
  langChipText: { fontSize: 11, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink },
  langChipTextActive: { color: colors.cream },
  hapticButtonText: { fontSize: 11 },
  list: { marginTop: 16, width: "100%", gap: 8 },
  button: { width: "100%" },
});
