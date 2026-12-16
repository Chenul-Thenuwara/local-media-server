import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import routes from '../routes';
import User from '../models/User';
import Settings from '../models/Settings';
import History from '../models/History';
import Media from '../models/Media';
import Library from '../models/Library';
import Device from '../models/Device';
import * as serverSettings from '../utils/serverSettings';
import * as passwordReset from '../services/passwordReset';
import { redact, addLog, getLogs, clearLogs } from '../utils/logBuffer';
import { touchStream, getActiveStreams, resetActiveStreams } from '../utils/activeStreams';
import { findOwnerDevice } from '../services/deviceService';
import { isGoogleMediaUrl } from '../services/googlePhotosService';
import { installTmdbRetry } from '../utils/tmdbRetry';

const OWNER = '507f1f77bcf86cd799439011';
const KID = '507f1f77bcf86cd799439033';
const OTHER_OWNER = '507f1f77bcf86cd7994390ee';
const LIB = '507f1f77bcf86cd7994390a1';
const secret = process.env.JWT_SECRET!;
const bearer = (id: string) => `Bearer ${jwt.sign({ id }, secret)}`;

const app = express();
app.use(express.json());
app.use('/api', routes);

const fakeUser = (overrides: Record<string, unknown>) => {
  const u: any = { role: 'admin', save: jest.fn().mockResolvedValue(true), ...overrides };
  u.id = String(u._id);
  return u;
};

// protect() loads the user with User.findById(...).select(...)
const mockUsers = (byId: Record<string, any>) =>
  jest.spyOn(User, 'findById').mockImplementation((id: any) => {
    const u = byId[String(id)] ?? null;
    return { select: jest.fn().mockResolvedValue(u), then: (r: any, j: any) => Promise.resolve(u).then(r, j) } as any;
  });

afterEach(() => {
  jest.restoreAllMocks();
  serverSettings.clearSettingsCache();
});

describe('Server settings', () => {
  const owner = fakeUser({ _id: OWNER });

  it('maintenance mode turns away viewers but not admins', async () => {
    const viewer = fakeUser({ _id: KID, role: 'viewer', managedBy: OWNER });
    mockUsers({ [OWNER]: owner, [KID]: viewer });
    jest.spyOn(serverSettings, 'getSettingsForUser').mockResolvedValue({
      serverName: 'x', transcodingEnabled: true, hardwareAcceleration: false, maintenanceMode: true, language: 'en-US',
    });
    jest.spyOn(History, 'find').mockReturnValue({ sort: () => ({ limit: () => Promise.resolve([]) }) } as any);

    const blocked = await request(app).get('/api/history').set('Authorization', bearer(KID));
    expect(blocked.status).toBe(503);
    expect(blocked.body.maintenance).toBe(true);

    const allowed = await request(app).get('/api/history').set('Authorization', bearer(OWNER));
    expect(allowed.status).toBe(200);
  });

  it('saves settings on the caller\'s account and validates them', async () => {
    mockUsers({ [OWNER]: owner });
    const doc: any = { serverName: 'Old', language: 'en-US', save: jest.fn().mockResolvedValue(true) };
    const getSettings = jest.spyOn(Settings as any, 'getSettings').mockResolvedValue(doc);

    const bad = await request(app).put('/api/settings').set('Authorization', bearer(OWNER)).send({ language: 'xx-XX' });
    expect(bad.status).toBe(400);
    const badType = await request(app).put('/api/settings').set('Authorization', bearer(OWNER)).send({ maintenanceMode: 'yes' });
    expect(badType.status).toBe(400);

    const ok = await request(app).put('/api/settings').set('Authorization', bearer(OWNER))
      .send({ serverName: '  Living Room  ', language: 'fr-FR', maintenanceMode: true });
    expect(ok.status).toBe(200);
    expect(getSettings).toHaveBeenCalledWith(OWNER);
    expect(doc.serverName).toBe('Living Room');
    expect(doc.language).toBe('fr-FR');
    expect(doc.maintenanceMode).toBe(true);
  });
});

