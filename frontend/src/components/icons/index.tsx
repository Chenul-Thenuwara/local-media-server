import { createIcon, play, sparkle } from './createIcon';

export type { IconProps, IconType } from './createIcon';

const FOLDER = 'M2 5.6A2.1 2.1 0 0 1 4.1 3.5h4.4c.6 0 1.2.3 1.6.8l1.5 1.9h8.3A2.1 2.1 0 0 1 22 8.3v10.6a2.1 2.1 0 0 1-2.1 2.1H4.1A2.1 2.1 0 0 1 2 18.9z';
const SHIELD = 'M12 1.8c2.5 1.7 5.3 2.5 8.3 2.7.6 0 1 .5 1 1.1v5.7c0 5.2-3.7 8.9-9.3 10.9-5.6-2-9.3-5.7-9.3-10.9V5.6c0-.6.4-1.1 1-1.1C6.7 4.3 9.5 3.5 12 1.8z';

// ── Where you are ───────────────────────────────────────────────────────────

// A home with a screen in it
export const HomeIcon = createIcon('HomeIcon', {
  shape: <path d="M10.6 2.5a2.2 2.2 0 0 1 2.8 0l7.8 6.5c.5.4.8 1 .8 1.7v9a2.3 2.3 0 0 1-2.3 2.3H4.3A2.3 2.3 0 0 1 2 19.7v-9c0-.7.3-1.3.8-1.7z" />,
  cut: play(11.4, 10.8, 1.05),
});

// A compass
export const DiscoverIcon = createIcon('DiscoverIcon', {
  shape: <circle cx="12" cy="12" r="10" />,
  cut: <path d="M17.2 5.8c.4-.2.9.3.7.7l-3.2 7.1a1.6 1.6 0 0 1-.8.8l-7.1 3.2c-.4.2-.9-.3-.7-.7l3.2-7.1c.2-.4.4-.6.8-.8z" />,
  over: <circle cx="12" cy="11.7" r="1.3" />,
});

// A lens that looks for something to play
export const SearchIcon = createIcon('SearchIcon', {
  shape: <><circle cx="10" cy="10" r="8" /><path d="M16.1 17.7l1.6-1.6 4.1 4.1a1.13 1.13 0 0 1-1.6 1.6z" /></>,
  cut: play(9.4, 10, 1.05),
  horizon: [],
});

// Saved for later
export const WatchlistIcon = createIcon('WatchlistIcon', {
  shape: <path d="M6.2 2h11.6A2.2 2.2 0 0 1 20 4.2v16.6c0 .9-1 1.5-1.8 1L12 18.2l-6.2 3.6c-.8.5-1.8-.1-1.8-1V4.2A2.2 2.2 0 0 1 6.2 2z" />,
  cut: play(11.4, 8.6, 1.1),
  horizon: [14.2],
});

// A clock running back
export const HistoryIcon = createIcon('HistoryIcon', {
  shape: <><path d="M12.5 2.5A9.5 9.5 0 1 1 3.3 14.4l2.7-.7A6.7 6.7 0 1 0 6.7 8.6L4.3 7.2A9.5 9.5 0 0 1 12.5 2.5z" /><path d="M2.3 3.7a.8.8 0 0 1 1.3-.6l5.5 5.2a.8.8 0 0 1-.6 1.4l-5.7-.2a.8.8 0 0 1-.8-.8z" /><path d="M11.2 7.9a1.2 1.2 0 0 1 2.4 0v3.5l2.5 1.5a1.2 1.2 0 0 1-1.2 2.1l-3.1-1.9a1.2 1.2 0 0 1-.6-1z" /></>,
  horizon: [],
});

// A conversation with a spark in it
export const AiChatIcon = createIcon('AiChatIcon', {
  shape: <path d="M5 2.5h14a3 3 0 0 1 3 3v9.5a3 3 0 0 1-3 3h-6.3l-4.5 3.7c-.7.5-1.6.1-1.6-.8V18H5a3 3 0 0 1-3-3V5.5a3 3 0 0 1 3-3z" />,
  cut: <>{sparkle(10.9, 10.4, 1.05)}{sparkle(17.3, 6.4, 0.42)}</>,
  horizon: [],
});

// ── Media ───────────────────────────────────────────────────────────────────

