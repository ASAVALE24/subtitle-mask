// 遮字幕（Subtitle Mask）—— 作者 / 主人：asa
// 看剧时挡住中文字幕的悬浮遮挡条。
const { app, BrowserWindow, ipcMain, globalShortcut, screen, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec, execFile } = require('child_process');

// 窗口探测器（Swift 编译的小程序）：判断绑定的应用是否在最前面、是否有可见窗口
const helperPath = path.join(__dirname, 'winhelper');
const hasHelper = fs.existsSync(helperPath);

// 部分 Windows 机器 GPU/沙箱不兼容，双击打不开（"GPU process isn't usable"）。
// 朋友实测：加 --no-sandbox --disable-gpu 就能跑。把这两个开关直接内置，
// 这样双击就能开、不用每次手动敲命令。遮挡条很简单，关掉这些不影响效果。Mac 不动。
if (process.platform !== 'darwin') {
  app.commandLine.appendSwitch('no-sandbox');
  app.commandLine.appendSwitch('disable-gpu');
  app.disableHardwareAcceleration();
}

// 说明：每次双击桌面图标 = 先杀掉旧实例再开新的（在启动脚本里做），
// 所以这里不需要单实例锁，也不需要菜单栏图标——找不到条就回桌面重点一下即可。

const settingsPath = path.join(app.getPath('userData'), 'settings.json');

let settings = {
  bounds: null,
  opacity: 0.85    // 遮挡层不透明度（越大越挡得严）
};

try {
  Object.assign(settings, JSON.parse(fs.readFileSync(settingsPath, 'utf8')));
} catch (_) { /* 第一次运行没有配置文件，用默认值 */ }

let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2)); } catch (_) {}
  }, 250);
}

let win;
let picking = true;         // 正在「选要浮在哪个应用上」的阶段
let bindTarget = null;      // 绑定的应用 bundleID；null = 不绑定（一直显示）
let selfFocused = false;    // 用户正在操作遮挡条（调滑条/点关闭）
let visibleState = true;    // 当前遮挡条应否显示
let bindTimer = null;

function defaultBounds() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const w = 760, h = 90;
  return { width: w, height: h, x: Math.round((width - w) / 2), y: Math.round(height - 150) };
}

// 选择面板用的窗口位置：屏幕居中的小面板
function pickerBounds() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const w = 400, h = 480;
  return { width: w, height: h, x: Math.round((width - w) / 2), y: Math.round((height - h) / 2) };
}

const IS_MAC = process.platform === 'darwin';

// mode: 'picker'（默认，选择面板）或 'bar'（遮挡条本体）
// 关键：遮挡条窗口必须在「配件型 App」状态下新建，才能浮到别的应用的全屏桌面上，
// 所以绑定后会用 'bar' 模式重建窗口。
function createWindow(mode) {
  const isBar = mode === 'bar';
  picking = IS_MAC && !isBar;
  const usePicker = IS_MAC && !isBar;
  const b = usePicker ? pickerBounds() : (settings.bounds || defaultBounds());
  win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    minWidth: 120, minHeight: 40,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: true,
    movable: true,
    skipTaskbar: true,
    fullscreenable: false,
    show: !isBar,               // 遮挡条窗口先隐藏，交给 setVisible 控制
    backgroundColor: '#00000000',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  visibleState = !isBar;

  // 浮在所有窗口（含全屏 App）最上层
  applyTopMost();

  win.loadFile('index.html', isBar ? { hash: 'bar' } : undefined);

  // 选择阶段不保存窗口位置（那是面板的位置，不是遮挡条的）
  const persist = () => {
    if (win && !picking) { settings.bounds = win.getBounds(); saveSettings(); }
  };
  win.on('move', persist);
  win.on('resize', persist);

  // 用户点到遮挡条上（调滑条/关闭）时，视为「自己在用」，不要被隐藏
  win.on('focus', () => { selfFocused = true; });
  win.on('blur', () => { selfFocused = false; });
}

// 销毁旧窗口、以「配件型遮挡条」重建新窗口（让条能浮上全屏）
function recreateAsBar() {
  const old = win;
  createWindow('bar');
  if (old && !old.isDestroyed()) old.destroy();
}

// ===== 列出当前打开的应用（type=Foreground 的，即有窗口的普通应用）=====
function listApps() {
  return new Promise((resolve) => {
    exec('lsappinfo list', { timeout: 3000, maxBuffer: 4 * 1024 * 1024 }, (err, out) => {
      if (err || !out) return resolve([]);
      const apps = [];
      const seen = new Set();
      const blocks = out.split(/^\s*\d+\)\s*/m).slice(1);
      for (const blk of blocks) {
        const name = (blk.match(/^"([^"]+)"/) || [])[1];
        const type = (blk.match(/type="([^"]+)"/) || [])[1];
        const bid = (blk.match(/bundleID="([^"]+)"/) || [])[1];
        if (!name || !bid || type !== 'Foreground') continue;
        if (bid === 'com.github.Electron' || bid === 'com.asa.zhezimu') continue;  // 排除自己
        if (seen.has(bid)) continue;
        seen.add(bid);
        apps.push({ name, bundleId: bid });
      }
      resolve(apps);
    });
  });
}

// 让窗口浮在最上层、并能出现在「全屏专属桌面」上。
// skipTransformProcessType 防止切换全屏时窗口被踢出全屏桌面（看视频全屏后消失的根因之一）。
function applyTopMost() {
  if (!win) return;
  win.setAlwaysOnTop(true, 'screen-saver');
  if (IS_MAC) {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  }
}

