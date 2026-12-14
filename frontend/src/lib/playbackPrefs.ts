// Playback preferences (Profile > Playback). They describe this device (screen, speakers,
// network), so they live in the browser rather than on the server.

export type ResumeMode = 'ask' | 'always' | 'never';
export type QualityMode = 'auto' | 'original' | 'compatible';

export interface PlaybackPrefs {
  resume: ResumeMode;          // when you come back to a video you started
  autoplayNext: boolean;       // start "Up Next" after a short countdown
  rememberVolume: boolean;
  volume: number;              // 0..1, used when rememberVolume is on
  skipSeconds: 5 | 10 | 15 | 30;
  quality: QualityMode;        // auto: convert only what the browser can't play
}

export const DEFAULT_PREFS: PlaybackPrefs = {
  resume: 'ask',
  autoplayNext: true,
  rememberVolume: true,
  volume: 1,
  skipSeconds: 10,
  quality: 'auto',
};

const KEY = 'playbackPrefs';

export function getPlaybackPrefs(): PlaybackPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    const prefs = { ...DEFAULT_PREFS, ...saved };
    // Ignore values from older or edited storage
    if (!['ask', 'always', 'never'].includes(prefs.resume)) prefs.resume = DEFAULT_PREFS.resume;
    if (!['auto', 'original', 'compatible'].includes(prefs.quality)) prefs.quality = DEFAULT_PREFS.quality;
    if (![5, 10, 15, 30].includes(prefs.skipSeconds)) prefs.skipSeconds = DEFAULT_PREFS.skipSeconds;
    prefs.volume = Math.min(Math.max(Number(prefs.volume) || 0, 0), 1);
    prefs.autoplayNext = !!prefs.autoplayNext;
    prefs.rememberVolume = !!prefs.rememberVolume;
    return prefs;
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function setPlaybackPrefs(patch: Partial<PlaybackPrefs>): PlaybackPrefs {
  const next = { ...getPlaybackPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: preferences just won't persist
  }
  return next;
}

// Resume only from a meaningful point: not the first 30 seconds, not the end credits
export function resumePoint(position: number, duration: number): number | null {
  if (!position || position < 30) return null;
  if (duration && position > duration - Math.min(120, duration * 0.05)) return null;
  return position;
}