// A clapperboard
export const MoviesIcon = createIcon('MoviesIcon', {
  shape: <><path d="M2 10.7h20v8.9a2.2 2.2 0 0 1-2.2 2.2H4.2A2.2 2.2 0 0 1 2 19.6z" /><path d="M1.9 8.8 1.5 6.7a1.5 1.5 0 0 1 1.2-1.8L18.6 2a1.5 1.5 0 0 1 1.8 1.2l.4 2.1z" /></>,
  cut: <><path d="M5 3.6 8.6 8.6l2.3-.5L7.3 3.1z" /><path d="M10.9 2.5l3.6 5 2.3-.5-3.6-5z" /></>,
});

// A TV on its stand
export const TvIcon = createIcon('TvIcon', {
  shape: <><rect x="1.8" y="2.8" width="20.4" height="14.2" rx="2.4" /><rect x="6.5" y="18.9" width="11" height="2.3" rx="1.15" /></>,
  cut: play(11.2, 9.9, 1.25),
  horizon: [],
});

// Two notes under one beam
export const MusicIcon = createIcon('MusicIcon', {
  shape: <><path d="M7.4 5.7c0-.6.4-1.1 1-1.2l11.7-2.7a1.2 1.2 0 0 1 1.5 1.2v13.2h-2.5V9.1L9.9 11.2v7.1H7.4z" /><ellipse cx="6.1" cy="18.4" rx="3.9" ry="3.3" /><ellipse cx="17.8" cy="16.3" rx="3.9" ry="3.3" /></>,
  cut: <path d="M9 8.7l11.5-2.6v1L9 9.7z" />,
  horizon: [],
});

// A photo in front of another, with a dawn in it
export const PhotosIcon = createIcon('PhotosIcon', {
  shape: <><path opacity=".55" d="M8.3 2h11.5A2.2 2.2 0 0 1 22 4.2v9.7a2.2 2.2 0 0 1-2.2 2.2h-.6V8.7A3.4 3.4 0 0 0 15.8 5.3H6.1V4.2A2.2 2.2 0 0 1 8.3 2z" /><rect x="2" y="6.6" width="15.9" height="15.4" rx="2.2" /></>,
  cut: <><circle cx="6.7" cy="11.2" r="1.8" /><path d="M3.8 19.8l3.5-4.2a1 1 0 0 1 1.5 0l1.3 1.5 2.5-3.3a1 1 0 0 1 1.6 0l2.1 2.9v3.1z" /></>,
  horizon: [],
});

// A shelf of titles
export const LibraryIcon = createIcon('LibraryIcon', {
  shape: <><rect x="2.2" y="3" width="4.6" height="18.6" rx="1.2" /><rect x="8.3" y="5.6" width="4.6" height="16" rx="1.2" /><path d="M14.3 6.9a1.2 1.2 0 0 1 .8-1.4l2.2-.7a1.2 1.2 0 0 1 1.5.8l4.1 13.8a1.2 1.2 0 0 1-.8 1.5l-2.2.6a1.2 1.2 0 0 1-1.5-.8z" /></>,
  cut: <><rect x="2" y="6.4" width="5" height="1.2" /><rect x="8" y="9" width="5.2" height="1.2" /></>,
  horizon: [17.6],
});

export const FolderIcon = createIcon('FolderIcon', { shape: <path d={FOLDER} /> });

// Your own media folder, plus
export const AddMediaIcon = createIcon('AddMediaIcon', {
  shape: <path d={FOLDER} />,
  cut: <>{play(9.2, 12.7, 1.1)}<circle cx="18.6" cy="18.2" r="5.4" /></>,
  over: <path d="M18.6 13.9a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6zm0 1.8c-.5 0-.8.3-.8.8v.9h-.9a.8.8 0 0 0 0 1.6h.9v.9a.8.8 0 0 0 1.6 0V19h.9a.8.8 0 0 0 0-1.6h-.9v-.9c0-.5-.3-.8-.8-.8z" />,
  horizon: [],
});

// Nothing found in the folder yet
export const FindMediaIcon = createIcon('FindMediaIcon', {
  shape: <path d={FOLDER} />,
  cut: <><circle cx="16.2" cy="15.6" r="5.7" /><path d="M18 19.8l2-2 4 4v2.2h-2z" /></>,
  over: <path d="M16.2 11.3a4.3 4.3 0 0 1 3.6 6.6l2.1 2.1a1 1 0 0 1-1.5 1.5l-2.1-2.1a4.3 4.3 0 1 1-2.1-8.1zm0 2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z" />,
  horizon: [],
});

// ── Server and account ──────────────────────────────────────────────────────

