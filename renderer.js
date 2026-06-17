const pickerEl = document.getElementById('picker');
const appListEl = document.getElementById('appList');
const noBindBtn = document.getElementById('noBindBtn');
const pickerQuitBtn = document.getElementById('pickerQuitBtn');
const blackEl = document.getElementById('black');
const opacityEl = document.getElementById('opacity');
const closeBtn = document.getElementById('closeBtn');
const resizeHandle = document.getElementById('resizeHandle');

let cfg = { opacity: 0.85 };

// ---------- 初始化 ----------
(async function init() {
  const saved = await window.api.getConfig();
  if (saved && typeof saved.opacity === 'number') cfg.opacity = saved.opacity;
  opacityEl.value = Math.round(cfg.opacity * 100);
  blackEl.style.opacity = cfg.opacity;

  // #bar = 重建出来的遮挡条窗口；或非 Mac：都跳过面板，直接当遮挡条用
  if (location.hash === '#bar' || window.api.platform !== 'darwin') {
    pickerEl.style.display = 'none';
    return;
  }

  await populatePicker();
})();

// 填充并显示选择面板（首次和「重新选择」都用）
async function populatePicker() {
  appListEl.innerHTML = '';
  const apps = await window.api.listApps();
  for (const a of apps) {
    const btn = document.createElement('button');
    btn.className = 'app-btn';
    btn.textContent = a.name;
    btn.title = a.bundleId;
    btn.addEventListener('click', () => choose(a.bundleId, a.name));
    appListEl.appendChild(btn);
  }
  if (apps.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'app-empty';
    empty.textContent = '没拿到应用列表，可以选「不绑定」直接用';
    appListEl.appendChild(empty);
  }
  pickerEl.style.display = 'flex';
}

function choose(bundleId, appName) {
  window.api.bindApp(bundleId, appName);   // null = 不绑定
  pickerEl.style.display = 'none';
}

// 从菜单栏「重新选择」回到面板
window.api.onShowPicker(() => { populatePicker(); });

noBindBtn.addEventListener('click', () => choose(null));
pickerQuitBtn.addEventListener('click', () => window.api.quit());

// 测试通道：主进程要求跳过面板（仅测试用）
window.api.onTestSkipPicker(() => { pickerEl.style.display = 'none'; });

// ---------- 控件事件 ----------
opacityEl.addEventListener('input', () => {
  cfg.opacity = opacityEl.value / 100;
  blackEl.style.opacity = cfg.opacity;
  window.api.saveConfig({ opacity: cfg.opacity });
});

closeBtn.addEventListener('click', () => window.api.quit());

// ---------- 右下角拖动缩放 ----------
resizeHandle.addEventListener('mousedown', async (e) => {
  e.preventDefault();
  const start = await window.api.getBounds();
  if (!start) return;
  const sx = e.screenX, sy = e.screenY;

  function onMove(ev) {
    const w = Math.max(120, start.width + (ev.screenX - sx));
    const h = Math.max(40, start.height + (ev.screenY - sy));
    window.api.setBounds({ x: start.x, y: start.y, width: Math.round(w), height: Math.round(h) });
  }
  function onUp() {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  }
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
});
