import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import { Readable } from 'stream';
import routes from '../routes';
import User from '../models/User';
import {
  validateMessages,
  extractSseText,
  isRateLimited,
  resetRateLimits,
  getGeminiModels,
  resetModelCooldowns,
} from '../services/aiChatService';

const USER_ID = '507f1f77bcf86cd799439011';
const secret = process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production';

const sse = (...texts: string[]) =>
  Readable.from(texts.map(t => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\n\n`));

describe('AI chat service', () => {
  const originalModel = process.env.GEMINI_MODEL;
  afterEach(() => {
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
    resetRateLimits();
  });

  it('defaults to the newest Gemini Pro, with Flash as fallback', () => {
    delete process.env.GEMINI_MODEL;
    expect(getGeminiModels()).toEqual(['gemini-pro-latest', 'gemini-flash-latest', 'gemini-flash-lite-latest']);
  });

  it('uses only GEMINI_MODEL when it is set', () => {
    process.env.GEMINI_MODEL = 'gemini-custom';
    expect(getGeminiModels()).toEqual(['gemini-custom']);
  });

  it('validates the conversation', () => {
    expect(validateMessages([{ role: 'user', content: 'Hi' }])).toBeNull();
    expect(validateMessages([])).not.toBeNull();
    expect(validateMessages('hi')).not.toBeNull();
    expect(validateMessages([{ role: 'system', content: 'x' }])).not.toBeNull();
    expect(validateMessages([{ role: 'user', content: '   ' }])).not.toBeNull();
    expect(validateMessages([{ role: 'user', content: 'x'.repeat(4001) }])).not.toBeNull();
    // Long replies are allowed back as history, long user messages are not
    expect(validateMessages([
      { role: 'user', content: 'Tell me everything' },
      { role: 'assistant', content: 'x'.repeat(9000) },
      { role: 'user', content: 'More' },
    ])).toBeNull();
    expect(validateMessages([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }])).not.toBeNull();
  });

  it('extracts text from Gemini stream events and skips thoughts', () => {
    expect(extractSseText('data: {"candidates":[{"content":{"parts":[{"text":"Hello"}]}}]}')).toBe('Hello');
    expect(extractSseText('data: {"candidates":[{"content":{"parts":[{"text":"plan","thought":true},{"text":"Hi"}]}}]}')).toBe('Hi');
    expect(extractSseText('event: ping')).toBe('');
    expect(extractSseText('data: not json')).toBe('');
  });

  it('rate limits each user separately', () => {
    for (let i = 0; i < 20; i++) expect(isRateLimited('a', 1000)).toBe(false);
    expect(isRateLimited('a', 1000)).toBe(true);
    expect(isRateLimited('b', 1000)).toBe(false);
    // The window moves on
    expect(isRateLimited('a', 1000 + 61_000)).toBe(false);
  });
});

describe('POST /api/ai/chat', () => {
  const app = express();
  app.use(express.json());
  app.use('/api', routes);
  const token = () => `Bearer ${jwt.sign({ id: USER_ID }, secret)}`;
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = 'test-key';
    delete process.env.GEMINI_MODEL;
    const user: any = { _id: USER_ID, id: USER_ID, role: 'viewer' };
    jest.spyOn(User, 'findById').mockImplementation(() =>
      ({ select: jest.fn().mockResolvedValue(user), then: (r: any) => Promise.resolve(user).then(r) } as any));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    resetRateLimits();
    resetModelCooldowns();
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  });

  it('requires sign-in', async () => {
    const res = await request(app).post('/api/ai/chat').send({ messages: [{ role: 'user', content: 'Hi' }] });
    expect(res.status).toBe(401);
  });

  it('says so when no API key is configured', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = await request(app).post('/api/ai/chat').set('Authorization', token())
      .send({ messages: [{ role: 'user', content: 'Hi' }] });
    expect(res.status).toBe(503);
  });

  it('rejects an invalid conversation', async () => {
    const res = await request(app).post('/api/ai/chat').set('Authorization', token()).send({ messages: [] });
    expect(res.status).toBe(400);
  });

  it('streams the reply and keeps the key out of the URL', async () => {
    const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: sse('Try ', 'Arrival.') } as any);

    const res = await request(app).post('/api/ai/chat').set('Authorization', token())
      .send({ messages: [{ role: 'user', content: 'A sci-fi film?' }], topic: 'movies' });

    expect(res.status).toBe(200);
    expect(res.text).toBe('Try Arrival.');
    expect(res.headers['x-ai-model']).toBe('gemini-pro-latest');
    const [url, body, config] = post.mock.calls[0] as any[];
    expect(url).toContain('/models/gemini-pro-latest:streamGenerateContent');
    expect(url).not.toContain('test-key');
    expect(config.headers['x-goog-api-key']).toBe('test-key');
    expect(body.system_instruction.parts[0].text).toContain('Movies tab');
  });

  it('falls back to Flash when the Pro alias is not available', async () => {
    const post = jest.spyOn(axios, 'post')
      .mockRejectedValueOnce({ response: { status: 404 } })
      .mockResolvedValueOnce({ data: sse('Fallback reply') } as any);
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    const res = await request(app).post('/api/ai/chat').set('Authorization', token())
      .send({ messages: [{ role: 'user', content: 'Hi' }] });

    expect(res.status).toBe(200);
    expect(res.text).toBe('Fallback reply');
    expect((post.mock.calls[1] as any[])[0]).toContain('/models/gemini-flash-latest:');
  });

  it('falls back to Flash when Pro\'s quota is used up (free-tier keys) and says which model answered', async () => {
    const post = jest.spyOn(axios, 'post')
      .mockRejectedValueOnce({ response: { status: 429 } })
      .mockResolvedValueOnce({ data: sse('Flash reply') } as any);
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    const res = await request(app).post('/api/ai/chat').set('Authorization', token())
      .send({ messages: [{ role: 'user', content: 'Hi' }] });

    expect(res.status).toBe(200);
    expect(res.text).toBe('Flash reply');
    expect(res.headers['x-ai-model']).toBe('gemini-flash-latest');
    expect((post.mock.calls[1] as any[])[0]).toContain('/models/gemini-flash-latest:');
  });

  it('moves on when a model is overloaded (503) or too slow to start (free-tier Flash)', async () => {
    const post = jest.spyOn(axios, 'post')
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockRejectedValueOnce({ code: 'ECONNABORTED' })
      .mockResolvedValueOnce({ data: sse('Lite reply') } as any);
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    const res = await request(app).post('/api/ai/chat').set('Authorization', token())
      .send({ messages: [{ role: 'user', content: 'Hi' }] });

    expect(res.status).toBe(200);
    expect(res.text).toBe('Lite reply');
    expect(res.headers['x-ai-model']).toBe('gemini-flash-lite-latest');
    expect(((post.mock.calls[0] as any[])[2] as any).timeout).toBeLessThan(60_000);

    // The next message goes straight to the model that worked
    post.mockClear();
    post.mockResolvedValueOnce({ data: sse('Fast reply') } as any);
    const next = await request(app).post('/api/ai/chat').set('Authorization', token())
      .send({ messages: [{ role: 'user', content: 'Again' }] });
    expect(next.text).toBe('Fast reply');
    expect(post).toHaveBeenCalledTimes(1);
    expect((post.mock.calls[0] as any[])[0]).toContain('/models/gemini-flash-lite-latest:');
  });

  it('reports a bad key without exposing details', async () => {
    jest.spyOn(axios, 'post').mockRejectedValue({ response: { status: 403 } });
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).post('/api/ai/chat').set('Authorization', token())
      .send({ messages: [{ role: 'user', content: 'Hi' }] });

    expect(res.status).toBe(502);
    expect(res.body.message).toMatch(/GEMINI_API_KEY/);
  });
});