// Two drives, lights on
export const ServerIcon = createIcon('ServerIcon', {
  shape: <><rect x="2" y="2.8" width="20" height="8.4" rx="2.3" /><rect x="2" y="12.8" width="20" height="8.4" rx="2.3" /></>,
  cut: <><circle cx="6.3" cy="7" r="1.4" /><rect x="11" y="6.2" width="7.6" height="1.6" rx=".8" /><circle cx="6.3" cy="17" r="1.4" /><rect x="11" y="16.2" width="7.6" height="1.6" rx=".8" /></>,
  horizon: [],
});

// A shield whose switch is yours to flip
export const PrivacyIcon = createIcon('PrivacyIcon', {
  shape: <path d={SHIELD} />,
  cut: <rect x="6.6" y="7.6" width="10.8" height="6" rx="3" />,
  over: <circle cx="14.4" cy="10.6" r="1.9" />,
  horizon: [17.2],
});

// A shield with a keyhole
export const AdminIcon = createIcon('AdminIcon', {
  shape: <path d={SHIELD} />,
  cut: <path d="M12 6.9a2.5 2.5 0 0 1 1.3 4.6l.7 2.9a.7.7 0 0 1-.7.9h-2.6a.7.7 0 0 1-.7-.9l.7-2.9A2.5 2.5 0 0 1 12 6.9z" />,
  horizon: [17.6],
});

// Any format in, something playable out
export const ConvertIcon = createIcon('ConvertIcon', {
  shape: <><path d="M12 2a10 10 0 0 1 8.8 5.3V5.1a1.1 1.1 0 0 1 2.2 0v5.2c0 .6-.5 1.1-1.1 1.1h-5.2a1.1 1.1 0 0 1 0-2.2h2.6A7.6 7.6 0 0 0 4.6 10.2a1.2 1.2 0 0 1-2.3-.5A10 10 0 0 1 12 2z" /><path d="M12 22a10 10 0 0 1-8.8-5.3v2.2a1.1 1.1 0 0 1-2.2 0v-5.2c0-.6.5-1.1 1.1-1.1h5.2a1.1 1.1 0 0 1 0 2.2H4.7a7.6 7.6 0 0 0 14.7-1 1.2 1.2 0 0 1 2.3.5A10 10 0 0 1 12 22z" />{play(11.5, 12, 0.95)}</>,
  horizon: [],
});

export const BellIcon = createIcon('BellIcon', {
  shape: <><path d="M12 1.8c.9 0 1.6.7 1.6 1.6v.4a6.8 6.8 0 0 1 5.2 6.6v3.2l1.9 2.9c.6.9-.1 2.2-1.2 2.2h-15c-1.1 0-1.8-1.3-1.2-2.2l1.9-2.9v-3.2a6.8 6.8 0 0 1 5.2-6.6v-.4c0-.9.7-1.6 1.6-1.6z" /><path d="M8.8 20h6.4a3.3 3.3 0 0 1-6.4 0z" /></>,
  horizon: [14.6],
});

export const ProfileIcon = createIcon('ProfileIcon', {
  shape: <><circle cx="12" cy="7" r="5" /><path d="M12 13.4c5 0 9 2.9 9 6.6 0 1.1-.9 2-2 2H5c-1.1 0-2-.9-2-2 0-3.7 4-6.6 9-6.6z" /></>,
  horizon: [18.2],
});

export const ProfilesIcon = createIcon('ProfilesIcon', {
  shape: <><circle cx="8.6" cy="7.6" r="4.3" /><path d="M8.6 13.2c4.2 0 7.6 2.7 7.6 6.2 0 1.1-.8 1.9-1.8 1.9H2.8c-1 0-1.8-.8-1.8-1.9 0-3.5 3.4-6.2 7.6-6.2z" /><path opacity=".6" d="M15 3.5a4.3 4.3 0 0 1 0 8.2 6.2 6.2 0 0 0 0-8.2zM17.2 13.4c3.4.5 5.8 2.9 5.8 6 0 1.1-.8 1.9-1.8 1.9h-3.5c.3-.6.4-1.2.4-1.9 0-2.3-1.1-4.4-2.9-5.8.6-.2 1.3-.3 2-.2z" /></>,
  horizon: [17.8],
});

