const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const crypto = require('crypto');
const localtunnel = require('localtunnel');

let mainWindow;
let backendProcess;
let tunnelInstance;

// Prevent tunnel connection errors from crashing the Electron main process
process.on('uncaughtException', (err) => {
  if (err.message && (err.message.includes('localtunnel') || err.message.includes('connection refused') || err.message.includes('ECONNREFUSED'))) {
    console.warn('[Tunnel] Connection error (suppressed):', err.message);
  } else {
    console.error('[Uncaught Exception]', err);
  }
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

async function startTunnel() {
  console.log('Starting localtunnel...');
  try {
    tunnelInstance = await localtunnel({ port: 3000 });
    console.log('Tunnel URL:', tunnelInstance.url);
    
    tunnelInstance.on('close', () => {
      console.log('Tunnel closed — reconnecting in 5s...');
      setTimeout(startTunnel, 5000);
    });

    // Suppress unhandled errors from the tunnel connection (e.g. ECONNREFUSED)
    tunnelInstance.on('error', (err) => {
      console.warn('[Tunnel] Error (suppressed):', err.message);
    });

    return tunnelInstance.url;
  } catch (e) {
    console.error('Tunnel error:', e);
    return null;
  }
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
    '# JWT_SECRET=use_the_same_secret_as_your_vercel_deployment',
    '# TMDB_API_KEY=',
    '# GEMINI_API_KEY=',
    '# SPOTIFY_CLIENT_ID=',
    '# SPOTIFY_CLIENT_SECRET=',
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

function startBackend(deviceId, tunnelUrl) {
  const isDev = !app.isPackaged;

  const env = {
    ...process.env,
    DEVICE_ID: deviceId,
    TUNNEL_URL: tunnelUrl || '',
    PORT: '3000'
  };

  if (isDev) {
    const backendPath = path.join(__dirname, 'backend', 'src', 'index.ts');
    backendProcess = spawn(
      process.platform === 'win32' ? 'npx.cmd' : 'npx',
      ['ts-node', backendPath],
      {
        cwd: path.join(__dirname, 'backend'),
        env,
        stdio: 'pipe',
        shell: process.platform === 'win32'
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
        stdio: 'pipe'
      }
    );
  }

  backendProcess.stdout.on('data', (data) => console.log(`[Backend]: ${data}`));
  backendProcess.stderr.on('data', (data) => console.error(`[Backend Area]: ${data}`));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: '#07070B',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  const isDev = !app.isPackaged;

  if (isDev) {
    // Vite picks the next available port if 5173 is busy — read from env or try common ports
    const vitePort = process.env.VITE_PORT || 5173;
    mainWindow.loadURL(`http://localhost:${vitePort}`);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadURL('http://localhost:3000');
  }

  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  const deviceId = getDeviceId();
  console.log('App started with Device ID:', deviceId);
  
  // 1. Establish secure tunnel first
  const tunnelUrl = await startTunnel();
  
  // 2. Start backend and pass the tunnel URL via ENV
  startBackend(deviceId, tunnelUrl);
  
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
  if (tunnelInstance) {
    try {
      tunnelInstance.close();
    } catch (e) {
      // ignore
    }
    tunnelInstance = null;
  }
}

app.on('before-quit', killBackend);

app.on('window-all-closed', function () {
  killBackend();
  if (process.platform !== 'darwin') app.quit();
});

app.on('quit', killBackend);
