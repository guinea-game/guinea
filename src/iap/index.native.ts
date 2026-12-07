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
import { GEM_PACK_SKUS, type GemPackSku } from "../state/iapCatalog";

export type GemPackInfo = { sku: GemPackSku; priceLabel: string };
export type PurchaseOutcome = "bought" | "cancelled" | "failed";

const SKU_SET = new Set<string>(GEM_PACK_SKUS);
const isGemSku = (id: string): id is GemPackSku => SKU_SET.has(id);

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

const deliveryListeners = new Set<(sku: GemPackSku) => void>();
export function subscribeGemDelivery(listener: (sku: GemPackSku) => void) {
  deliveryListeners.add(listener);
  return () => deliveryListeners.delete(listener);
}

// Transaction ids already granted this session, so a purchase seen twice (e.g. the
// purchase-updated replay and the getAvailablePurchases recovery sweep both catching the same
// unfinished purchase at startup) only credits gems once. Client-only verification — no
// server receipt check — so this in-memory guard is the only thing standing between "paid
// once" and "granted twice" within a run.
const grantedTransactionIds = new Set<string>();

async function grantAndFinish(purchase: Purchase) {
  if (!isGemSku(purchase.productId)) return;
  if (grantedTransactionIds.has(purchase.id)) return;
  grantedTransactionIds.add(purchase.id);
  deliveryListeners.forEach((listener) => listener(purchase.productId as GemPackSku));
  try {
    await finishTransaction({ purchase, isConsumable: true });
  } catch {
    // Finishing failed (e.g. offline right after paying) — the store still holds the
    // purchase unfinished and will redeliver it (iOS replay / getAvailablePurchases), so
    // it's retried next time, not lost. Gems are already granted either way.
  }
}

// The sku purchaseGemPack() is actively waiting on, so the shared listeners below know which
// pending promise to settle — requestPurchase's own return value isn't reliable to await on
// across platforms (see expo-iap docs: the real outcome arrives through the listeners).
let pendingSku: GemPackSku | null = null;
let pendingResolve: ((result: PurchaseOutcome) => void) | null = null;
function settlePending(sku: GemPackSku, result: PurchaseOutcome) {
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
          if (isGemSku(purchase.productId)) settlePending(purchase.productId, "bought");
        });
        purchaseErrorListener((error) => {
          if (!pendingSku) return;
          const sku = pendingSku;
          settlePending(sku, isUserCancelledError(error) ? "cancelled" : "failed");
        });

        const fetched = (await fetchProducts({ skus: [...GEM_PACK_SKUS], type: "in-app" })) ?? [];
        products = GEM_PACK_SKUS.flatMap((sku) => {
          const product = fetched.find((item) => item.id === sku);
          return product ? [{ sku, priceLabel: product.displayPrice }] : [];
        });
        notifyProducts();

        // Recover anything paid for but not finished last session (app closed mid-purchase).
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

export function purchaseGemPack(sku: GemPackSku): Promise<PurchaseOutcome> {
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