// Through the open door
export const SignOutIcon = createIcon('SignOutIcon', {
  shape: <><path d="M4.8 2h7.4a2.3 2.3 0 0 1 2.3 2.3v15.4a2.3 2.3 0 0 1-2.3 2.3H4.8a2.3 2.3 0 0 1-2.3-2.3V4.3A2.3 2.3 0 0 1 4.8 2z" /></>,
  cut: <path d="M8 9.3h8.2V4.8L24 12l-7.8 7.2v-4.5H8z" />,
  over: <path d="M10.4 10.8h7.1V8.5c0-.7.8-1 1.3-.6l3.8 3.5c.4.4.4.9 0 1.2l-3.8 3.5c-.5.4-1.3.1-1.3-.6v-2.3h-7.1a1.2 1.2 0 0 1 0-2.4z" />,
  horizon: [],
});

// The logo's bands, with a control on each
export const SettingsIcon = createIcon('SettingsIcon', {
  shape: <><rect x="2" y="4.2" width="20" height="2.6" rx="1.3" /><rect x="2" y="10.7" width="20" height="2.6" rx="1.3" /><rect x="2" y="17.2" width="20" height="2.6" rx="1.3" /></>,
  cut: <><circle cx="15.8" cy="5.5" r="4.1" /><circle cx="7.6" cy="12" r="4.1" /><circle cx="14" cy="18.5" r="4.1" /></>,
  over: <><circle cx="15.8" cy="5.5" r="2.9" /><circle cx="7.6" cy="12" r="2.9" /><circle cx="14" cy="18.5" r="2.9" /></>,
  horizon: [],
});

// Shelves put in order
export const TidyIcon = createIcon('TidyIcon', {
  shape: <><rect x="2" y="4" width="9.6" height="3.6" rx="1.5" /><rect x="2" y="10.2" width="13" height="3.6" rx="1.5" /><rect x="2" y="16.4" width="20" height="3.6" rx="1.5" />{sparkle(18, 7, 1)}</>,
  horizon: [],
});

// A page of entries
export const LogsIcon = createIcon('LogsIcon', {
  shape: <path d="M6.2 2h8c.6 0 1.2.2 1.6.7l3.6 3.6c.4.4.6 1 .6 1.6v11.9a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 19.8V4.2A2.2 2.2 0 0 1 6.2 2z" />,
  cut: <><rect x="7" y="9" width="2" height="1.6" rx=".8" /><rect x="10.2" y="9" width="6.8" height="1.6" rx=".8" /><rect x="7" y="12.6" width="2" height="1.6" rx=".8" /><rect x="10.2" y="12.6" width="5" height="1.6" rx=".8" /><rect x="7" y="16.2" width="2" height="1.6" rx=".8" /><rect x="10.2" y="16.2" width="6.8" height="1.6" rx=".8" /></>,
  horizon: [],
});

// How much memory is in use
export const GaugeIcon = createIcon('GaugeIcon', {
  shape: <path d="M12 3a10.5 10.5 0 0 1 8.9 16.1c-.4.6-1 .9-1.7.9H4.8c-.7 0-1.3-.3-1.7-.9A10.5 10.5 0 0 1 12 3z" />,
  cut: <><path d="M17.3 7.7c.5-.4 1.2.2.8.8l-4.3 6.2a2.2 2.2 0 1 1-3-3z" /><circle cx="5.7" cy="13.2" r="1" /><circle cx="8" cy="8.6" r="1" /><circle cx="18.5" cy="13.2" r="1" /></>,
  horizon: [],
});

// ── Devices, playback and tools ─────────────────────────────────────────────

// A screen and the phone beside it
export const DevicesIcon = createIcon('DevicesIcon', {
  shape: <><path d="M4 3h14.2a2.2 2.2 0 0 1 2.2 2.2v2.3h-3.2a3.2 3.2 0 0 0-3.2 3.2v5.5H4A2.2 2.2 0 0 1 1.8 14V5.2A2.2 2.2 0 0 1 4 3z" /><rect x="5.8" y="17.8" width="8.2" height="2.3" rx="1.15" /><rect x="15.4" y="8.9" width="7" height="12.6" rx="1.9" /></>,
  cut: <><rect x="17.5" y="18.5" width="2.8" height="1.3" rx=".65" />{play(7.4, 9.6, 0.95)}</>,
  horizon: [],
});

