<p align="center">
  <img src="frontend/public/logo.svg" width="112" alt="Cineora logo">
</p>

<h1 align="center">Cineora</h1>

<p align="center">
  <b>Your movies, shows, music and photos, streamed from your own computer.</b><br>
  Free and open source. No subscription, no ads, and your files stay on your own drives.
</p>

<p align="center">
  <a href="https://github.com/Chenul-Thenuwara/local-media-server/releases/latest"><img src="https://img.shields.io/github/v/release/Chenul-Thenuwara/local-media-server?label=Download&color=7B61FF" alt="Latest release"></a>
  <a href="https://github.com/Chenul-Thenuwara/local-media-server/actions/workflows/ci.yml"><img src="https://github.com/Chenul-Thenuwara/local-media-server/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-2E9BFF" alt="Windows 10 and 11">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-E04CF5" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#what-you-can-do-with-it">Features</a> ·
  <a href="#settings-and-api-keys">API keys</a> ·
  <a href="#questions">Questions</a> ·
  <a href="docs/DEVELOPMENT.md">Develop</a>
</p>

<img src="docs/screenshots/home.webp" alt="Cineora's Home page with a featured movie and recently added titles">

<p align="center"><sub>Every picture here is the real app running on a sample library. Titles, posters and album covers belong to their owners (<a href="#credits">credits</a>).</sub></p>

## What is Cineora?

Cineora turns a folder full of video, music and photo files into something that looks and works like a streaming service, except that you own everything in it.

Install it on a Windows PC, point it at your folders, and it works out what each file is. `Dune Part Two (2024).mkv` becomes a page with a poster, a synopsis and the cast. `Breaking Bad - S01E03.mkv` becomes episode 3 of a show, in the right place. You can then watch on that PC, or on any phone, tablet or laptop on your home network, in a web browser.

## Why you might want it

- **You already have the files.** Ripped discs, home videos, downloads and old music are hard to enjoy as a list of file names.
- **Streaming catalogues change.** What is on your own drive stays there.
- **It is private.** There is no Cineora account and no company in the middle. Your library lives in your own database. See [what is sent where](PRIVACY.md).
- **Everyone gets their own profile,** with their own watchlist and history. You choose which libraries each person can see.
- **It plays awkward files.** Video a browser can't play, such as HEVC, or DTS and AC3 sound, is converted while you watch.

## What you can do with it

### Watch movies and shows

Posters, descriptions, cast and episode guides are filled in from your file names. Labels show which files are 4K, HDR or surround sound, and episodes you own are marked as available.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/movies.webp" alt="Movie library with posters"></td>
    <td width="50%"><img src="docs/screenshots/movie-detail.webp" alt="Interstellar page with 4K, HDR and 5.1 labels, synopsis and cast"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/episodes.webp" alt="Episode list for a season, with owned episodes marked Available"></td>
    <td><img src="docs/screenshots/player.webp" alt="Video player with controls"></td>
  </tr>
</table>

The player remembers where you stopped, offers the next episode, and works from the keyboard:

| Key | Does |
|---|---|
| <kbd>Space</kbd> or <kbd>K</kbd> | Play or pause |
| <kbd>←</kbd> <kbd>→</kbd> | Skip back or forward (10 seconds, or your own choice) |
| <kbd>↑</kbd> <kbd>↓</kbd> | Volume |
| <kbd>M</kbd> / <kbd>F</kbd> / <kbd>Esc</kbd> | Mute / full screen / close |

### Listen to your music

