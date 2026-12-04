#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
echo "Building Herat Salt Mine ERP Android APK (server: https://erp-eggl.vercel.app/)..."

if [ -x "./gradlew" ]; then
  ./gradlew testDebugUnitTest assembleDebug
else
  gradle testDebugUnitTest assembleDebug
fi

echo "APK ready: app/build/outputs/apk/debug/app-debug.apk"
