import dotenv from 'dotenv';
dotenv.config();
// Keep recent server output for the admin Logs page (before anything logs)
import { installLogCapture } from './utils/logBuffer';
installLogCapture();

import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';

import connectDB from './db';

import routes from './routes';
import { installTmdbRetry } from './utils/tmdbRetry';
import { claimByLibraries, publishTunnelUrl, startHeartbeat } from './services/deviceService';
import { getJwtSecret } from './utils/jwtSecret';
import { readOwnServerPage } from './utils/ownServerPage';

installTmdbRetry();
getJwtSecret(); // on first start, creates this server's own secret unless JWT_SECRET is set


const app = express();
const port = process.env.PORT || 3000;

// This server's public address, empty while remote access is off. The desktop app owns the
// tunnel and sends every change over IPC (see main.js).
let tunnelUrl = process.env.TUNNEL_URL || '';
process.on('message', (message: any) => {
  if (message?.type !== 'tunnel-url') return;
  tunnelUrl = message.url || '';
  publishTunnelUrl(process.env.DEVICE_ID, () => tunnelUrl);
});

// Connect to Database
connectDB().then(async () => {
  // Configured Startup Scan
  try {
    const Library = require('./models/Library').default;
    const User = require('./models/User').default;
    const { scanLibrary } = require('./services/scannerService');

    // Automatically drop problematic email_1 index if it exists
    try {
      await User.collection.dropIndex('email_1');
      console.log('[DB Fix] Dropped legacy email_1 unique index');
    } catch (err: any) {
      if (err.codeName !== 'IndexNotFound') {
        console.log('[DB Fix] Note: email_1 index not dropped (might not exist)');
      }
    }

    const deviceId = process.env.DEVICE_ID || 'ANY';

    // Also without a public address: that clears the one an earlier run left behind
    await publishTunnelUrl(process.env.DEVICE_ID, () => tunnelUrl);

    // Claim this server for the account whose libraries it holds, and keep it marked online
    await claimByLibraries(process.env.DEVICE_ID).catch(() => { /* not critical */ });
    startHeartbeat(process.env.DEVICE_ID, () => tunnelUrl);

    const deviceQuery = process.env.DEVICE_ID ? { deviceId } : {};
    const libraries = await Library.find(deviceQuery);

    // Deduplicate by path — keep the newest library per unique path
    const uniqueLibraries = Object.values(
      libraries.reduce((acc: Record<string, any>, lib: any) => {
        const key = lib.path;
        if (!acc[key] || lib.createdAt > acc[key].createdAt) acc[key] = lib;
        return acc;
      }, {})
    );

    console.log(`Startup: Found ${libraries.length} libraries (${uniqueLibraries.length} unique paths) for device ${deviceId}. Starting scan...`);

    for (const lib of uniqueLibraries as any[]) {
      scanLibrary(lib._id, lib.path, lib.type);
    }
  } catch (e) {
    console.error("Startup scan failed:", e);
  }
});

app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
  // Stream URLs carry the login token as ?token=; never write it to the log
  const safeUrl = req.originalUrl.replace(/([?&]token=)[^&]*/gi, '$1[redacted]');
  console.log(`[${new Date().toISOString()}] ${req.method} ${safeUrl} from ${req.headers.origin || 'unknown origin'}`);
  next();
});

app.use('/api', routes);

app.get(['/health', '/api/health'], (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

const webApp = path.join(__dirname, '../../frontend/dist');
app.use(express.static(webApp, { index: false }));
// SPA fallback: every non-API path is a client route. /media/:id is one of them
// (the detail page), so it must not be excluded, or reloading a detail page 404s.
app.use((req: Request, res: Response, next) => {
  if (!['GET', 'HEAD'].includes(req.method) || req.path.startsWith('/api/')) return next();
  try {
    res.type('html').set('Cache-Control', 'no-cache').send(readOwnServerPage(path.join(webApp, 'index.html')));
  } catch {
    res.status(404).send('The web app has not been built');
  }
});

app.listen(port, () => {
  console.log(`Server is running at http://0.0.0.0:${port}`);
});
