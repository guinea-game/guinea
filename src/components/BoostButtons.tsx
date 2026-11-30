import { Image, StyleSheet, View } from "react-native";
import { Text } from "./GameText";
import { fonts } from "../theme";
import { uiImages } from "../assets";
import { GameButton } from "./GameButton";
import { formatDuration } from "../state/buffs";
import { t } from "../i18n";

export type BoostKind = "speed" | "repeat";

// The ad boosts, small yellow buttons behind one ad clapper (they all come from an ad):
// 공격속도 2배 and 스테이지 반복. While one runs its button greys out and counts
// down in place of its second line.
export function BoostButtons({
  remainingMs,
  onWatchAd,
}: {
  remainingMs: Record<BoostKind, number>;
  onWatchAd: (kind: BoostKind) => void;
}) {
  const items: { kind: BoostKind; first: string; firstEn: string; second: string; secondEn: string }[] = [
    { kind: "speed", first: "공격속도", firstEn: "Atk Spd", second: "2배", secondEn: "2x" },
    { kind: "repeat", first: "스테이지", firstEn: "Stage", second: "반복", secondEn: "Repeat" },
  ];
  return (
    <View style={styles.row}>
      <Image source={uiImages.adClapper} style={styles.adIcon} accessibilityLabel={t("광고", "Ad")} />
      {items.map((item) => {
        const active = remainingMs[item.kind] > 0;
        return (
          <GameButton
            key={item.kind}
            variant={active ? "gray" : "gold"}
            disabled={active}
            onPress={() => onWatchAd(item.kind)}
            accessibilityLabel={t(`광고 보고 ${item.first} ${item.second}`, `Watch an ad: ${item.firstEn} ${item.secondEn}`)}
            style={styles.button}
          >
            <View style={styles.stack}>
              <Text style={styles.first}>{t(item.first, item.firstEn)}</Text>
              <Text style={styles.second}>{active ? formatDuration(remainingMs[item.kind]) : t(item.second, item.secondEn)}</Text>
            </View>
          </GameButton>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 3 },
  // Clapper art is 219x256.
  adIcon: { width: 16, height: 19, resizeMode: "contain", marginRight: 1 },
  // Centred by measurement: the button art (btn-gold, 49px tall, drawn at 0.4 for its caps)
  // has its body running from just below the top outline to just above the bottom outline,
  // centred at the box's own middle (-0.2px), so the padding is symmetrical. Fixed height so
  // that middle doesn't drift with the text. The two label lines (14 + 15px) measured from the
  // font's ink (Maplestory Bold, hhea metrics) sit within 0.5px of their block's centre.
  button: { width: 54, height: 46, paddingHorizontal: 1, paddingTop: 7, paddingBottom: 7 },
  stack: { alignItems: "center" },
  first: { fontSize: 12, lineHeight: 14, fontWeight: "800", fontFamily: fonts.bold, color: "#4f463c" },
  second: { fontSize: 13, lineHeight: 15, fontWeight: "900", fontFamily: fonts.bold, color: "#2a2316" },
});
