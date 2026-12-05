const { app, BrowserWindow, ipcMain, net, protocol } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync, appendFileSync } = require('node:fs');
function diagnostic(event, detail = '') {
  try { appendFileSync(path.join(app.getPath('userData'), 'frameflow-diagnostic.log'), `${new Date().toISOString()} ${event}${detail ? ' ' + detail : ''}\n`, { encoding: 'utf8', mode: 0o600 }); } catch { /* Logging must never prevent startup. */ }
}

// Keep IndexedDB in userData; isolate Chromium's disposable session cache.
const cacheDir = path.join(app.getPath('userData'), 'frameflow-session');
mkdirSync(cacheDir, { recursive: true });
app.commandLine.appendSwitch('disk-cache-dir', cacheDir);
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) app.quit();
app.on('second-instance', () => {
  const window = BrowserWindow.getAllWindows()[0];
  if (window) { if (window.isMinimized()) window.restore(); window.show(); window.focus(); }
});

const devURL = process.env.FRAMEFLOW_DESKTOP_DEV === '1' && !app.isPackaged ? 'http://127.0.0.1:5175/' : null;
const appURL = 'frameflow://app/';
protocol.registerSchemesAsPrivileged([{ scheme: 'frameflow', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

function isTrusted(url) {
  try { const parsed = new URL(url); return devURL ? parsed.origin === new URL(devURL).origin : parsed.protocol === 'frameflow:' && parsed.hostname === 'app'; }
  catch { return false; }
}

if (hasLock) app.whenReady().then(() => {
  diagnostic('app-ready', app.isPackaged ? 'packaged' : 'development');
  process.on('uncaughtExceptionMonitor', () => diagnostic('main-uncaught-exception'));
  process.on('unhandledRejection', () => diagnostic('main-unhandled-rejection'));
  const dist = path.resolve(app.getAppPath(), 'dist');
  protocol.handle('frameflow', (request) => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== 'app' || url.username || url.password || url.port) return new Response('Não encontrado', { status: 404 });
      const decoded = decodeURIComponent(url.pathname);
      if (decoded.includes('\\') || decoded.split('/').some(segment => segment === '..' || segment === '.')) return new Response('Caminho inválido', { status: 400 });
      const target = path.resolve(dist, `.${decoded === '/' ? '/index.html' : decoded}`);
      if (target !== dist && !target.startsWith(dist + path.sep)) return new Response('Caminho inválido', { status: 400 });
      return net.fetch(pathToFileURL(target).href);
    } catch { return new Response('Pedido inválido', { status: 400 }); }
  });
  const assertTrusted = event => { if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || !isTrusted(event.senderFrame.url)) throw new Error('Origem IPC não autorizada.'); };
  require('./export.cjs').registerExport(ipcMain, assertTrusted);
  ipcMain.handle('frameflow:info', (event) => {
    assertTrusted(event);
    return { platform: 'desktop', mode: devURL ? 'development' : 'production' };
  });
  const createWindow = () => {
    const window = new BrowserWindow({ title: 'FrameFlow Studio', width: 1440, height: 950, minWidth: 800, minHeight: 600, show: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    window.once('ready-to-show', () => { window.show(); });
    window.webContents.on('render-process-gone', (_event, details) => { diagnostic('renderer-gone', String(details.reason).replace(/[^a-z-]/g, '')); console.error('O renderer terminou:', details.reason); });
    window.webContents.on('unresponsive', () => diagnostic('renderer-unresponsive'));
    window.webContents.on('responsive', () => diagnostic('renderer-responsive'));
    window.webContents.on('did-finish-load', () => diagnostic('renderer-loaded'));
    window.webContents.on('did-navigate', (_event, url) => diagnostic('renderer-navigation', isTrusted(url) ? 'trusted' : 'other'));
    window.webContents.session.on('will-download', (_event, item) => { diagnostic('download-started'); item.once('done', (_event, state) => diagnostic('download-finished', ['completed','cancelled','interrupted'].includes(state) ? state : 'unknown')); });
    window.webContents.on('did-fail-load', (_event, code, description) => { diagnostic('renderer-load-failed', String(Number(code))); console.error('Falha ao carregar a interface:', code, description); });
    window.webContents.on('console-message', (event) => { if (event.level === 'error') { diagnostic('renderer-console-error'); console.error('Renderer:', event.message); } });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event, url) => { if (!isTrusted(url)) { diagnostic('navigation-blocked'); event.preventDefault(); } });
    window.loadURL(devURL || appURL).catch(error => { console.error('Não foi possível abrir o FrameFlow:', error); app.quit(); });
  };
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
