#!/bin/bash
# Builds the app on a Mac with Xcode. Usage: ios/build.sh device|simulator
# device: build/Presov.ipa without a signature, to be signed by whoever installs it. simulator: build/simulator/Presov.app
set -euo pipefail
cd "$(dirname "$0")/.."
kind=${1:-device}
if [ "$kind" = device ]; then sdk=iphoneos; target=arm64-apple-ios16.0; platform=iPhoneOS; else sdk=iphonesimulator; target=$(uname -m)-apple-ios16.0-simulator; platform=iPhoneSimulator; fi
app=build/$kind/Payload/Presov.app
rm -rf "build/$kind"; mkdir -p "$app"
xcrun -sdk $sdk swiftc -O -swift-version 5 -target "$target" -parse-as-library ios/App.swift -o "$app/Presov"
cp ios/Info.plist "$app/Info.plist"
xcrun actool ios/Assets.xcassets --compile "$app" --platform $sdk --minimum-deployment-target 16.0 --app-icon AppIcon --output-partial-info-plist build/icon.plist >/dev/null
/usr/libexec/PlistBuddy -c "Merge build/icon.plist" "$app/Info.plist"
for pair in "DTPlatformName string $sdk" "DTSDKName string $sdk$(xcrun -sdk $sdk --show-sdk-version)" "DTPlatformVersion string $(xcrun -sdk $sdk --show-sdk-version)" "CFBundleSupportedPlatforms array" "CFBundleSupportedPlatforms:0 string $platform"; do
  /usr/libexec/PlistBuddy -c "Add :$pair" "$app/Info.plist"
done
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion ${GITHUB_RUN_NUMBER:-1}" "$app/Info.plist"
plutil -convert binary1 "$app/Info.plist"
printf 'APPL????' > "$app/PkgInfo"
cp -R dist/city "$app/game"
if [ "$kind" = device ]; then (cd build/device && zip -qry ../Presov.ipa Payload); ls -lh build/Presov.ipa; fi
