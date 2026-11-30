import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type TextStyle } from "react-native";
import { Text } from "./GameText";

// Fakes CSS `-webkit-text-stroke` (not supported by RN Text) with eight copies around the
// glyph. Diagonals are shortened to a true circular radius: using the same x/y distance
// there made the corners extend farther than the sides and read as stray square pixels.
const DIAGONAL = Math.SQRT1_2;
const OFFSETS: [number, number][] = [
  [0, -1], [DIAGONAL, -DIAGONAL],
  [1, 0], [DIAGONAL, DIAGONAL],
  [0, 1], [-DIAGONAL, DIAGONAL],
  [-1, 0], [-DIAGONAL, -DIAGONAL],
];

export function StrokedText({
  children,
  style,
  strokeColor,
  strokeWidth = 1,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  strokeColor: string;
  strokeWidth?: number;
}) {
  return (
    <View style={styles.wrap}>
      {OFFSETS.map(([dx, dy]) => (
        <Text
          key={`${dx}-${dy}`}
          // Pin both edges so each layer is exactly as wide as the real text — with only
          // `left`, web can shrink-wrap an absolute layer and wrap it into a block below.
          style={[style, styles.layer, { color: strokeColor, left: dx * strokeWidth, right: -dx * strokeWidth, top: dy * strokeWidth }]}
        >
          {children}
        </Text>
      ))}
      <Text style={style}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "relative" },
  layer: { position: "absolute" },
});
