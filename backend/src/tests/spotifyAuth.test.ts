import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import routes from '../routes';
import { getAppAddress, getSpotifyRedirectUri } from '../utils/appAddress';
import googlePhotosService from '../services/googlePhotosService';
import { getJwtSecret } from '../utils/jwtSecret';

const NAMES = ['FRONTEND_URL', 'APP_LOCAL_URL', 'SPOTIFY_REDIRECT_URI', 'PORT', 'GOOGLE_CLIENT_ID'] as const;
const saved = NAMES.map(name => [name, process.env[name]] as const);
const restore = () => saved.forEach(([name, value]) => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
});

beforeEach(() => NAMES.forEach(name => delete process.env[name]));
afterAll(restore);

const app = express().use('/api', routes);

describe('Connecting Spotify', () => {
  it('sends Spotify the 127.0.0.1 address, because it refuses localhost', async () => {
    const token = jwt.sign({ id: '507f1f77bcf86cd799439011' }, getJwtSecret());
    const res = await request(app).get('/api/spotify/auth/login').query({ token });
    expect(res.status).toBe(302);
    const target = new URL(res.headers.location);
    expect(target.host).toBe('accounts.spotify.com');
    expect(target.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:3000/api/spotify/auth/callback');
  });

  it('corrects an older localhost setting and leaves other addresses alone', () => {
    process.env.SPOTIFY_REDIRECT_URI = 'http://localhost:3000/api/spotify/auth/callback';
    expect(getSpotifyRedirectUri()).toBe('http://127.0.0.1:3000/api/spotify/auth/callback');
    for (const uri of ['https://media.example.com/api/spotify/auth/callback', 'http://localhost.example.com/callback']) {
      process.env.SPOTIFY_REDIRECT_URI = uri;
      expect(getSpotifyRedirectUri()).toBe(uri);
    }
  });

  it('comes back to the installed app, not the development server', async () => {
    process.env.APP_LOCAL_URL = 'http://localhost:3000';
    const res = await request(app).get('/api/spotify/auth/callback').query({ error: 'access_denied' });
    expect(res.headers.location).toBe('http://localhost:3000/libraries/music?spotify=denied');
  });
});

describe('The app\'s own address', () => {
  it('prefers FRONTEND_URL, then the desktop app, then the development server', () => {
    expect(getAppAddress()).toBe('http://localhost:5173');
    process.env.APP_LOCAL_URL = 'http://localhost:3000';
    expect(getAppAddress()).toBe('http://localhost:3000');
    process.env.FRONTEND_URL = 'https://media.example.com/';
    expect(getAppAddress()).toBe('https://media.example.com');
  });

  it('is where Google Photos returns to', () => {
    process.env.APP_LOCAL_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'test-client'; // without one, Google's library drops the address
    const url = new URL(googlePhotosService.generateAuthUrl());
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/google-callback');
  });
});
