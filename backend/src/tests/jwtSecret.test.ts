import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import User from '../models/User';
import { protect } from '../middleware/authMiddleware';
import { getJwtSecret, isPublishedSecret, loadOrCreateSecret } from '../utils/jwtSecret';
import routes from '../routes';

const OLD_DEFAULT = 'dev_jwt_secret_change_in_production';
const USER_ID = '507f1f77bcf86cd799439011';
const configured = process.env.JWT_SECRET;
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cineora-'));
const secretFile = (dir: string) => path.join(dir, 'jwt-secret.txt');

afterEach(() => {
  process.env.JWT_SECRET = configured;
  jest.restoreAllMocks();
});

describe('This server\'s own sign-in secret', () => {
  it('is random for every install and the same after a restart', () => {
    const dir = tempDir();
    const secret = loadOrCreateSecret(dir);
    expect(secret).toMatch(/^[a-f0-9]{64}$/);
    expect(loadOrCreateSecret(dir)).toBe(secret);
    expect(loadOrCreateSecret(tempDir())).not.toBe(secret);
    expect(fs.readdirSync(dir)).toEqual(['jwt-secret.txt']);
  });

  it('replaces an empty or damaged file', () => {
    for (const content of ['', '\n', 'abc123']) {
      const dir = tempDir();
      fs.writeFileSync(secretFile(dir), content);
      const secret = loadOrCreateSecret(dir);
      expect(secret).toMatch(/^[a-f0-9]{64}$/);
      expect(loadOrCreateSecret(dir)).toBe(secret);
    }
  });

  it('is still random when it cannot be saved, and is never logged', () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const missing = path.join(tempDir(), 'missing');
    const secret = loadOrCreateSecret(missing);
    expect(secret).toMatch(/^[a-f0-9]{64}$/);
    expect(loadOrCreateSecret(missing)).not.toBe(secret);
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain(secret);
  });
});

describe('JWT_SECRET', () => {
  it('wins when it is set, so a hosted copy can share it', () => {
    const cwd = jest.spyOn(process, 'cwd');
    process.env.JWT_SECRET = 'shared-with-the-hosted-copy';
    expect(getJwtSecret()).toBe('shared-with-the-hosted-copy');
    expect(cwd).not.toHaveBeenCalled(); // no file is read or written
  });

  it('is flagged when it is a value published in this repository', () => {
    const published = (value: string) => { process.env.JWT_SECRET = value; return isPublishedSecret(); };
    expect(published(OLD_DEFAULT)).toBe(true);
    expect(published('your_super_secret_jwt_key_here')).toBe(true);
    expect(published('my own long secret')).toBe(false);
    expect(published('')).toBe(false);
  });
});

describe('Signing in without JWT_SECRET', () => {
  const app = express();
  app.use(express.json());
  app.use('/api', routes);
  app.get('/protected', protect, (_req, res) => { res.json({ ok: true }); });
  const asUser = (token: string) => request(app).get('/protected').set('Authorization', `Bearer ${token}`);

  it('works with the generated secret and refuses tokens forged with the old public one', async () => {
    const dir = tempDir();
    jest.spyOn(process, 'cwd').mockReturnValue(dir);
    const user: any = { _id: USER_ID, id: USER_ID, role: 'admin', comparePassword: async () => true };
    jest.spyOn(User, 'findOne').mockResolvedValue(user);
    jest.spyOn(User, 'findById').mockReturnValue({ select: async () => user } as any);
    process.env.DEVICE_ID = 'pc-1'; // as in the desktop app: no hosted lookup

    for (const unset of [undefined, '', '  ']) {
      if (unset === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = unset;

      const login = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'pw' });
      expect(login.status).toBe(200);
      expect((await asUser(login.body.token)).status).toBe(200);
      jwt.verify(login.body.token, fs.readFileSync(secretFile(dir), 'utf8').trim());

      const forged = await asUser(jwt.sign({ id: USER_ID }, OLD_DEFAULT));
      expect(forged.status).toBe(401);
      expect(forged.body.message).toBe('Not authorized, token failed'); // sends the web app to sign-in
    }
    delete process.env.DEVICE_ID;
  });
});