// The world, crossed by the horizon
export const RemoteIcon = createIcon('RemoteIcon', {
  shape: <circle cx="12" cy="12" r="10" />,
  cut: <path fillRule="evenodd" d="M12 1.5c3.3 2.7 5 6.4 5 10.5s-1.7 7.8-5 10.5c-3.3-2.7-5-6.4-5-10.5s1.7-7.8 5-10.5zm0 2C9.7 5.8 8.5 8.7 8.5 12s1.2 6.2 3.5 8.5c2.3-2.3 3.5-5.2 3.5-8.5S14.3 5.8 12 3.5z" />,
  horizon: [7.8, 15],
});

export const LockIcon = createIcon('LockIcon', {
  shape: <><path d="M12 1.8a5.5 5.5 0 0 1 5.5 5.5v3h-2.6v-3a2.9 2.9 0 0 0-5.8 0v3H6.5v-3A5.5 5.5 0 0 1 12 1.8z" /><rect x="3.5" y="9.8" width="17" height="12" rx="2.4" /></>,
  cut: <path d="M12 12.6a1.9 1.9 0 0 1 1 3.5v1.9a1 1 0 0 1-2 0v-1.9a1.9 1.9 0 0 1 1-3.5z" />,
  horizon: [19.4],
});

export const SkipIcon = createIcon('SkipIcon', {
  shape: <><path d="M2 5.6c0-1 1.1-1.6 2-1.1l8 5.4V5.6c0-1 1.1-1.6 2-1.1l9 6.3c.8.6.8 1.8 0 2.4l-9 6.3c-.9.5-2-.1-2-1.1v-4.3l-8 5.4c-.9.5-2-.1-2-1.1z" /></>,
  horizon: [14.6],
});

// The next title, waiting behind this one
export const UpNextIcon = createIcon('UpNextIcon', {
  shape: <><rect x="1.5" y="5" width="15.2" height="14" rx="2.3" /><rect x="18" y="6.8" width="2.2" height="10.4" rx="1.1" opacity=".75" /><rect x="21.3" y="8.6" width="1.9" height="6.8" rx=".95" opacity=".5" /></>,
  cut: play(8.6, 12, 1.25),
  horizon: [],
});

export const VolumeIcon = createIcon('VolumeIcon', {
  shape: <><path d="M2 9.7c0-.8.6-1.4 1.4-1.4h3.2l4.9-4.5c.7-.6 1.7-.2 1.7.8v14.8c0 1-1 1.4-1.7.8l-4.9-4.5H3.4c-.8 0-1.4-.6-1.4-1.4z" /><path d="M15.7 8.9a1.2 1.2 0 0 1 1.7 0 4.4 4.4 0 0 1 0 6.2 1.2 1.2 0 0 1-1.7-1.7 2 2 0 0 0 0-2.8 1.2 1.2 0 0 1 0-1.7z" /><path d="M18.6 5.9a1.2 1.2 0 0 1 1.7 0 8.6 8.6 0 0 1 0 12.2 1.2 1.2 0 0 1-1.7-1.7 6.2 6.2 0 0 0 0-8.8 1.2 1.2 0 0 1 0-1.7z" /></>,
  horizon: [],
});

// A podium with a star over it
export const TopRatedIcon = createIcon('TopRatedIcon', {
  shape: <><rect x="2" y="14" width="5.8" height="8" rx="1.2" /><rect x="9.1" y="11" width="5.8" height="11" rx="1.2" /><rect x="16.2" y="16" width="5.8" height="6" rx="1.2" /><path d="M12 1.5l1.3 2.6 2.9.4-2.1 2 .5 2.9L12 8l-2.6 1.4.5-2.9-2.1-2 2.9-.4z" /></>,
  horizon: [18.6],
});

// A record
export const AlbumIcon = createIcon('AlbumIcon', {
  shape: <circle cx="12" cy="12" r="10" />,
  cut: <><circle cx="12" cy="12" r="4.7" /><path d="M5 11.3A7.2 7.2 0 0 1 11.3 5l.1 1.3a5.9 5.9 0 0 0-5.1 5.1z" /><path d="M19 12.7a7.2 7.2 0 0 1-6.3 6.3l-.1-1.3a5.9 5.9 0 0 0 5.1-5.1z" /></>,
  over: <path fillRule="evenodd" d="M12 8.6a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8zm0 2.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" />,
  horizon: [],
});

// Sound bars
export const HitsIcon = createIcon('HitsIcon', {
  shape: <><rect x="1.8" y="9" width="3" height="6" rx="1.5" /><rect x="6.15" y="4.5" width="3" height="15" rx="1.5" /><rect x="10.5" y="7.5" width="3" height="9" rx="1.5" /><rect x="14.85" y="2.5" width="3" height="19" rx="1.5" /><rect x="19.2" y="8" width="3" height="8" rx="1.5" /></>,
  horizon: [],
});

