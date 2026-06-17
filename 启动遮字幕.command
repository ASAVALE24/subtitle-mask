#!/bin/bash
# 双击启动「遮字幕」：先关掉旧实例，再开一个全新的。
cd "$(dirname "$0")"
pkill -f "subtitle-mask/node_modules/electron" 2>/dev/null
sleep 0.4
exec ./node_modules/.bin/electron . >/dev/null 2>&1
