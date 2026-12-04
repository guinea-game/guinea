import { View } from "react-native";
import { SpriteStrip } from "./SpriteStrip";
import { spriteSheets, plainGiniAwakenSprites, FRAME_SIZE } from "../assets";
import type { Outfit, PlayerAnimation } from "../types";

// Ported verbatim from index.css .guinea-sprite.* animation-duration values. Shared by
// every outfit — only the frame art changes per outfit, not the timing.
const DURATIONS: Record<PlayerAnimation, number> = {
  idle: 425,
  attack: 230,
  critical: 240,
  win: 480,
};

// Per-outfit frame layout. The original "default" strip is a 5-frame sheet, and its
// critical strip is drawn at 320px per frame with the guinea pig small inside (leaving
// room for its slash/burst) — `scale` puts that back at idle size, feet and centre
// lined up. Later outfits (cropped from a plain 4-frame reference sheet) use the normal
// FRAME_SIZE for every animation and need no extra scale compensation.
// 셰프기니's 16 frames were cut at one shared scale (the frying-pan flame frames set it),
// so one factor brings every animation back to the other companions' size.
const CHEF_FIT = 1.16;
const CHEF_SCALE = { idle: CHEF_FIT, attack: CHEF_FIT, critical: CHEF_FIT, win: CHEF_FIT };
// 그냥기니의 레퍼런스 시트는 캐릭터가 칸 안에서 유독 작게 그려져 있어(다른 동료 대비 체감 왜소함),
// 다른 동료들 비율에 맞춰 키워준다.
const PLAIN_FIT = 1.35;
const PLAIN_SCALE = { idle: PLAIN_FIT, attack: PLAIN_FIT, critical: PLAIN_FIT, win: PLAIN_FIT };
// 각성(companionSkills.ts): the body itself measures almost the same as the untransformed
// reference sheet (≈83px vs ≈91px wide at the same 160px frame), but the spiky hair reaches
// almost to the top of the frame (bounding box ≈157px tall vs ≈85px) — reusing PLAIN_FIT
// as-is made the whole character loom nearly twice as tall. Scaled down so the
// hair-included silhouette comes out at roughly ×1.3 the normal pose's height instead
// (still reads as a dramatic power-up, not a jarring size jump) while the body itself stays
// close to its usual size.
const PLAIN_AWAKEN_FIT = 0.95;
// Each animation's awakened row sits noticeably lower in its own 160px frame than the
// matching untransformed plainGini row (measured bottommost opaque pixel, both sheets,
// frame 0): idle 131→158, attack 125→158, critical 121→157, win 124→158. offsetY (source
// frame px) pulls each back up by that difference so the feet don't jump when toggled.
const PLAIN_AWAKEN_CONFIG: Record<PlayerAnimation, { frameCount: number; frameSize: number; scale: number; offsetY?: number }> = {
  idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: PLAIN_AWAKEN_FIT, offsetY: -27 },
  attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: PLAIN_AWAKEN_FIT, offsetY: -33 },
  critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: PLAIN_AWAKEN_FIT, offsetY: -36 },
  win: { frameCount: 4, frameSize: FRAME_SIZE, scale: PLAIN_AWAKEN_FIT, offsetY: -34 },
};
// 간호사/기사/현자기니도 같은 이유로 체감상 작아서(각각 다른 레퍼런스지만 셋 다 다른 동료 대비
// 왜소함) 하나씩 키워준다 — 수치는 디자인 캐릭터(궁수/탐정 등)와 눈대중으로 맞춘 값.
const NURSE_FIT = 1.2;
const NURSE_SCALE = { idle: NURSE_FIT, attack: NURSE_FIT, critical: NURSE_FIT, win: NURSE_FIT };
const KNIGHT_FIT = 1.25;
const KNIGHT_SCALE = { idle: KNIGHT_FIT, attack: KNIGHT_FIT, critical: KNIGHT_FIT, win: KNIGHT_FIT };
const SAGE_FIT = 1.3;
const SAGE_SCALE = { idle: SAGE_FIT, attack: SAGE_FIT, critical: SAGE_FIT, win: SAGE_FIT };

