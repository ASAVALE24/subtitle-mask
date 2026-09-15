<div align="center">

<img src="icon.png" width="120" alt="遮字幕" />

# 遮字幕 · Subtitle Mask

看剧时挡住中文字幕的小工具 —— 一条浮在最上层的黑条，帮你练习只看外语字幕。

A tiny always-on-top bar that covers the Chinese subtitles while you watch, so you can read only the foreign-language line.

</div>

---

## ⬇️ 下载使用（普通用户看这里）

到 **[Releases 下载页](https://github.com/ASAVALE24/subtitle-mask/releases/latest)** 下载对应自己设备的文件即可，不用碰下面的代码：

| 设备 | 下载文件 |
|------|----------|
| 🖥️ Mac（Apple 芯片 M1/M2/M3/M4） | `ZheZiMu-Mac.zip` |
| 🪟 Windows（64 位 Win10 / Win11） | `ZheZiMu-Windows.zip` |
| 🤖 安卓手机 / 平板（含华为鸿蒙） | `ZheZiMu-Android.zip` |

每个压缩包里都带《使用说明.txt》。首次打开会被系统拦一下（个人作者、无付费签名），按说明放行即可，只需一次。

---

## 这是什么

看美剧 / 外语剧时，想强迫自己只看外语字幕、不去瞟下面的中文翻译。这个工具就是一条**可以浮在任何窗口（包括全屏视频）上面的黑色遮挡条**：拖到中文字幕的位置、调好大小和深浅，中文就被挡住了。

- 🖥️ **macOS**：功能最全，支持「绑定某个软件，切走自动隐藏、切回自动出现、软件关掉就一起退出」
- 🪟 **Windows**：纯遮挡条（拖动 / 缩放 / 调深浅 / 关闭），暂不含自动显隐
- 🤖 **Android**：通过系统悬浮窗实现，适合平板上看剧

> ❌ iOS 做不了：苹果不允许任何 App 浮在别的 App 上面，这是系统层面的限制，不是技术或付费能解决的。

## 功能

- 一条全黑遮挡条，**浮在所有窗口最上层**（含全屏播放）
- 拖动改变位置、拖右下角改变大小
- 滑条调节深浅（不透明度）
- 自动记住上次的位置、大小、深浅
- 卡通马卡龙黄图标 🟡
- **（仅 macOS）绑定应用**：只在指定软件最前面时显示，切走自动隐藏，软件退出则一并关闭

## 平台支持

| 平台 | 遮挡 / 拖动 / 缩放 / 深浅 | 绑定应用自动显隐 | 打包形式 |
|------|:---:|:---:|---|
| macOS (Apple 芯片) | ✅ | ✅ | `.app` |
| Windows 10/11 (x64) | ✅ | ❌（系统差异，暂未做） | 免安装文件夹 + `.exe` |
| Android (含鸿蒙 4.x) | ✅ | ❌ | `.apk` |

---

## 给普通用户：怎么用

各平台的使用说明见 [`使用说明.txt`](使用说明.txt)。简版：

- **macOS**：双击 `.app` → 选择要绑定的软件（或选「不绑定」）→ 把黑条拖到字幕处。
- **Windows**：解压后双击 `遮字幕.exe` → 拖黑条到字幕处。首次打开点「更多信息 → 仍要运行」。
- **Android**：装好 APK → 开启「悬浮窗权限」→ 打开遮挡条 → 切到播放软件。

**快捷键（桌面端）**：`⌘/Ctrl + Shift + H` 临时显隐 ；`Ctrl + Shift + Q` 强制关闭。

---

## 给开发者

### 桌面版（macOS / Windows）从源码运行

基于 [Electron](https://www.electronjs.org/)，纯前端 + 少量系统调用，无其它依赖。

```bash
npm install
npm start
```

主要文件：

| 文件 | 作用 |
|------|------|
| `main.js` | 主进程：窗口、置顶、绑定逻辑、快捷键 |
| `preload.js` | 安全地把接口暴露给界面 |
| `index.html` / `renderer.js` / `styles.css` | 遮挡条与选择面板的界面 |
| `winhelper.swift` | 窗口探测器：查「绑定的应用是否在最前面、是否有可见窗口」（需编译） |
| `icon.png` | 图标源图 |

macOS 需先把探测器编译出来：`swiftc winhelper.swift -o winhelper`（没编译也能跑，只是会退回只看「最前面应用」、没有最小化检测）。

### 打包成可分发的应用

现在可以直接运行 `./build-mac.sh` 构建 Apple 芯片版 DMG/ZIP。签名和公证流程见 [`RELEASE.md`](RELEASE.md)。

macOS 直接分发需要 Developer ID Application 签名和 Apple 公证；仅有 Apple Development 证书只能用于开发测试。

旧版手动打包思路：

- **macOS**：复制 `node_modules/electron/dist/Electron.app`，把上面几个源文件放进 `Contents/Resources/app/`，改 `Info.plist` 的名字 / 图标 / Bundle ID，再 `codesign --force --deep --sign - 你的.app`（Apple 芯片必须重新签名），最后用 `ditto -c -k --keepParent` 打包。
- **Windows**：解压官方 `electron-vX-win32-x64.zip`，把源文件放进 `resources/app/`，可用 [`resedit`](https://www.npmjs.com/package/resedit) 给 `electron.exe` 换图标、改名。

### 安卓版

纯 Java、无第三方依赖，手动构建链 `aapt2 → javac → d8 → zipalign → apksigner`。

```bash
# 需先装好 Android SDK（build-tools 33.0.2、platform android-33）和 JDK 17
export ANDROID_SDK_ROOT=/path/to/android/sdk
cd android
./build.sh        # 首次会自动生成签名密钥，产出 遮字幕.apk
```

主要文件：

| 文件 | 作用 |
|------|------|
| `android/src/.../MainActivity.java` | 引导开启悬浮窗权限、开关遮挡条 |
| `android/src/.../OverlayService.java` | 悬浮窗服务：黑条、拖动、缩放、深浅、前台保活 |
| `android/AndroidManifest.xml` | 权限与组件声明 |
| `android/build.sh` | 手动打包脚本 |

---

## 工作原理：macOS 的「绑定应用」

每 0.3 秒用 `winhelper`（基于 `NSWorkspace` + `CGWindowList`，无需录屏/辅助功能权限）看一眼绑定的应用：

- 它在最前面、且有「真正显示在屏幕上的窗口」→ 显示遮挡条
- 切走 / **最小化**（没有可见窗口了）→ 立即隐藏
- 已退出 → 整个工具退出

**浮在全屏视频之上**是关键点：选定应用后，工具会切换为「配件型 App」（`app.dock.hide()`）并**重建遮挡条窗口** —— 只有「生来就是配件型」的窗口，配合 `setAlwaysOnTop('screen-saver')` + `setVisibleOnAllWorkspaces({ visibleOnFullScreen: true })`，才能出现在别的应用的「全屏专属桌面」上。显示用 `showInactive()` 不抢焦点。Windows 上无对应接口，故为纯遮挡条、不带绑定。

## 已知限制

- **iOS 无法实现**（系统不允许悬浮在其它 App 之上）。
- **Windows 版无自动显隐**（依赖的前台窗口探测方式与 macOS 不同）。
- 桌面版打包后未做官方签名 / 公证，首次打开需手动放行（macOS 右键打开或 `xattr -cr`；Windows「仍要运行」）。
- 华为等机型的省电策略可能在后台杀掉安卓版，需在电池设置里允许后台活动。

## License

[MIT](LICENSE) © 2026 asa
