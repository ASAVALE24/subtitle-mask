#!/bin/bash
# 手动构建 APK：aapt2(资源) -> javac(编译) -> d8(转dex) -> 打包 -> zipalign -> 签名
set -e
cd "$(dirname "$0")"

# 路径可用环境变量覆盖；不设则用下面的默认值
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/android-tools/sdk}}"
BUILD_TOOLS_VER="${BUILD_TOOLS_VER:-33.0.2}"
PLATFORM_VER="${PLATFORM_VER:-android-33}"
BT="$SDK/build-tools/$BUILD_TOOLS_VER"
PLATFORM="$SDK/platforms/$PLATFORM_VER/android.jar"

# 没显式给 JAVA_HOME 就尝试自动找一个 JDK（macOS）
if [ -z "$JAVA_HOME" ]; then
  JAVA_HOME="$(/usr/libexec/java_home 2>/dev/null || true)"
fi
export JAVA_HOME
PATH="$JAVA_HOME/bin:$PATH"

if [ ! -f "$PLATFORM" ]; then
  echo "找不到 Android SDK（$PLATFORM）。"
  echo "请先装好 SDK，并用环境变量指定：ANDROID_SDK_ROOT=/path/to/sdk"
  exit 1
fi

rm -rf build && mkdir -p build/classes build/compiled

echo "[1/6] 编译资源 (aapt2 compile)"
"$BT/aapt2" compile --dir res -o build/compiled/res.zip

echo "[2/6] 链接资源 + 清单 (aapt2 link)"
"$BT/aapt2" link \
  -o build/base.apk \
  --manifest AndroidManifest.xml \
  -I "$PLATFORM" \
  build/compiled/res.zip \
  --auto-add-overlay

echo "[3/6] 编译 Java (javac)"
javac -source 8 -target 8 \
  -bootclasspath "$PLATFORM" \
  -d build/classes \
  $(find src -name "*.java")

echo "[4/6] 转成安卓字节码 (d8)"
"$BT/d8" --release --lib "$PLATFORM" \
  --output build \
  $(find build/classes -name "*.class")

echo "[5/6] 把 classes.dex 放进 APK"
cd build && zip -qX base.apk classes.dex && cd ..

echo "[6/6] 对齐 + 签名"
"$BT/zipalign" -f 4 build/base.apk build/aligned.apk

KS=release.keystore
if [ ! -f "$KS" ]; then
  echo "  生成签名密钥（首次）"
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KS" -alias zhezimu \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass zhezimu123 -keypass zhezimu123 \
    -dname "CN=zhezimu, OU=home, O=asa, L=local, S=local, C=CN" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:zhezimu123 \
  --out 遮字幕.apk build/aligned.apk

echo "完成 -> $(pwd)/遮字幕.apk"
ls -lh 遮字幕.apk
