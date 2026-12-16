# Privacy policy

Last updated: 15 December 2026

This describes what Cineora (the Windows desktop app "Local Media Server", and the web app)
stores and sends. Cineora's developer does not receive your media files or watch history
from an installation you run with your own database.

## What is stored, and where

- **Your media files** stay in the folders you add. Cineora does not upload copies of them.
- **Account and library data** is stored in the MongoDB database the person running the
  server configures (by default, one on the same computer). It includes names, emails,
  hashed passwords and PINs, file names and paths, watchlists, watch history and playback
  positions, and the access tokens for Spotify and Google Photos if you connect them.
- **Server settings and API keys** are in a `.env` file in `%APPDATA%\local-media-server`,
  along with a randomly generated device ID, a random secret that signs your sign-ins
  (`jwt-secret.txt`), and your choice about remote access.
- **The browser** keeps your sign-in, playback preferences and AI chat history.

## What is sent over the network

### Only if you turn on remote access

Remote access is off until you turn it on. The installer asks, or the app does the first
time it starts, and you can change it at any time in the desktop app under
Profile > Devices.

- **While it is on**, the app opens a public `*.loca.lt` address through the
  [localtunnel](https://github.com/localtunnel/localtunnel) service, so you can reach your
  server from elsewhere, and saves that address in your database. Anyone with the address
  can reach the server's sign-in page. Traffic through it, including streamed video, passes
  through localtunnel's servers.
- **While it is off**, the app does not contact localtunnel, and it removes the saved
  address from your database.

Version 1.0.0 opened this address every time it started, without asking. Later versions ask
people who used 1.0.0 too, and keep it off until they answer.

### Every time the app is opened

- **Fonts** are loaded from Google Fonts, which sees your IP address.
- **Posters on the welcome page** are loaded from TMDB, if the server has a TMDB key.

### When libraries are scanned or browsed

- **TMDB** receives titles taken from your video file names, your searches, and requests for
  details and posters. ([Privacy policy](https://www.themoviedb.org/privacy-policy))
- **Spotify** receives titles and artists taken from your music file names, and your music
  searches, if Spotify keys are configured.
  ([Privacy policy](https://www.spotify.com/legal/privacy-policy/))

### Only if you use the feature

- **AI Chat** sends your messages and the recent conversation to Google's Gemini API.
  ([Terms](https://ai.google.dev/gemini-api/terms))
- **Google Photos** shares with your server only the photos you pick in Google's window.
  ([Privacy policy](https://policies.google.com/privacy))
- **Password reset** sends your email address and a reset link through the email provider
  the server's operator configured.

### On a hosted web app

A copy of the web app hosted on Vercel uses Vercel Web Analytics and Speed Insights, which
record page views and loading performance. The desktop app does not contain this code.
([Vercel's privacy information](https://vercel.com/docs/analytics/privacy-policy))

## Removing your data

Uninstall the app from Windows Settings > Apps. Then delete `%APPDATA%\local-media-server`
for its settings, and the MongoDB database for accounts and library data. Uninstalling does
not touch your media files. You can disconnect Google Photos in the app, and remove
Cineora's access in your Google and Spotify account settings.

## Questions

Open an issue at <https://github.com/Chenul-Thenuwara/local-media-server/issues>. Issues are
public, so leave out personal details.
