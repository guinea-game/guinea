import { Image, Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { colors, fonts } from "../theme";
import { buttonImages, creamSlices, uiImages } from "../assets";
import { Panel } from "./NineSlice";
import { formatGameNumber } from "../state/gameMath";
import { useBumpOnChange, useRollingNumber } from "./motion";
import { tutorialRef } from "./tutorialTargets";
import { t } from "../i18n";

// Sized for a 7-character value (e.g. "12,345b") at full width; GameHeader passes a
// smaller `width` on narrow phones.
export const CHIP_WIDTH = 132;

// Gold and gems, each on the cream-06 frame with a "+" that jumps to the shop.
export function ResourceBar({
  gold,
  gems,
  onOpenShop,
  width = CHIP_WIDTH,
}: {
  gold: number;
  gems: number;
  // Left out where the shop is already on screen: no "+" then.
  onOpenShop?: () => void;
  width?: number;
}) {
  return (
    <View style={styles.bar}>
      <ResourceChip icon={uiImages.coin} value={gold} label={t("골드", "Gold")} targetId="header-gold" onPlus={onOpenShop} width={width} />
      <ResourceChip icon={uiImages.crystal} value={gems} label={t("보석", "Gems")} targetId="header-gems" onPlus={onOpenShop} width={width} />
    </View>
  );
}

function ResourceChip({
  icon,
  value,
  label,
  targetId,
  onPlus,
  width,
}: {
  icon: number;
  value: number;
  label: string;
  // Lets flying rewards (gems from a quest) aim at this chip's icon.
  targetId: string;
  onPlus?: () => void;
  width: number;
}) {
  // Text shrinks with the chip so 7 characters still fit on narrow screens.
  const k = Math.min(1, width / (onPlus ? CHIP_WIDTH : CHIP_WIDTH - 30));
  const fontSize = Math.round(13 * k * 10) / 10;
  const iconSize = Math.round(23 * k);
  const plusSize = Math.round(25 * k);
  // The number rolls to its new value; the icon hops on a gain and the number blinks red
  // on a spend.
  const shown = useRollingNumber(value);
  const { style: bumpStyle, direction } = useBumpOnChange(value);
  return (
    <Panel slice={creamSlices.row} scale={0.2} style={[styles.chip, { width }]}>
      <Animated.View ref={tutorialRef(targetId)} style={direction === "up" ? bumpStyle : undefined}>
        <Image source={icon} style={[styles.icon, { width: iconSize, height: iconSize }]} />
      </Animated.View>
      <Animated.Text style={[styles.value, { fontSize }, direction === "down" && styles.spent]} numberOfLines={1}>
        {formatGameNumber(shown)}
      </Animated.Text>
      {onPlus && (
        <Pressable
          onPress={onPlus}
          accessibilityRole="button"
          accessibilityLabel={t(`${label} 충전하러 상점 가기`, `Go to shop to get more ${label}`)}
          hitSlop={6}
          style={({ pressed }) => [styles.plus, pressed && styles.pressed]}
        >
          <Image source={buttonImages.plusGreen} style={{ width: plusSize, height: plusSize }} />
        </Pressable>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", gap: 6, minWidth: 0 },
  // Fixed width sized for a 7-character value (e.g. "12,345b") so the header never shifts
  // as numbers grow. The "+" sits inside the pill's right end.
  chip: { height: 34, paddingLeft: 6, paddingRight: 4, flexDirection: "row", alignItems: "center", gap: 5 },
  icon: { width: 18, height: 18, resizeMode: "contain" },
  value: { flex: 1, color: colors.ink, fontWeight: "900", fontFamily: fonts.bold, fontSize: 12 },
  spent: { color: colors.red },
  plus: {},
  pressed: { transform: [{ scale: 0.9 }] },
});
