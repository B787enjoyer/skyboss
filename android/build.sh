#!/bin/bash
set -e
BT=/home/user/android/bt/android-15
JAR=/home/user/android/plat/android-35/android.jar
P=/home/user/android/proj
OUT=/home/user/android/out
rm -rf $OUT && mkdir -p $OUT/res $OUT/gen $OUT/classes $OUT/dex $OUT/assets/www
# gra -> assets/www
cp -r /home/user/airline-sim/index.html /home/user/airline-sim/manifest.webmanifest /home/user/airline-sim/css /home/user/airline-sim/js /home/user/airline-sim/assets $OUT/assets/www/
grep -oP 'BUILD: \K[0-9]+' /home/user/airline-sim/js/main.js > $OUT/assets/www/build.txt
echo "build $(cat $OUT/assets/www/build.txt)"
$BT/aapt2 compile --dir $P/res -o $OUT/res/res.zip
$BT/aapt2 link -o $OUT/base.apk -I $JAR --manifest $P/AndroidManifest.xml -A $OUT/assets --java $OUT/gen $OUT/res/res.zip --auto-add-overlay -0 wav
javac -source 11 -target 11 -nowarn -classpath $JAR -d $OUT/classes $(find $P/src $OUT/gen -name '*.java') 2>&1 | grep -v "warning" || true
$BT/d8 --release --min-api 24 --lib $JAR --output $OUT/dex $(find $OUT/classes -name '*.class')
cp $OUT/base.apk $OUT/unsigned.apk
(cd $OUT/dex && zip -q -j ../unsigned.apk classes.dex)
$BT/zipalign -f -p 4 $OUT/unsigned.apk $OUT/aligned.apk
[ -f /home/user/android/skyboss.keystore ] || keytool -genkeypair -keystore /home/user/android/skyboss.keystore -storepass skyboss123 -keypass skyboss123 -alias skyboss -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=SkyBoss, O=SkyBoss, C=PL" >/dev/null 2>&1
$BT/apksigner sign --ks /home/user/android/skyboss.keystore --ks-pass pass:skyboss123 --key-pass pass:skyboss123 --ks-key-alias skyboss --out $OUT/SkyBoss.apk $OUT/aligned.apk
$BT/apksigner verify --print-certs $OUT/SkyBoss.apk | head -3
ls -la $OUT/SkyBoss.apk
