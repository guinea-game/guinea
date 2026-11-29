import { Image, Pressable, StyleSheet, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { Text } from "./GameText";
import { Panel } from "./NineSlice";
import { kit } from "../assets";
import { colors, fonts } from "../theme";
import { t } from "../i18n";

// Floating pill at the bottom-left: after a tag jumped somewhere (a 일일 의뢰 dish to the
// kitchen, a 연구소 dish to the kitchen, a recipe's ingredient to the codex), it offers the way
// back to where you were — that page's icon and name. Tapping it returns; the × drops it.
export function ReturnPill({ icon, label, onReturn, onDismiss }: { icon: number; label: string; onReturn: () => void; onDismiss: () => void }) {
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Pressable
        onPress={onReturn}
        accessibilityRole="button"
        accessibilityLabel={t(`${label}(으)로 돌아가기`, `Back to ${t(label)}`)}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        <Panel slice={kit.buttonGreen} scale={0.5} style={styles.pill}>
          <Svg width={9} height={14} viewBox="0 0 9 14">
            <Polyline points="6.5,2 2,7 6.5,12" fill="none" stroke={colors.cream} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
          <Image source={icon} style={styles.icon} resizeMode="contain" />
          <Text style={styles.label} numberOfLines={1}>
            {t(label)}
          </Text>
          <Pressable onPress={onDismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("닫기", "Close")} style={styles.close}>
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </Panel>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 12, bottom: 10, zIndex: 40 },
  pressed: { transform: [{ scale: 0.95 }] },
  pill: { height: 40, flexDirection: "row", alignItems: "center", gap: 5, paddingLeft: 12, paddingRight: 8 },
  icon: { width: 26, height: 26 },
  label: { fontSize: 13, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },
  close: { marginLeft: 2, width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "#00000033" },
  closeText: { fontSize: 13, lineHeight: 15, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },
});