describe('Resume position', () => {
  it('returns where the user stopped in a video', async () => {
    mockUsers({ [OWNER]: fakeUser({ _id: OWNER }) });
    jest.spyOn(History, 'findOne').mockReturnValue({
      select: jest.fn().mockResolvedValue({ position: 754, duration: 6000, progress: 12 }),
    } as any);
    const res = await request(app).get('/api/history/position/abc').set('Authorization', bearer(OWNER));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ position: 754, duration: 6000, progress: 12 });
  });
});

describe('Logs', () => {
  it('hides tokens, keys and database passwords', () => {
    const line = redact('GET /api/stream/1?token=eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEyMzQ1Njc4OTAifQ.abcdefghijklmnop api_key=SECRET123 mongodb+srv://chenul:hunter2@cluster.net Bearer abc.def');
    expect(line).not.toMatch(/eyJhbGci|SECRET123|hunter2|abc\.def/);
  });

  it('hides keys in a printed request error, and keeps the reason', () => {
    clearLogs();
    const error = Object.assign(new Error('read ECONNRESET'), {
      stack: 'Error: read ECONNRESET', // long lines are cut: keep the part under test in view
      code: 'ECONNRESET',
      config: { params: { api_key: 'SECRET123', query: 'Dune' }, headers: { Authorization: 'Basic U0VDUkVUOng=' }, data: '{"client_secret":"SECRET456"}' },
    });
    addLog('error', ['TMDB Fetch Error:', error]);
    const [line] = getLogs();
    expect(line.message).not.toMatch(/SECRET123|SECRET456|U0VDUkVU/);
    expect(line.message).toContain("code: 'ECONNRESET'");
    expect(line.message).toContain("query: 'Dune'");
  });

  it('filters by level and returns only newer lines', () => {
    clearLogs();
    addLog('info', ['scan started']);
    addLog('warn', ['slow disk']);
    addLog('error', ['scan failed']);
    expect(getLogs().length).toBe(3);
    expect(getLogs({ level: 'warn' }).map(l => l.message)).toEqual(['slow disk', 'scan failed']);
    expect(getLogs({ level: 'error' }).map(l => l.message)).toEqual(['scan failed']);
    const firstId = getLogs()[0].id;
    expect(getLogs({ after: firstId }).length).toBe(2);
    expect(getLogs({ search: 'DISK' }).length).toBe(1);
  });
});

describe('Forgot / reset password', () => {
  it('says so when email is not set up', async () => {
    jest.spyOn(passwordReset, 'isEmailConfigured').mockReturnValue(false);
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'a@b.co' });
    expect(res.status).toBe(503);
  });

  it('answers the same for unknown emails, without sending anything', async () => {
    jest.spyOn(passwordReset, 'isEmailConfigured').mockReturnValue(true);
    const send = jest.spyOn(passwordReset, 'sendResetEmail').mockResolvedValue();
    jest.spyOn(User, 'findOne').mockResolvedValue(null as any);
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.test' });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/If that email has an account/);
    expect(send).not.toHaveBeenCalled();
  });

  it('emails a link for a real account', async () => {
    jest.spyOn(passwordReset, 'isEmailConfigured').mockReturnValue(true);
    const send = jest.spyOn(passwordReset, 'sendResetEmail').mockResolvedValue();
    jest.spyOn(User, 'findOne').mockResolvedValue({ _id: OWNER, email: 'owner@example.test', name: 'Owner', password: 'hash' } as any);
    const update = jest.spyOn(User, 'updateOne').mockResolvedValue({} as any);
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'Owner@Example.test' });
    expect(res.status).toBe(200);
    expect(send).toHaveBeenCalledWith('owner@example.test', 'Owner', expect.stringMatching(/^[a-f0-9]{64}$/));
    // Only a hash of the token is stored
    const stored = (update.mock.calls[0] as any[])[1].$set.resetPasswordHash;
    expect(stored).toMatch(/^[a-f0-9]{64}$/);
    expect(stored).not.toBe((send.mock.calls[0] as any[])[2]);
  });

  it('rejects a bad token and resets with a good one', async () => {
    const bad = await request(app).post('/api/auth/reset-password').send({ token: 'nope', password: 'longenough' });
    expect(bad.status).toBe(400);

    const token = 'a'.repeat(64);
    const user: any = { password: 'old', resetPasswordHash: 'h', save: jest.fn().mockResolvedValue(true) };
    const findOne = jest.spyOn(User, 'findOne').mockReturnValue({ select: jest.fn().mockResolvedValue(user) } as any);
    const ok = await request(app).post('/api/auth/reset-password').send({ token, password: 'new-password' });
    expect(ok.status).toBe(200);
    expect((findOne.mock.calls[0] as any[])[0].resetPasswordHash).toBe(passwordReset.hashToken(token));
    expect(user.password).toBe('new-password');
    expect(user.resetPasswordHash).toBeUndefined();
    expect(user.save).toHaveBeenCalled();
  });

  it('builds reset links only from configuration', () => {
    const saved = { APP_URL: process.env.APP_URL, FRONTEND_URL: process.env.FRONTEND_URL };
    delete process.env.APP_URL;
    delete process.env.FRONTEND_URL;
    expect(passwordReset.getAppUrl()).toBeNull();
    process.env.APP_URL = 'https://cineora.example/';
    expect(passwordReset.getAppUrl()).toBe('https://cineora.example');
    process.env.APP_URL = saved.APP_URL;
    process.env.FRONTEND_URL = saved.FRONTEND_URL;
  });
});

