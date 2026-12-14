import mongoose from 'mongoose';
import { Request, Response } from 'express';
import Media from '../models/Media';
import { getAccessibleLibraryIds, canAccessLibrary } from '../utils/libraryAccess';

// Map library-style type names to media record type names
const toMediaType = (t: string) => {
  if (t === 'movies') return 'movie';
  return t; // 'tv', 'music' stay the same
};

// Get recent media (limit 20)
export const getRecentMedia = async (req: Request, res: Response): Promise<void> => {
  try {
    const { type } = req.query;

    // Includes the owner's libraries for managed profiles
    const libraryIds = await getAccessibleLibraryIds(req.user);

    if (libraryIds.length === 0) {
      res.json([]);
      return;
    }

    // Filter by media's own type field
    const mediaQuery: any = { libraryId: { $in: libraryIds } };
    const mappedType = type ? toMediaType(String(type)) : null;
    if (mappedType) mediaQuery.type = mappedType;

    // For TV Shows, group by tmdbId or title to avoid showing multiple episode cards for one series
    if (mappedType === 'tv') {
      const media = await Media.aggregate([
        { $match: mediaQuery },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: { $ifNull: ['$tmdbId', '$title'] },
            doc: { $first: '$$ROOT' }
          }
        },
        { $replaceRoot: { newRoot: '$doc' } },
        { $sort: { createdAt: -1 } },
        { $limit: 20 }
      ]);
      res.json(media);
      return;
    }

    const media = await Media.find(mediaQuery)
      .sort({ createdAt: -1 })
      .limit(20);

    res.json(media);
  } catch (error) {
    console.error('getRecentMedia Error:', error);
    res.status(500).json({ message: 'Error fetching media' });
  }
};

// Get all media with filters
export const getAllMedia = async (req: Request, res: Response): Promise<void> => {
  try {
    const { type, libraryId } = req.query;

    // All libraries this user can see (no type filter on library - auto libraries hold mixed content)
    let targetLibraryIds = await getAccessibleLibraryIds(req.user);

    // If specific library requested, ensure it belongs to user
    if (libraryId) {
      targetLibraryIds = targetLibraryIds.filter(id => id.toString() === libraryId.toString());
    }

    if (targetLibraryIds.length === 0) {
      res.json([]);
      return;
    }

    // Filter media by its OWN type field (not library type)
    const mediaQuery: any = { libraryId: { $in: targetLibraryIds } };
    const mappedType = type ? toMediaType(String(type)) : null;
    if (mappedType) mediaQuery.type = mappedType;

    // For TV Shows, group by tmdbId or title to show one card per series
    if (mappedType === 'tv') {
      const media = await Media.aggregate([
        { $match: mediaQuery },
        { $sort: { title: 1 } },
        {
          $group: {
            _id: { $ifNull: ['$tmdbId', '$title'] },
            doc: { $first: '$$ROOT' }
          }
        },
        { $replaceRoot: { newRoot: '$doc' } },
        { $sort: { title: 1 } }
      ]);
      res.json(media);
      return;
    }

    const media = await Media.find(mediaQuery)
      .sort({ title: 1 });

    res.json(media);
  } catch (error) {
    console.error('getAllMedia Error:', error);
    res.status(500).json({ message: 'Error fetching media' });
  }
};

export const getMediaById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(404).json({ message: 'Media not found' });
      return;
    }

    const media = await Media.findById(id);

    if (!media) {
      res.status(404).json({ message: 'Media not found' });
      return;
    }

    // 403, not 401: the token is valid, the user just can't see this library
    if (!(await canAccessLibrary(req.user, media.libraryId))) {
      res.status(403).json({ message: 'Not authorized to view this media' });
      return;
    }

    res.json(media);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error fetching media details' });
  }
};

// Get ALL episodes for a specific TV show by tmdbId (no deduplication)
export const getEpisodesByTmdbId = async (req: Request, res: Response): Promise<void> => {
  try {
    const { tmdbId } = req.params;
    if (!/^\d+$/.test(String(tmdbId))) {
      res.status(400).json({ message: 'Invalid TMDB id' });
      return;
    }

    const libraryIds = await getAccessibleLibraryIds(req.user);

    if (libraryIds.length === 0) {
      res.json([]);
      return;
    }

    // Return ALL episode records — no grouping
    const episodes = await Media.find({
      libraryId: { $in: libraryIds },
      type: 'tv',
      tmdbId: Number(tmdbId),
    }).sort({ seasonNumber: 1, episodeNumber: 1, filename: 1 });

    res.json(episodes);
  } catch (error) {
    console.error('getEpisodesByTmdbId Error:', error);
    res.status(500).json({ message: 'Error fetching episodes' });
  }
};

