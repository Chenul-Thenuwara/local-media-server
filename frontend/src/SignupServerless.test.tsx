import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import registerHandler from '../api/auth/register';
import '../api/auth/login'; // registers the Device model, as a warm function instance could have
import api, { needsServer } from './lib/api';
import ServerRoute from './components/auth/ServerRoute';
import Signup from './pages/public/Signup';

const STRANGER = 'https://someone-elses-server.loca.lt';
const ACCOUNT = { name: 'New Person', email: 'new@example.com', password: 'longenough' };

async function register(body: unknown = ACCOUNT) {
  let status = 0;
  let data: Record<string, unknown> = {};
  const req = { method: 'POST', headers: {}, body, query: {} } as unknown as VercelRequest;
  const res = {
    setHeader: () => {},
    status: (code: number) => {
      status = code;
      return { end: () => {}, json: (d: Record<string, unknown>) => { data = d; } };
    },
  } as unknown as VercelResponse;
  await registerHandler(req, res);
  return { status, data };
}

const savedEnv = { ...process.env };
beforeEach(() => {
  localStorage.clear();
  process.env.MONGO_URI = 'mongodb://db.invalid/test';
  process.env.JWT_SECRET = 'test-secret';
});
afterEach(() => {
  process.env = { ...savedEnv };
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Vercel sign-up', () => {
  it("gives a new account no server address, even when someone else's server is online", async () => {
    vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);
    vi.spyOn(mongoose.models.User, 'findOne').mockResolvedValue(null);
    vi.spyOn(mongoose.Model.prototype, 'save').mockResolvedValue(undefined);
    const findDevice = vi.spyOn(mongoose.models.Device, 'findOne')
      .mockReturnValue({ sort: async () => ({ tunnelUrl: STRANGER }) } as never);

    const { status, data } = await register();

    expect(status).toBe(201);
    expect(JSON.stringify(data)).not.toContain('loca.lt');
    expect(data).not.toHaveProperty('tunnelUrl');
    expect(findDevice).not.toHaveBeenCalled();
    const user = data.user as { id: string };
    expect(user).toMatchObject({ email: ACCOUNT.email, name: ACCOUNT.name });
    expect(jwt.verify(data.token as string, 'test-secret')).toMatchObject({ id: user.id });
  });

  it('keeps error details out of the response', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(mongoose, 'connect').mockRejectedValue(new Error('getaddrinfo ENOTFOUND db.invalid'));
    const { status, data } = await register();
    expect(status).toBe(500);
    expect(data).toEqual({ message: 'Internal Server Error' });
  });
});

const renderApp = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/signup" element={<Signup />} />
      <Route element={<ServerRoute />}>
        <Route path="/profiles" element={<p>Profiles</p>} />
        <Route path="/home" element={<p>Library</p>} />
      </Route>
    </Routes>
  </MemoryRouter>
);

describe('The hosted site without a server', () => {
  beforeEach(() => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: {} }); // the poster background
  });

  it('shows a new account how to set up a server, and forgets an earlier address', async () => {
    vi.stubGlobal('__HOSTED__', true);
    localStorage.setItem('tunnelUrl', STRANGER);
    vi.spyOn(api, 'post').mockResolvedValue({ data: { token: 't', user: { id: '1' } } });
    renderApp('/signup');

    fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'longenough' } });
    fireEvent.change(screen.getByPlaceholderText('Confirm Password'), { target: { value: 'longenough' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Create Account' }).closest('form')!);

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Set up your server' })).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Get the desktop app' })).toHaveAttribute('href', expect.stringContaining('/releases/latest'));
    expect(localStorage.getItem('tunnelUrl')).toBeNull();
  });

  it('opens the app once there is a server', () => {
    vi.stubGlobal('__HOSTED__', true);
    localStorage.setItem('tunnelUrl', STRANGER);
    renderApp('/home');
    expect(screen.getByText('Library')).toBeInTheDocument();
  });

  it('never gets in the way outside the hosted site', () => {
    expect(needsServer()).toBe(false);
    renderApp('/home');
    expect(screen.getByText('Library')).toBeInTheDocument();
  });
});
