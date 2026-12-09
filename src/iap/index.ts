// Web (and anything without the native store module): there's no store to buy gems from, so
// every call is inert. iOS/Android load index.native.ts instead (see src/ads for the same split).

import type { GemPackSku } from "../state/iapCatalog";

export type GemPackInfo = { sku: GemPackSku; priceLabel: string };
export type PurchaseOutcome = "bought" | "cancelled" | "failed";

export function initIap(): Promise<boolean> {
  return Promise.resolve(false);
}

export function getGemPacks(): GemPackInfo[] {
  return [];
}

export function subscribeGemPacks(listener: () => void) {
  void listener;
  return () => {};
}

// Fires whenever a real purchase of one of GEM_PACK_SKUS is granted — including one recovered
// at launch, not just one made through purchaseGemPack() in this session.
export function subscribeGemDelivery(listener: (sku: GemPackSku) => void) {
  void listener;
  return () => {};
}

export function purchaseGemPack(sku: GemPackSku): Promise<PurchaseOutcome> {
  void sku;
  return Promise.resolve("failed");
}

export type RemoveAdsInfo = { priceLabel: string };

export function getRemoveAdsProduct(): RemoveAdsInfo | null {
  return null;
}

export function subscribeRemoveAdsProduct(listener: () => void) {
  void listener;
  return () => {};
}

// Fires once the 광고 제거 purchase is granted — including one recovered at launch.
export function subscribeAdsRemovedDelivery(listener: () => void) {
  void listener;
  return () => {};
}

export function purchaseRemoveAds(): Promise<PurchaseOutcome> {
  return Promise.resolve("failed");
}
