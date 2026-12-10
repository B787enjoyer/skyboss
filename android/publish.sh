#!/bin/bash
# Publikacja gry na GitHub (B787enjoyer/skyboss -> GitHub Pages) + paczka aktualizacji dla aplikacji.
# Użycie: bash publish.sh  (najpierw zwiększ BUILD w js/main.js, przy zmianach w Javie też versionCode i zbuduj APK)
set -e
SRC=/home/user/airline-sim
R=/home/user/skyboss
APK=/home/user/android/out/SkyBoss.apk
cd $R
git rm -rq --ignore-unmatch index.html manifest.webmanifest sw.js css js assets update >/dev/null 2>&1 || true
rm -rf index.html manifest.webmanifest sw.js css js assets update android
cp -r $SRC/index.html $SRC/manifest.webmanifest $SRC/sw.js $SRC/css $SRC/js $SRC/assets .
BUILD=$(grep -oP 'BUILD: \K[0-9]+' js/main.js)
VER=$(grep -oP "VERSION: '\K[^']+" js/main.js)
APKCODE=$(grep -oP 'versionCode="\K[0-9]+' /home/user/android/proj/AndroidManifest.xml)
APKVER=$(grep -oP 'versionName="\K[^"]+' /home/user/android/proj/AndroidManifest.xml)
# paczka dla aplikacji
TMP=$(mktemp -d); cp -r index.html manifest.webmanifest css js assets $TMP/; echo $BUILD > $TMP/build.txt
mkdir -p update; (cd $TMP && zip -qr -X $R/update/www.zip .); rm -rf $TMP
SHA=$(sha256sum update/www.zip | cut -d' ' -f1)
[ -f $APK ] && cp $APK SkyBoss.apk
# źródła aplikacji Android (bez klucza podpisu!)
mkdir -p android && cp -r /home/user/android/proj android/ && cp /home/user/android/build.sh /home/user/android/publish.sh android/
cat > version.json <<J
{
  "version": "$VER",
  "build": $BUILD,
  "zip": "update/www.zip",
  "sha256": "$SHA",
  "minApk": 6,
  "apkCode": $APKCODE,
  "apkVersion": "$APKVER",
  "apk": "SkyBoss.apk"
}
J
touch .nojekyll
printf '*.keystore\n*.jks\n' > .gitignore
cat version.json
