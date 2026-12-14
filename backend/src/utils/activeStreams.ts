// Who is watching what, for the admin dashboard's "Active streams" count.
// Browsers fetch video in many range requests, so a stream counts as active while
// requests keep arriving; a transcode keeps itself active while ffmpeg runs.
const ACTIVE_WINDOW_MS = 45_000;

interface StreamEntry {
  ownerId: string;
  userId: string;
  mediaId: string;
  lastSeen: number;
  transcoding: boolean;
}

const streams = new Map<string, StreamEntry>();

export const touchStream = (ownerId: string, userId: string, mediaId: string, transcoding = false) => {
  streams.set(`${userId}:${mediaId}`, { ownerId, userId, mediaId, lastSeen: Date.now(), transcoding });
};

export const endStream = (userId: string, mediaId: string) => {
  streams.delete(`${userId}:${mediaId}`);
};

export const getActiveStreams = (ownerId: string, now = Date.now()) => {
  const active: StreamEntry[] = [];
  for (const [key, entry] of streams) {
    if (now - entry.lastSeen > ACTIVE_WINDOW_MS) streams.delete(key);
    else if (entry.ownerId === ownerId) active.push(entry);
  }
  return active;
};

export const resetActiveStreams = () => streams.clear();
