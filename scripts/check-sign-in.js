// Used by windows-installer.yml: signs up and in to a packaged app that has no JWT_SECRET.
// Run it only against a throwaway database, it creates an account.
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

const server = 'http://localhost:3000';
const secretFile = path.join(process.env.APPDATA, 'local-media-server', 'jwt-secret.txt');
const account = { name: 'CI', email: 'ci@example.com', password: 'throwaway-password' };

const post = (url, body) => fetch(server + url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const statusWith = async (token) => (await fetch(`${server}/api/auth/profiles`, {
  headers: { Authorization: `Bearer ${token}` },
})).status;

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      if ((await fetch(`${server}/api/health`)).ok) return;
    } catch { /* not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('The app did not start its server');
}

async function main() {
  await waitForServer();
  if (!/^[a-f0-9]{64}\s*$/.test(fs.readFileSync(secretFile, 'utf8'))) throw new Error('No generated secret');
  const registered = (await post('/api/auth/register', account)).status;
  const login = await post('/api/auth/login', account);
  const { _id, token } = login.ok ? await login.json() : {};
  const result = {
    registered,
    login: login.status,
    signedIn: await statusWith(token),
    forged: await statusWith(jwt.sign({ id: String(_id) }, 'dev_jwt_secret_change_in_production')),
  };
  console.log(result);
  if (JSON.stringify(Object.values(result)) !== '[201,200,200,401]') throw new Error('Unexpected result');
}

main().then(() => process.exit(0), (err) => { console.error(err.message); process.exit(1); });
