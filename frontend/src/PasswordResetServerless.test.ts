import { describe, it, expect, afterEach } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import forgotHandler from '../api/auth/forgot-password';
import resetHandler from '../api/auth/reset-password';
import { getAppUrl } from '../api/_lib/passwordReset';

function call(handler: (req: VercelRequest, res: VercelResponse) => unknown, method: string, body: unknown = {}) {
  let status = 0;
  let data: unknown = null;
  const req = { method, headers: {}, body, query: {} } as unknown as VercelRequest;
  const res = {
    setHeader: () => {},
    status: (code: number) => {
      status = code;
      return { end: () => {}, json: (d: unknown) => { data = d; } };
    },
  } as unknown as VercelResponse;
  return Promise.resolve(handler(req, res)).then(() => ({ status, data: data as { message?: string } }));
}

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });

describe('Vercel forgot / reset password', () => {
  it('only accepts POST', async () => {
    expect((await call(forgotHandler, 'GET')).status).toBe(405);
    expect((await call(resetHandler, 'GET')).status).toBe(405);
  });

  it('checks the email address', async () => {
    expect((await call(forgotHandler, 'POST', { email: 'not-an-email' })).status).toBe(400);
  });

  it('says when email sending is not set up', async () => {
    delete process.env.SMTP_URL;
    delete process.env.SMTP_HOST;
    const res = await call(forgotHandler, 'POST', { email: 'a@b.co' });
    expect(res.status).toBe(503);
    expect(res.data.message).toMatch(/isn't set up/);
  });

  it('rejects malformed tokens and short passwords before touching the database', async () => {
    expect((await call(resetHandler, 'POST', { token: 'abc', password: 'longenough' })).status).toBe(400);
    expect((await call(resetHandler, 'POST', { token: 'a'.repeat(64), password: '123' })).status).toBe(400);
  });

  it('builds links from configuration only', () => {
    delete process.env.APP_URL;
    delete process.env.FRONTEND_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    expect(getAppUrl()).toBeNull();
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'cineora.vercel.app';
    expect(getAppUrl()).toBe('https://cineora.vercel.app');
  });
});
