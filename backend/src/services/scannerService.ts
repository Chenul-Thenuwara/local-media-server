import fs from 'fs';
import path from 'path';
import Media from '../models/Media';
import { fetchMetadata, fetchGenreIds } from './tmdbService';
import Library from '../models/Library';
import { getSettingsForOwner } from '../utils/serverSettings';
import { searchTrack, searchArtist } from './spotifyService';

import ffmpeg from 'fluent-ffmpeg';
// @ts-ignore
import ffprobeStatic from 'ffprobe-static';

// In the packaged desktop app the binary is unpacked next to app.asar (see asarUnpack in the
// root package.json): a path inside the archive can't be executed
ffmpeg.setFfprobePath(ffprobeStatic.path.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1'));

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mkv', '.avi', '.mov', '.webm', '.m4v', '.flv']);
const MUSIC_EXTENSIONS = new Set(['.mp3', '.flac', '.aac', '.m4a', '.ogg', '.wav', '.wma', '.opus']);
const PHOTO_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.bmp']);

// Detect media type purely by file extension
export function detectMediaType(filename: string): 'video' | 'music' | 'photo' | null {
  const ext = path.extname(filename).toLowerCase();
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (MUSIC_EXTENSIONS.has(ext)) return 'music';
  if (PHOTO_EXTENSIONS.has(ext)) return 'photo';
  return null;
}

// Detect if a video file is likely a TV Show based on naming patterns like S01E02 or 1x02
export function detectVideoSubType(filename: string): 'movie' | 'tv' {
  const tvPattern = /[Ss]\d{1,2}[Ee]\d{1,2}|season[\s._-]*\d+|\d+x\d+|(?:^|[\s._\-[\](])(?:[Ee]pisode|[Ee][Pp]?)\.?[\s._-]?\d{1,3}(?:$|[\s._\-[\])])/i;
  return tvPattern.test(filename) ? 'tv' : 'movie';
}

// Parse S01E02 or 1x02 → { season: 1, episode: 2 }
export function parseEpisodeNumbers(filename: string): { season: number; episode: number } | null {
  // Standard SxxExx
  let m = filename.match(/[Ss](\d{1,2})[Ee](\d{1,2})/i);
  if (m) return { season: parseInt(m[1]), episode: parseInt(m[2]) };
  // 1x02 format
  m = filename.match(/(\d{1,2})x(\d{1,2})/i);
  if (m) return { season: parseInt(m[1]), episode: parseInt(m[2]) };
  // Standalone E01, EP01, Episode 01 — assume season 1
  m = filename.match(/(?:^|[\s._\-[\](])(?:[Ee]pisode|[Ee][Pp]?)\.?[\s._-]?(\d{1,3})(?:$|[\s._\-[\])])/i);
  if (m) return { season: 1, episode: parseInt(m[1]) };
  return null;
}

// Parse basic music tags from filename (before Spotify enrichment)
export function parseMusicTitle(filename: string): { title: string; artist?: string } {
  const base = path.basename(filename, path.extname(filename));
  // Common formats: "Artist - Title" or "01. Artist - Title"
  const dashMatch = base.replace(/^\d+[\.\)]\s*/, '').match(/^(.+?)\s[-–]\s(.+)$/);
  if (dashMatch) {
    return { artist: dashMatch[1].trim(), title: dashMatch[2].trim() };
  }
  return { title: base };
}

const getMediaInfo = (filePath: string): Promise<any> => {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return resolve(null);

      const videoStream = metadata.streams.find(s => s.codec_type === 'video');
      const audioStream = metadata.streams.find(s => s.codec_type === 'audio');

      if (!videoStream) return resolve(null);

      let resolution = 'SD';
      const height = videoStream.height || 0;
      const width = videoStream.width || 0;
      if (width >= 3800 || height >= 2100) resolution = '4K';
      else if (width >= 1900 || height >= 1000) resolution = '1080p';
      else if (width >= 1200 || height >= 700) resolution = '720p';

      const isHdr = ['smpte2084', 'arib-std-b67'].includes(videoStream.color_transfer || '') ||
        (videoStream.color_space === 'bt2020nc');

      resolve({
        resolution,
        videoCodec: videoStream.codec_name?.toUpperCase(),
        audioCodec: audioStream?.codec_name?.toUpperCase(),
        audioChannels: audioStream?.channels,
        isHdr
      });
    });
  });
};

