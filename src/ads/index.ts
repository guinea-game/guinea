// Web (and anything without the Unity LevelPlay native module): there is no ad to show, so every
// request reports "failed" and the caller falls back to handing the reward out anyway.
// iOS/Android load index.native.ts instead.

export type AdResult = "earned" | "dismissed" | "failed";

// Set from the save's own adsRemoved flag (see useGameState) once the 광고 제거 purchase is
// owned — every ad call below then skips straight to its no-ad outcome, same idea as the
// native module (src/ads/index.native.ts) but with no real SDK here to begin with.
let adsRemoved = false;
export function setAdsRemoved(removed: boolean) {
  adsRemoved = removed;
}

// No ATT prompt outside iOS/Android — always "determined" (there's nothing to ask).
export function ensureTrackingPermission(): Promise<boolean> {
  return Promise.resolve(true);
}

// Returns a resolved promise (not void) so callers that do `initAds().then((success) => ...)` —
// needed because the native module's initAds() is genuinely async and resolves with whether
// LevelPlay.init() succeeded — type-check here too; plain `tsc` doesn't know about the
// .native.ts platform convention and resolves imports to this file.
export function initAds(): Promise<boolean> {
  return Promise.resolve(true);
}

export function getLastAdError(): string | null {
  return null;
}

export function subscribeAdShowing(listener: (showing: boolean) => void) {
  void listener;
  return () => {};
}

export function msSinceLastAd() {
  return Infinity;
}

export function showInterstitial(): Promise<boolean> {
  return Promise.resolve(false);
}

export function showRewardedAd(onAboutToShow?: () => Promise<void>): Promise<AdResult> {
  void onAboutToShow;
  return Promise.resolve(adsRemoved ? "earned" : "failed");
}

export function cancelRewardedWait() {}

export function launchAdTestSuite() {}
