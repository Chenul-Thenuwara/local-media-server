import mongoose from 'mongoose';
import { Request, Response } from 'express';
import fs from 'fs';
import Media from '../models/Media';
import { canAccessLibrary, getOwnerId } from '../utils/libraryAccess';
import mime from 'mime-types';
import { touchStream, endStream } from '../utils/activeStreams';
import { getSettingsForUser } from '../utils/serverSettings';
import { probe, transcodeReason, startTranscode } from '../services/transcodeService';

// Loads the media for a stream request, answering 404/403 itself when it can't be streamed
const loadStreamableMedia = async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    res.status(404).json({ message: 'Media not found' });
    return null;
  }
  const media = await Media.findById(id);
  if (!media) {
    res.status(404).json({ message: 'Media not found' });
    return null;
  }
  // The user must be able to see the media's library. Managed profiles get the
  // owner's libraries; an admin role does not grant access to other accounts' media.
  if (!(await canAccessLibrary(req.user, media.libraryId))) {
    res.status(403).json({ message: 'Not authorized to stream this media' });
    return null;
  }
  if (!fs.existsSync(media.path)) {
    res.status(404).json({ message: 'File not found on server disk' });
    return null;
  }
  return media;
};

const userKey = (req: Request) => String(req.user?._id || req.user?.id || '');

export const streamMedia = async (req: Request, res: Response): Promise<void> => {
  try {
    const { range } = req.headers;
    const media = await loadStreamableMedia(req, res);
    if (!media) return;

    const videoPath = media.path;
    // Looking at a photo isn't playing something
    if (media.type !== 'photo') touchStream(getOwnerId(req.user), userKey(req), String(media._id));

    const stat = fs.statSync(videoPath);
    const videoSize = stat.size;

    // Determine MIME type
    const contentType = (mime.lookup(videoPath) as string) || 'video/mp4';

    if (range) {
      // Parse Range Header: bytes=32324-
      const parts = range.replace(/bytes=/, '').split('-');
      let start = parseInt(parts[0], 10);
      let end = parts[1] ? parseInt(parts[1], 10) : videoSize - 1;

      // Suffix range "bytes=-500" means the last 500 bytes
      if (isNaN(start) && !isNaN(end)) {
        start = Math.max(videoSize - end, 0);
        end = videoSize - 1;
      }
      // A range that runs past the end is served up to the last byte (RFC 9110)
      if (end >= videoSize) end = videoSize - 1;

      // Validate range
      if (isNaN(start) || isNaN(end) || start >= videoSize || start > end) {
        res.status(416).set('Content-Range', `bytes */${videoSize}`).end();
        return;
      }

      const chunksize = end - start + 1;
      const file = fs.createReadStream(videoPath, { start, end });
      const head = {
        'Content-Range': `bytes ${start}-${end}/${videoSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType,
      };

      res.writeHead(206, head);
      file.pipe(res);

      req.on('close', () => {
        file.destroy();
      });
    } else {
      const head = {
        'Content-Length': videoSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
      };
      res.writeHead(200, head);
      const file = fs.createReadStream(videoPath);
      file.pipe(res);

      req.on('close', () => {
        file.destroy();
      });
    }
  } catch (error) {
    console.error('Stream Error:', error);
    if (!res.headersSent) {
      res.status(500).json({ message: 'Error streaming media' });
    }
  }
};

// GET /api/stream/:id/info: length and whether the browser can play the file as-is
export const streamInfo = async (req: Request, res: Response): Promise<void> => {
  try {
    const media = await loadStreamableMedia(req, res);
    if (!media) return;
    const settings = await getSettingsForUser(req.user);
    let info: { duration: number; videoCodec?: string; audioCodec?: string };
    try {
      info = await probe(media.path);
    } catch {
      info = { duration: 0, videoCodec: media.mediaInfo?.videoCodec, audioCodec: media.mediaInfo?.audioCodec };
    }
    const reason = transcodeReason(media.path, info);
    res.json({
      duration: info.duration,
      videoCodec: info.videoCodec,
      audioCodec: info.audioCodec,
      directPlay: !reason,
      transcodeReason: reason,
      transcodingEnabled: settings.transcodingEnabled,
    });
  } catch (error) {
    console.error('Stream info error:', error);
    res.status(500).json({ message: 'Could not read the file' });
  }
};

// GET /api/stream/:id/transcode?start=seconds: the file converted to browser-friendly MP4
export const transcodeMedia = async (req: Request, res: Response): Promise<void> => {
  try {
    const settings = await getSettingsForUser(req.user);
    if (!settings.transcodingEnabled) {
      res.status(403).json({ message: 'Transcoding is turned off in Server Settings' });
      return;
    }
    const media = await loadStreamableMedia(req, res);
    if (!media) return;

    const start = Math.max(0, parseFloat(String(req.query.start || '0')) || 0);
    // Only the audio needs converting: keep the H.264 video as-is (much faster)
    let copyVideo = false;
    try {
      const info = await probe(media.path);
      copyVideo = info.videoCodec === 'H264' && transcodeReason(media.path, info) !== 'video';
    } catch {
      // unreadable details: convert everything
    }

    const ffmpegProcess = startTranscode(media.path, {
      start,
      hardwareAcceleration: settings.hardwareAcceleration,
      copyVideo,
    });

    const ownerId = getOwnerId(req.user);
    const user = userKey(req);
    const mediaId = String(media._id);
    touchStream(ownerId, user, mediaId, true);
    const heartbeat = setInterval(() => touchStream(ownerId, user, mediaId, true), 15_000);

    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Cache-Control': 'no-store' });
    ffmpegProcess.stdout!.pipe(res);
    let stderr = '';
    ffmpegProcess.stderr!.on('data', (d: Buffer) => { stderr = (stderr + d.toString()).slice(-2000); });

    const stop = () => {
      clearInterval(heartbeat);
      endStream(user, mediaId);
      if (ffmpegProcess.exitCode === null) ffmpegProcess.kill('SIGKILL');
    };
    // Player closed, seeked (new request) or navigated away
    req.on('close', stop);
    ffmpegProcess.on('error', (err) => {
      console.error('[Transcode] Could not start ffmpeg:', err.message);
      stop();
      res.end();
    });
    ffmpegProcess.on('exit', (code) => {
      clearInterval(heartbeat);
      if (code && code !== 255 && !res.writableEnded) console.error(`[Transcode] ffmpeg exited with ${code}: ${stderr.trim()}`);
      res.end();
    });
  } catch (error) {
    console.error('Transcode error:', error);
    if (!res.headersSent) res.status(500).json({ message: 'Error transcoding media' });
  }
};
