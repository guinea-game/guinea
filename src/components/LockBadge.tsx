import { Image, StyleSheet, View } from "react-native";
import { icons } from "../assets";

// The gold padlock pinned to the corner of a locked companion/skill icon.
export function LockBadge() {
  return (
    <View style={styles.badge} pointerEvents="none">
      <Image source={icons.lock} style={styles.image} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: "absolute", right: -4, bottom: -4, width: 24, height: 28 },
  image: { width: 24, height: 28, resizeMode: "contain" },
});