describe('Device discovery', () => {
  it('never hands out another account\'s server', async () => {
    const findOne = jest.spyOn(Device, 'findOne').mockReturnValue({ sort: jest.fn().mockResolvedValue(null) } as any);
    jest.spyOn(Library, 'distinct').mockResolvedValue([] as any);
    expect(await findOwnerDevice(OWNER)).toBeNull();
    // Only queries scoped to this owner; no "most recent device" fallback
    for (const call of findOne.mock.calls) expect(call[0]).toMatchObject({ ownerId: OWNER });
  });

  it('skips servers without a public address (remote access off)', async () => {
    const findOne = jest.spyOn(Device, 'findOne').mockReturnValue({ sort: jest.fn().mockResolvedValue(null) } as any);
    jest.spyOn(Library, 'distinct').mockResolvedValue(['pc-1'] as any);
    await findOwnerDevice(OWNER);
    expect(findOne).toHaveBeenCalledTimes(2);
    for (const call of findOne.mock.calls) expect(call[0]).toMatchObject({ tunnelUrl: { $nin: [null, ''] } });
  });

  it('finds an unclaimed server that holds the account\'s libraries', async () => {
    const mine = { deviceId: 'pc-1', tunnelUrl: 'https://a.loca.lt' };
    jest.spyOn(Device, 'findOne').mockImplementation(((q: any) => ({
      sort: jest.fn().mockResolvedValue(q.deviceId ? mine : null),
    })) as any);
    const distinct = jest.spyOn(Library, 'distinct').mockResolvedValue(['pc-1'] as any);
    expect(await findOwnerDevice(OWNER)).toBe(mine);
    expect(distinct).toHaveBeenCalledWith('deviceId', expect.objectContaining({ userId: OWNER }));
  });
});

