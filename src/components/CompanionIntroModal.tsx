import { useEffect } from "react";
import { Image, Modal, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { Text } from "./GameText";
import { CharacterSprite } from "./CharacterSprite";
import { APP_MAX_WIDTH, colors, fonts } from "../theme";
import { companionHomeBackground, goldKit } from "../assets";
import { CompanionNameTag, type CompanionTag } from "./CompanionNameTag";
import { NineSlice } from "./NineSlice";
import { StrokedText } from "./StrokedText";
import { COMPANION_WALLPAPER_COLOR } from "./CompanionWallpaper";
import { SCENE_SPRITE, companionRoomLayout } from "../screens/CompanionsScreen";
import { playSfx, setBgmSuspended } from "../sound";
import type { Outfit } from "../types";
import { t } from "../i18n";

// The 동료 intro, a short cinematic with no buttons: the cottage illustration plays and zooms
// in through the door into black; then the room appears zoomed right in on the equipped
// companion standing on the rug, and pulls back out onto the real 동료 page (switched to
// underneath while the screen is black). Shown once — to a player who already has companions
// when they update ("update"), and to a new player when their first companion opens ("unlock").
const GIF_MS = 5040; // 42 frames x 120ms, played once.
const SWITCH_MS = 5300; // the screen is fully black: change to the 동료 tab underneath
const ZOOM = 1.6;
const TOTAL_MS = 8300;

export function CompanionIntroModal({ kind, outfit, tag, onSwitchTab, onDone }: { kind: "update" | "unlock"; outfit: Outfit; tag: CompanionTag; onSwitchTab: () => void; onDone: () => void }) {
  const topInset = useSafeAreaInsets().top;
  const { width, height } = useWindowDimensions();
  const sceneWidth = Math.min(width, APP_MAX_WIDTH);
  const layout = companionRoomLayout(sceneWidth, topInset);
  // Here the room fills the whole screen (nothing but the illustration, cropped at the sides),
  // so everything is placed by that scale rather than by the page's: the rug's centre is ~76% down
  // and ~49% across the picture, and the companion is drawn as much larger as the picture is.
  const roomHeight = Math.max(height, (sceneWidth * 1402) / 1122);
  const roomWidth = (roomHeight * 1122) / 1402;
  const roomLeft = (sceneWidth - roomWidth) / 2;
  const spriteSize = SCENE_SPRITE * (roomWidth / (sceneWidth * 1.03));
  const spriteLeft = roomLeft + roomWidth * 0.492 - spriteSize / 2;
  const spriteTop = roomHeight * 0.76 - spriteSize * 0.8;
  const originX = spriteLeft + spriteSize / 2;
  const originY = spriteTop + spriteSize * 0.6;
  const artHeight = (sceneWidth * 4) / 3;

  const black = useSharedValue(0);
  const room = useSharedValue(0);
  const zoom = useSharedValue(ZOOM);
  const caption = useSharedValue(0);
  const overlay = useSharedValue(1);
  useEffect(() => {
    black.value = withDelay(GIF_MS - 340, withTiming(1, { duration: 600 }));
    room.value = withDelay(SWITCH_MS, withTiming(1, { duration: 600 }));
    zoom.value = withDelay(6500, withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.cubic) }));
    overlay.value = withDelay(7800, withTiming(0, { duration: 450 }));
    // The soundtrack is the 5s of the source video, so it starts with the picture; the field
    // music rests meanwhile.
    setBgmSuspended(true);
    playSfx("companionIntro");
    const timers = [setTimeout(onSwitchTab, SWITCH_MS), setTimeout(onDone, TOTAL_MS)];
    // Fades the caption out as the zoom-out starts.
    caption.value = withDelay(SWITCH_MS + 400, withTiming(1, { duration: 400 }, () => {
      caption.value = withDelay(800, withTiming(0, { duration: 300 }));
    }));
    return () => {
      timers.forEach(clearTimeout);
      setBgmSuspended(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value }));
  const blackStyle = useAnimatedStyle(() => ({ opacity: black.value }));
  const roomStyle = useAnimatedStyle(() => ({ opacity: room.value, transform: [{ scale: zoom.value }], transformOrigin: [originX, originY, 0] }));
  const captionStyle = useAnimatedStyle(() => ({ opacity: caption.value }));

  return (
    <Modal visible animationType="none" transparent statusBarTranslucent onRequestClose={() => {}}>
      <Animated.View style={[styles.fill, overlayStyle]}>
        <View style={styles.fill}>
          <View style={[styles.stage, { width: sceneWidth }]}>
            <Image source={require("../../assets/modal/companion-home.gif")} style={{ position: "absolute", left: 0, top: (height - artHeight) / 2, width: sceneWidth, height: artHeight }} resizeMode="cover" />
            {/* Softens the picture's top and bottom edges into the black around it. */}
            <LinearGradient colors={["#000000", "#00000000"]} style={[styles.edge, { top: (height - artHeight) / 2 }]} pointerEvents="none" />
            <LinearGradient colors={["#00000000", "#000000"]} style={[styles.edge, { top: (height + artHeight) / 2 - 60 }]} pointerEvents="none" />
            <Animated.View style={[styles.fill, styles.blackCover, blackStyle]} pointerEvents="none" />
            <Animated.View style={[styles.fill, styles.room, roomStyle]} pointerEvents="none">
              <Image source={companionHomeBackground} style={{ position: "absolute", left: roomLeft, top: 0, width: roomWidth, height: roomHeight }} resizeMode="cover" />
              <View style={{ position: "absolute", left: spriteLeft, top: spriteTop }}>
                <CharacterSprite outfit={outfit} animation="idle" size={spriteSize} restartKey={outfit} />
              </View>
              <CompanionNameTag tag={tag} plateTop={layout.plateTop} barTop={layout.barTop} withBar={false} />
            </Animated.View>
            {/* A gold-trimmed plaque over the zoomed-in companion. */}
            <Animated.View style={[styles.captionWrap, { top: topInset + 56 }, captionStyle]} pointerEvents="none">
              <View style={styles.plaque}>
                <NineSlice slice={goldKit.plaque} scale={0.62} />
                <StrokedText style={styles.caption} strokeColor="#fff4d6" strokeWidth={1}>
                  {kind === "update" ? t("동료 페이지가 새로워졌어요!", "The Companions page got an update!") : t("동료가 해금됐어요!", "Companions unlocked!")}
                </StrokedText>
                <Text style={styles.captionSub}>
                  {kind === "update" ? t("새 단장을 마친 집에서 만나 보세요", "Meet them in their freshly done-up home") : t("함께 싸울 새 친구들이 기다려요", "New friends are ready to fight beside you")}
                </Text>
              </View>
            </Animated.View>
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  stage: { flex: 1, alignSelf: "center", backgroundColor: "#000", overflow: "hidden" },
  edge: { position: "absolute", left: 0, right: 0, height: 60 },
  blackCover: { backgroundColor: "#000" },
  room: { backgroundColor: COMPANION_WALLPAPER_COLOR },
  captionWrap: { position: "absolute", left: 0, right: 0, alignItems: "center", paddingHorizontal: 20 },
  plaque: { minWidth: 250, alignItems: "center", paddingTop: 22, paddingBottom: 20, paddingHorizontal: 40 },
  caption: { fontSize: 20, fontWeight: "900", fontFamily: fonts.bold, color: "#8a4a14", textAlign: "center" },
  captionSub: { marginTop: 3, fontFamily: fonts.light, letterSpacing: -0.36, fontSize: 12, color: colors.brown, textAlign: "center" },
});
