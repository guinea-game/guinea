import { Image, View, type ImageSourcePropType } from "react-native";

const LAYERS = 40;

// An image whose bottom `fade` px dissolve to transparent, letting whatever is behind show.
// RN has no mask, so the foot is built from stacked copies of the picture, each covering the
// stretch from the fade's start down to a different depth: the deeper, the fewer copies sit on
// it, so it gets steadily more see-through. (Cutting it into separate strips instead left
// hairline seams between them.) Copy j's opacity is chosen so that the stack at each depth
// adds up to a smootherstep dissolve.
export function FadingImage({ source, width, height, top = 0, fade }: { source: ImageSourcePropType; width: number; height: number; top?: number; fade: number }) {
  const total = height;
  if (fade <= 0) {
    // Nothing to dissolve: the picture, as it is.
    return (
      <View style={{ position: "absolute", left: 0, top, width, height, overflow: "hidden" }} pointerEvents="none">
        <Image source={source} style={{ width, height }} resizeMode="cover" />
      </View>
    );
  }
  const solid = total - fade;
  const picture = <Image source={source} style={{ width, height }} resizeMode="cover" />;
  const step = fade / LAYERS;
  // How opaque the picture should be at the middle of each band, from solid (0) to gone (1).
  const wanted = (band: number) => {
    const t = (band + 0.5) / LAYERS;
    // Smootherstep: gentler at both ends than smoothstep.
    return Math.max(0.01, 1 - t * t * t * (t * (t * 6 - 15) + 10));
  };
  return (
    <>
      <View style={{ position: "absolute", left: 0, top, width, height: solid, overflow: "hidden" }} pointerEvents="none">
        {picture}
      </View>
      {Array.from({ length: LAYERS }, (_, index) => {
        // What shows through all copies from this one's band downward is `wanted(index)`
        // opacity of picture; copies deeper than this band already supply `wanted(index + 1)`.
        const behind = index + 1 < LAYERS ? 1 - wanted(index + 1) : 1;
        const here = 1 - wanted(index);
        const opacity = Math.min(1, Math.max(0, 1 - here / behind));
        return (
          <View key={index} style={{ position: "absolute", left: 0, top: top + solid, width, height: (index + 1) * step, overflow: "hidden", opacity }} pointerEvents="none">
            <View style={{ position: "absolute", left: 0, top: -solid, width, height: total }}>{picture}</View>
          </View>
        );
      })}
    </>
  );
}