export const HeadphonesIcon = createIcon('HeadphonesIcon', {
  shape: <><path d="M12 2.5a10 10 0 0 1 10 10v4h-2.5v-4a7.5 7.5 0 0 0-15 0v4H2v-4a10 10 0 0 1 10-10z" /><rect x="2" y="13" width="6" height="8.8" rx="2.2" /><rect x="16" y="13" width="6" height="8.8" rx="2.2" /></>,
  horizon: [18],
});

export const ArtistIcon = createIcon('ArtistIcon', {
  shape: <><rect x="7.8" y="1.8" width="8.4" height="13" rx="4.2" /><path d="M5 9.8a1.2 1.2 0 0 1 1.2 1.2 5.8 5.8 0 0 0 11.6 0 1.2 1.2 0 0 1 2.4 0 8.2 8.2 0 0 1-7 8.1V20h2.3a1.1 1.1 0 0 1 0 2.2h-7a1.1 1.1 0 0 1 0-2.2h2.3v-.9a8.2 8.2 0 0 1-7-8.1A1.2 1.2 0 0 1 5 9.8z" /></>,
  horizon: [6.2, 9.2],
});

export const ProcessorIcon = createIcon('ProcessorIcon', {
  shape: <><rect x="4.5" y="4.5" width="15" height="15" rx="2.5" />{[8, 12, 16].map(p => <g key={p}><rect x={p - 0.9} y="1.5" width="1.8" height="21" rx=".9" /><rect x="1.5" y={p - 0.9} width="21" height="1.8" rx=".9" /></g>)}</>,
  cut: play(11.3, 12, 1.15),
  horizon: [],
});

// Read every shelf again
export const RescanIcon = createIcon('RescanIcon', {
  shape: <><path d="M12 2a10 10 0 0 1 8.8 5.3V5.1a1.1 1.1 0 0 1 2.2 0v5.2c0 .6-.5 1.1-1.1 1.1h-5.2a1.1 1.1 0 0 1 0-2.2h2.6A7.6 7.6 0 0 0 4.6 10.2a1.2 1.2 0 0 1-2.3-.5A10 10 0 0 1 12 2z" /><path d="M12 22a10 10 0 0 1-8.8-5.3v2.2a1.1 1.1 0 0 1-2.2 0v-5.2c0-.6.5-1.1 1.1-1.1h5.2a1.1 1.1 0 0 1 0 2.2H4.7a7.6 7.6 0 0 0 14.7-1 1.2 1.2 0 0 1 2.3.5A10 10 0 0 1 12 22z" /><rect x="8.3" y="8.9" width="7.4" height="1.6" rx=".8" /><rect x="8.3" y="11.7" width="7.4" height="1.6" rx=".8" /><rect x="8.3" y="14.5" width="7.4" height="1.6" rx=".8" /></>,
  horizon: [],
});

// Is it a movie or a show?
export const RecheckIcon = createIcon('RecheckIcon', {
  shape: <rect x="1.5" y="3" width="13" height="10" rx="2" />,
  cut: <><rect x="8.2" y="9.7" width="16" height="13" rx="3" />{play(6.3, 7.4, 0.85)}</>,
  over: <path fillRule="evenodd" d="M11.5 11h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zm7.9 2.6-4 4-1.9-1.9a.85.85 0 0 0-1.2 1.2l2.5 2.5c.3.3.9.3 1.2 0l4.6-4.6a.85.85 0 0 0-1.2-1.2z" />,
  horizon: [],
});

// A title with nothing behind it any more
export const MissingIcon = createIcon('MissingIcon', {
  shape: <path d="M6.2 2h8c.6 0 1.2.2 1.6.7l3.6 3.6c.4.4.6 1 .6 1.6v11.9a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 19.8V4.2A2.2 2.2 0 0 1 6.2 2z" />,
  cut: <path d="M8.5 9.6a1 1 0 0 1 1.4 0l2.1 2.1 2.1-2.1a1 1 0 0 1 1.4 1.4l-2.1 2.1 2.1 2.1a1 1 0 0 1-1.4 1.4L12 14.5l-2.1 2.1a1 1 0 0 1-1.4-1.4l2.1-2.1L8.5 11a1 1 0 0 1 0-1.4z" />,
  horizon: [],
});

