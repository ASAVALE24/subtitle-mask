#!/bin/bash
# 双击启动「遮字幕」工具
cd "$(dirname "$0")"
exec ./node_modules/.bin/electron . >/dev/null 2>&1
