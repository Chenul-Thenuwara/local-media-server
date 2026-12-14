import { Router, Request, Response } from 'express';
import authRoutes from './auth';
import libraryRoutes from './library';
import mediaRoutes from './media';
import systemRoutes from './system';
import streamRoutes from './stream';
import searchRoutes from './search';
import tmdbRoutes from './tmdb';
import userRoutes from './userRoutes';
import watchlistRoutes from './watchlist';
import historyRoutes from './history';
import googlePhotosRoutes from './googlePhotos';
import adminRoutes from './admin';
import settingsRoutes from './settings';
import spotifyRoutes from './spotify';
import spotifyAuthRoutes from './spotifyAuth';
import aiRoutes from './ai';
import deviceRoutes from './devices';

const router = Router();

router.use('/admin', adminRoutes);
router.use('/auth', authRoutes);
router.use('/libraries', libraryRoutes);
router.use('/media', mediaRoutes);
router.use('/system', systemRoutes);
router.use('/settings', settingsRoutes);
router.use('/stream', streamRoutes);
router.use('/search', searchRoutes);
router.use('/tmdb', tmdbRoutes);
router.use('/watchlist', watchlistRoutes);
router.use('/user', userRoutes);
router.use('/history', historyRoutes);
router.use('/google-photos', googlePhotosRoutes);
router.use('/spotify/auth', spotifyAuthRoutes);
router.use('/spotify', spotifyRoutes);
router.use('/ai', aiRoutes);
router.use('/devices', deviceRoutes);

router.get('/', (req: Request, res: Response) => {
  res.send('API Root');
});

export default router;
