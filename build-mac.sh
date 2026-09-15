#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [[ "$(uname -s)" == "Darwin" && -f winhelper.swift ]]; then
  swiftc winhelper.swift -o winhelper
fi

mkdir -p build/icon.iconset
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" icon.png --out "build/icon.iconset/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z "$double" "$double" icon.png --out "build/icon.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns build/icon.iconset -o build/icon.icns

npm run build:mac