// A video file
export const VideoFileIcon = createIcon('VideoFileIcon', {
  shape: <path d="M6.2 2h8c.6 0 1.2.2 1.6.7l3.6 3.6c.4.4.6 1 .6 1.6v11.9a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 19.8V4.2A2.2 2.2 0 0 1 6.2 2z" />,
  cut: play(11.3, 11, 1.2),
  horizon: [17.6],
});

export const MailSentIcon = createIcon('MailSentIcon', {
  shape: <path d="M4 4h16a2.3 2.3 0 0 1 2.3 2.3v11.4A2.3 2.3 0 0 1 20 20H4a2.3 2.3 0 0 1-2.3-2.3V6.3A2.3 2.3 0 0 1 4 4z" />,
  cut: <><path d="M3.7 7.2a.9.9 0 0 1 1.2-.3L12 11l7.1-4.1a.9.9 0 0 1 .9 1.5l-7.5 4.5a1 1 0 0 1-1 0L4 8.4a.9.9 0 0 1-.3-1.2z" /><circle cx="18.6" cy="18" r="5.4" /></>,
  over: <path fillRule="evenodd" d="M18.6 13.7a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6zm1.5 2.7-2 2-.8-.8a.8.8 0 0 0-1.1 1.1l1.4 1.4c.3.3.8.3 1.1 0l2.5-2.6a.8.8 0 0 0-1.1-1.1z" />,
  horizon: [],
});

export const SecuredIcon = createIcon('SecuredIcon', {
  shape: <path d={SHIELD} />,
  cut: <path d="M16.6 7.7a1.1 1.1 0 0 1 0 1.6l-5 5a1.1 1.1 0 0 1-1.6 0l-2.6-2.6A1.1 1.1 0 0 1 9 10.1l1.8 1.8 4.2-4.2a1.1 1.1 0 0 1 1.6 0z" />,
  horizon: [17.2],
});

export const ToolIcon = createIcon('ToolIcon', {
  shape: <path d="M14.8 2.1a6.3 6.3 0 0 1 2.5.1c.6.2.8.9.3 1.3l-2.5 2.5.5 2.4 2.4.5 2.5-2.5c.4-.5 1.1-.3 1.3.3a6.5 6.5 0 0 1-8.3 7.9l-7 7a2.6 2.6 0 0 1-3.7-3.7l7-7a6.5 6.5 0 0 1 5-8.8z" />,
  cut: <circle cx="4.8" cy="19.2" r="1.1" />,
  horizon: [],
});

export const AddProfileIcon = createIcon('AddProfileIcon', {
  shape: <><circle cx="11" cy="7" r="5" /><path d="M11 13.4c5 0 9 2.9 9 6.6 0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2 0-3.7 4-6.6 9-6.6z" /></>,
  cut: <circle cx="18.6" cy="17.7" r="5.4" />,
  over: <path d="M18.6 13.4a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6zm0 1.8c-.5 0-.8.3-.8.8v.9h-.9a.8.8 0 0 0 0 1.6h.9v.9a.8.8 0 0 0 1.6 0v-.9h.9a.8.8 0 0 0 0-1.6h-.9V16c0-.5-.3-.8-.8-.8z" />,
  horizon: [],
});

// ── AI Chat suggestions ─────────────────────────────────────────────────────

export const GemIcon = createIcon('GemIcon', {
  shape: <path d="M6.6 3h10.8c.6 0 1.2.3 1.5.8l3 4.6c.5.7.4 1.5-.1 2.1l-8.4 10a1.85 1.85 0 0 1-2.8 0l-8.4-10c-.5-.6-.6-1.4-.1-2.1l3-4.6c.3-.5.9-.8 1.5-.8z" />,
  cut: <><rect x="1" y="8.7" width="22" height="1.2" /><path d="M8.1 9.3 11.5 19h1l3.4-9.7h-1.3L12 16.7 9.4 9.3z" /></>,
  horizon: [],
});

export const TrophyIcon = createIcon('TrophyIcon', {
  shape: <><path fillRule="evenodd" d="M6.5 2h11A1.5 1.5 0 0 1 19 3.5V4h1.6A1.9 1.9 0 0 1 22.5 5.9c0 3.3-2 5.6-4.6 6.1a6.6 6.6 0 0 1-4.6 3.5V18h2.2a1.8 1.8 0 0 1 1.8 1.8V22H6.7v-2.2A1.8 1.8 0 0 1 8.5 18h2.2v-2.5A6.6 6.6 0 0 1 6.1 12c-2.6-.5-4.6-2.8-4.6-6.1A1.9 1.9 0 0 1 3.4 4H5v-.5A1.5 1.5 0 0 1 6.5 2zM5 6.2H3.7c.1 1.4.7 2.5 1.6 3.1A8 8 0 0 1 5 7.5zm14 0v1.3a8 8 0 0 1-.3 1.8c.9-.6 1.5-1.7 1.6-3.1z" /></>,
  cut: <path d="M12 4.6l1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.1-2.2 1.1.4-2.4-1.7-1.7 2.4-.3z" />,
  horizon: [],
});