// ===== 显示 / 隐藏遮挡条（showInactive 以免抢走视频窗口的焦点）=====
function setVisible(v) {
  if (!win || v === visibleState) return;
  visibleState = v;
  console.log('[bind]', v ? 'SHOW' : 'HIDE', new Date().toLocaleTimeString());
  if (v) {
    win.showInactive();
    applyTopMost();
  } else {
    win.hide();
  }
}

// 探测绑定的应用现在的状态。回调 {frontMatch, hasWindow, running} 或 null。
// 用「前缀匹配」：比如绑定夸克网盘后，它的播放器窗口
// (com.quark.clouddrive.desktop.helper.player) 也算作夸克，不会误隐藏。
function probeBound(cb) {
  if (hasHelper) {
    execFile(helperPath, [bindTarget], { timeout: 2000 }, (err, stdout) => {
      if (err || !stdout) return cb(null);
      const [front, hasWin, run] = stdout.trim().split('|');
      cb({
        front: front,
        frontMatch: !!front && front.startsWith(bindTarget),
        hasWindow: hasWin === '1',
        running: run === '1'
      });
    });
  } else {
    // 退路：没有编译好的探测器时，退回只看「最前面应用」（无最小化/窗口检测）
    const cmd =
      'fb=$(lsappinfo info -only bundleid "$(lsappinfo front)" 2>/dev/null | awk -F\\" \'{print $4}\'); ' +
      'if lsappinfo find bundleid="' + bindTarget + '" 2>/dev/null | grep -q ASN; then r=1; else r=0; fi; ' +
      'echo "$fb|$r"';
    exec(cmd, { timeout: 2000 }, (err, stdout) => {
      if (err || !stdout) return cb(null);
      const [front, run] = stdout.trim().split('|');
      cb({ front: front, frontMatch: !!front && front.startsWith(bindTarget), hasWindow: true, running: run === '1' });
    });
  }
}

// ===== 绑定循环：每 0.3 秒看一眼绑定的应用，反应要快 =====
let lastProbeLog = '';
function startBinding() {
  let inFlight = false;
  bindTimer = setInterval(() => {
    if (inFlight) return;          // 上一次还没返回就跳过，避免堆积
    inFlight = true;
    probeBound((res) => {
      inFlight = false;
      if (!res) return;
      // 诊断日志（状态变化时打印）
      const dbg = `front=${res.front || ''} match=${res.frontMatch ? 1 : 0} win=${res.hasWindow ? 1 : 0} run=${res.running ? 1 : 0}`;
      if (dbg !== lastProbeLog) { console.log('[probe]', dbg); lastProbeLog = dbg; }

      if (!res.running) {            // 绑定的应用关闭了 → 工具立即退出
        console.log('[bind] target quit -> exit');
        app.quit();
        return;
      }
      // 显示条件：绑定的应用在最前面、且有真正显示在屏幕上的窗口（最小化/切走/关闭都立刻隐藏）；
      // 或者用户正在操作遮挡条本身。
      const watching = res.frontMatch && res.hasWindow;
      setVisible(watching || selfFocused);
    });
  }, 300);
}

// 用户在面板上做出了选择
function doBind(bundleId, appName) {
  picking = false;
  bindTarget = bundleId || null;
  if (IS_MAC) {
    // 变成「配件型」App（不在程序坞露脸）+ 重建窗口——只有「生来就是配件型」的窗口
    // 才能浮在别的应用的「全屏专属桌面」之上（看 B 站/视频全屏时不再消失的关键）。
    if (app.dock) app.dock.hide();
    recreateAsBar();
  } else if (win) {
    win.setBounds(settings.bounds || defaultBounds());
  }
  if (bindTarget) {
    // 绑定后先藏着，等绑定的应用切到最前面、且有可见窗口时才出现。
    selfFocused = false;
    setVisible(false);
    startBinding();
    // 选完后把绑定的应用切到最前面：你本来就开着它的话，条会立刻出现，不用再手动点窗口。
    exec('open -b ' + bindTarget, () => {});
  } else {
    // 「不绑定」→ 一直显示
    setVisible(true);
  }
  console.log('[bind] bound to:', bindTarget || '(none, always show)');
}

app.whenReady().then(() => {
  // 程序坞图标用可爱的马卡龙黄小图
  if (process.platform === 'darwin' && app.dock) {
    try {
      const img = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
      if (!img.isEmpty()) app.dock.setIcon(img);
    } catch (_) {}
  }

  createWindow();

  // 全局快捷键：快速隐藏 / 显示遮挡条
  globalShortcut.register('CommandOrControl+Shift+H', () => {
    if (!win) return;
    if (win.isVisible()) win.hide(); else win.show();
  });
  // 全局快捷键：强制关闭整个工具（兜底）
  globalShortcut.register('Control+Shift+Q', () => app.quit());

  // 测试用：TEST_BIND=bundleid 跳过面板直接绑定
  if (process.env.TEST_BIND) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        doBind(process.env.TEST_BIND);
        win.webContents.send('test-skip-picker');
      }, 800);
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// ===== 渲染进程接口 =====
ipcMain.handle('list-apps', () => listApps());

ipcMain.on('bind-app', (_e, bundleId, appName) => doBind(bundleId, appName));

ipcMain.on('config-changed', (_e, partial) => {
  Object.assign(settings, partial);
  saveSettings();
});

ipcMain.handle('get-config', () => settings);

ipcMain.handle('get-bounds', () => (win ? win.getBounds() : null));

ipcMain.on('set-bounds', (_e, b) => { if (win) win.setBounds(b); });

ipcMain.on('quit-app', () => app.quit());

app.on('will-quit', () => {
  clearInterval(bindTimer);
  globalShortcut.unregisterAll();
});

// 关掉所有窗口就退出（这是个单窗口工具）
app.on('window-all-closed', () => app.quit());
