# Herat Salt Mine ERP — Native Android App (Kotlin + Jetpack Compose)

Native Android field & executive ERP application for **Ghoryan & Kuhsan** salt mining operations, styled with the exact **"The Mine Office"** visual system (`#0C0A08` charcoal dark / `#F6F3ED` warm paper light + `#D4B35A` salt-crystal brass) and designed for effortless one-handed mobile use.

## Key Capabilities

- **5-Tab Bottom Bar + Categorized More Hub**: Instant thumb access to **Dashboard**, **Weighbridge (Kanta)**, **Extraction**, **Finance & Sales**, and **More** covering all 18 ERP modules filtered by 6-role RBAC.
- **Guided Field Wizards**: Multi-step bottom-sheet flows for issuing Weighbridge Tickets (with live net weight & auto-pricing) and logging Shift Extraction tonnage.
- **Offline-First Room Database + WorkManager Sync**: Operates reliably at remote mine sites with zero internet, queuing mutations with idempotent `clientSyncId` UUIDs and reconciling automatically with `/api/v1/sync/batch` and `/api/v1/erp/state`.
- **QR Waybills, Camera Scanner & WhatsApp PDF Receipts**: Generates anti-fraud SHA-256 QR waybills, verifies them live using CameraX + ZXing, and exports A4 PDF waybills directly to WhatsApp or Android's share sheet.
- **Trilingual EN / Dari (دری) / Pashto (پښتو) + Automatic RTL**: Instant language switching and RTL layout mirroring with zero restart.
- **Fast Field Security**: Keystore-backed `EncryptedSharedPreferences` for JWT tokens and salted 4-digit PINs plus hardware `BiometricPrompt` fingerprint/face unlock.

## Pre-Configured Server URL

- Default server URL: `https://erp-eggl.vercel.app/`
- You can change or override the server URL anytime on the sign-in screen or in **More -> Settings**.

## Build the Installable APK

### Option 1: One-Click Cloud Build (GitHub Actions — No Android Studio Needed)
1. Push this repository to GitHub.
2. Open the **Actions** tab → **Build Herat Salt ERP Android APK** → click **Run workflow**.
3. Download the `HeratSaltERP-android-apk` artifact (`HeratSaltERP-debug.apk`) and install it on your Android 8.0+ (API 26+) phone.

### Option 2: Local Build (Android Studio / Command Line)
1. Open `/herat-salt-erp-android` in **Android Studio Ladybug (2024.2+)** with JDK 17 and Android SDK 35.
2. Allow Gradle to sync dependencies automatically, or run:
   - **Windows**: `build-apk.bat`
   - **macOS / Linux**: `bash build-apk.sh` (or `gradle assembleDebug`)
3. Find the compiled APK at `app/build/outputs/apk/debug/app-debug.apk`.