export const RocketIcon = createIcon('RocketIcon', {
  shape: <><path d="M21.3 2.7c.5 5.4-1.3 9.5-5.5 12.9l-.4 3.9c0 .5-.3.9-.7 1.1l-2.2 1.2c-.6.3-1.3-.1-1.4-.7l-.5-3.5-4.2-4.2-3.5-.5c-.6-.1-1-.8-.7-1.4l1.2-2.2c.2-.4.6-.7 1.1-.7l3.9-.4c3.4-4.2 7.5-6 12.9-5.5z" /><path d="M6.1 15.4l2.5 2.5c-1.1 2.2-3.2 3.5-5.7 3.7a.5.5 0 0 1-.5-.5c.2-2.5 1.5-4.6 3.7-5.7z" /></>,
  cut: <circle cx="15" cy="9" r="2.1" />,
  horizon: [],
});

// A head with something locked inside
export const MindIcon = createIcon('MindIcon', {
  shape: <path d="M11.3 1.8c5 0 8.7 3.6 8.7 8.2 0 2.7-1.2 4.8-3 6.4V21a1.2 1.2 0 0 1-1.2 1.2H9.2A1.2 1.2 0 0 1 8 21v-1.8H6.2a2 2 0 0 1-2-2v-2.5l-1.5-.6a1 1 0 0 1-.5-1.5l1.5-2.7C3.7 5.4 6.9 1.8 11.3 1.8z" />,
  cut: <path d="M12 5.7a3.1 3.1 0 0 1 1.6 5.7l.8 3.2a.8.8 0 0 1-.8 1h-3.2a.8.8 0 0 1-.8-1l.8-3.2A3.1 3.1 0 0 1 12 5.7z" />,
  horizon: [18.6],
});

export const PlaylistIcon = createIcon('PlaylistIcon', {
  shape: <><rect x="2" y="4" width="12" height="2.6" rx="1.3" /><rect x="2" y="9.7" width="12" height="2.6" rx="1.3" /><rect x="2" y="15.4" width="7" height="2.6" rx="1.3" /><path d="M16.5 4.3c0-.8.8-1.4 1.6-1.1l3.1 1.1c.5.2.8.6.8 1.1v1.5c0 .6-.6 1-1.2.8L19 7.1v10.7h-2.5z" /><ellipse cx="15.3" cy="18" rx="3.7" ry="3.1" /></>,
  horizon: [],
});

export const GuitarIcon = createIcon('GuitarIcon', {
  shape: <><path d="M18.7 2.2a1.2 1.2 0 0 1 1.7 0l1.4 1.4a1.2 1.2 0 0 1 0 1.7l-1.6 1.6-.9-.1-4.6 4.6-2.2-2.2 4.6-4.6-.1-.9z" /><path d="M8.9 8.3c1.6-1.5 3.8-1.3 5.2.1l1.5 1.5c1.4 1.4 1.6 3.6.1 5.2-.7.7-1.3 1-1.5 2.1a6.2 6.2 0 1 1-7.4-7.4c1.1-.2 1.4-.8 2.1-1.5z" /></>,
  cut: <><circle cx="11" cy="13" r="1.9" /><path d="M5.7 15.6l2.7 2.7-.9.9-2.7-2.7z" /></>,
  horizon: [],
});

export const PianoIcon = createIcon('PianoIcon', {
  shape: <rect x="2" y="3.5" width="20" height="17" rx="2.4" />,
  cut: <><path d="M6.7 3h3.2v9.3a.8.8 0 0 1-.8.8H7.5a.8.8 0 0 1-.8-.8z" /><path d="M14.1 3h3.2v9.3a.8.8 0 0 1-.8.8h-1.6a.8.8 0 0 1-.8-.8z" /><rect x="7.8" y="13" width="1" height="8" /><rect x="15.2" y="13" width="1" height="8" /></>,
  horizon: [],
});
