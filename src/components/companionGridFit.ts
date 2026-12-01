import type { Outfit } from "../types";
import { getIdleScale } from "./CharacterSprite";

// Where each companion's drawing sits inside its 160px idle frame (frame 0), measured off the
// strips: left / right / top / bottom of the opaque pixels. The art is drawn at very different
// sizes per companion (a tiny 그냥기니 next to a wide 궁수기니), so the companion pickers fit
// each one into the same share of its box instead of showing the raw frames.
const FRAME = 160;
const BOUNDS: Record<Outfit, { x0: number; x1: number; y0: number; y1: number }> = {
  default: { x0: 15, x1: 142, y0: 32, y1: 143 },
  explorerHamster: { x0: 18, x1: 142, y0: 17, y1: 143 },
  tetoGini: { x0: 14, x1: 146, y0: 17, y1: 143 },
  assassinGini: { x0: 12, x1: 149, y0: 26, y1: 135 },
  egenGini: { x0: 7, x1: 153, y0: 49, y1: 144 },
  samuraiGini: { x0: 7, x1: 138, y0: 42, y1: 152 },
  chefGini: { x0: 26, x1: 133, y0: 39, y1: 148 },
  boxerGini: { x0: 23, x1: 148, y0: 35, y1: 147 },
  witchGini: { x0: 13, x1: 144, y0: 13, y1: 143 },
  cowboyGini: { x0: 13, x1: 146, y0: 24, y1: 151 },
  transparentGini: { x0: 15, x1: 142, y0: 32, y1: 143 },
  nurseGini: { x0: 29, x1: 136, y0: 26, y1: 136 },
  archerGini: { x0: 13, x1: 150, y0: 13, y1: 149 },
  detectiveGini: { x0: 25, x1: 144, y0: 12, y1: 148 },
  plainGini: { x0: 44, x1: 128, y0: 46, y1: 132 },
  knightGini: { x0: 30, x1: 139, y0: 30, y1: 135 },
  sageGini: { x0: 39, x1: 135, y0: 32, y1: 132 },
};

// `scale`, `shiftX` and `shiftY` for CharacterSprite (final px, scaling about the box's bottom
// centre like the sprite itself): the drawing's longer side becomes `fill` of the box and it is
// centred in it (a name may overlap its feet).
// A few read small next to the rest at the same fit; this nudges them up (1 = as measured).
const BOOST: Partial<Record<Outfit, number>> = { egenGini: 1.1 };
// ...and some sit a little low in the box: raised by this share of it.
const LIFT: Partial<Record<Outfit, number>> = { egenGini: 0.05 };

export function gridSpriteFit(outfit: Outfit, size: number, fill = 0.92, centerY = 0.5) {
  const { x0, x1, y0, y1 } = BOUNDS[outfit];
  const unit = size / FRAME;
  const total = ((size * fill) / (Math.max(x1 - x0, y1 - y0) * unit)) * (BOOST[outfit] ?? 1);
  const centreX = ((x0 + x1) / 2) * unit;
  const centreY = ((y0 + y1) / 2) * unit;
  return {
    // CharacterSprite multiplies by the outfit's own idle correction, so take that out.
    scale: total / getIdleScale(outfit),
    shiftX: size / 2 - (size / 2 + (centreX - size / 2) * total),
    shiftY: size * (centerY - (LIFT[outfit] ?? 0)) - (size + (centreY - size) * total),
  };
}
