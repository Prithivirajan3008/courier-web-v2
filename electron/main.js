const { app, BrowserWindow, protocol, shell, session, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const PROJECT = 'courier-desk';
const DIST = app.isPackaged
  ? path.join(process.resourcesPath, 'browser')
  : path.resolve(__dirname, '..', 'dist', PROJECT, 'browser');
const ICON = path.join(DIST, 'images', 'FullLogo.ico');
const DEV_URL = process.env.ELECTRON_DEV ? (process.env.ELECTRON_DEV_URL || 'http://127.0.0.1:4400') : null;

const API_HOSTS = ['courier-api-vbnh.onrender.com'];
const MIN_SPLASH_MS = 2200;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.map': 'application/json', '.txt': 'text/plain',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();

let splash = null;
let win = null;

function splashHtml() {
  let img = '';
  try { img = 'data:image/png;base64,' + fs.readFileSync(ICON).toString('base64'); } catch {}
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{margin:0;box-sizing:border-box}
  html,body{height:100%;background:transparent;overflow:hidden;font-family:'Segoe UI',Arial,sans-serif}
  .card{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
    background:#0b2928;color:#cfe3df;border-radius:18px;border:1px solid rgba(255,255,255,.12);
    -webkit-app-region:drag;animation:in .5s ease both}
  img{width:110px;height:110px;object-fit:contain;animation:pulse 1.6s ease-in-out infinite;filter:drop-shadow(0 8px 18px rgba(0,0,0,.45))}
  h1{font-size:20px;color:#fff;letter-spacing:.5px}
  p{font-size:12px;opacity:.75}
  .bar{width:180px;height:4px;background:rgba(255,255,255,.15);border-radius:4px;overflow:hidden}
  .bar i{display:block;height:100%;width:40%;background:#e8590c;border-radius:4px;animation:load 1.1s ease-in-out infinite}
  @keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
  @keyframes load{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}
  @keyframes in{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
  </style></head><body><div class="card">
    ${img ? `<img src="${img}">` : ''}
    <h1>Priya Agency</h1><div class="bar"><i></i></div><p>Loading...</p>
  </div></body></html>`;
}

function createSplash() {
  splash = new BrowserWindow({
    width: 380, height: 320, frame: false, transparent: true, resizable: false,
    center: true, alwaysOnTop: true, skipTaskbar: true, show: false, icon: ICON,
    webPreferences: { contextIsolation: true },
  });
  splash.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(splashHtml()));
  splash.once('ready-to-show', () => splash && splash.show());
}

function createMain() {
  const started = Date.now();
  win = new BrowserWindow({
    width: 1366, height: 820, minWidth: 1000, minHeight: 620,
    show: false, backgroundColor: '#eef2f1', icon: ICON, title: 'Priya Agency',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged, // off in the exe, on while developing
    },
  });
  win.setMenu(null);
  win.loadURL(DEV_URL ?? 'app://local/index.html');

  win.once('ready-to-show', () => {
    const wait = Math.max(0, MIN_SPLASH_MS - (Date.now() - started));
    setTimeout(() => {
      if (splash) { splash.close(); splash = null; }
      if (!win) return;
      win.maximize();
      win.show();
    }, wait);
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) { shell.openExternal(url); return { action: 'deny' }; }
    return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: ICON } };
  });
  win.webContents.on('did-create-window', (child) => {
    child.webContents.on('will-navigate', (e, url) => {
      if (/^https?:/i.test(url)) { e.preventDefault(); shell.openExternal(url); child.close(); } // e.g. wa.me
    });
  });

  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.priyaagency.courierdesk');

  // Serve the Angular build from app://local so absolute paths like /fonts/... work
  protocol.handle('app', async (request) => {
    const rel = decodeURIComponent(new URL(request.url).pathname);
    let file = path.normalize(path.join(DIST, rel === '/' ? 'index.html' : rel));
    if (file !== DIST && !file.startsWith(DIST + path.sep)) return new Response('Forbidden', { status: 403 });
    const missing = !fs.existsSync(file) || fs.statSync(file).isDirectory();
    if (missing) {
      if (path.extname(rel)) return new Response('Not found', { status: 404 });
      file = path.join(DIST, 'index.html'); // SPA fallback
    }
    const data = await fs.promises.readFile(file);
    return new Response(data, {
      headers: { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' },
    });
  });

  // Allow the app:// origin to call the API. Remove this block once your Express cors() allows 'app://local'.
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: API_HOSTS.map((h) => `https://${h}/*`) },
    (details, cb) => {
      const headers = { ...details.responseHeaders };
      for (const k of Object.keys(headers)) if (k.toLowerCase().startsWith('access-control-')) delete headers[k];
      headers['Access-Control-Allow-Origin'] = ['app://local'];
      headers['Access-Control-Allow-Headers'] = ['Content-Type, Authorization'];
      headers['Access-Control-Allow-Methods'] = ['GET, POST, PUT, PATCH, DELETE, OPTIONS'];
      cb(details.method === 'OPTIONS'
        ? { responseHeaders: headers, statusLine: 'HTTP/1.1 200 OK' }
        : { responseHeaders: headers });
    },
  );

  // Camera for the barcode scanner
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(['media', 'fullscreen'].includes(permission)));

  Menu.setApplicationMenu(null);
  createSplash();
  createMain();

  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) { createSplash(); createMain(); }
  });
});

app.on('second-instance', () => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });