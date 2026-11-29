import { useRef, useState } from "react";
import { Image, ImageBackground, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../components/GameText";
import { SearchBox } from "../components/SearchBox";
import { matchesSearch } from "../state/search";
import { colors, fonts } from "../theme";
import { chef, grandma, shopImages, shopKit } from "../assets";
import { GameButton } from "../components/GameButton";
import Animated from "react-native-reanimated";
import { launchFlight } from "../components/FlightLayer";
import { measureTarget, tutorialRef } from "../components/tutorialTargets";
import { useBumpOnChange, useShake } from "../components/motion";
import { Panel } from "../components/NineSlice";
import { ShopHero, ShopTopBar, useShopTalk } from "../components/ShopScene";
import { applyDiscount, getGroceryPrice, GROCERY, isGroceryAvailable, type GroceryCategory } from "../state/grocery";
import { getItemQuantity, ITEM_IMAGES } from "../state/recipes";
import { CoinPrice } from "../components/CoinPrice";
import type { GameState } from "../types";
import { t } from "../i18n";

type Filter = "all" | GroceryCategory;

// Module-level consts stay Korean — t() runs at render/call time against these (see
// TAB_LABEL_EN/TAB_LINES_EN below), not at module load, so the language toggle stays reactive.
const TABS: { id: Filter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "vegetable", label: "채소" },
  { id: "fruit", label: "과일" },
  { id: "grain", label: "곡물" },
  { id: "nut", label: "견과" },
  { id: "farm", label: "농장" },
  { id: "meat", label: "고기" },
  { id: "seafood", label: "해산물" },
  { id: "special", label: "특산" },
];
const TAB_LABEL_EN: Record<Filter, string> = {
  all: "All",
  vegetable: "Veggies",
  fruit: "Fruit",
  grain: "Grains",
  nut: "Nuts",
  farm: "Farm",
  meat: "Meat",
  seafood: "Seafood",
  special: "Special",
};

const GREETING = { pose: grandma.happy, line: "어서 오렴! 오늘 들어온 재료가 아주 싱싱하단다." };
const GREETING_EN = "Welcome in! Today's ingredients are nice and fresh.";
const TAB_LINES: Record<Filter, string> = {
  all: GREETING.line,
  vegetable: "채소는 오늘 아침 밭에서 바로 따왔지.",
  farm: "계란이랑 우유는 새벽에 받아왔단다.",
  meat: "고기는 귀한 거라 값이 좀 나간단다.",
  fruit: "남쪽 정글에서 온 과일이란다. 달달하지?",
  grain: "햅쌀이랑 잡곡이란다. 꼭꼭 씹어 먹으면 든든하지.",
  nut: "고소한 견과는 한 줌만 먹어도 힘이 난단다.",
  seafood: "항구에서 막 들어온 해산물이야. 비린내 안 나지?",
  special: "젤리랑 열매는 몬스터한테서나 나오는 귀한 거란다.",
};
const TAB_LINES_EN: Record<Filter, string> = {
  all: GREETING_EN,
  vegetable: "These vegetables were picked straight from the field this morning.",
  farm: "The eggs and milk came in at dawn.",
  meat: "Meat's precious, so it costs a bit more.",
  fruit: "This fruit's from the southern jungle. Sweet, isn't it?",
  grain: "Fresh rice and mixed grains. Chew them well and they'll really fill you up.",
  nut: "These savory nuts give you energy with just a handful.",
  seafood: "Seafood fresh off the boat from the harbor. Doesn't smell fishy, does it?",
  special: "Jellies and fruit like these only come from monsters — rare stuff.",
};

