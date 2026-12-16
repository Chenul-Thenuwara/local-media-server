# Developing Cineora

How Cineora is built, and how to run, test and package it from source. To just install and use it, see the [README](../README.md).

- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Run it from source](#run-it-from-source)
- [Scripts](#scripts)
- [How scanning works](#how-scanning-works)
- [API reference](#api-reference)
- [CI/CD](#cicd)
- [Build the installer](#build-the-installer)
- [Docker](#docker)

## Architecture

```
┌─────────────────────────────────────────┐
│              Electron Shell             │
│  ┌─────────────┐   ┌─────────────────┐  │
│  │  main.js    │   │  BrowserWindow  │  │
│  │  (Node.js)  │──▶│  React Frontend │  │
│  └──────┬──────┘   └─────────────────┘  │
│         │ spawns                         │
│  ┌──────▼──────────────────────────┐    │
│  │     Express Backend  :3000      │    │
│  │  ┌──────────────────────────┐   │    │
│  │  │  REST API  /api/*        │   │    │
│  │  │  Scanner Service         │   │    │
│  │  │  TMDB / Spotify Service  │   │    │
│  │  │  Stream Controller       │   │    │
│  │  └──────────┬───────────────┘   │    │
│  └─────────────┼───────────────────┘    │
└───────────────-┼────────────────────────┘
                 │
        ┌────────▼────────┐
        │    MongoDB      │
        │  localhost:27017│
        └─────────────────┘
```

The frontend talks to the backend exclusively via `http://localhost:3000/api`. In production (packaged), the backend also serves the frontend's static `dist/` folder.

## Tech stack

| Layer | Technology |
|---|---|
| **Desktop Shell** | Electron 28 |
| **Frontend** | React 19, TypeScript, Vite 7, Tailwind CSS 3 |
| **Animations** | Framer Motion 12 |
| **Icons** | Own set in `frontend/src/components/icons`, Lucide React for small controls |
| **Routing** | React Router DOM v7 |
| **Backend** | Node.js 20, Express 5, TypeScript |
| **Database** | MongoDB 8, Mongoose 9 |
| **Auth** | JWT (jsonwebtoken), bcryptjs |
| **Media Processing** | FFmpeg (fluent-ffmpeg, ffprobe-static) |
| **Metadata APIs** | TMDB API, Spotify Web API |
| **Music Playback** | Spotify Web Playback SDK |
| **Photos** | Google Photos Picker API (OAuth 2.0) |
| **Tunneling** | localtunnel (remote access, off by default) |
| **Testing (BE)** | Jest, ts-jest, Supertest |
| **Testing (FE)** | Vitest, Testing Library |
| **CI/CD** | GitHub Actions |
| **Packaging** | electron-builder (NSIS installer for Windows) |

## Project structure

```
local-media-server/
├── main.js                    # Electron entry point
├── desktop/                   # Electron: remote access tunnel and window preload
├── package.json               # Root: Electron + electron-builder config
├── docker-compose.yml         # Docker dev environment
│
├── backend/                   # Express + TypeScript API server
│   ├── src/
│   │   ├── controllers/       # Route handler logic
│   │   │   ├── mediaController.ts
│   │   │   ├── streamController.ts
│   │   │   ├── authController.ts
│   │   │   ├── adminController.ts
│   │   │   ├── historyController.ts
│   │   │   └── ...
│   │   ├── models/            # Mongoose schemas
│   │   │   ├── Media.ts       # Movie/TV/Music/Photo documents
│   │   │   ├── User.ts
│   │   │   ├── Library.ts
│   │   │   └── ...
│   │   ├── routes/            # Express routers
│   │   ├── services/
│   │   │   ├── scannerService.ts   # File system scanner + FFprobe
│   │   │   ├── tmdbService.ts      # TMDB metadata fetcher
│   │   │   └── spotifyService.ts   # Spotify enrichment
│   │   ├── middleware/
│   │   │   └── authMiddleware.ts   # JWT protect middleware
│   │   ├── tests/              # Jest tests
│   │   └── index.ts           # App entry, DB connect, startup scan
│   └── package.json
│
├── frontend/                  # React + Vite SPA
│   ├── src/
│   │   ├── pages/
│   │   │   ├── app/           # Authenticated pages
│   │   │   │   ├── Home.tsx
│   │   │   │   ├── MovieDetail.tsx
│   │   │   │   ├── Search.tsx
│   │   │   │   ├── Notifications.tsx  # What's New (TMDB + Spotify)
│   │   │   │   ├── AiChat.tsx
│   │   │   │   ├── Watchlist.tsx
│   │   │   │   ├── History.tsx
│   │   │   │   ├── GoogleCallback.tsx
│   │   │   │   └── libraries/  # Movies, TV, Music library views
│   │   │   ├── admin/          # Admin dashboard pages
│   │   │   └── public/         # Login, Register, Welcome
│   │   ├── components/
│   │   │   ├── icons/          # Cineora's own icon set
│   │   │   ├── media/          # MediaCard, SeasonView, CastCarousel, etc.
│   │   │   ├── player/         # VideoPlayer
│   │   │   └── ui/             # Button, Badge, shared UI primitives
│   │   ├── hooks/
│   │   │   └── useSpotifyPlayer.ts
│   │   ├── layouts/
│   │   │   └── AppLayout.tsx   # Sidebar navigation
│   │   └── lib/
│   │       └── api.ts          # Axios instance
│   └── package.json
│
├── .github/
│   └── workflows/
│       ├── ci.yml                 # Tests and builds on every pull request
│       └── windows-installer.yml  # Builds the Windows installer
│
└── media/                     # Default local media directory
```

## Run it from source

You need [Node.js](https://nodejs.org) 20 or newer, Git, and MongoDB on port `27017` (installed, or in Docker).

### 1. Clone the repository

```bash
git clone https://github.com/Chenul-Thenuwara/local-media-server.git
cd local-media-server
```

### 2. Install all dependencies

```bash
# Root (Electron)
npm install

# Backend
cd backend && npm install && cd ..

# Frontend
cd frontend && npm install && cd ..
```

### 3. Configure environment variables

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your API keys (see [Settings and API keys](../README.md#settings-and-api-keys)).

### 4. Start MongoDB

```bash
# Option A: Docker (recommended)
docker run -d -p 27017:27017 --name mongo mongo:latest

# Option B: If MongoDB is installed locally, it starts automatically
```

### 5. Run the application (development)

```bash
# From the project root — starts frontend (Vite), backend (ts-node), and Electron together
npm start
```

This runs:
- **Frontend** dev server at `http://localhost:5173` (Vite HMR)
- **Backend** API server at `http://localhost:3000`
- **Electron** window loading from Vite

> On first launch, the backend will scan all registered library folders and populate MongoDB.

## Scripts

### Root

| Command | Description |
|---|---|
| `npm start` | Start Electron app in dev mode (frontend + backend + Electron) |
| `npm run dev:frontend` | Start only the Vite dev server |
| `npm run dev:backend` | Start only the Express backend with nodemon |
| `npm run build` | Build both frontend and backend for production |
| `npm run pack` | Build + package into unpacked Electron app |
| `npm run dist` | Build + create distributable installer (NSIS on Windows) |
| `npm test` | Test the desktop app's remote access code |

### Backend (`cd backend`)

| Command | Description |
|---|---|
| `npm run dev` | Start with nodemon (auto-restart on file changes) |
| `npm run build` | Compile TypeScript → `dist/` |
| `npm test` | Run Jest test suite |

### Frontend (`cd frontend`)

| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check + build production bundle |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest test suite |
| `npm run preview` | Preview production build locally |

## How scanning works

On startup (and on-demand via Admin → Scan), the `scannerService` recursively walks all registered library folders:

1. **Detects file type** by extension (video / music / photo)
2. **For video files**: detects `movie` vs `tv` using filename patterns (`S01E02`, `1x02`, `E01`)
3. **Extracts technical metadata** via FFprobe (resolution, codec, HDR, audio channels)
4. **Fetches TMDB metadata**: strips quality tags from the filename and searches TMDB `/search/multi`
5. **For TV episodes**: parses and stores `seasonNumber` + `episodeNumber` in MongoDB
6. **For music**: searches Spotify for track/album art and duration
7. Saves everything to MongoDB under the user's library

Supported formats:

| Type | Extensions |
|---|---|
| Video | `.mp4` `.mkv` `.avi` `.mov` `.webm` `.m4v` `.flv` |
| Music | `.mp3` `.flac` `.aac` `.m4a` `.ogg` `.wav` `.wma` `.opus` |
| Photo | `.jpg` `.jpeg` `.png` `.gif` `.webp` `.heic` `.bmp` |

## API reference

All endpoints are prefixed with `/api`. JWT token required for protected routes (send as `Authorization: Bearer <token>`).

### Auth
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Create new user account |
| `POST` | `/api/auth/login` | Login, returns JWT token |

### Media
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/media` | List all media (filterable by `?type=movie\|tv\|music\|photo`) |
| `GET` | `/api/media/recent` | Recently added media |
| `GET` | `/api/media/tv/:tmdbId/episodes` | All local episodes for a TV show |
| `GET` | `/api/media/:id` | Single media item by MongoDB ID |

### Streaming
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/stream/:id` | Stream a media file (supports Range requests) |

### Libraries
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/libraries` | List all user libraries |
| `POST` | `/api/libraries` | Add a new library folder |
| `DELETE` | `/api/libraries/:id` | Remove a library |

### TMDB
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/tmdb/trending` | Trending movies |
| `GET` | `/api/tmdb/search` | Search movies/TV (`?type=movie\|tv&orderBy=...`) |
| `GET` | `/api/tmdb/movie/:id` | Movie detail + credits |
| `GET` | `/api/tmdb/tv/:id` | TV show detail + seasons |
| `GET` | `/api/tmdb/tv/:id/season/:num` | Season episode list |

### Spotify
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/spotify/new-releases` | New album releases |
| `GET` | `/api/spotify/search` | Search tracks/albums (`?q=...&type=track`) |
| `GET` | `/api/spotify/auth/login` | Begin OAuth flow |
| `GET` | `/api/spotify/auth/callback` | OAuth callback |

### Watchlist & History
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/watchlist` | Get user's watchlist |
| `POST` | `/api/watchlist` | Add item to watchlist |
| `DELETE` | `/api/watchlist/:id` | Remove from watchlist |
| `GET` | `/api/history` | Watch history |
| `POST` | `/api/history` | Record a watch event |

### Admin (admin role required)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/admin/stats` | System stats (users, media counts, storage) |
| `GET` | `/api/admin/users` | List all users |
| `POST` | `/api/admin/libraries/refresh-all` | Rescan every library |

## CI/CD

The project uses **GitHub Actions** with two parallel jobs that run on every push or pull request to `main` or `development`.

```yaml
# .github/workflows/ci.yml
Frontend Job:
  - npm ci
  - npm run lint     # ESLint strict checking
  - npm test         # Vitest unit tests
  - npm run build    # tsc + Vite production build

Backend Job:
  services:
    - MongoDB (mongo:latest container)
  steps:
  - npm ci
  - npm run build    # TypeScript compilation
  - npm test         # Jest + Supertest integration tests
```

Both jobs run on **Node.js 20.x** on `ubuntu-latest`. The backend job spins up a live MongoDB service container so integration tests run against a real database.

## Build the installer

### Windows Installer (NSIS)

```bash
# From the project root
npm run dist
```

This will:
1. Compile the TypeScript backend → `backend/dist/`
2. Build the React frontend → `frontend/dist/`
3. Package everything with `electron-builder` into `dist/`
4. Output a Windows NSIS installer: `dist/Local Media Server Setup x.x.x.exe`

The installer bundles:
- The Electron shell
- Compiled backend (`backend/dist/`)
- Built frontend (`frontend/dist/`)
- The backend's production `node_modules`, including FFmpeg

> **Note:** `backend/.env` is never put in the installer. The installed app reads its settings from `%APPDATA%\local-media-server\.env` and creates a commented template there on first launch.

GitHub Actions builds the same installer from a clean checkout ([`windows-installer.yml`](../.github/workflows/windows-installer.yml)) for every `v*` tag, and on demand from the Actions tab.

### Unpacked (for testing)

```bash
npm run pack
```

Outputs an unpacked app directory in `dist/` without creating an installer.

## Docker

A `docker-compose.yml` is provided for running the backend and MongoDB in containers during development.

```bash
# Start MongoDB + Backend + Frontend in Docker
docker compose up

# Or just MongoDB (recommended for local dev)
docker compose up mongodb
```

Services:
| Service | Port | Description |
|---|---|---|
| `mongodb` | `27017` | MongoDB with persistent volume |
| `backend` | `3000` | Express API server |
| `frontend` | `5173` | Vite dev server |

> The backend container sees the `media/` folder in this repository as `/media`. Put test files there.
