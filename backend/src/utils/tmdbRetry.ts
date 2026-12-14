import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';

// Connections to TMDB can be flaky on some networks (ISPs that filter it reset a share of
// TLS handshakes). Retry TMDB requests that failed before any response came back, so
// metadata, search and details don't fail at random. Real API errors (4xx/5xx) aren't retried.
const MAX_RETRIES = 3;
const TMDB_HOST = /(^|\.)themoviedb\.org$|(^|\.)tmdb\.org$/;

type RetryConfig = InternalAxiosRequestConfig & { __tmdbRetries?: number };

export const isTmdbUrl = (url?: string) => {
  try {
    return !!url && TMDB_HOST.test(new URL(url).hostname);
  } catch {
    return false;
  }
};

export const installTmdbRetry = (instance: AxiosInstance = axios) =>
  instance.interceptors.response.use(undefined, async (error: AxiosError) => {
    const config = error.config as RetryConfig | undefined;
    if (!config || error.response || !isTmdbUrl(config.url)) throw error;
    config.__tmdbRetries = (config.__tmdbRetries || 0) + 1;
    if (config.__tmdbRetries > MAX_RETRIES) throw error;
    await new Promise(r => setTimeout(r, 250 * config.__tmdbRetries!));
    return instance.request(config);
  });
