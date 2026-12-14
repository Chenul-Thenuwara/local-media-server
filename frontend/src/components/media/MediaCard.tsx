import { motion } from 'framer-motion';
import { Clapperboard, MonitorPlay, Check, PlusCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import api from '../../lib/api';

export interface MediaItem {
  _id: string;
  title?: string;
  filename: string;
  posterPath?: string;
  isTmdb?: boolean;
  mediaType?: 'movie' | 'tv';
  tmdbId?: number;
}

interface WatchlistEntry {
  mediaId?: string;
  tmdbId?: number;
  mediaType: string;
  title: string;
  posterPath?: string;
}

interface MediaCardProps {
  item: MediaItem;
}

// The login response doesn't include the watchlist, so `user.watchlist` in
// localStorage is usually missing and every card showed "+" even for saved items.
// Load it from the server once and share it between all cards on the page.
let watchlistRequest: Promise<WatchlistEntry[]> | null = null;

function loadWatchlist(): Promise<WatchlistEntry[]> {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    if (Array.isArray(user.watchlist)) return Promise.resolve(user.watchlist);
  } catch {
    // fall through to the server
  }
  if (!watchlistRequest) {
    watchlistRequest = api.get('/watchlist')
      .then(res => {
        const list: WatchlistEntry[] = res.data || [];
        try {
          const user = JSON.parse(localStorage.getItem('user') || '{}');
          localStorage.setItem('user', JSON.stringify({ ...user, watchlist: list }));
        } catch {
          // ignore storage errors
        }
        return list;
      })
      .catch(() => [])
      .finally(() => { watchlistRequest = null; });
  }
  return watchlistRequest;
}

const isInList = (list: WatchlistEntry[], item: MediaItem) =>
  list.some(w =>
    (item.tmdbId && Number(w.tmdbId) === Number(item.tmdbId)) ||
    (!item.isTmdb && item._id && w.mediaId === item._id)
  );

export function MediaCard({ item }: MediaCardProps) {
  const navigate = useNavigate();
  const [inWatchlist, setInWatchlist] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      loadWatchlist().then(list => {
        if (!cancelled) setInWatchlist(isInList(list, item));
      });
    };
    sync();
    // Another card (or the Watchlist page) changed the list
    window.addEventListener('watchlist-updated', sync);
    return () => {
      cancelled = true;
      window.removeEventListener('watchlist-updated', sync);
    };
  }, [item]);

  const toggleWatchlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation();

    if (loading) return;
    setLoading(true);

    try {
      const userStr = localStorage.getItem('user');
      if (!userStr) {
        // Redirect to login or show toast
        console.warn('User not logged in');
        return;
      }
      const user = JSON.parse(userStr);

      if (inWatchlist) {
        // Remove; the server returns the updated list
        const res = await api.delete(`/watchlist/${item.tmdbId || item._id}`);
        user.watchlist = res.data;
      } else {
        // Add
        const payload = {
          mediaId: item.isTmdb ? undefined : item._id,
          tmdbId: item.tmdbId,
          mediaType: item.mediaType || 'movie',
          title: item.title || item.filename,
          posterPath: item.posterPath
        };
        const res = await api.post('/watchlist', payload);
        user.watchlist = res.data; // Update with full list from server
      }

      localStorage.setItem('user', JSON.stringify(user));
      setInWatchlist(!inWatchlist);

      // Same-tab listeners (other cards, the Watchlist page). A synthetic 'storage'
      // event only reaches this tab anyway; real cross-tab events come from the browser.
      window.dispatchEvent(new Event('watchlist-updated'));
    } catch (err) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const message = (err as any)?.response?.data?.message;
      if (message === 'Item already in watchlist') {
        // Our local state was stale: it is saved, so show it as saved
        setInWatchlist(true);
      } else {
        console.error('Failed to toggle watchlist', err);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    // Failsafe: if the click originated from a button or icon inside a button, ignore it
    const target = e.target as HTMLElement;
    if (target.closest('button')) {
      console.log('Ignoring click from button');
      return;
    }

    if (item.isTmdb) {
      navigate(`/media/tmdb/${item.mediaType}/${item.tmdbId}`);
    } else {
      navigate(`/media/${item._id}`);
    }
  };

  return (
    <motion.div
      whileHover={{ scale: 1.05 }}
      onClick={handleClick}
      className="flex-none w-full aspect-[2/3] rounded-xl overflow-hidden shadow-2xl bg-gray-800 cursor-pointer relative group"
    >
      {/* Show Poster if available, else placeholder */}
      {item.posterPath ? (
        <img
          src={`https://image.tmdb.org/t/p/w500${item.posterPath}`}
          alt={item.title || item.filename}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      ) : (
        <div className="w-full h-full bg-gray-900 flex flex-col items-center justify-center p-4 text-center">
          {item.mediaType === 'tv'
            ? <MonitorPlay size={32} strokeWidth={1.75} className="text-apple-blue mb-2" aria-hidden="true" />
            : <Clapperboard size={32} strokeWidth={1.75} className="text-apple-blue mb-2" aria-hidden="true" />}
          <span className="text-sm font-medium text-gray-300 line-clamp-2 break-all">{item.filename}</span>
        </div>
      )}

      {/* Hover overlay. Touch screens can't hover, so there the overlay is transparent and
          the watchlist button sits in the corner, always visible, without covering the poster */}
      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-4 z-10 touch:opacity-100 touch:bg-transparent touch:items-end touch:justify-start touch:p-2 touch:pointer-events-none">
        <button
          onClick={toggleWatchlist}
          className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-white/30 transition-all transform hover:scale-110 z-20 relative touch:w-9 touch:h-9 touch:bg-black/60 touch:hover:scale-100 touch:pointer-events-auto"
          title={inWatchlist ? "Remove from Watchlist" : "Add to Watchlist"}
          aria-label={inWatchlist ? "Remove from Watchlist" : "Add to Watchlist"}
        >
          {inWatchlist ? <Check className="w-8 h-8 touch:w-4 touch:h-4" /> : <PlusCircle className="w-8 h-8 touch:w-4 touch:h-4" />}
        </button>
      </div>

    </motion.div>
  );
}
