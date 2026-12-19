// Expo config plugin: AdMob (Google) is mediated through LevelPlay (ironSource) as a bidding
// network, not via react-native-google-mobile-ads, so there's no existing plugin that declares
// the required AndroidManifest pieces — the AdMob adapter crashes on init without the
// APPLICATION_ID meta-data, and needs ACCESS_NETWORK_STATE + its own AdActivity declared.
// See admob-ids / unity-levelplay-ids memory for the App ID and why this is needed at all
// (dashboard-only network setup never actually bids without the matching native adapter).
const { withAndroidManifest } = require("expo/config-plugins");

const ADMOB_ANDROID_APP_ID = "ca-app-pub-7612859698236948~6928355401";

module.exports = function withAdMobManifest(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;

    if (!manifest["uses-permission"]) manifest["uses-permission"] = [];
    const hasNetworkStatePermission = manifest["uses-permission"].some(
      (p) => p.$ && p.$["android:name"] === "android.permission.ACCESS_NETWORK_STATE",
    );
    if (!hasNetworkStatePermission) {
      manifest["uses-permission"].push({
        $: { "android:name": "android.permission.ACCESS_NETWORK_STATE" },
      });
    }

    const application = manifest.application?.[0];
    if (application) {
      if (!application["meta-data"]) application["meta-data"] = [];
      const hasAppId = application["meta-data"].some(
        (m) => m.$ && m.$["android:name"] === "com.google.android.gms.ads.APPLICATION_ID",
      );
      if (!hasAppId) {
        application["meta-data"].push({
          $: {
            "android:name": "com.google.android.gms.ads.APPLICATION_ID",
            "android:value": ADMOB_ANDROID_APP_ID,
          },
        });
      }

      if (!application.activity) application.activity = [];
      const hasAdActivity = application.activity.some(
        (a) => a.$ && a.$["android:name"] === "com.google.android.gms.ads.AdActivity",
      );
      if (!hasAdActivity) {
        application.activity.push({
          $: {
            "android:name": "com.google.android.gms.ads.AdActivity",
            "android:configChanges":
              "keyboard|keyboardHidden|orientation|screenLayout|uiMode|screenSize|smallestScreenSize",
            "android:theme": "@android:style/Theme.Translucent",
            "android:exported": "false",
          },
        });
      }
    }

    return modConfig;
  });
};
