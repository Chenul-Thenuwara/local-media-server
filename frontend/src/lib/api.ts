import axios from 'axios';
import { getDesktop } from './desktop';

// The media server marks the pages it serves itself (backend/src/utils/ownServerPage.ts).
// Those always talk to that server directly: in the desktop app and on the home network,
// nothing goes through the public address, even one saved by an earlier sign-in.
const isOwnServer = () => !!getDesktop() || !!document.querySelector('meta[name="cineora-server"]');

// The public address of this account's server, which the hosted site connects to
export const getTunnelUrl = () => (isOwnServer() ? null : localStorage.getItem('tunnelUrl'));

// The hosted site has no media API of its own ("/api" there is only sign-in and the like):
// without a server address, or a build made for one fixed server, every page fails
export const needsServer = () =>
  __HOSTED__ && !isOwnServer() && !getTunnelUrl() && !/^https?:/.test(import.meta.env.VITE_API_URL || '');

export const getBaseUrl = () => {
  const tunnelUrl = getTunnelUrl();
  if (tunnelUrl) {
    return `${tunnelUrl}/api`;
  }
  return import.meta.env.VITE_API_URL || '/api';
};

export const getStreamUrl = (mediaId: string): string => {
  const token = localStorage.getItem('token') || '';
  const tunnelUrl = getTunnelUrl();
  const base = tunnelUrl ? `${tunnelUrl}/api` : (import.meta.env.VITE_API_URL || '/api');
  return `${base}/stream/${mediaId}${token ? `?token=${token}` : ''}`;
};

// The same file converted on the server to a format every browser plays
// (see Server Settings > Transcoding). `start` is where playback begins, in seconds.
export const getTranscodeUrl = (mediaId: string, start = 0): string => {
  const token = localStorage.getItem('token') || '';
  const tunnelUrl = getTunnelUrl();
  const base = tunnelUrl ? `${tunnelUrl}/api` : (import.meta.env.VITE_API_URL || '/api');
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (start > 0) params.set('start', start.toFixed(1));
  return `${base}/stream/${mediaId}/transcode?${params}`;
};

const api = axios.create({
  baseURL: getBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
    'Bypass-Tunnel-Reminder': 'true'
  },
});

// Add a request interceptor to attach the token if it exists
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // Dynamically update baseURL if tunnelUrl was just set during this session
    const tunnelUrl = getTunnelUrl();
    // Allow public utility endpoints to bypass tunnel and hit Vercel directly
    const isPublicEndpoint = config.url && (
      config.url.includes('/auth/login') ||
      config.url.includes('/auth/register') ||
      config.url.includes('/auth/forgot-password') ||
      config.url.includes('/auth/reset-password') ||
      config.url.includes('/auth/profiles') ||
      config.url.includes('/auth/switch-profile') ||
      config.url.includes('/health') ||
      config.url.includes('discovery') || 
      config.url.includes('/tmdb/trending') ||
      config.url.includes('/spotify/')
    );
    
    if (isPublicEndpoint) {
      config.baseURL = import.meta.env.VITE_API_URL || '/api';
    } else if (tunnelUrl) {
      config.baseURL = `${tunnelUrl}/api`;
    } else {
      config.baseURL = import.meta.env.VITE_API_URL || '/api';
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Messages the backend's auth middleware sends when the session itself is no
// longer valid (expired or tampered token, deleted account). Other 401s, such
// as a wrong PIN or "Google Photos not connected", must not sign the user out.
const SESSION_EXPIRED_MESSAGES = [
  'Not authorized, token failed',
  'Not authorized, no token',
  'User not found',
];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const message = error?.response?.data?.message;
    const url: string = error?.config?.url || '';
    const isAuthEndpoint = url.includes('/auth/');

    // Maintenance mode (Server Settings): the layout shows a maintenance screen
    if (status === 503 && error?.response?.data?.maintenance) {
      window.dispatchEvent(new CustomEvent('server-maintenance', { detail: message }));
    }

    if (status === 401 && !isAuthEndpoint && SESSION_EXPIRED_MESSAGES.includes(message)) {
      // Without this, an expired token leaves every page stuck on empty or failed states
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
