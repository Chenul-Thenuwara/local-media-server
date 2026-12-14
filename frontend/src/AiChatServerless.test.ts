import { describe, it, expect } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import chatHandler, { validateMessages } from '../api/ai/chat';

function mockReqRes(method: string, headers: Record<string, string> = {}, body: unknown = {}) {
  const req = { method, headers, body, query: {} } as unknown as VercelRequest;
  let status = 0;
  let data: unknown = null;
  const res = {
    setHeader: () => {},
    status: (code: number) => {
      status = code;
      return { end: () => { data = 'ENDED'; }, json: (d: unknown) => { data = d; } };
    },
  } as unknown as VercelResponse;
  return { req, res, getStatus: () => status, getData: () => data };
}

describe('Vercel AI chat function', () => {
  it('validates the conversation like the media server does', () => {
    expect(validateMessages([{ role: 'user', content: 'Hi' }])).toBeNull();
    expect(validateMessages([])).not.toBeNull();
    expect(validateMessages([{ role: 'user', content: 'x'.repeat(4001) }])).not.toBeNull();
    expect(validateMessages([{ role: 'assistant', content: 'only a reply' }])).not.toBeNull();
  });

  it('answers the CORS preflight', async () => {
    const { req, res, getStatus } = mockReqRes('OPTIONS');
    await chatHandler(req, res);
    expect(getStatus()).toBe(200);
  });

  it('only accepts POST', async () => {
    const { req, res, getStatus } = mockReqRes('GET');
    await chatHandler(req, res);
    expect(getStatus()).toBe(405);
  });

  it('requires a signed-in user', async () => {
    const { req, res, getStatus } = mockReqRes('POST', {}, { messages: [{ role: 'user', content: 'Hi' }] });
    await chatHandler(req, res);
    expect(getStatus()).toBe(401);
  });

  it('rejects an invalid token', async () => {
    const { req, res, getStatus } = mockReqRes('POST', { authorization: 'Bearer not-a-jwt' }, { messages: [] });
    await chatHandler(req, res);
    expect(getStatus()).toBe(401);
  });
});