const CONFIG: Record<Outfit, Record<PlayerAnimation, { frameCount: number; frameSize: number; scale: number; offsetY?: number }>> = {
  // Redrawn as a 4x4 grid (one row per animation) holding a sword, matching every later
  // companion's 4-frame convention instead of the original 5-frame loaf-idle sheet.
  default: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
  },
  // This reference sheet draws attack/critical/win with an arm or prop flung out to the
  // side (plus a swirl/burst trailing it), so those frames needed extra side margin to
  // avoid clipping the effect — leaving the hamster itself smaller within the frame than
  // idle. Each `scale` below restores it to idle's on-screen size (128 / that frame's
  // actual content height, both measured when the strips were cropped).
  explorerHamster: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.42 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.45 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.14 },
  },
  tetoGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.56 },
    // Reuses the attack strip verbatim — same frame layout/scale, not just the same source.
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.56 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.04 },
  },
  // Regenerated three times: thinned too far + drifted front-facing, then fixed both but
  // still read as a bit thin, then redone once more with a bold ~4-5px outline and
  // per-cell adaptive cropping (not assumed-centered) — verified clip-free frame by frame.
  // offsetY re-measured off this pass's own foot-row (idle baseline 136; win's frames
  // already sit a bit lower than idle's, hence the negative value).
  assassinGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1, offsetY: 0 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1, offsetY: 5 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1, offsetY: 7 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1, offsetY: -7 },
  },
  egenGini: {
    idle: { frameCount: 3, frameSize: FRAME_SIZE, scale: 1.35 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.56 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.56 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.11 },
  },
  // Frames are lined up on the straw hat and the feet; the sword (attack) and red slash
  // (critical) needed a smaller fit, which these scales undo (idle × 1.25 / 1.37 / 0.95).
  samuraiGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.15 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.44 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1.58 },
    // The sheet's 4th win frame (turned away, bowing) was dropped.
    win: { frameCount: 3, frameSize: FRAME_SIZE, scale: 1.09 },
  },
  chefGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: CHEF_SCALE.idle },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: CHEF_SCALE.attack },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: CHEF_SCALE.critical },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: CHEF_SCALE.win },
  },
  // Cropped from a single even 4x4 reference grid with zero gap between rows — each row
  // needed a different vertical crop window (see _gen3/compose.ps1's per-row `shift`) to
  // dodge the neighbouring row's bleed, which left each animation's character sitting at
  // a different height in its own frame. `offsetY` (source frame px, FRAME_SIZE=160) is
  // measured straight off each strip's actual foot-row (idle's is the ground line) and
  // pushes attack/critical/win down to match it — but capped per animation at the largest
  // shift its OWN tallest frame can take without its feet/effects falling past y=160 and
  // getting clipped (a uniform shift sized only to frame 0 pushed other frames, whose pose
  // already reaches lower in their box, straight off the bottom). attack/critical's tallest
  // frames (bottomY=158) leave no safe headroom at all, so they stay unaligned rather than
  // clip; win's tallest frame (bottomY=120) had plenty of room for its full correction.
  boxerGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1, offsetY: 0 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1, offsetY: 0 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1, offsetY: 0 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1, offsetY: 28 },
  },
  witchGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
  },
  cowboyGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
  },
  // Reuses "default"'s own strips/layout verbatim (see assets.ts) — OPACITY below is what
  // actually makes it its own outfit.
  transparentGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
  },
  // 기니상자 전용 코스메틱 동료 3종 — 4프레임짜리 전용 스트립, 생성 시점부터 160px 기준으로
  // 크롭해서 추가 scale/offsetY 보정 없이 그대로 맞음.
  nurseGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: NURSE_SCALE.idle },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: NURSE_SCALE.attack },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: NURSE_SCALE.critical },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: NURSE_SCALE.win },
  },
  archerGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
  },
  detectiveGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: 1 },
  },
  plainGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: PLAIN_SCALE.idle },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: PLAIN_SCALE.attack },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: PLAIN_SCALE.critical },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: PLAIN_SCALE.win },
  },
  knightGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: KNIGHT_SCALE.idle },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: KNIGHT_SCALE.attack },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: KNIGHT_SCALE.critical },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: KNIGHT_SCALE.win },
  },
  sageGini: {
    idle: { frameCount: 4, frameSize: FRAME_SIZE, scale: SAGE_SCALE.idle },
    attack: { frameCount: 4, frameSize: FRAME_SIZE, scale: SAGE_SCALE.attack },
    critical: { frameCount: 4, frameSize: FRAME_SIZE, scale: SAGE_SCALE.critical },
    win: { frameCount: 4, frameSize: FRAME_SIZE, scale: SAGE_SCALE.win },
  },
};

