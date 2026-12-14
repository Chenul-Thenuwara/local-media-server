// Prepares the backend for the desktop installer.
//
// electron-builder only bundles the root project's dependencies, so the backend's own
// node_modules never made it into the app and the packaged server crashed on its first
// require. This copies the compiled backend to build/backend and installs its production
// dependencies there; package.json ships that folder as-is next to app.asar
// (build.extraResources), where the app runs it with Electron's Node.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'backend');
const out = path.join(root, 'build', 'backend');

if (!fs.existsSync(path.join(src, 'dist', 'index.js'))) {
  console.error('backend/dist is missing: run "npm run build" first');
  process.exit(1);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

fs.cpSync(path.join(src, 'dist'), path.join(out, 'dist'), { recursive: true });
for (const file of ['package.json', 'package-lock.json']) {
  if (fs.existsSync(path.join(src, file))) fs.copyFileSync(path.join(src, file), path.join(out, file));
}

console.log('Installing backend production dependencies into build/backend ...');
execSync('npm ci --omit=dev --no-audit --no-fund', { cwd: out, stdio: 'inherit' });
// ffprobe-static ships a binary for every OS and CPU (~340 MB). Keep only the one for the
// platform being built (the installer is built on its target OS).
const ffprobeBin = path.join(out, 'node_modules', 'ffprobe-static', 'bin');
if (fs.existsSync(ffprobeBin)) {
  for (const platform of fs.readdirSync(ffprobeBin)) {
    const platformDir = path.join(ffprobeBin, platform);
    if (platform !== process.platform) {
      fs.rmSync(platformDir, { recursive: true, force: true });
      continue;
    }
    for (const arch of fs.readdirSync(platformDir)) {
      if (arch !== process.arch) fs.rmSync(path.join(platformDir, arch), { recursive: true, force: true });
    }
  }
}

console.log('Backend staged at build/backend');
