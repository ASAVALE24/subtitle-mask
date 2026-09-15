# macOS 发布流程

这个工具需要在其它 App 上方创建全屏悬浮条，并探测用户选中的前台 App。当前实现适合 **Developer ID 直接分发**，不适合 Mac App Store 的 App Sandbox 模式。

## 本地构建

```bash
./build-mac.sh
```

产物位于 `dist/ZheZiMu-1.0.0-arm64.dmg` 和 `dist/ZheZiMu-1.0.0-arm64.zip`。

## Developer ID 签名与公证

在本机安装 `Developer ID Application` 证书后运行：

```bash
npm run build:mac:signed
xcrun notarytool submit dist/ZheZiMu-1.0.0-arm64.dmg \
  --apple-id '你的 Apple ID' \
  --team-id '你的 Team ID' \
  --password 'App 专用密码' \
  --wait
xcrun stapler staple dist/ZheZiMu-1.0.0-arm64.dmg
spctl --assess --type open --context context:primary-signature --verbose dist/ZheZiMu-1.0.0-arm64.dmg
```

公证凭据建议使用 `xcrun notarytool store-credentials` 保存到钥匙串，不要把密码写进仓库或脚本。

## 发布

把公证后的 DMG/ZIP 上传到 GitHub Releases，并在下载页标明仅支持 Apple 芯片（arm64）。如果要支持 Intel Mac，需要在 Intel runner 上再构建 x64，或制作 universal 包。
