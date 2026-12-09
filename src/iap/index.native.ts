import {
  initConnection,
  fetchProducts,
  requestPurchase,
  finishTransaction,
  getAvailablePurchases,
  purchaseUpdatedListener,
  purchaseErrorListener,
  isUserCancelledError,
} from "expo-iap";
import type { Purchase } from "expo-iap";
import { GEM_PACK_SKUS, REMOVE_ADS_SKU, type GemPackSku } from "../state/iapCatalog";

export type GemPackInfo = { sku: GemPackSku; priceLabel: string };
export type RemoveAdsInfo = { priceLabel: string };
export type PurchaseOutcome = "bought" | "cancelled" | "failed";
// Every sku this module can request a purchase for, gem packs plus the one non-consumable.
type Sku = GemPackSku | typeof REMOVE_ADS_SKU;

const GEM_SKU_SET = new Set<string>(GEM_PACK_SKUS);
const isGemSku = (id: string): id is GemPackSku => GEM_SKU_SET.has(id);

let products: GemPackInfo[] = [];
const productListeners = new Set<() => void>();
function notifyProducts() {
  productListeners.forEach((listener) => listener());
}
export function subscribeGemPacks(listener: () => void) {
  productListeners.add(listener);
  return () => productListeners.delete(listener);
}
export function getGemPacks(): GemPackInfo[] {
  return products;
}

let removeAdsProduct: RemoveAdsInfo | null = null;
const removeAdsProductListeners = new Set<() => void>();
function notifyRemoveAdsProduct() {
  removeAdsProductListeners.forEach((listener) => listener());
}
export function subscribeRemoveAdsProduct(listener: () => void) {
  removeAdsProductListeners.add(listener);
  return () => removeAdsProductListeners.delete(listener);
}
export function getRemoveAdsProduct(): RemoveAdsInfo | null {
  return removeAdsProduct;
}

const deliveryListeners = new Set<(sku: GemPackSku) => void>();
export function subscribeGemDelivery(listener: (sku: GemPackSku) => void) {
  deliveryListeners.add(listener);
  return () => deliveryListeners.delete(listener);
}

const adsRemovedDeliveryListeners = new Set<() => void>();
export function subscribeAdsRemovedDelivery(listener: () => void) {
  adsRemovedDeliveryListeners.add(listener);
  return () => adsRemovedDeliveryListeners.delete(listener);
}

// Transaction ids already granted this session, so a purchase seen twice (e.g. the
// purchase-updated replay and the getAvailablePurchases recovery sweep both catching the same
// unfinished purchase at startup) only credits its reward once. Client-only verification — no
// server receipt check — so this in-memory guard is the only thing standing between "paid
// once" and "granted twice" within a run.
const grantedTransactionIds = new Set<string>();

async function grantAndFinish(purchase: Purchase) {
  if (grantedTransactionIds.has(purchase.id)) return;
  if (isGemSku(purchase.productId)) {
    grantedTransactionIds.add(purchase.id);
    deliveryListeners.forEach((listener) => listener(purchase.productId as GemPackSku));
    try {
      await finishTransaction({ purchase, isConsumable: true });
    } catch {
      // Finishing failed (e.g. offline right after paying) — the store still holds the
      // purchase unfinished and will redeliver it (iOS replay / getAvailablePurchases), so
      // it's retried next time, not lost. Gems are already granted either way.
    }
    return;
  }
  if (purchase.productId === REMOVE_ADS_SKU) {
    grantedTransactionIds.add(purchase.id);
    adsRemovedDeliveryListeners.forEach((listener) => listener());
    try {
      // Non-consumable: finishing just acknowledges it, it doesn't consume an inventory of
      // one — getAvailablePurchases keeps surfacing it (restoring the entitlement) on every
      // future launch/reinstall regardless.
      await finishTransaction({ purchase, isConsumable: false });
    } catch {
      // Same story as the gem-pack case above — retried next time, not lost.
    }
  }
}

// The sku purchaseGemPack()/purchaseRemoveAds() is actively waiting on, so the shared
// listeners below know which pending promise to settle — requestPurchase's own return value
// isn't reliable to await on across platforms (see expo-iap docs: the real outcome arrives
// through the listeners).
let pendingSku: Sku | null = null;
let pendingResolve: ((result: PurchaseOutcome) => void) | null = null;
function settlePending(sku: Sku, result: PurchaseOutcome) {
  if (pendingSku !== sku) return;
  pendingSku = null;
  const resolve = pendingResolve;
  pendingResolve = null;
  resolve?.(result);
}

let initPromise: Promise<boolean> | null = null;
export function initIap(): Promise<boolean> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const connected = await initConnection();
        if (!connected) return false;

        purchaseUpdatedListener(async (purchase) => {
          await grantAndFinish(purchase);
          if (isGemSku(purchase.productId) || purchase.productId === REMOVE_ADS_SKU) {
            settlePending(purchase.productId as Sku, "bought");
          }
        });
        purchaseErrorListener((error) => {
          if (!pendingSku) return;
          const sku = pendingSku;
          settlePending(sku, isUserCancelledError(error) ? "cancelled" : "failed");
        });

        const skus: Sku[] = [...GEM_PACK_SKUS, REMOVE_ADS_SKU];
        const fetched = (await fetchProducts({ skus, type: "in-app" })) ?? [];
        products = GEM_PACK_SKUS.flatMap((sku) => {
          const product = fetched.find((item) => item.id === sku);
          return product ? [{ sku, priceLabel: product.displayPrice }] : [];
        });
        notifyProducts();
        const removeAds = fetched.find((item) => item.id === REMOVE_ADS_SKU);
        removeAdsProduct = removeAds ? { priceLabel: removeAds.displayPrice } : null;
        notifyRemoveAdsProduct();

        // Recover anything paid for but not finished last session (app closed mid-purchase),
        // and — for the non-consumable — restore 광고 제거 on a reinstall/new device too.
        const available = await getAvailablePurchases();
        for (const purchase of available) await grantAndFinish(purchase);

        return true;
      } catch {
        return false;
      }
    })();
  }
  return initPromise;
}

function purchaseSku(sku: Sku): Promise<PurchaseOutcome> {
  return new Promise((resolve) => {
    pendingSku = sku;
    pendingResolve = resolve;
    requestPurchase({
      request: { apple: { sku }, google: { skus: [sku] } },
      type: "in-app",
    }).catch((error) => {
      settlePending(sku, isUserCancelledError(error) ? "cancelled" : "failed");
    });
  });
}

export function purchaseGemPack(sku: GemPackSku): Promise<PurchaseOutcome> {
  return purchaseSku(sku);
}

export function purchaseRemoveAds(): Promise<PurchaseOutcome> {
  return purchaseSku(REMOVE_ADS_SKU);
}
