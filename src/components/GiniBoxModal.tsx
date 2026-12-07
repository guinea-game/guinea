import { Modal, Pressable, StyleSheet, Image } from "react-native";
import { Text } from "./GameText";
import { colors, fonts } from "../theme";
import { ModalFrame } from "./ModalFrame";
import { GameButton } from "./GameButton";
import { uiImages } from "../assets";
import { t } from "../i18n";

// The shop's standalone gem pull for a still-missing 기니상자 companion (see useGameState's
// buyGemBox) — opened by tapping the box sitting in the shop scene. Hands off to GameScreen's
// existing LoopBoxModal for the actual open/reveal animation (this modal just closes once the
// purchase is kicked off).
export function GiniBoxModal({
  gems,
  gemPrice,
  hasStock,
  remaining,
  onBuyGems,
  onClose,
}: {
  gems: number;
  gemPrice: number;
  hasStock: boolean;
  // How many BOX_RESCUE_OUTFITS companions are still missing — the odds disclosure (1/N).
  remaining: number;
  onBuyGems: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.panel} onPress={(event) => event.stopPropagation()}>
          <ModalFrame />
          <Image source={uiImages.guineaBox} style={styles.icon} />
          <Text style={styles.title}>{t("기니상자", "Gini Box")}</Text>
          <Text style={styles.message}>
            {hasStock
              ? t(`아직 없는 동료 ${remaining}명 중 1명 (각 1/${remaining} 확률)`, `1 of ${remaining} still-missing companions (1/${remaining} odds each)`)
              : t("상자 동료를 모두 모았어요!", "You've collected every box companion!")}
          </Text>
          {hasStock && (
            <GameButton variant={gems >= gemPrice ? "gold" : "pillGray"} disabled={gems < gemPrice} onPress={onBuyGems} style={styles.button}>
              {t(`보석 ${gemPrice}개`, `${gemPrice} Gems`)}
            </GameButton>
          )}
          <GameButton variant="gray" onPress={onClose} style={styles.button}>
            {t("닫기", "Close")}
          </GameButton>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, padding: 22, paddingHorizontal: 14, justifyContent: "center", backgroundColor: "#263024cf" },
  panel: { paddingHorizontal: 34, paddingTop: 48, paddingBottom: 30, alignItems: "center" },
  icon: { width: 72, height: 72, resizeMode: "contain", marginBottom: 4 },
  title: { fontSize: 19, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink, textAlign: "center" },
  message: { fontFamily: fonts.light, letterSpacing: -0.36, marginTop: 8, fontSize: 12, color: colors.brown, textAlign: "center", lineHeight: 16 },
  button: { marginTop: 16, minWidth: 180 },
});
