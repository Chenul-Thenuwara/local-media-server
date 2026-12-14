import { Router, Request, Response } from 'express';
import fs from 'fs';
import mongoose from 'mongoose';
import axios from 'axios';
import Media from '../models/Media';
import { getAccessibleLibraries, getAccessibleLibraryIds } from '../utils/libraryAccess';
import { getLanguageForUser } from '../utils/serverSettings';
import { scanLibrary, isScanning } from '../services/scannerService';
import { getLogs, clearLogs } from '../utils/logBuffer';

// Admin > Media Tools and Admin > Logs. Mounted inside the admin router (protect + admin).
const router = Router();

// ── Logs ────────────────────────────────────────────────────────────────────
router.get('/logs', (req: Request, res: Response) => {
  res.json(getLogs({
    level: String(req.query.level || ''),
    after: Number(req.query.after) || 0,
    limit: Number(req.query.limit) || 300,
    search: req.query.search ? String(req.query.search) : undefined,
  }));
});

router.delete('/logs', (_req: Request, res: Response) => {
  clearLogs();
  res.json({ message: 'Logs cleared' });
});

// ── Library scans ───────────────────────────────────────────────────────────
router.post('/libraries/refresh-all', async (req: Request, res: Response) => {
  try {
    const libraries = await getAccessibleLibraries(req.user);
    let started = 0;
    for (const lib of libraries) {
      if (isScanning(String(lib._id))) continue;
      scanLibrary(String(lib._id), lib.path, lib.type).catch(err => console.error('[Tools] Scan failed:', err));
      started++;
    }
    res.json({ message: started ? `Scanning ${started} ${started === 1 ? 'library' : 'libraries'}` : 'All libraries are already scanning', started });
  } catch (err) {
    console.error('[Tools] Refresh all failed:', err);
    res.status(500).json({ message: 'Could not start the scans' });
  }
});

// ── Unmatched titles ────────────────────────────────────────────────────────
router.get('/media/unmatched', async (req: Request, res: Response) => {
  try {
    const libraryIds = await getAccessibleLibraryIds(req.user);
    // `tmdbId: null` matches both a null and a missing field
    const query = { libraryId: { $in: libraryIds }, type: { $in: ['movie', 'tv'] as ('movie' | 'tv')[] }, tmdbId: null };
    const [items, total] = await Promise.all([
      Media.find(query).select('filename title type path').sort({ filename: 1 }).limit(200),
      Media.countDocuments(query),
    ]);
    res.json({ total, items });
  } catch (err) {
    console.error('[Tools] Unmatched list failed:', err);
    res.status(500).json({ message: 'Could not list unmatched titles' });
  }
});

// Fix a match by hand: set the TMDB title for a file
router.patch('/media/:id/match', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const tmdbId = Number(req.body?.tmdbId);
    const type = req.body?.type;
    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: 'Media not found' });
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) return res.status(400).json({ message: 'tmdbId must be a TMDB id' });
    if (type !== 'movie' && type !== 'tv') return res.status(400).json({ message: 'type must be movie or tv' });

    const media = await Media.findById(id);
    const libraryIds = (await getAccessibleLibraryIds(req.user)).map(String);
    if (!media || !libraryIds.includes(String(media.libraryId))) return res.status(404).json({ message: 'Media not found' });

    const apiKey = process.env.TMDB_API_KEY;
    if (!apiKey) return res.status(503).json({ message: 'TMDB_API_KEY is not configured on the server' });

    const { data } = await axios.get(`https://api.themoviedb.org/3/${type}/${tmdbId}`, {
      params: { api_key: apiKey, language: await getLanguageForUser(req.user) },
    });
    media.set({
      tmdbId,
      type,
      title: type === 'tv' ? data.name : data.title,
      overview: data.overview,
      posterPath: data.poster_path,
      backdropPath: data.backdrop_path,
      releaseDate: type === 'tv' ? data.first_air_date : data.release_date,
      genreIds: (data.genres || []).map((g: { id: number }) => g.id),
    });
    await media.save();
    console.log(`[Tools] Matched ${media.filename} to ${type} ${tmdbId} (${media.title})`);
    res.json(media);
  } catch (err: any) {
    if (err?.response?.status === 404) return res.status(404).json({ message: 'TMDB has no title with that id' });
    console.error('[Tools] Match failed:', err?.message || err);
    res.status(500).json({ message: 'Could not update the match' });
  }
});

// ── Files that no longer exist ──────────────────────────────────────────────
const findMissing = async (req: Request) => {
  const libraryIds = await getAccessibleLibraryIds(req.user);
  const all = await Media.find({ libraryId: { $in: libraryIds } }).select('filename title type path');
  return all.filter(m => !fs.existsSync(m.path));
};

router.get('/media/missing', async (req: Request, res: Response) => {
  try {
    const missing = await findMissing(req);
    res.json({ total: missing.length, items: missing.slice(0, 200) });
  } catch (err) {
    console.error('[Tools] Missing files check failed:', err);
    res.status(500).json({ message: 'Could not check for missing files' });
  }
});

router.post('/media/cleanup', async (req: Request, res: Response) => {
  try {
    const missing = await findMissing(req);
    if (missing.length) await Media.deleteMany({ _id: { $in: missing.map(m => m._id) } });
    console.log(`[Tools] Removed ${missing.length} records for deleted files`);
    res.json({ removed: missing.length, message: `Removed ${missing.length} ${missing.length === 1 ? 'entry' : 'entries'}` });
  } catch (err) {
    console.error('[Tools] Cleanup failed:', err);
    res.status(500).json({ message: 'Could not clean up' });
  }
});

export default router;
