
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Play, RefreshCw } from 'lucide-react';
import { MoviesIcon, TvIcon } from '../icons';
import { cn } from '../../lib/utils';

const MotionLink = motion.create(Link);

interface MediaItem {
  _id: string;
  title?: string;
  filename: string;
  posterPath?: string;
  type?: string;
  tmdbId?: number;
}

interface MediaRowProps {
  title: string;
  items: MediaItem[];
  onRefresh?: () => void;
  refreshing?: boolean;
  className?: string;
}

export function MediaRow({ title, items, onRefresh, refreshing, className }: MediaRowProps) {
  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-center gap-2">
        <h2 className="text-xl font-semibold text-gray-200 pl-1">{title}</h2>
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={refreshing ? `Checking for new files in ${title}` : `Check for new files in ${title}`}
            title="Check for new files"
            className="p-2 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
          >
            <RefreshCw size={16} className={cn(refreshing && 'animate-spin')} aria-hidden="true" />
          </button>
        )}
      </div>
      {/* A scrolling row clips what sticks out of it: the padding leaves room for posters to
          grow on hover, and the negative margin puts the row back where it was */}
      <div className="flex gap-4 md:gap-6 overflow-x-auto p-3 -m-3 scroll-px-3 scrollbar-hide snap-x">
        {items.map((item) => (
          <MotionLink
            key={item._id}
            to={item.type === 'tv' && item.tmdbId ? `/media/tmdb/tv/${item.tmdbId}` : `/media/${item._id}`}
            aria-label={item.title || item.filename}
            title={item.title || item.filename}
            whileHover={{ scale: 1.05 }}
            className="flex-none w-[140px] md:w-[200px] aspect-[2/3] rounded-xl overflow-hidden shadow-2xl bg-gray-800 snap-start relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue"
          >
            {/* Show Poster if available, else placeholder */}
            {item.posterPath ? (
              <img
                src={`https://image.tmdb.org/t/p/w500${item.posterPath}`}
                alt=""
                className="w-full h-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className="w-full h-full bg-gray-900 flex flex-col items-center justify-center p-4 text-center">
                {item.type === 'tv'
                  ? <TvIcon size={32} className="text-apple-blue mb-2" />
                  : <MoviesIcon size={32} className="text-apple-blue mb-2" />}
                <span className="text-sm font-medium text-gray-300 line-clamp-4 [overflow-wrap:anywhere]">{item.title || item.filename}</span>
              </div>
            )}

            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center">
              <div className="w-12 h-12 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center text-white">
                <Play size={24} fill="currentColor" aria-hidden="true" />
              </div>
            </div>
          </MotionLink>
        ))}
      </div>
    </div>
  );
}
