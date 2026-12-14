import { Router } from 'express';
import { getSystemStats, getUsers, createUser, deleteUser, updateUserRole, updateUserLibraries } from '../controllers/adminController';
import { protect, admin } from '../middleware/authMiddleware';
import Media from '../models/Media';
import { fetchMetadata } from '../services/tmdbService';
import { getAccessibleLibraryIds } from '../utils/libraryAccess';

const router = Router();

// Protect all admin routes
router.use(protect);
router.use(admin);

router.get('/stats', getSystemStats);
router.get('/users', getUsers);
router.post('/users', createUser);
router.delete('/users/:id', deleteUser);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/libraries', updateUserLibraries);

// Bulk re-classify all video media using TMDB multi-search
router.post('/reclassify', async (req, res) => {
  try {
    // Only this account's libraries: the database can hold other accounts' media too
    const libraryIds = await getAccessibleLibraryIds(req.user);
    const medias = await Media.find({ libraryId: { $in: libraryIds }, type: { $in: ['movie', 'tv'] } });
    let reclassified = 0;

    for (const media of medias) {
      const metadata = await fetchMetadata(media.filename, media.type as 'movie' | 'tv');
      if (metadata?.detectedType && metadata.detectedType !== media.type) {
        await Media.findByIdAndUpdate(media._id, {
          type: metadata.detectedType,
          title: metadata.title,
          posterPath: metadata.posterPath,
          backdropPath: metadata.backdropPath,
          overview: metadata.overview,
          releaseDate: metadata.releaseDate,
          tmdbId: metadata.tmdbId,
        });
        console.log(`[Reclassify] ${media.filename}: ${media.type} → ${metadata.detectedType}`);
        reclassified++;
      }
    }

    res.json({ message: `Re-classified ${reclassified} of ${medias.length} items` });
  } catch (err: any) {
    console.error('[Reclassify] Error:', err);
    res.status(500).json({ message: 'Failed to re-classify media' });
  }
});

export default router;