describe('Media Tools: fix match', () => {
  const owner = fakeUser({ _id: OWNER });

  it('validates input and refuses other accounts\' media', async () => {
    mockUsers({ [OWNER]: owner });
    jest.spyOn(Library, 'find').mockResolvedValue([{ _id: LIB, userId: OWNER }] as any);
    const bad = await request(app).patch(`/api/admin/media/${LIB}/match`).set('Authorization', bearer(OWNER)).send({ tmdbId: 'x', type: 'movie' });
    expect(bad.status).toBe(400);

    jest.spyOn(Media, 'findById').mockResolvedValue({ libraryId: '507f1f77bcf86cd7994390ff' } as any);
    const foreign = await request(app).patch(`/api/admin/media/${LIB}/match`).set('Authorization', bearer(OWNER)).send({ tmdbId: 27205, type: 'movie' });
    expect(foreign.status).toBe(404);
  });

  it('copies the chosen TMDB title onto the file', async () => {
    mockUsers({ [OWNER]: owner });
    process.env.TMDB_API_KEY = process.env.TMDB_API_KEY || 'test';
    jest.spyOn(Library, 'find').mockResolvedValue([{ _id: LIB, userId: OWNER }] as any);
    const media: any = { libraryId: LIB, filename: 'incptn.mkv', set: jest.fn(function (this: any, v: any) { Object.assign(this, v); }), save: jest.fn().mockResolvedValue(true) };
    jest.spyOn(Media, 'findById').mockResolvedValue(media);
    jest.spyOn(axios, 'get').mockResolvedValue({ data: { title: 'Inception', overview: 'Dreams', poster_path: '/p.jpg', release_date: '2010-07-16', genres: [{ id: 28 }, { id: 878 }] } } as any);

    const res = await request(app).patch(`/api/admin/media/${LIB}/match`).set('Authorization', bearer(OWNER)).send({ tmdbId: 27205, type: 'movie' });
    expect(res.status).toBe(200);
    expect(media).toMatchObject({ tmdbId: 27205, type: 'movie', title: 'Inception', genreIds: [28, 878] });
    expect(media.save).toHaveBeenCalled();
  });
});

describe('Active streams', () => {
  it('counts recent streams per account and forgets stale ones', () => {
    resetActiveStreams();
    touchStream(OWNER, 'u1', 'm1');
    touchStream(OWNER, 'u2', 'm2', true);
    touchStream(OTHER_OWNER, 'u3', 'm3');
    expect(getActiveStreams(OWNER).length).toBe(2);
    expect(getActiveStreams(OWNER).filter(s => s.transcoding).length).toBe(1);
    expect(getActiveStreams(OWNER, Date.now() + 60_000).length).toBe(0);
  });

  it('counts a song being played, but not a photo being looked at', async () => {
    resetActiveStreams();
    mockUsers({ [OWNER]: fakeUser({ _id: OWNER }) });
    jest.spyOn(Library, 'find').mockResolvedValue([{ _id: LIB, userId: OWNER }] as any);
    const open = (type: string) => {
      jest.spyOn(Media, 'findById').mockResolvedValue({ _id: type, type, libraryId: LIB, path: __filename } as any);
      return request(app).get(`/api/stream/${LIB}`).set('Authorization', bearer(OWNER));
    };

    expect((await open('photo')).status).toBe(200);
    expect(getActiveStreams(OWNER)).toEqual([]);
    expect((await open('music')).status).toBe(200);
    expect(getActiveStreams(OWNER).map(s => s.mediaId)).toEqual(['music']);
  });
});

describe('Google Photos image proxy', () => {
  it('only fetches from Google\'s media hosts', () => {
    expect(isGoogleMediaUrl('https://lh3.googleusercontent.com/abc')).toBe(true);
    expect(isGoogleMediaUrl('http://lh3.googleusercontent.com/abc')).toBe(false);
    expect(isGoogleMediaUrl('https://evil.example/googleusercontent.com')).toBe(false);
    expect(isGoogleMediaUrl('https://googleusercontent.com.evil.example/x')).toBe(false);
    expect(isGoogleMediaUrl('http://169.254.169.254/latest')).toBe(false);
  });
});

describe('TMDB retry', () => {
  it('retries TMDB requests that fail before any response, but not API errors', async () => {
    const instance = axios.create();
    installTmdbRetry(instance);
    let calls = 0;
    instance.defaults.adapter = async (config: any) => {
      calls++;
      if (calls < 3) throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET', config, isAxiosError: true });
      return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
    };
    const res = await instance.get('https://api.themoviedb.org/3/movie/1');
    expect(res.data.ok).toBe(true);
    expect(calls).toBe(3);

    let other = 0;
    instance.defaults.adapter = async (config: any) => {
      other++;
      throw Object.assign(new Error('reset'), { code: 'ECONNRESET', config, isAxiosError: true });
    };
    await expect(instance.get('https://example.com/x')).rejects.toThrow();
    expect(other).toBe(1);
  });
});