// Libraries with a scan in progress. Starting a second scan of the same library
// (startup scan + "Refresh", or a double click) would race on the findOne/save
// below and insert duplicate media records.
const activeScans = new Set<string>();

export const isScanning = (libraryId: string) => activeScans.has(String(libraryId));

export const scanLibrary = async (libraryId: string, folderPath: string, type: string) => {
  const scanKey = String(libraryId);
  if (activeScans.has(scanKey)) {
    console.log(`[Scanner] Scan already running for ${folderPath}, skipping`);
    return;
  }
  activeScans.add(scanKey);
  console.log(`[Scanner] Scanning ${folderPath} (mode: ${type})...`);

  // Titles and descriptions in the owner's chosen language (Server Settings)
  const library = await Library.findById(libraryId).catch(() => null);
  const language = library ? (await getSettingsForOwner(String(library.userId))).language : 'en-US';

  try {
    if (!fs.existsSync(folderPath)) {
      // Drive unplugged or folder moved: keep the existing records rather than wiping them
      console.error(`[Scanner] Path does not exist: ${folderPath}`);
      return;
    }

    // If the root itself can't be read, stop here: an empty file list would
    // otherwise make the cleanup below delete the whole library
    try {
      await fs.promises.readdir(folderPath);
    } catch (err: any) {
      console.error(`[Scanner] Cannot read ${folderPath}: ${err?.code || err}`);
      return;
    }

    const files = await getFiles(folderPath);

    // Remove records for files that are gone from disk, so they don't show up and fail to play
    const onDisk = new Set(files);
    const known = await Media.find({ libraryId }, '_id path');
    const missing = known.filter(m => !onDisk.has(m.path)).map(m => m._id);
    if (missing.length > 0) {
      await Media.deleteMany({ _id: { $in: missing } });
      console.log(`[Scanner] Removed ${missing.length} missing file(s) from ${folderPath}`);
    }

    for (const file of files) {
      const filename = path.basename(file);
      const detectedKind = detectMediaType(filename);
      if (!detectedKind) continue; // Skip unknown extensions

      const exists = await Media.findOne({ path: file, libraryId });

      // ─── Handle PHOTO files ────────────────────────────────────────────
      if (detectedKind === 'photo') {
        if (!exists) {
          const stat = await fs.promises.stat(file);
          const newMedia = new Media({
            libraryId,
            type: 'photo',
            path: file,
            filename,
            size: stat.size,
            title: filename, // Basic title for photos
          });
          await newMedia.save();
          console.log(`[Scanner] Added photo: ${filename}`);
        }
        continue;
      }

      // ─── Handle MUSIC files ────────────────────────────────────────────
      if (detectedKind === 'music') {
        if (exists) {
          // Backfill Spotify data if missing
          if (!exists.spotifyTrackId) {
            const parsed = parseMusicTitle(filename);
            const spotify = await searchTrack(parsed.title, parsed.artist);
            if (spotify) {
              await Media.findByIdAndUpdate(exists._id, {
                spotifyTrackId: spotify.spotifyTrackId,
                spotifyAlbumArt: spotify.spotifyAlbumArt,
                durationMs: spotify.durationMs,
                releaseDate: spotify.releaseDate,
                genres: spotify.genres,
              });
              console.log(`[Scanner] Spotify enriched music: ${filename}`);
            }
          }
          continue;
        }

        const stat = await fs.promises.stat(file);
        const parsed = parseMusicTitle(filename);

        // Try Spotify enrichment
        const spotify = await searchTrack(parsed.title, parsed.artist);
        let artistImage: string | undefined;
        if (parsed.artist) {
          const artistData = await searchArtist(parsed.artist);
          artistImage = artistData?.image || undefined;
        }

        const newMedia = new Media({
          libraryId,
          type: 'music',
          path: file,
          filename,
          size: stat.size,
          title: parsed.title,
          artist: parsed.artist || (spotify ? undefined : undefined),
          album: spotify?.album,
          spotifyTrackId: spotify?.spotifyTrackId,
          spotifyAlbumArt: spotify?.spotifyAlbumArt || artistImage,
          durationMs: spotify?.durationMs,
          releaseDate: spotify?.releaseDate,
          genres: spotify?.genres,
        });

        await newMedia.save();
        console.log(`[Scanner] Added music: ${filename}`);
        continue;
      }

      // ─── Handle VIDEO files ────────────────────────────────────────────
      // Use filename pattern as initial hint, TMDB decides the real type
      const filenameHint = detectVideoSubType(filename);
      // ffprobe is slow: only probe new files, or existing ones still missing media info
      const needsProbe = !exists || !exists.mediaInfo || !exists.mediaInfo.resolution;
      const mediaInfo = needsProbe ? await getMediaInfo(file) : null;

      if (!exists) {
        // Always fetch metadata — TMDB will tell us if it's a movie or TV show
        const metadata = await fetchMetadata(filename, filenameHint, language);
        // Trust TMDB's detected type over filename pattern
        const mediaType: 'movie' | 'tv' = metadata?.detectedType || filenameHint;
        const stat = await fs.promises.stat(file);

        const epNums = parseEpisodeNumbers(filename);
        const newMedia = new Media({
          libraryId,
          title: metadata?.title || filename,
          type: mediaType,
          path: file,
          filename,
          size: stat.size,
          tmdbId: metadata?.tmdbId,
          genreIds: metadata?.genreIds,
          posterPath: metadata?.posterPath,
          backdropPath: metadata?.backdropPath,
          overview: metadata?.overview,
          releaseDate: metadata?.releaseDate,
          mediaInfo,
          ...(mediaType === 'tv' && epNums ? {
            seasonNumber: epNums.season,
            episodeNumber: epNums.episode,
          } : {}),
        });

        await newMedia.save();
        console.log(`[Scanner] Added ${mediaType}: ${filename}${epNums ? ` (S${epNums.season}E${epNums.episode})` : ''}`);
      } else {
        let update: any = {};

        // Re-classify using TMDB if we don't have it yet, or force for music files that slipped in
        if (!exists.tmdbId || exists.type === 'music') {
          const metadata = await fetchMetadata(filename, filenameHint, language);
          if (metadata) {
            update = { ...update, ...metadata };
            // Use TMDB's detected type if different from stored
            if (metadata.detectedType && metadata.detectedType !== exists.type) {
              update.type = metadata.detectedType;
              console.log(`[Scanner] Re-classified ${filename}: ${exists.type} → ${metadata.detectedType}`);
            }
            // Remove tmdbId from update object (it's in metadata directly)
            update.tmdbId = metadata.tmdbId;
          }
        }

        // Matched before genres were stored: look them up by id (not by filename,
        // which could match a different title)
        if (exists.tmdbId && !update.genreIds && !(exists.genreIds && exists.genreIds.length)
          && (exists.type === 'movie' || exists.type === 'tv')) {
          const genreIds = await fetchGenreIds(exists.tmdbId, exists.type);
          if (genreIds) update.genreIds = genreIds;
        }

        if (mediaInfo && (!exists.mediaInfo || !exists.mediaInfo.resolution)) {
          update.mediaInfo = mediaInfo;
        }

        if (Object.keys(update).length > 0) {
          await Media.findByIdAndUpdate(exists._id, update);
          console.log(`[Scanner] Updated: ${filename}`);
        }
      }
    }

    console.log(`[Scanner] Scan complete for ${folderPath}`);
  } catch (err) {
    console.error('[Scanner] Error:', err);
  } finally {
    activeScans.delete(scanKey);
  }
};

async function getFiles(dir: string): Promise<string[]> {
  let dirents: fs.Dirent[];
  try {
    dirents = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch (err: any) {
    // One unreadable folder (e.g. "System Volume Information" on a drive root,
    // EPERM/EACCES) must not abort the scan of everything else
    console.warn(`[Scanner] Skipping unreadable folder ${dir}: ${err?.code || err}`);
    return [];
  }
  const files = await Promise.all(dirents.map((dirent) => {
    const res = path.resolve(dir, dirent.name);
    return dirent.isDirectory() ? getFiles(res) : res;
  }));
  return Array.prototype.concat(...files);
}
