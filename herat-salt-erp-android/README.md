# Herat Salt Mine ERP — Native Android App (Kotlin + Jetpack Compose)

Native Android field & executive ERP application for **Ghoryan & Kuhsan** salt mining operations, styled with the exact **"The Mine Office"** visual system (`#0C0A08` charcoal dark / `#F6F3ED` warm paper light + `#D4B35A` salt-crystal brass) and designed for effortless one-handed mobile use.

## Key Capabilities

- **5-Tab Bottom Bar + Categorized More Hub**: Instant thumb access to **Dashboard**, **Weighbridge (Kanta)**, **Extraction**, **Finance & Sales**, and **More** covering all 18 ERP modules filtered by 6-role RBAC.
- **Guided Field Wizards**: Multi-step bottom-sheet flows for issuing Weighbridge Tickets (with live net weight & auto-pricing) and logging Shift Extraction tonnage.
- **Offline-First Room Database + WorkManager Sync**: Operates reliably at remote mine sites with zero internet, queuing mutations with idempotent `clientSyncId` UUIDs and reconciling automatically with `/api/v1/sync/batch` and `/api/v1/erp/state`.
- **QR Waybills, Camera Scanner & WhatsApp PDF Receipts**: Generates anti-fraud SHA-256 QR waybills, verifies them live using CameraX + ZXing, and exports A4 PDF waybills directly to WhatsApp or Android's share sheet.
- **Trilingual EN / Dari (دری) / Pashto (پښتو) + Automatic RTL**: Instant language switching and RTL layout mirroring with zero restart.
- **Fast Field Security**: Keystore-backed `EncryptedSharedPreferences` for JWT tokens and salted 4-digit PINs plus hardware `BiometricPrompt` fingerprint/face unlock.

## Quick Start (Android Studio)

1. Open `/herat-salt-erp-android` in **Android Studio Ladybug (2024.2+)** with JDK 17 and Android SDK 35.
2. Allow Gradle to sync dependencies automatically.
3. Run on an Android 8.0+ (API 26+) device or emulator, or build a debug APK:
   ```bash
   ./gradlew assembleDebug
   ```
4. To connect to your live `herat-salt-erp` web server, enter your server URL (e.g. `https://erp.heratsalt.af` or `http://10.0.2.2:3000` on Android Emulator) on the sign-in screen or in **More -> Settings**.
