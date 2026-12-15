import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

// Signs and checks sign-in tokens. JWT_SECRET wins when it is set: a hosted copy of the web
// app must share it. Otherwise this server makes up its own random secret on first start and
// keeps it next to its .env (%APPDATA%\local-media-server for the installed app). There is no
// built-in default: this repository is public, so anyone could forge tokens with it.
const SECRET_FILE = 'jwt-secret.txt';

// Values this repository has published, as examples or as the old default
const PUBLISHED_SECRETS = [
  'dev_jwt_secret_change_in_production',
  'your_super_secret_jwt_key_here',
  'use_the_same_secret_as_your_vercel_deployment',
  'generate_with_openssl_rand_hex_32',
  'dev_secret',
];

const configuredSecret = () => (process.env.JWT_SECRET?.trim() ? process.env.JWT_SECRET : null);

export const isPublishedSecret = () => PUBLISHED_SECRETS.includes(configuredSecret()?.trim() ?? '');

const readSecret = (file: string): string | null => {
  try {
    const secret = fs.readFileSync(file, 'utf8').trim();
    return /^[a-f0-9]{64}$/.test(secret) ? secret : null; // null: empty or damaged
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
};

export const loadOrCreateSecret = (dir: string): string => {
  const file = path.join(dir, SECRET_FILE);
  const fresh = crypto.randomBytes(32).toString('hex');
  try {
    const saved = readSecret(file);
    if (saved) return saved;
    // Written aside and renamed, so a crash can't leave half a secret behind
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${fresh}\n`, { mode: 0o600 });
    fs.renameSync(temp, file);
    return fresh;
  } catch (err) {
    console.error(`[Auth] Could not read or save ${file} (${(err as NodeJS.ErrnoException).code}). Everyone will have to sign in again after a restart.`);
    return fresh;
  }
};

let ownSecret: string | null = null;

export const getJwtSecret = (): string =>
  configuredSecret() ?? (ownSecret ??= loadOrCreateSecret(process.cwd()));
