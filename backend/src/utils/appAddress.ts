// Where the web app runs, for sign-ins at Spotify and Google that come back to it.
// FRONTEND_URL wins. The desktop app passes its own address (APP_LOCAL_URL, see main.js):
// installed, this server serves the pages itself and nothing runs on Vite's port 5173.
export const getAppAddress = (): string =>
  (process.env.FRONTEND_URL?.trim() || process.env.APP_LOCAL_URL?.trim() || 'http://localhost:5173').replace(/\/+$/, '');

// The address Spotify sends people back to; it must also be listed in the Spotify dashboard.
// Spotify refuses "localhost" and wants 127.0.0.1, so an older setting is corrected here.
export const getSpotifyRedirectUri = (): string =>
  (process.env.SPOTIFY_REDIRECT_URI?.trim() || `http://127.0.0.1:${process.env.PORT || 3000}/api/spotify/auth/callback`)
    .replace(/^http:\/\/localhost(?=[:/])/i, 'http://127.0.0.1');
