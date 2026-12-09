import { useEffect, useState, type ReactNode } from "react";
import { Image, Platform, Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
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
import { creamSlices, currencyImages, goldKit, kitImages, merchantImages, uiImages } from "../assets";
import { NineSlice, Panel } from "../components/NineSlice";
import { ShopHero, useShopTalk } from "../components/ShopScene";
import { IconCaption } from "../components/IconCaption";
import { GiniBoxModal } from "../components/GiniBoxModal";
import { formatGameNumber } from "../state/gameMath";
import { AD_GEMS_REWARD, GEM_BOX_PRICE, GOLD_PACK_GEM_COST, SHOP_ADS_PER_DAY, type UseGameState } from "../state/useGameState";
import { BOX_RESCUE_OUTFITS } from "../state/unlocks";
import { getGemPacks, getRemoveAdsProduct, initIap, purchaseGemPack, purchaseRemoveAds, subscribeGemPacks, subscribeRemoveAdsProduct, type GemPackInfo, type RemoveAdsInfo } from "../iap";
import type { GemPackSku } from "../state/iapCatalog";
import { t } from "../i18n";

type AdKind = "gems" | "gold";
type PackKind = "gem" | "gold";
// Gem packs are real purchases (`sku` ties them to a store product, see src/iap). Gold packs
// are bought with gems instead — `gemCost` is their flat price; the gold they actually pay is
// computed live (see goldPackAmount), scaled to the current stage, not stored here.
type Pack = { tier: number; name: string; amount?: string; sku?: GemPackSku; gemCost?: number };

// Module-level consts stay Korean; the EN tables below are read via t(ko, en) at render time
// so the language toggle stays reactive.
const PACKS: Record<PackKind, Pack[]> = {
  gem: [
    { tier: 2, name: "보석 한 줌", amount: "보석 300", sku: "gems_300" },
    { tier: 3, name: "보석 주머니", amount: "보석 1,000", sku: "gems_1000" },
    { tier: 4, name: "보석 상자", amount: "보석 3,000", sku: "gems_3000" },
    { tier: 5, name: "보석 수레", amount: "보석 10,000", sku: "gems_10000" },
  ],
  gold: [
    { tier: 2, name: "골드 한 줌", gemCost: GOLD_PACK_GEM_COST[0] },
    { tier: 3, name: "골드 주머니", gemCost: GOLD_PACK_GEM_COST[1] },
    { tier: 4, name: "골드 자루", gemCost: GOLD_PACK_GEM_COST[2] },
    { tier: 5, name: "골드 수레", gemCost: GOLD_PACK_GEM_COST[3] },
  ],
};
const PACKS_EN: Record<PackKind, { name: string; amount?: string }[]> = {
  gem: [
    { name: "A Handful of Gems", amount: "300 Gems" },
    { name: "A Pouch of Gems", amount: "1,000 Gems" },
    { name: "A Box of Gems", amount: "3,000 Gems" },
    { name: "A Cart of Gems", amount: "10,000 Gems" },
  ],
  gold: [{ name: "A Handful of Gold" }, { name: "A Pouch of Gold" }, { name: "A Sack of Gold" }, { name: "A Cart of Gold" }],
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
  gem: { pose: merchantImages.gem, line: "반짝반짝 보석, 마음에 드는 걸로 골라봐요!" },
  gold: { pose: merchantImages.gold, line: "묵직한 골드, 보석으로 바꿔가요!" },
};
const TAB_TALK_EN: Record<PackKind, string> = {
  gem: "Sparkly gems — pick the one you like!",
  gold: "Heavy gold — trade your gems for it!",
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

  // Real-money gem packages: connect once, keep their store prices live, and track which one
  // (if any) is mid-purchase so its button can't be double-tapped. Gems themselves are credited
  // by useGameState's own delivery subscription, not from here.
  const [gemProducts, setGemProducts] = useState<GemPackInfo[]>(getGemPacks());
  const [purchasing, setPurchasing] = useState<GemPackSku | null>(null);
  useEffect(() => {
    initIap();
    return subscribeGemPacks(() => setGemProducts(getGemPacks()));
  }, []);
  const buyGemPack = async (sku: GemPackSku) => {
    if (purchasing) return;
    setPurchasing(sku);
    const result = await purchaseGemPack(sku);
    setPurchasing(null);
    if (result === "bought") {
      say(merchantImages.gem, t("고마워요! 보석을 챙겨 드렸어요.", "Thank you! Your gems are on the way."));
    } else if (result === "failed") {
      say(merchantImages.gem, t("구매를 완료하지 못했어요. 잠시 후 다시 시도해 줘요.", "The purchase didn't go through. Please try again in a bit."));
    }
  };

  // 광고 제거: a single non-consumable purchase. Once owned (game.state.adsRemoved), every
  // "watch an ad for X" button in the game just hands its reward out with no ad (src/ads), and
  // this panel switches to a plain "already owned" notice instead of a buy button.
  const [removeAdsProduct, setRemoveAdsProduct] = useState<RemoveAdsInfo | null>(getRemoveAdsProduct());
  const [buyingRemoveAds, setBuyingRemoveAds] = useState(false);
  useEffect(() => {
    initIap();
    return subscribeRemoveAdsProduct(() => setRemoveAdsProduct(getRemoveAdsProduct()));
  }, []);
  const buyRemoveAds = async () => {
    if (buyingRemoveAds) return;
    setBuyingRemoveAds(true);
    const result = await purchaseRemoveAds();
    setBuyingRemoveAds(false);
    if (result === "bought") {
      say(merchantImages.wave, t("고마워요! 이제 광고 없이 즐길 수 있어요.", "Thank you! No more ads from here on."));
    } else if (result === "failed") {
      say(merchantImages.wave, t("구매를 완료하지 못했어요. 잠시 후 다시 시도해 줘요.", "The purchase didn't go through. Please try again in a bit."));
    }
  };

  const selectTab = (id: PackKind) => {
    setTab(id);
    say(TAB_TALK[id].pose, t(TAB_TALK[id].line, TAB_TALK_EN[id]));
  };

  // 기니상자: a standalone gem pull for a still-missing BOX_RESCUE_OUTFITS companion, sitting
  // in the scene next to the merchant — tap it to open a small menu, then useGameState's
  // buyGemBox hands off to GameScreen's global LoopBoxModal for the actual open/reveal.
  const [giniBoxMenuOpen, setGiniBoxMenuOpen] = useState(false);
  const remainingBoxOutfits = BOX_RESCUE_OUTFITS.filter((outfit) => !(game.state.purchasedOutfits ?? []).includes(outfit)).length;
  const buyGiniBoxWithGems = () => {
    setGiniBoxMenuOpen(false);
    game.buyGemBox();
  };
  // The first-install-only free pull (game.freeBoxOfferAvailable/watchAdForFreeBox): offered
  // from the same menu, one ad in place of the usual gem price.
  const [freeBoxAdOpen, setFreeBoxAdOpen] = useState(false);
  const watchAdForFreeBox = () => {
    setGiniBoxMenuOpen(false);
    setFreeBoxAdOpen(true);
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
          <Pressable
            onPress={() => setGiniBoxMenuOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={game.freeBoxOfferAvailable ? t("기니상자 열기, 무료 상자 받을 수 있음", "Open the Gini Box, a free box is waiting") : t("기니상자 열기", "Open the Gini Box")}
            style={({ pressed }) => [styles.giniBox, pressed && styles.pressed]}
          >
            <Image source={uiImages.guineaBox} style={styles.giniBoxIcon} />
            {/* The first-install free pull waiting to be claimed — same red-dot language the
                rest of the game uses for "something to collect" (bag full, unclaimed stars). */}
            {game.freeBoxOfferAvailable && <Image source={kitImages.dotRed} style={styles.giniBoxDot} />}
            <IconCaption offset={-8}>{t("기니상자", "Gini Box")}</IconCaption>
          </Pressable>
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

        {/* Paid packs live in the same big panel; gems cost real money, gold costs gems. */}
        <Text style={[styles.panelTitle, styles.packTitle]}>{t("재화 상품", "Currency Packages")}</Text>
        {tab === "gem" && Platform.OS === "web" && (
          <Text style={styles.notice}>{t("보석 구매는 앱에서 이용할 수 있어요.", "Gem purchases are available in the app.")}</Text>
        )}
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
          {PACKS[tab].map((pack, index) => {
            if (tab === "gold") {
              const cost = pack.gemCost!;
              const gold = game.goldPackAmount(index);
              const canAfford = game.state.gems >= cost;
              return (
                <Panel key={pack.tier} slice={creamSlices.cell} scale={0.3} style={styles.pack}>
                  <Image source={icons[pack.tier - 1]} style={styles.packIcon} />
                  <Text style={styles.packName}>{t(pack.name, PACKS_EN[tab][index].name)}</Text>
                  <View style={styles.amountPill}>
                    <Text style={styles.packAmount} numberOfLines={1} adjustsFontSizeToFit>
                      {t(`골드 ${formatGameNumber(gold)}`, `${formatGameNumber(gold)} Gold`)}
                    </Text>
                  </View>
                  <GoldButton
                    label={t(`보석 ${cost}개`, `${cost} Gems`)}
                    disabled={!canAfford}
                    onPress={() => {
                      if (game.buyGoldWithGems(index)) say(merchantImages.gold, t("고마워요! 골드 챙겨 드렸어요.", "Thanks! Your gold is ready."));
                    }}
                    accessibilityLabel={t(`${pack.name} 구매`, `Buy ${PACKS_EN[tab][index].name}`)}
                  />
                </Panel>
              );
            }
            const sku = pack.sku!;
            const product = gemProducts.find((item) => item.sku === sku);
            const onWeb = Platform.OS === "web";
            const label = onWeb
              ? t("앱에서 구매", "Buy in App")
              : purchasing === sku
                ? t("구매 중…", "Buying…")
                : (product?.priceLabel ?? t("불러오는 중…", "Loading…"));
            return (
              <Panel key={pack.tier} slice={creamSlices.cell} scale={0.3} style={styles.pack}>
                <Image source={icons[pack.tier - 1]} style={styles.packIcon} />
                <Text style={styles.packName}>{t(pack.name, PACKS_EN[tab][index].name)}</Text>
                <View style={styles.amountPill}>
                  <Text style={styles.packAmount} numberOfLines={1} adjustsFontSizeToFit>
                    {t(pack.amount!, PACKS_EN[tab][index].amount!)}
                  </Text>
                </View>
                <GoldButton
                  label={label}
                  disabled={onWeb || !product || purchasing !== null}
                  onPress={() => buyGemPack(sku)}
                  accessibilityLabel={t(`${pack.name} 구매`, `Buy ${PACKS_EN[tab][index].name}`)}
                />
              </Panel>
            );
          })}
        </View>
      </Section>

      {/* 광고 제거: one non-consumable purchase. Owned, every "광고 보기" button elsewhere just
          hands its reward out immediately — see showRewardedAd's adsRemoved short-circuit. */}
      <Section title={t("광고 제거", "Remove Ads")} style={[styles.freeSection, styles.removeAdsSection]}>
        {game.state.adsRemoved ? (
          <Text style={styles.removeAdsOwned}>{t("광고 없이 즐기고 있어요. 고마워요!", "You're enjoying the game ad-free. Thank you!")}</Text>
        ) : (
          <>
            <Text style={styles.removeAdsDesc}>
              {t(
                "한 번 구매하면 그 뒤로 모든 광고가 사라져요. 배속·보석 받기 같은 '광고 보기' 버튼도 광고 없이 바로 눌러서 받을 수 있어요.",
                "Buy once and every ad is gone for good — buttons like 2x speed or claiming gems work instantly, no ad required.",
              )}
            </Text>
            {Platform.OS === "web" && <Text style={styles.notice}>{t("구매는 앱에서 이용할 수 있어요.", "Purchases are available in the app.")}</Text>}
            <GoldButton
              label={
                Platform.OS === "web"
                  ? t("앱에서 구매", "Buy in App")
                  : buyingRemoveAds
                    ? t("구매 중…", "Buying…")
                    : (removeAdsProduct?.priceLabel ?? t("불러오는 중…", "Loading…"))
              }
              disabled={Platform.OS === "web" || !removeAdsProduct || buyingRemoveAds}
              onPress={buyRemoveAds}
              accessibilityLabel={t("광고 제거 구매", "Buy Remove Ads")}
            />
          </>
        )}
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

      {giniBoxMenuOpen && (
        <GiniBoxModal
          gems={game.state.gems}
          gemPrice={GEM_BOX_PRICE}
          hasStock={remainingBoxOutfits > 0}
          remaining={remainingBoxOutfits}
          freeOfferAvailable={game.freeBoxOfferAvailable}
          onWatchAd={watchAdForFreeBox}
          onBuyGems={buyGiniBoxWithGems}
          onClose={() => setGiniBoxMenuOpen(false)}
        />
      )}

      {freeBoxAdOpen && (
        <RewardedAdModal
          message={t(
            "대신 섭섭하지 않게 무료 기니상자는 그대로 열어드릴게요.",
            "No hard feelings — you'll still get the free Gini Box either way.",
          )}
          claimLabel={t("무료 상자 열기", "Open the Free Box")}
          onClaim={() => {
            game.watchAdForFreeBox();
            setFreeBoxAdOpen(false);
          }}
          onCancel={() => setFreeBoxAdOpen(false)}
        />
      )}

      {/* 전자상거래법상 사업자 정보 고지 — 버튼 없이, 눈에 띄지 않는 작은 글씨로 페이지 맨 아래에만. */}
      <Text style={styles.businessInfo}>
        상호: 삼이이 · 대표자: 김성일 · 사업자등록번호: 621-29-02067{"\n"}
        사업장 소재지: 전남광주통합특별시 북구 천지인로 59-1{"\n"}
        업태/종목: 정보통신업 / 모바일 게임 소프트웨어 개발 및 공급업
      </Text>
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
  // Bottom-centre of the scene — clear of the keeper (bottom-left) and its speech bubble (top,
  // see ShopScene's bare-mode layout). Centred via left: 50% + a negative half-width margin
  // (the usual RN trick for centering an absolutely positioned view of a known width).
  giniBox: { position: "absolute", left: "50%", marginLeft: -38, bottom: 10, width: 76, alignItems: "center" },
  giniBoxIcon: { width: 64, height: 64, resizeMode: "contain" },
  giniBoxDot: { position: "absolute", top: 2, right: 10, width: 16, height: 16 },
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

  removeAdsSection: { alignItems: "center" },
  removeAdsDesc: { marginBottom: 14, fontFamily: fonts.light, letterSpacing: -0.36, fontSize: 13, lineHeight: 18, color: colors.brown, textAlign: "center" },
  removeAdsOwned: { fontSize: 14, fontWeight: "800", fontFamily: fonts.bold, color: colors.green, textAlign: "center" },

  // Deliberately tiny and low-contrast (not colors.brown/ink) — a legal footnote, not something
  // meant to draw the eye the way the rest of this page does.
  businessInfo: { marginTop: 18, fontFamily: fonts.light, letterSpacing: -0.2, fontSize: 13, lineHeight: 17, color: "#b9ad99", textAlign: "center" },
});
