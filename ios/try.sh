#!/bin/bash
# Starts the app in the simulator and takes pictures while it loads and runs.
set -euo pipefail
cd "$(dirname "$0")/.."
ios/build.sh simulator
mkdir -p build/shots
phone=$(xcrun simctl list devices available | grep -E "iPhone 1[67] Pro \(" | head -1 | grep -oE "[0-9A-F-]{36}")
xcrun simctl boot "$phone"; xcrun simctl bootstatus "$phone"
xcrun simctl install "$phone" build/simulator/Payload/Presov.app
xcrun simctl launch "$phone" dev.pages.presov-ride
for t in 20 40 60 90; do sleep 25; xcrun simctl io "$phone" screenshot "build/shots/$t.png" || true; done
xcrun simctl spawn "$phone" log show --last 4m --predicate 'process == "Presov" OR process CONTAINS "WebContent"' --style compact 2>/dev/null | grep -iE "error|terminat|jetsam|crash" | tail -200 > build/shots/log.txt || true
