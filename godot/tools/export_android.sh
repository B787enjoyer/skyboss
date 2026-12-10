#!/bin/bash
# Buduje APK na Androida: ../build/SkyBoss-Godot.apk
# Wymaga: Godot 4.7.2 + szablony eksportu, Android SDK (build-tools, platform-tools), Java 17+.
# Klucz podpisu NIE jest w repozytorium – podaj go przez zmienne środowiskowe:
#   SKYBOSS_KEYSTORE=/ścieżka/skyboss.keystore SKYBOSS_KEYSTORE_PASS=... ./tools/export_android.sh
# (ten sam klucz co stara aplikacja, żeby telefony przyjmowały aktualizacje)
set -e
cd "$(dirname "$0")/.."
GODOT=${GODOT:-godot}
: "${SKYBOSS_KEYSTORE:?Ustaw SKYBOSS_KEYSTORE}"
: "${SKYBOSS_KEYSTORE_PASS:?Ustaw SKYBOSS_KEYSTORE_PASS}"
export GODOT_ANDROID_KEYSTORE_RELEASE_PATH="$SKYBOSS_KEYSTORE"
export GODOT_ANDROID_KEYSTORE_RELEASE_USER="${SKYBOSS_KEYSTORE_ALIAS:-skyboss}"
export GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD="$SKYBOSS_KEYSTORE_PASS"
mkdir -p ../build
"$GODOT" --headless --path . --export-release "Android" ../build/SkyBoss-Godot.apk
ls -la ../build/SkyBoss-Godot.apk
