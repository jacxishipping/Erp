@echo off
echo Building Herat Salt Mine ERP Android APK...
if exist gradlew.bat (
  call gradlew.bat assembleDebug
) else (
  gradle assembleDebug
)
echo APK output: app\build\outputs\apk\debug\app-debug.apk
pause
