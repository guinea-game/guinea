// Real-money gem packages sold through Google Play / App Store in-app purchase. The SKU
// strings must match the product IDs created for these exact ids in both the Play Console and
// App Store Connect — nothing here can talk to a store until those products exist there.
export const GEM_PACK_SKUS = ["gems_300", "gems_1000", "gems_3000", "gems_10000"] as const;
export type GemPackSku = (typeof GEM_PACK_SKUS)[number];

// How many gems each package grants. Keyed the same way the shop's static pack list already
// orders its tiers (300 / 1,000 / 3,000 / 10,000) — see ShopScreen's PACKS.gem.
export const GEM_PACK_AMOUNTS: Record<GemPackSku, number> = {
  gems_300: 300,
  gems_1000: 1000,
  gems_3000: 3000,
  gems_10000: 10000,
};

// A one-time, non-consumable purchase (unlike the gem packs above): owning it just flips
// GameState.adsRemoved to true forever — see src/ads's adsRemoved flag and ShopScreen's
// 광고 제거 button.
export const REMOVE_ADS_SKU = "remove_ads" as const;
