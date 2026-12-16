#!/bin/sh
# 仅生成独立的试用包。长期签名留在本机，不写入资源或源码。
set -eu
cd "$(dirname "$0")"
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:?请设置 ANDROID_HOME}}
tools="$sdk/build-tools/36.0.0"
platform="$sdk/platforms/android-36/android.jar"
out=build
mkdir -p "$out"
work=$(mktemp -d "$out/tmp.XXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/res/drawable-nodpi"
cp ../public/images/192.png "$work/res/drawable-nodpi/launcher.png"
node catalog.mjs "$work/assets" "$work/expected.txt"
"$tools/aapt2" compile --dir res -o "$work/style.zip"
"$tools/aapt2" compile --dir "$work/res" -o "$work/icon.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml -A "$work/assets" \
  -o "$work/base.apk" "$work/style.zip" "$work/icon.zip"
javac --release 11 -encoding UTF-8 -classpath "$platform" -d "$work/classes" src/*.java
javac --release 11 -encoding UTF-8 -classpath "$work/classes" -d "$work" tests/*.java
java -ea -cp "$work/classes:$work" top.hero13rine.eatwhat.preview.MenuTest "$work/assets/menu.tsv" "$work/expected.txt"
jar --create --file "$work/app.jar" -C "$work/classes" .
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" "$work/app.jar"
zip -qj "$work/base.apk" "$work/dex/classes.dex"
"$tools/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
umask 077
mkdir -p .signing
if [ ! -f .signing/preview.jks ]; then
  if [ -e .signing/password ]; then
    echo "签名材料不完整，请恢复本机试用密钥" >&2
    exit 1
  fi
  openssl rand -hex 32 > .signing/password
  keytool -genkeypair -keystore .signing/preview.jks -storetype PKCS12 \
    -storepass:file .signing/password -keypass:file .signing/password \
    -alias preview -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Eat What Preview'
fi
"$tools/apksigner" sign --ks .signing/preview.jks --ks-pass file:.signing/password \
  --v4-signing-enabled false --out "$work/signed.apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$work/signed.apk"
"$tools/zipalign" -c 4 "$work/signed.apk"
mv "$work/signed.apk" "$out/Eat-What.apk"
shasum -a 256 "$out/Eat-What.apk"
