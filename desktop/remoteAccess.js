// Remote access: a public localtunnel address for this server. It is off until the person
// using this computer turns it on, in the installer, on first launch, or in
// Profile > Devices.
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');

// scripts/installer.nsh writes the same file
const CHOICE_FILE = 'remote-access.json';

// true or false once the question has been answered, null if it hasn't
function readChoice(dir) {
  try {
    const { enabled } = JSON.parse(fs.readFileSync(path.join(dir, CHOICE_FILE), 'utf8'));
    return typeof enabled === 'boolean' ? enabled : null;
  } catch {
    return null;
  }
}

function saveChoice(dir, enabled) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, CHOICE_FILE), `${JSON.stringify({ enabled })}\n`);
}

const RETRY_MS = 5_000;
const MAX_RETRY_MS = 5 * 60_000;
const STABLE_MS = 60_000;

// onUrl is called with the public address when there is one, and null when it stops working
function createTunnel({ port, onUrl, retryMs = RETRY_MS, startWorker }) {
  const spawnWorker = startWorker
    || (() => fork(path.join(__dirname, 'tunnel-worker.js'), [String(port)], { stdio: 'pipe' }));
  let worker = null;
  let retryTimer = null;
  let failures = 0;
  let url = null;

  const setUrl = (next) => {
    if (next === url) return;
    url = next;
    onUrl(url);
  };

  const start = () => {
    if (worker || retryTimer) return;
    const startedAt = Date.now();
    const current = spawnWorker();
    worker = current;
    current.stderr?.on('data', (data) => console.warn('[Tunnel]', String(data).trim()));
    current.on('error', (err) => console.warn('[Tunnel]', err.message));
    current.on('message', (message) => {
      if (worker === current && message?.url) setUrl(message.url);
    });
    current.on('exit', () => {
      if (worker !== current) return; // stopped on purpose
      worker = null;
      setUrl(null);
      failures = Date.now() - startedAt > STABLE_MS ? 0 : failures + 1;
      const delay = Math.min(retryMs * 2 ** Math.max(failures - 1, 0), MAX_RETRY_MS);
      retryTimer = setTimeout(() => { retryTimer = null; start(); }, delay);
    });
  };

  const stop = () => {
    clearTimeout(retryTimer);
    retryTimer = null;
    failures = 0;
    const current = worker;
    worker = null;
    current?.kill();
    setUrl(null);
  };

  return { start, stop, getUrl: () => url };
}

// The first-launch question. `upgraded` is true when an earlier version, which always
// opened the tunnel, has run on this computer.
async function askChoice({ dialog, openPrivacyPolicy, upgraded }) {
  const KEEP_OFF = 0;
  const TURN_ON = 1;
  const POLICY = 2;
  for (;;) {
    const { response } = await dialog.showMessageBox({
      type: 'question',
      title: 'Cineora: remote access',
      message: 'Do you want to reach this server from outside your home?',
      detail: [
        ...(upgraded ? [
          'Cineora 1.0.0 always had this turned on. It is now your choice. If you sign in on the '
          + 'Cineora website or away from home, choose "Turn on" to keep that working.',
        ] : []),
        'Remote access gives this computer a public web address through a free service called '
        + 'localtunnel. Anyone who has the address can reach your sign-in page, and what you '
        + 'stream over it passes through localtunnel\'s servers.',
        'If you keep it off, Cineora works on this computer and on your home network.',
        'You can change this at any time in Profile > Devices.',
      ].join('\n\n'),
      buttons: ['Keep it off', 'Turn on', 'Read the privacy policy'],
      defaultId: KEEP_OFF,
      cancelId: KEEP_OFF,
      noLink: true,
    });
    if (response !== POLICY) return response === TURN_ON;
    await openPrivacyPolicy();
  }
}

module.exports = { readChoice, saveChoice, createTunnel, askChoice };