export function GroceryScreen({
  inventory,
  gold,
  onBuy,
  discount,
  stageNumber,
  priceStage,
  onBack,
  onOpenRecipes,
}: {
  // Which items are on the shelf (isGroceryAvailable) — the story stage reached this loop.
  stageNumber: number;
  // What they cost (getGroceryPrice) — never drops back down across a loop, see useGameState's
  // own priceStage.
  priceStage: number;
  inventory: GameState["inventory"];
  gold: number;
  onBuy: (name: string, price: number) => "ok" | "gold" | "full";
  // % off every price while a discount dish is running.
  discount: number;
  onBack: () => void;
  onOpenRecipes: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const { talk, say } = useShopTalk({ ...GREETING, line: t(GREETING.line, GREETING_EN) });

  const selectTab = (id: Filter) => {
    setFilter(id);
    say(grandma.menu, t(TAB_LINES[id], TAB_LINES_EN[id]));
  };

  // Returns the result so the card can react (shake on short gold).
  const buy = (name: string, price: number) => {
    const result = onBuy(name, price);
    if (result === "ok") {
      // Grandma hands it over: the item hops from her to its card.
      Promise.all([measureTarget("shop-keeper"), measureTarget(`grocery-${name}`)]).then(([from, to]) => {
        const image = ITEM_IMAGES[name];
        if (from && to && image !== undefined) launchFlight({ image, from, to, size: 30, duration: 460, arc: 50 });
      });
      say(grandma.wave, t(`${name} 하나 담아뒀단다. 맛있게 해먹으렴!`, `Packed away one ${t(name)}. Enjoy your meal!`));
    } else if (result === "full") {
      say(grandma.happy, t("가방이 꽉 찼구나. 가방을 좀 늘려서 오렴.", "Your bag's full. Come back after expanding it a bit."));
    } else {
      say(grandma.happy, t("어이쿠, 골드가 조금 모자라구나.", "Oops, you're a little short on gold."));
    }
    return result;
  };

  // Typing searches every category at once, so a tab can't hide what you're looking for.
  const [query, setQuery] = useState("");
  const items = GROCERY.filter((item) => isGroceryAvailable(item.name, stageNumber)).filter((item) => (query.trim() ? matchesSearch(query, item.name) : filter === "all" || item.category === filter));

  return (
    <View style={styles.page}>
      <ShopTopBar kicker="GROCERY" title={t("할머니 식료품점", "Grandma's Grocery")} gold={gold} onBack={onBack} backLabel={t("부엌으로 돌아가기", "Back to Kitchen")}
        other={{ label: t("레시피", "Recipes"), keeper: chef.spoon, onPress: onOpenRecipes, accessibilityLabel: t("레시피 상점으로 가기", "Go to the recipe shop") }}
      />
      <ShopHero speaker={t("할멈 기니", "Grandma Gini")} talk={talk} />

      {/* More categories than fit across, so the row scrolls sideways. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.tabScroll} contentContainerStyle={styles.tabs}>
        {TABS.map((tab) => {
          const active = tab.id === filter;
          return (
            <Pressable key={tab.id} onPress={() => selectTab(tab.id)} accessibilityRole="tab" accessibilityState={{ selected: active }}>
              <ImageBackground source={active ? shopImages.tabRed : shopImages.tabCream} resizeMode="stretch" style={styles.tab}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t(tab.label, TAB_LABEL_EN[tab.id])}</Text>
              </ImageBackground>
            </Pressable>
          );
        })}
      </ScrollView>

      <SearchBox value={query} onChange={setQuery} placeholder={t("재료 이름으로 찾기", "Search ingredient names")} resultCount={items.length} />
      <View style={styles.grid}>
        {items.map((item) => (
          <GroceryCard
            key={item.name}
            name={item.name}
            price={applyDiscount(getGroceryPrice(item.name, priceStage), discount)}
            owned={getItemQuantity(inventory, item.name)}
            gold={gold}
            onBuy={() => buy(item.name, getGroceryPrice(item.name, priceStage))}
          />
        ))}
      </View>
    </View>
  );
}

// One item: its stock count pops when it goes up; buying without enough gold rattles the
// price and flashes it red.
function GroceryCard({ name, price, owned, gold, onBuy }: { name: string; price: number; owned: number; gold: number; onBuy: () => "ok" | "gold" | "full" }) {
  const affordable = gold >= price;
  const { style: ownedBump } = useBumpOnChange(owned, 1.35);
  const { style: shakeStyle, shake } = useShake();
  const [short, setShort] = useState(false);
  const shortTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <Panel slice={shopKit.cardWood} scale={0.4} style={styles.card}>
      <View ref={tutorialRef(`grocery-${name}`)}>
        <Image source={ITEM_IMAGES[name]} style={styles.itemImage} />
      </View>
      <Text style={styles.itemName}>{t(name)}</Text>
      <Animated.Text style={[styles.owned, ownedBump]}>{t(`보유 ${owned}`, `Owned ${owned}`)}</Animated.Text>
      <Animated.View style={[styles.buyWrap, shakeStyle]}>
        <GameButton
          variant={affordable ? "red" : "pillGray"}
          onPress={() => {
            if (onBuy() !== "gold") return;
            shake();
            setShort(true);
            if (shortTimer.current) clearTimeout(shortTimer.current);
            shortTimer.current = setTimeout(() => setShort(false), 500);
          }}
          accessibilityLabel={t(`${name} ${price}골드에 구매`, `Buy ${t(name)} for ${price} gold`)}
          style={styles.buyButton}
        >
          <CoinPrice amount={price} textStyle={[styles.buyText, !affordable && styles.buyTextOff, short && styles.buyTextShort]} />
        </GameButton>
      </Animated.View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.page, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 25 },
  tabScroll: { marginBottom: 6, marginHorizontal: -12 },
  tabs: { gap: 4, paddingHorizontal: 14 },
  // Matches the tab art's ~3:2 shape; the label sits on the upper flap, above the fold.
  tab: { width: 75, height: 50, alignItems: "center", justifyContent: "center", paddingBottom: 14 },
  tabText: { fontSize: 14, fontWeight: "900", fontFamily: fonts.bold, color: colors.brown },
  tabTextActive: { color: colors.cream },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  card: { width: "48.5%", alignItems: "center", paddingHorizontal: 16, paddingTop: 17, paddingBottom: 16 },
  itemImage: { width: 54, height: 54 },
  itemName: { marginTop: 4, fontSize: 15, fontWeight: "800", fontFamily: fonts.bold, color: colors.ink },
  owned: { fontFamily: fonts.light, letterSpacing: -0.36, marginTop: 1, fontSize: 12, lineHeight: 16, color: colors.muted },
  buyWrap: { marginTop: 8, alignSelf: "stretch" },
  buyButton: { minHeight: 34 },
  buyText: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.cream },
  buyTextOff: { color: "#4f463c" },
  buyTextShort: { color: colors.red },
});
