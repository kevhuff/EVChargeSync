#!/bin/bash
set -eu
cd "$(dirname "$0")"
: "${BT:?Set BT to SDK build-tools 35.0.0}" "${JAR:?Set JAR to API 35 android.jar}" "${KS:?Set KS to signing keystore}" "${STOREPASS:?Set STOREPASS}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/classes"
if [ -n "${ECJ:-}" ];then java -jar "$ECJ" -proc:none -1.8 -classpath "$JAR" -d "$tmp/classes" Main.java Sampler.java Alerts.java
else javac -source 8 -target 8 -classpath "$JAR" -d "$tmp/classes" Main.java Sampler.java Alerts.java;fi
"$BT/d8" --lib "$JAR" --min-api 26 --output "$tmp" $(find "$tmp/classes" -name '*.class')
"$BT/aapt2" compile --dir res -o "$tmp/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -A assets -o "$tmp/raw.apk" "$tmp/res.zip"
(cd "$tmp"; zip -q raw.apk classes.dex)
"$BT/zipalign" -f 4 "$tmp/raw.apk" "$tmp/app.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass env:STOREPASS --out ChargeSync-v1.6.1.apk "$tmp/app.apk"
"$BT/apksigner" verify --verbose ChargeSync-v1.6.1.apk
