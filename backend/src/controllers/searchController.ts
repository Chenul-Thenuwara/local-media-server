import { Request, Response } from 'express';
import Media from '../models/Media';
import { getAccessibleLibraryIds } from '../utils/libraryAccess';

export const searchMedia = async (req: Request, res: Response) => {
  try {
    const { q, type } = req.query;

    // 1. Libraries this user can see (owner's libraries for managed profiles)
    const libraryIds = await getAccessibleLibraryIds(req.user);

    // 2. Search within those libraries
    const query: any = {
      libraryId: { $in: libraryIds }
    };

    if (q && typeof q === 'string') {
      const safeQ = q.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
      query.$or = [
        { title: { $regex: safeQ, $options: 'i' } },
        { filename: { $regex: safeQ, $options: 'i' } }
      ];
    }

    if (typeof type === 'string' && type !== 'all' && type !== 'All') {
      query.type = type === 'movies' ? 'movie' : type;
    }

    const { year } = req.query;
    // Only a 4-digit year: anything else would be injected into the regex
    if (typeof year === 'string' && /^\d{4}$/.test(year)) {
      // Local media stores releaseDate as string "YYYY-MM-DD"
      query.releaseDate = { $regex: `^${year}` };
    }

    const results = await Media.find(query).limit(100).sort({ title: 1 });

    // Deduplicate results based on TMDB ID or Title
    const seen = new Set();
    const uniqueResults = results.filter(item => {
      const key = item.tmdbId ? `tmdb-${item.tmdbId}` : `title-${item.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    res.json(uniqueResults.slice(0, 50));
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
