import { useState, type ReactNode } from "react";
import { Image, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "../components/GameText";
import { APP_MAX_WIDTH, colors, fonts } from "../theme";
import { AdBadge } from "../components/AdBadge";
import { LinearGradient } from "expo-linear-gradient";
import { COMPANION_WALLPAPER_COLOR, CompanionWallpaper } from "../components/CompanionWallpaper";
import { FadingImage } from "../components/FadingImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ResourceBar } from "../components/ResourceBar";
import { GameButton } from "../components/GameButton";
import { RewardedAdModal } from "../components/RewardedAdModal";
import { creamSlices, currencyImages, goldKit, merchantImages } from "../assets";
import { NineSlice, Panel } from "../components/NineSlice";
import { ShopHero, useShopTalk } from "../components/ShopScene";
import { formatGameNumber } from "../state/gameMath";
import { AD_GEMS_REWARD, SHOP_ADS_PER_DAY, type UseGameState } from "../state/useGameState";
import { t } from "../i18n";

type AdKind = "gems" | "gold";
type PackKind = "gem" | "gold";
type Pack = { tier: number; name: string; amount: string };

// What the store will sell once payments open. Shown now so the shop isn't empty, but every
// one is locked behind the "추후 오픈" notice — nothing here can be bought yet. Module-level
// consts stay Korean; the EN tables below are read via t(ko, en) at render time so the
// language toggle stays reactive.
const PACKS: Record<PackKind, Pack[]> = {
  gem: [
    { tier: 2, name: "보석 한 줌", amount: "보석 300" },
    { tier: 3, name: "보석 주머니", amount: "보석 1,000" },
    { tier: 4, name: "보석 상자", amount: "보석 3,000" },
    { tier: 5, name: "보석 수레", amount: "보석 10,000" },
  ],
  gold: [
    { tier: 2, name: "골드 한 줌", amount: "몹 500마리분" },
    { tier: 3, name: "골드 주머니", amount: "몹 2,000마리분" },
    { tier: 4, name: "골드 자루", amount: "몹 6,000마리분" },
    { tier: 5, name: "골드 수레", amount: "몹 20,000마리분" },
  ],
};
const PACKS_EN: Record<PackKind, { name: string; amount: string }[]> = {
  gem: [
    { name: "A Handful of Gems", amount: "300 Gems" },
    { name: "A Pouch of Gems", amount: "1,000 Gems" },
    { name: "A Box of Gems", amount: "3,000 Gems" },
    { name: "A Cart of Gems", amount: "10,000 Gems" },
  ],
  gold: [
    { name: "A Handful of Gold", amount: "Worth 500 Mobs" },
    { name: "A Pouch of Gold", amount: "Worth 2,000 Mobs" },
    { name: "A Sack of Gold", amount: "Worth 6,000 Mobs" },
    { name: "A Cart of Gold", amount: "Worth 20,000 Mobs" },
  ],
};

const TABS: { id: PackKind; label: string }[] = [
  { id: "gem", label: "보석" },
  { id: "gold", label: "골드" },
];
const TAB_LABEL_EN: Record<PackKind, string> = { gem: "Gems", gold: "Gold" };

const GREETING = { pose: merchantImages.wave, line: "어서 와요! 광고 한 편이면 오늘 몫을 공짜로 챙겨 드려요." };
const GREETING_EN = "Welcome! Watch one ad and today's share is yours for free.";
// The merchant holds up whatever the open tab sells.
const TAB_TALK: Record<PackKind, { pose: number; line: string }> = {
  gem: { pose: merchantImages.gem, line: "반짝반짝 보석은 결제가 열리면 팔게요. 조금만 기다려 줘요!" },
  gold: { pose: merchantImages.gold, line: "묵직한 골드도 결제가 열리면 바로 내놓을게요!" },
};
const TAB_TALK_EN: Record<PackKind, string> = {
  gem: "I'll sell these sparkly gems once payments open. Just hang tight a bit longer!",
  gold: "I'll put out the heavy gold too, the moment payments open!",
};

// A titled section: one big cream panel (diamonds on its corners) with the title as its first
// line inside, then the content.
function Section({ title, style, children }: { title: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View style={[styles.panel, style]}>
      <NineSlice slice={goldKit.panel} scale={0.5} />
      <Text style={styles.panelTitle}>{title}</Text>
      {children}
    </View>
  );
}

// The game's usual button: bright gold (the ad-offer colour) when it can be pressed, grey pill when it can't.
function GoldButton({ label, disabled, onPress, accessibilityLabel }: { label: string; disabled?: boolean; onPress?: () => void; accessibilityLabel?: string }) {
  return (
    <GameButton variant={disabled ? "pillGray" : "gold"} disabled={disabled} onPress={onPress} accessibilityLabel={accessibilityLabel ?? label} style={styles.goldButton}>
      {label}
    </GameButton>
  );
}


const SCENE_EXTRA = 36;
// How much of the backdrop's foot dissolves into the wallpaper behind it.
const SCENE_FADE = 28;

export function ShopScreen({ game }: { game: UseGameState }) {
  const [watching, setWatching] = useState<AdKind | null>(null);
  const [tab, setTab] = useState<PackKind>("gem");
  const [pageHeight, setPageHeight] = useState(0);
  // The backdrop is sized to the screen (the app column is at most APP_MAX_WIDTH wide) and laid
  // out absolutely, so no parent padding or margin can leave a gap at its edges.
  const topInset = useSafeAreaInsets().top;
  const sceneWidth = Math.min(useWindowDimensions().width, APP_MAX_WIDTH);
  // A little taller than the backdrop's own shape, so the cream fade reaches down toward the
  // free-reward panel (the keeper and bubble stay where they were).
  const sceneHeight = (sceneWidth * 880) / 1168 + topInset + SCENE_EXTRA;
  const { talk, say } = useShopTalk({ ...GREETING, line: t(GREETING.line, GREETING_EN) });
  const reward = (kind: AdKind) =>
    kind === "gems"
      ? t(`보석 ${AD_GEMS_REWARD}개`, `${AD_GEMS_REWARD} Gems`)
      : t(`골드 ${formatGameNumber(game.adGoldReward)}`, `${formatGameNumber(game.adGoldReward)} Gold`);
  const icons = tab === "gem" ? currencyImages.gem : currencyImages.gold;

  const selectTab = (id: PackKind) => {
    setTab(id);
    say(TAB_TALK[id].pose, t(TAB_TALK[id].line, TAB_TALK_EN[id]));
  };

  return (
    <View style={styles.page} onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}>
      {/* The 동료 page's wallpaper under the page; the backdrop dissolves into it where it ends. */}
      {pageHeight > sceneHeight - SCENE_FADE && <CompanionWallpaper width={sceneWidth} top={sceneHeight - SCENE_FADE} height={pageHeight - (sceneHeight - SCENE_FADE)} />}
      {/* The backdrop runs edge to edge and up under the title, dissolving into the page colour
          just above the free-reward panel (like 일일 의뢰); the title, keeper and bubble sit on it. */}
      <View style={{ height: sceneHeight }} />
      <View style={[styles.scene, { width: sceneWidth, height: sceneHeight, paddingTop: 20 + topInset }]}>
        <FadingImage source={merchantImages.background} width={sceneWidth} height={sceneHeight} fade={SCENE_FADE} />
        <LinearGradient colors={["rgba(28, 16, 8, 0.95)", "rgba(28, 16, 8, 0.8)", "rgba(28, 16, 8, 0)"]} locations={[0, 0.6, 1]} style={styles.sceneTopWash} pointerEvents="none" />
        <View style={styles.titleRow}>
          <View style={styles.titleCopy}>
            <Text style={styles.kicker}>SHOP</Text>
            <Text style={styles.title}>{t("골목 상점", "Back-Alley Shop")}</Text>
          </View>
          <ResourceBar gold={game.state.gold} gems={game.state.gems} width={104} />
        </View>
        <View style={[StyleSheet.absoluteFill, { top: topInset, bottom: SCENE_EXTRA }]} pointerEvents="box-none">
          <ShopHero bare speaker={t("상인 기니", "Merchant Gini")} talk={talk} />
        </View>
      </View>

      {/* The one thing you can actually get here today. */}
      <Section title={t("오늘의 무료 보상", "Today's Free Reward")} style={styles.freeSection}>
        <View style={styles.freeRow}>
          {(["gems", "gold"] as const).map((kind) => {
            const left = game.shopAdsLeft[kind];
            return (
              <Panel key={kind} slice={creamSlices.cell} scale={0.3} style={styles.freeTile}>
                <Image source={kind === "gems" ? currencyImages.gem[1] : currencyImages.gold[1]} style={styles.freeIcon} />
                <View style={styles.amountPill}>
                  <Text style={styles.freeAmount} numberOfLines={1} adjustsFontSizeToFit>
                    {reward(kind)}
                  </Text>
                </View>
                <Text style={styles.freeLeft}>{t(`오늘 ${left}/${SHOP_ADS_PER_DAY}`, `Today ${left}/${SHOP_ADS_PER_DAY}`)}</Text>
                <View style={styles.freeButtonWrap}>
                  <GoldButton
                    label={left > 0 ? t("광고 보기", "Watch Ad") : t("내일 다시", "Try Tomorrow")}
                    disabled={left === 0}
                    onPress={() => setWatching(kind)}
                    accessibilityLabel={t(`광고 보고 ${reward(kind)} 받기`, `Watch an ad for ${reward(kind)}`)}
                  />
                  {left > 0 && <AdBadge />}
                </View>
              </Panel>
            );
          })}
        </View>

        {/* Paid packs live in the same big panel; payments aren't open yet. */}
        <Text style={[styles.panelTitle, styles.packTitle]}>{t("재화 상품", "Currency Packages")}</Text>
        <Text style={styles.notice}>{t("결제 시스템은 추후 오픈할 예정이에요.", "Payments will open in a future update.")}</Text>
        <View style={styles.tabs}>
          {TABS.map((item) => {
            const active = item.id === tab;
            return (
              <GameButton
                key={item.id}
                variant={active ? "green" : "cream"}
                onPress={() => selectTab(item.id)}
                accessibilityLabel={t(item.label, TAB_LABEL_EN[item.id])}
                style={styles.tab}
              >
                {t(item.label, TAB_LABEL_EN[item.id])}
              </GameButton>
            );
          })}
        </View>
        <View style={styles.grid}>
          {PACKS[tab].map((pack, index) => (
            <Panel key={pack.tier} slice={creamSlices.cell} scale={0.3} style={styles.pack}>
              <Image source={icons[pack.tier - 1]} style={styles.packIcon} />
              <Text style={styles.packName}>{t(pack.name, PACKS_EN[tab][index].name)}</Text>
              <View style={styles.amountPill}>
                <Text style={styles.packAmount} numberOfLines={1} adjustsFontSizeToFit>
                  {t(pack.amount, PACKS_EN[tab][index].amount)}
                </Text>
              </View>
              <GoldButton label={t("추후 오픈", "Coming Soon")} disabled />
            </Panel>
          ))}
        </View>
      </Section>

      {watching && (
        <RewardedAdModal
          message={t(`대신 섭섭하지 않게 ${reward(watching)}는 그대로 챙겨드릴게요.`, `No hard feelings — you'll still get ${reward(watching)} either way.`)}
          claimLabel={t(`${reward(watching)} 받기`, `Claim ${reward(watching)}`)}
          onClaim={() => {
            game.watchShopAd(watching);
            say(merchantImages.wave, t(`${reward(watching)} 여기 있어요. 내일 또 와요!`, `Here's your ${reward(watching)}. Come back tomorrow!`));
            setWatching(null);
          }}
          onCancel={() => setWatching(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // marginBottom -12 pulls the page over GameScreen's contentContainer paddingBottom, so the wallpaper reaches the end of the scroll.
  page: { backgroundColor: COMPANION_WALLPAPER_COLOR, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 28, marginBottom: -12 },
  // Out past the page padding on top and both sides; as tall as the backdrop is at full width.
  scene: { position: "absolute", top: 0, left: 0, overflow: "hidden", paddingHorizontal: 16 },
  // Explicit pixel size: percentages on native resolve against the padded content box and left a gap.
  sceneTopWash: { position: "absolute", top: 0, left: 0, right: 0, height: 170 },
  // Matches ShopTopBar's title block (no back arrow — this shop is a bottom tab of its own).
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titleCopy: {},
  kicker: { color: "#ffcf7a", fontWeight: "800", fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.5 },
  title: { fontSize: 20, fontWeight: "800", fontFamily: fonts.bold, color: colors.cream, letterSpacing: -0.5 },

  pressed: { transform: [{ scale: 0.96 }] },
  panel: { paddingTop: 26, paddingHorizontal: 22, paddingBottom: 24 },
  panelTitle: { alignSelf: "center", marginBottom: 12, fontSize: 17, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },

  freeSection: { marginTop: 6, marginBottom: 16 },
  freeRow: { flexDirection: "row", gap: 10 },
  freeTile: { flex: 1, alignItems: "center", paddingHorizontal: 8, paddingTop: 14, paddingBottom: 14, gap: 6 },
  freeIcon: { width: 72, height: 64, resizeMode: "contain" },
  amountPill: { alignSelf: "stretch", alignItems: "center", paddingHorizontal: 4 },
  freeAmount: { fontSize: 14, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  freeLeft: { fontFamily: fonts.light, letterSpacing: -0.36, fontSize: 12, color: colors.muted },
  freeButtonWrap: { marginTop: 2 },
  goldButton: { minWidth: 104, paddingHorizontal: 16 },
  goldButtonText: { fontSize: 14, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },

  tabs: { flexDirection: "row", gap: 6, paddingHorizontal: 4, marginBottom: 14 },
  tab: { width: 76 },

  packTitle: { marginTop: 20, marginBottom: 4 },
  notice: { alignSelf: "center", marginBottom: 10, fontFamily: fonts.light, letterSpacing: -0.39, fontSize: 13, color: colors.brown, textAlign: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  pack: { flexBasis: "46%", flexGrow: 1, alignItems: "center", paddingHorizontal: 8, paddingTop: 12, paddingBottom: 12, gap: 6 },
  packIcon: { width: 56, height: 50, resizeMode: "contain", opacity: 0.9 },
  packName: { fontSize: 15, fontWeight: "900", fontFamily: fonts.bold, color: colors.ink },
  packAmount: { fontSize: 12, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink },
});
