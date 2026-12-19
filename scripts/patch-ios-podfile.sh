#!/bin/bash
# Codemagic's iOS workflow runs `expo prebuild --platform ios` fresh on every build (ios/ is
# gitignored/CNG-generated, never committed), so a manual edit to ios/Podfile can't persist —
# this has to run as its own codemagic.yaml step, between "Generate iOS project" and
# "Install CocoaPods dependencies", every time.
#
# Adds LevelPlay network adapter pods. Without them, unity-levelplay-mediation's core
# IronSourceSDK pod only carries ironSource's own in-house bidding demand — each network shows
# as configured/bidding-enabled in the LevelPlay dashboard but never actually places a bid.
set -euo pipefail

PODFILE="ios/Podfile"

if [ ! -f "$PODFILE" ]; then
  echo "error: $PODFILE not found (expected to run after expo prebuild)" >&2
  exit 1
fi

if ! grep -q "use_expo_modules!" "$PODFILE"; then
  echo "error: could not find 'use_expo_modules!' anchor in $PODFILE" >&2
  exit 1
fi

add_pod() {
  local marker="$1"
  local line="$2"
  if grep -q "$marker" "$PODFILE"; then
    echo "$marker already present in $PODFILE, skipping"
    return
  fi
  perl -0pi -e "s/^([ \t]*use_expo_modules!\s*\n)/\$1  $line\n/m" "$PODFILE"
  grep -q "$marker" "$PODFILE" || { echo "error: patch did not apply for $marker" >&2; exit 1; }
  echo "Added $marker to $PODFILE"
}

# No version pin, matching the plugin's own example app
# (ironsource-mobile/react-native-SDK/example/ios/Podfile).
add_pod "IronSourceUnityAdsAdapter" "pod 'IronSourceUnityAdsAdapter'"
# Pinned to the version current as of 2026-12-20 per Unity's own LevelPlay docs
# (docs.unity.com/en-us/grow/levelplay/sdk/ios/networks/guides/google-admob) — bump if that
# page's pinned version has moved on and this one starts failing `pod install`.
add_pod "IronSourceAdMobAdapter" "pod 'IronSourceAdMobAdapter', '5.20.0.0'"