// Faded well below "default"'s full strength, but never all the way to 0 — fully invisible
// would make the companion impossible to confirm as equipped, select in a list, etc.
const OPACITY: Partial<Record<Outfit, number>> = {
  transparentGini: 0.38,
};

// The idle animation's own size correction, for callers that want to fit a drawing themselves.
export function getIdleScale(outfit: Outfit) {
  return CONFIG[outfit].idle.scale;
}

export function CharacterSprite({
  outfit,
  animation,
  size = 108,
  scale = 1,
  repeat = 1,
  restartKey,
  startFrame,
  tintColor,
  still,
  shiftX = 0,
  shiftY = 0,
  transformed = false,
}: {
  outfit: Outfit;
  animation: PlayerAnimation;
  size?: number;
  scale?: number;
  repeat?: number;
  restartKey?: string | number;
  startFrame?: number;
  // Flat recolor of every opaque pixel (e.g. "#000" for a locked companion's silhouette).
  tintColor?: string;
  // One frame held, no breathing (e.g. a companion standing at the 일일 의뢰 counter).
  still?: boolean;
  // Extra nudge in final px (after scaling), e.g. to centre a fitted drawing in its box.
  shiftX?: number;
  shiftY?: number;
  // 그냥기니's 각성 window (useGameState's companionPlainTransformed) — swaps to
  // plainGiniAwakenSprites instead of this outfit's normal strip. No-op for every other outfit.
  transformed?: boolean;
}) {
  const awakened = transformed && outfit === "plainGini";
  const source = awakened ? plainGiniAwakenSprites[animation] : spriteSheets.guinea[outfit][animation];
  const config = awakened ? PLAIN_AWAKEN_CONFIG[animation] : CONFIG[outfit][animation];
  // Converts a crop-correction offset expressed in source frame px (FRAME_SIZE=160) into
  // this instance's actual render px.
  const offsetYPx = (config.offsetY ?? 0) * (size / FRAME_SIZE);

  // Fixed-size wrapper + transform (not a bigger displaySize) keeps the layout box
  // constant across outfits, so siblings/containers don't reflow when a scaled outfit is equipped.
  return (
    <View
      style={{
        width: size,
        height: size,
        opacity: OPACITY[outfit] ?? 1,
        transform: [{ scale: scale * config.scale }, { translateX: shiftX / (scale * config.scale) }, { translateY: offsetYPx + shiftY / (scale * config.scale) }],
        transformOrigin: "50% 100%",
      }}
    >
      <SpriteStrip
        source={source}
        frameSize={config.frameSize}
        frameCount={config.frameCount}
        displaySize={size}
        durationMs={DURATIONS[animation]}
        mode={still ? "still" : animation === "idle" ? "loop" : "once"}
        repeat={repeat}
        restartKey={restartKey}
        startFrame={startFrame}
        tintColor={tintColor}
      />
    </View>
  );
}
