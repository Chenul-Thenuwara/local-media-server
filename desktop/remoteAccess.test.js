const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const { readChoice, saveChoice, createTunnel, askChoice } = require('./remoteAccess');

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cineora-'));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('the choice is unanswered until saved, then survives', () => {
  const dir = path.join(tempDir(), 'not-created-yet');
  assert.equal(readChoice(dir), null);
  saveChoice(dir, true);
  assert.equal(readChoice(dir), true);
  saveChoice(dir, false);
  assert.equal(readChoice(dir), false);
});

test('a damaged choice file means ask again, never on', () => {
  const dir = tempDir();
  for (const content of ['', '{', '{"enabled":"yes"}', 'null']) {
    fs.writeFileSync(path.join(dir, 'remote-access.json'), content);
    assert.equal(readChoice(dir), null);
  }
});

test('reads what the installer writes', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'installer.nsh'), 'utf8');
  const written = [...script.matchAll(/FileWrite \$0 '(.+?)\$\\n'/g)].map((m) => m[1]);
  assert.equal(written.length, 2);
  const dir = tempDir();
  const read = written.map((content) => {
    fs.writeFileSync(path.join(dir, 'remote-access.json'), `${content}\n`);
    return readChoice(dir);
  });
  assert.deepEqual(read, [true, false]);
});

const fakeWorkers = () => {
  const workers = [];
  const startWorker = () => {
    const worker = new EventEmitter();
    worker.killed = false;
    worker.kill = () => { worker.killed = true; setImmediate(() => worker.emit('exit')); };
    workers.push(worker);
    return worker;
  };
  return { workers, startWorker };
};

test('starts nothing until told to, and stopping ends the connection for good', async () => {
  const { workers, startWorker } = fakeWorkers();
  const urls = [];
  const tunnel = createTunnel({ port: 1, onUrl: (u) => urls.push(u), retryMs: 5, startWorker });
  assert.equal(workers.length, 0);

  tunnel.start();
  tunnel.start();
  assert.equal(workers.length, 1);
  workers[0].emit('message', { url: 'https://a.loca.lt' });
  assert.equal(tunnel.getUrl(), 'https://a.loca.lt');

  tunnel.stop();
  assert.equal(workers[0].killed, true);
  workers[0].emit('message', { url: 'https://late.loca.lt' });
  await wait(30);
  assert.equal(workers.length, 1);
  assert.equal(tunnel.getUrl(), null);
  assert.deepEqual(urls, ['https://a.loca.lt', null]);
});

test('reconnects after a drop and reports the new address', async () => {
  const { workers, startWorker } = fakeWorkers();
  const urls = [];
  const tunnel = createTunnel({ port: 1, onUrl: (u) => urls.push(u), retryMs: 5, startWorker });
  tunnel.start();
  workers[0].emit('message', { url: 'https://a.loca.lt' });
  workers[0].emit('exit');
  await wait(30);
  workers[1].emit('message', { url: 'https://b.loca.lt' });
  assert.deepEqual(urls, ['https://a.loca.lt', null, 'https://b.loca.lt']);
  tunnel.stop();
});

test('stopping while waiting to reconnect cancels it', async () => {
  const { workers, startWorker } = fakeWorkers();
  const tunnel = createTunnel({ port: 1, onUrl: () => {}, retryMs: 10, startWorker });
  tunnel.start();
  workers[0].emit('exit');
  tunnel.stop();
  await wait(40);
  assert.equal(workers.length, 1);
});

test('the first-launch question defaults to off and tells 1.0.0 users what changed', async () => {
  const shown = [];
  const dialogAnswering = (...responses) => ({
    showMessageBox: async (options) => { shown.push(options); return { response: responses.shift() }; },
  });
  let policyOpened = 0;
  const openPrivacyPolicy = async () => { policyOpened += 1; };

  assert.equal(await askChoice({ dialog: dialogAnswering(0), openPrivacyPolicy, upgraded: false }), false);
  assert.equal(shown[0].defaultId, 0);
  assert.equal(shown[0].cancelId, 0);
  assert.doesNotMatch(shown[0].detail, /1\.0\.0/);

  // Reading the policy comes back to the question
  assert.equal(await askChoice({ dialog: dialogAnswering(2, 1), openPrivacyPolicy, upgraded: true }), true);
  assert.equal(policyOpened, 1);
  assert.match(shown[1].detail, /1\.0\.0 always had this turned on/);
});
