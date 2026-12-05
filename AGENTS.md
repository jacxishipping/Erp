# Repository Guidelines

## Project Structure & Module Organization

- `herat-salt-erp/` contains the Next.js 16, TypeScript, and PostgreSQL application. API handlers live in `src/app/api/v1/`, UI in `src/components/`, shared logic in `src/lib/`, schema migrations in `db/`, and Node tests in `tests/`.
- `herat-salt-erp-android/` contains the Kotlin/Jetpack Compose app; source and tests are under `app/src/main/` and `app/src/test/`.
- `herat-salt-erp-win/` contains the C# WPF client; `herat-salt-erp-win.tests/` contains its xUnit tests.
- Web static assets live in `herat-salt-erp/public/`; deployment workflows live in `.github/workflows/`.

## Build, Test, and Development Commands

- `npm run dev` — starts the web app on port 3000 with variables from `herat-salt-erp/.env`.
- `npm test` — runs all web tests through the workspace.
- `npm run lint` — runs ESLint for the web workspace.
- `npm run build` — creates the production Next.js build.
- `dotnet test herat-salt-erp-win.tests/HeratSaltErp.Tests.csproj --configuration Release` — runs Windows tests.
- `dotnet publish herat-salt-erp-win/HeratSaltErp.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true` — builds the standalone desktop executable.
- From `herat-salt-erp-android/`, `gradle testDebugUnitTest` runs Android unit tests; `bash build-apk.sh` builds the APK.

## Coding Style & Naming Conventions

Use two-space indentation in TypeScript and preserve strict typing. Components and classes use `PascalCase`; functions, variables, and test descriptions use `camelCase` or clear behavior sentences. Keep API files named `route.ts`, shared hooks/modules focused, and persisted enum values unchanged. C# follows .NET naming with nullable types enabled; Kotlin follows standard Kotlin conventions. Run lint before committing. Follow nested `AGENTS.md` files, including the Next.js documentation requirement in `herat-salt-erp/AGENTS.md`.

## Testing Guidelines

Web tests use `node:test` and `node:assert`, with files named `*.test.mjs`. Add regression coverage for every bug fix, especially authentication, persistence, synchronization, and QR verification. Windows uses xUnit (`*Tests.cs`); Android uses JUnit 4 (`*Test.kt`). Exercise the smallest relevant suite first, then run all applicable checks. Do not claim live HTTP coverage when `ERP_TEST_URL` is unset and integration tests skip.

## Commit & Pull Request Guidelines

History follows Conventional Commit prefixes such as `feat:`, `fix:`, `ci:`, `refactor:`, and `chore:`. Keep subjects short and imperative. Pull requests should identify affected clients, list validation commands, link relevant issues, describe database migrations, and include screenshots for UI changes. Never commit `.env` files, credentials, `node_modules/`, `.next/`, or native build output.

## Security & Configuration

PostgreSQL is authoritative for identity and ERP state. Preserve RBAC checks, offline idempotency keys, transactional writes, and full HMAC waybill seals. Store secrets only in git-ignored environment files and use unique production credentials.
