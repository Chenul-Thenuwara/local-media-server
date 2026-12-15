const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const crypto = require('crypto');
const { readChoice, saveChoice, createTunnel, askChoice } = require('./desktop/remoteAccess');

const PORT = 3000;

let mainWindow;
let backendProcess;

process.on('uncaughtException', (err) => {
  console.error('[Uncaught Exception]', err);
});

function getDeviceId() {
  const userDataPath = app.getPath('userData');
  const deviceIdPath = path.join(userDataPath, 'device_id.txt');
  
  if (fs.existsSync(deviceIdPath)) {
    return fs.readFileSync(deviceIdPath, 'utf8').trim();
  } else {
    const newId = crypto.randomUUID();
    fs.writeFileSync(deviceIdPath, newId);
    return newId;
  }
}

// The public address, only while remote access is on. The backend saves it in the database,
// where signing in on the hosted website looks it up, and clears it when it is null.
const tunnel = createTunnel({
  port: PORT,
  onUrl: (url) => {
    console.log(url ? `[Tunnel] Remote access at ${url}` : '[Tunnel] No public address');
    if (backendProcess?.connected) backendProcess.send({ type: 'tunnel-url', url });
  },
});

function openPrivacyPolicy() {
  return app.isPackaged
    ? shell.openPath(path.join(process.resourcesPath, 'PRIVACY.txt'))
    : shell.openPath(path.join(__dirname, 'PRIVACY.md'));
}

// Settings for the installed app live in its user-data folder
// (%APPDATA%\local-media-server\.env on Windows: Electron uses package.json's name); the backend reads .env from
// its working directory. Write a commented template on first run so it's easy to find.
function ensureEnvTemplate(dir) {
  const envPath = path.join(dir, '.env');
  if (fs.existsSync(envPath)) return;
  const template = [
    '# Local Media Server settings. Uncomment and fill in, then restart the app.',
    '# MONGO_URI=mongodb://127.0.0.1:27017/lms',
    '# JWT_SECRET is only needed if you also host the web app: use the same value there.',
    '# Without it, the app makes its own random secret (jwt-secret.txt in this folder).',
    '# JWT_SECRET=',
    '# TMDB_API_KEY=',
    '# GEMINI_API_KEY=',
    '# In the Spotify dashboard, add this redirect URI to your app (localhost is refused):',
    `# http://127.0.0.1:${PORT}/api/spotify/auth/callback`,
    '# SPOTIFY_CLIENT_ID=',
    '# SPOTIFY_CLIENT_SECRET=',
    '# In the Google Cloud console, add this redirect URI to your client:',
    `# http://localhost:${PORT}/google-callback`,
    '# GOOGLE_CLIENT_ID=',
    '# GOOGLE_CLIENT_SECRET=',
    '',
  ].join('\n');
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(envPath, template);
  } catch (err) {
    console.error('Could not write settings template:', err);
  }
}

function startBackend(deviceId) {
  const isDev = !app.isPackaged;

  const env = {
    ...process.env,
    DEVICE_ID: deviceId,
    TUNNEL_URL: tunnel.getUrl() || '',
    PORT: String(PORT),
    APP_LOCAL_URL: appUrl() // where Spotify and Google sign-ins come back to
  };

  if (isDev) {
    const backendPath = path.join(__dirname, 'backend', 'src', 'index.ts');
    // node directly, not npx: the IPC channel doesn't survive npx's shell on Windows
    backendProcess = spawn(
      'node',
      ['-r', 'ts-node/register', backendPath],
      {
        cwd: path.join(__dirname, 'backend'),
        env,
        stdio: ['pipe', 'pipe', 'pipe', 'ipc']
      }
    );
  } else {
    // Packaged: the server ships as a plain folder next to app.asar (resources/backend,
    // see build.extraResources and scripts/stage-backend.js). Run it with Electron's own
    // Node (ELECTRON_RUN_AS_NODE) so users don't need Node installed. Before, it ran
    // `node` on a file inside app.asar without its dependencies and never started.
    const dataDir = app.getPath('userData');
    ensureEnvTemplate(dataDir);
    backendProcess = spawn(
      process.execPath,
      [path.join(process.resourcesPath, 'backend', 'dist', 'index.js')],
      {
        cwd: dataDir, // a real folder (not inside the archive); holds the .env
        env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: ['pipe', 'pipe', 'pipe', 'ipc']
      }
    );
  }

  backendProcess.stdout.on('data', (data) => console.log(`[Backend]: ${data}`));
  backendProcess.stderr.on('data', (data) => console.error(`[Backend Area]: ${data}`));
}

// Vite picks the next available port if 5173 is busy: read from env or use the default
const appUrl = () => (app.isPackaged
  ? `http://localhost:${PORT}`
  : `http://localhost:${process.env.VITE_PORT || 5173}`);

// Profile > Devices in the app's own window reads and changes the remote access choice
function handleRemoteAccess() {
  const userData = app.getPath('userData');
  const state = () => ({ enabled: readChoice(userData) === true, url: tunnel.getUrl() });
  const fromOurPage = (event) => {
    if (new URL(event.senderFrame.url).origin !== appUrl()) throw new Error('Not allowed');
  };
  ipcMain.handle('remote-access:get', (event) => {
    fromOurPage(event);
    return state();
  });
  ipcMain.handle('remote-access:set', (event, enabled) => {
    fromOurPage(event);
    if (enabled !== true) tunnel.stop(); // even if saving the choice fails
    saveChoice(userData, enabled === true);
    if (enabled === true) tunnel.start();
    return state();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: '#07070B',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'desktop', 'preload.js')
    }
  });

  mainWindow.loadURL(appUrl());
  if (!app.isPackaged) mainWindow.webContents.openDevTools();

  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  const userData = app.getPath('userData');
  // 1.0.0 always opened the tunnel and kept no choice, but it left its device ID
  const upgraded = fs.existsSync(path.join(userData, 'device_id.txt'));

  // 1. Ask about remote access if the installer hasn't. Nothing is opened before the answer.
  let remoteAccess = readChoice(userData);
  if (remoteAccess === null) {
    remoteAccess = await askChoice({ dialog, openPrivacyPolicy, upgraded });
    saveChoice(userData, remoteAccess);
  }
  handleRemoteAccess();

  const deviceId = getDeviceId();
  console.log('App started with Device ID:', deviceId);

  // 2. Start the backend. It gets the public address over IPC when there is one, so the app
  // also opens without an internet connection.
  startBackend(deviceId);
  if (remoteAccess) tunnel.start();

  // Wait a moment for the backend to start
  setTimeout(createWindow, 2000);
});

function killBackend() {
  if (backendProcess && backendProcess.pid) {
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', backendProcess.pid.toString(), '/T', '/F']);
      } else {
        backendProcess.kill('SIGTERM');
      }
    } catch (err) {
      console.error('Error terminating backend process:', err);
    }
    backendProcess = null;
  }
  tunnel.stop();
}

app.on('before-quit', killBackend);

app.on('window-all-closed', function () {
  killBackend();
  if (process.platform !== 'darwin') app.quit();
});

app.on('quit', killBackend);
