import { Image, StyleSheet, View } from "react-native";
import { companionHomePattern } from "../assets";

// The wallpaper's average colour: the page's background under it.
export const COMPANION_WALLPAPER_COLOR = "#fcd09a";
const TILE_ASPECT = 947 / 900;

// The 동료 page's paw / compass / map wallpaper, enlarged past the screen width and stacked
// downward from `top` for `height`. It starts behind the foot of the room illustration, which
// dissolves (see FadingImage) to show it, so the picture melts straight into the pattern.
export function CompanionWallpaper({ width, top, height }: { width: number; top: number; height: number }) {
  const tileWidth = width * 1.5;
  const tileHeight = tileWidth * TILE_ASPECT;
  const count = Math.max(1, Math.ceil(height / tileHeight));
  return (
    <View style={[styles.wrap, { top, width, height }]} pointerEvents="none">
      {Array.from({ length: count }, (_, index) => (
        <Image key={index} source={companionHomePattern} style={{ position: "absolute", left: -(tileWidth - width) / 2, top: index * tileHeight, width: tileWidth, height: tileHeight }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, overflow: "hidden" },
});
