const { app, BrowserWindow, ipcMain, globalShortcut, screen, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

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

function createWindow() {
  // Mac：先显示「绑定哪个应用」面板；其它系统：没有该功能，直接出遮挡条
  picking = IS_MAC;
  const b = IS_MAC ? pickerBounds() : (settings.bounds || defaultBounds());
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
    backgroundColor: '#00000000',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // 浮在所有窗口（含全屏 App）最上层
  win.setAlwaysOnTop(true, 'screen-saver');
  if (IS_MAC) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  win.loadFile('index.html');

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

// ===== 显示 / 隐藏遮挡条（showInactive 以免抢走视频窗口的焦点）=====
function setVisible(v) {
  if (!win || v === visibleState) return;
  visibleState = v;
  console.log('[bind]', v ? 'SHOW' : 'HIDE', new Date().toLocaleTimeString());
  if (v) {
    win.showInactive();
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } else {
    win.hide();
  }
}

// ===== 绑定循环：每 0.7 秒看一眼最前面是谁、目标应用是否还活着 =====
// 用「前缀匹配」：比如绑定夸克网盘后，它的播放器窗口
// (com.quark.clouddrive.desktop.helper.player) 也算作夸克，不会误隐藏。
function startBinding() {
  const cmd =
    'fb=$(lsappinfo info -only bundleid "$(lsappinfo front)" 2>/dev/null | awk -F\\" \'{print $4}\'); ' +
    'if lsappinfo find bundleid="' + bindTarget + '" 2>/dev/null | grep -q ASN; then r=1; else r=0; fi; ' +
    'echo "$fb|$r"';

  bindTimer = setInterval(() => {
    exec(cmd, { timeout: 2000 }, (err, stdout) => {
      if (err || !stdout) return;
      const [front, run] = stdout.trim().split('|');
      if (run !== '1') {            // 绑定的应用退出了 → 工具跟着退出
        console.log('[bind] target quit -> exit');
        app.quit();
        return;
      }
      // 最前面是绑定的应用（或它的子窗口，如播放器），或正在操作遮挡条 → 显示
      const match = front && front.startsWith(bindTarget);
      setVisible(match || selfFocused);
    });
  }, 700);
}

// 用户在面板上做出了选择
function doBind(bundleId) {
  picking = false;
  bindTarget = bundleId || null;
  if (win) win.setBounds(settings.bounds || defaultBounds());
  if (bindTarget) startBinding();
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

ipcMain.on('bind-app', (_e, bundleId) => doBind(bundleId));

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