Play your own MP3, FLAC, AAC, OGG and other files, and keep them playing while you browse. Name files `Artist - Title.mp3` and Cineora fills in both. Album covers come from Spotify, [if you add its keys](#optional-extras).

<img src="docs/screenshots/music.webp" alt="Music library with Bohemian Rhapsody playing">

### Browse your photos

Every picture in a folder, in one grid. Open one to zoom, download it, or swipe to the next.

<img src="docs/screenshots/photos.webp" alt="Photo library grid">

### Find something to watch

See what is trending, search your library and TMDB together, or describe your mood to the AI chat.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/whats-new.webp" alt="What's New page with trending movies and top rated shows"></td>
    <td width="50%"><img src="docs/screenshots/ai-chat.webp" alt="AI Chat recommending films similar to Interstellar and Arrival"></td>
  </tr>
</table>

### Share it with your household

Give everyone a profile, with a PIN if you like. The admin pages show what is stored and playing, and let you rescan, fix wrong matches and read the logs.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/profiles.webp" alt="Who's watching? profile picker"></td>
    <td width="50%"><img src="docs/screenshots/dashboard.webp" alt="Admin dashboard"></td>
  </tr>
</table>

### Use it on your phone

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/phone-home.webp" alt="Home on a phone"></td>
    <td width="25%"><img src="docs/screenshots/phone-movie-detail.webp" alt="Movie page on a phone"></td>
    <td width="25%"><img src="docs/screenshots/phone-music-player.webp" alt="Music player on a phone"></td>
    <td width="25%"><img src="docs/screenshots/phone-photos.webp" alt="Photos on a phone"></td>
  </tr>
</table>

## Install

You need a PC with **Windows 10 or 11**. On a Mac or Linux, or to change the code, [run it from source](docs/DEVELOPMENT.md#run-it-from-source).

**1. Install MongoDB.** Cineora keeps its library in this free database. Download [MongoDB Community Server](https://www.mongodb.com/try/download/community) and keep the default options, so it starts with Windows.

**2. Install Cineora.** Download `Cineora-Setup` from the [latest release](https://github.com/Chenul-Thenuwara/local-media-server/releases/latest) and run it. It appears in the Start menu as **Local Media Server**.

> [!NOTE]
> The installer is not signed yet, so Windows may say it "protected your PC". If you downloaded it from the link above, choose **More info**, then **Run anyway**. The release page lists its SHA-256 checksum if you want to check the file first.

**3. Add a free TMDB key,** which is where posters and descriptions come from. Open the app once, then close it. Get a key at [themoviedb.org](https://www.themoviedb.org/settings/api), and open the settings file:

```powershell
notepad "$env:APPDATA\local-media-server\.env"
```

Remove the `# ` in front of `TMDB_API_KEY=`, paste your key after the `=`, save, and open the app again.

> [!IMPORTANT]
> **If you install version 1.0.0, set your own sign-in secret before you use it.** That version uses a secret that is published in this repository, and opens a public address every time it starts. Later versions do neither. Run this to make a secret. In the same settings file, put it after `JWT_SECRET=` in place of the example text, remove the `# ` in front, and restart the app:
>
> ```powershell
> $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') })
> ```

**4. Sign up and add a folder.** The first account you create is the admin. Choose a folder, give it a name, and Cineora starts scanning.

**5. Watch on another device.** On the same network, open the address shown at the top of the **Admin Panel**, such as `http://192.168.1.20:3000`, in a browser.

The pictures above show the current development version, so 1.0.0 looks a little different.

### Name your files so they are recognised

| Kind | Good names |
|---|---|
| Movies | `Inception (2010).mkv` |
| Shows | `Breaking Bad - S01E03.mkv`, `Breaking Bad 1x03.mkv` |
| Music | `Queen - Bohemian Rhapsody.mp3` |

If something is matched to the wrong title, fix it in **Admin Panel > Media Tools**.

| Type | File formats |
|---|---|
| Video | `.mp4` `.mkv` `.avi` `.mov` `.webm` `.m4v` `.flv` |
| Music | `.mp3` `.flac` `.aac` `.m4a` `.ogg` `.wav` `.wma` `.opus` |
| Photo | `.jpg` `.jpeg` `.png` `.gif` `.webp` `.heic` `.bmp` |

## Settings and API keys

The installed app reads `%APPDATA%\local-media-server\.env`. From source, it is `backend/.env` ([example](backend/.env.example)). Restart the app after changing it.

| Setting | Needed? | What it does |
|---|---|---|
| `TMDB_API_KEY` | Recommended | Posters, descriptions, cast, episodes, trending. [Get one, free](https://www.themoviedb.org/settings/api) |
| `MONGO_URI` | Only to change it | Your database. Default: `mongodb://127.0.0.1:27017/lms` |
| `JWT_SECRET` | Optional | See [sign-in secret](#sign-in-secret) |

### Optional extras

These need keys of your own. Everything else works without them.

| Extra | Settings | Good to know |
|---|---|---|
| **AI chat** | `GEMINI_API_KEY` | [Get a key](https://aistudio.google.com/apikey) from Google AI Studio |
| **Spotify:** album covers, search, new releases, playback | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Spotify [requires Premium](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide) on the account that owns the keys. In its [dashboard](https://developer.spotify.com/dashboard), add the redirect URI `http://127.0.0.1:3000/api/spotify/auth/callback` |
| **Google Photos** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | In the [Google Cloud console](https://console.cloud.google.com), enable the Photos Picker API and add the redirect URI `http://localhost:3000/google-callback` (from source: `http://localhost:5173/google-callback`) |
| **"Forgot password" emails** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `APP_URL` | Works with Gmail and an app password |

### Sign-in secret

`JWT_SECRET` signs the tokens that keep people signed in. Anyone who knows it can sign in as any user, so there is no built-in default.

- **Not set:** the server creates a random secret the first time it starts and keeps it in `jwt-secret.txt`, next to its `.env`: `%APPDATA%\local-media-server` for the installed app, `backend/` in development. Keep the file private. Deleting it signs everyone out.
- **Set:** your value is used and the file is ignored. Set it if you also [host the web app](VERCEL_DEPLOYMENT_GUIDE.md): both must have the same `JWT_SECRET`, or the hosted copy's sign-ins won't work on your server. Generate one with `openssl rand -hex 32`.

Up to 1.0.0, a server without `JWT_SECRET` used a default that is public in this repository. After upgrading such a server, everyone has to sign in once more.

## Remote access

Remote access gives the computer running Cineora a public `*.loca.lt` address through [localtunnel](https://github.com/localtunnel/localtunnel). You need it to sign in on a hosted copy of the web app, or to watch away from home. Your own computer and home network work without it.

- **It is off until you turn it on.** The installer asks. If it was installed silently, the app asks on first launch.
- **Change it** in the desktop app under **Profile > Devices**. It takes effect immediately.
- **While it is off**, the app makes no connection to localtunnel and clears the saved address from the database, so the hosted site doesn't send anyone to a dead address.
- **Upgrading from 1.0.0**, which always had it on: you are asked the same question, and it stays off until you answer.

The choice is stored in `%APPDATA%\local-media-server\remote-access.json`. Anyone who has the address can reach your sign-in page, so use strong passwords. To sign in on a hosted copy, give the app and the hosted copy the same [`JWT_SECRET`](#sign-in-secret). See the [privacy policy](PRIVACY.md) for what is sent.

You can also host the web app yourself: see the [Vercel guide](VERCEL_DEPLOYMENT_GUIDE.md).

## Questions

<details>
<summary><b>Does it come with movies or music?</b></summary>

No. Cineora plays files you already have. It does not include, find or download any.
</details>

<details>
<summary><b>Does it upload my files?</b></summary>

No. They stay in your folders. Cineora does look titles up on TMDB, using your file names, to find posters and descriptions. The [privacy policy](PRIVACY.md) lists everything it sends.
</details>

<details>
<summary><b>There are no posters, or titles are just file names.</b></summary>

Check that `TMDB_API_KEY` is set and that you restarted the app. Then use **Admin Panel > Media Tools > Rescan all libraries**.
</details>

<details>
<summary><b>Nothing loads, or I can't sign up.</b></summary>

The app usually can't reach MongoDB. Open **Services** in Windows, check that **MongoDB Server** is running, then restart Cineora.
</details>

<details>
<summary><b>My phone can't open the address.</b></summary>

Both devices must be on the same network. If Windows asked about the firewall when you first opened the app, it has to be allowed on private networks.
</details>

<details>
<summary><b>Is there a Mac or Linux version?</b></summary>

There is no installer, but you can [run it from source](docs/DEVELOPMENT.md#run-it-from-source).
</details>

## Develop and contribute

Cineora is an Electron app around an Express and MongoDB server with a React interface, written in TypeScript. The [developer guide](docs/DEVELOPMENT.md) covers the architecture, running from source, tests, the API and building the installer.

1. Fork the repository and create a branch from `development`.
2. Make your change, and check it:
   ```bash
   cd frontend && npm run lint && npm test && npm run build
   cd ../backend && npm run build && npm test
   ```
3. Open a pull request against `development`. `main` holds released versions.

Found a bug or have an idea? [Open an issue](https://github.com/Chenul-Thenuwara/local-media-server/issues).

## Code signing policy

Releases are not code-signed yet. See the [code signing policy](CODE_SIGNING_POLICY.md) for the current status, team roles and what will be signed, and the [privacy policy](PRIVACY.md) for what the app stores and sends.

## Credits

- Movie and TV details and images come from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.
- The sample library in the screenshots was set up for this page. Its album covers and song details come from the iTunes Search API. Movie, show and music artwork belongs to its respective owners and is shown only to demonstrate the app.
- The sample photos are from [Unsplash](https://unsplash.com), through [Lorem Picsum](https://picsum.photos).
- The video player shows *Big Buck Bunny*, © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

## License

Cineora is licensed under the [MIT License](LICENSE). The Windows installer also contains FFmpeg (GPL-3.0) and other open source components under their own licenses: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<p align="center"><sub>Built for PUSL3190, University of Plymouth / NSBM Green University</sub></p>
