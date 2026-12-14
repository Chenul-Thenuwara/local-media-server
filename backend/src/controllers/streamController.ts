import mongoose from 'mongoose';
import { Request, Response } from 'express';
import fs from 'fs';
import Media from '../models/Media';
import { canAccessLibrary } from '../utils/libraryAccess';
import mime from 'mime-types';

export const streamMedia = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { range } = req.headers;

    if (!mongoose.isValidObjectId(id)) {
      res.status(404).json({ message: 'Media not found' });
      return;
    }

    const media = await Media.findById(id);
    if (!media) {
      res.status(404).json({ message: 'Media not found' });
      return;
    }

    // The user must be able to see the media's library. Managed profiles get the
    // owner's libraries; an admin role does not grant access to other accounts' media.
    if (!(await canAccessLibrary(req.user, media.libraryId))) {
      res.status(403).json({ message: 'Not authorized to stream this media' });
      return;
    }

    const videoPath = media.path;

    if (!fs.existsSync(videoPath)) {
      res.status(404).json({ message: 'File not found on server disk' });
      return;
    }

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
