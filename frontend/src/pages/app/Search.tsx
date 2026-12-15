import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, Loader2, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { SearchIcon as FindIcon } from '../../components/icons';
import { motion, AnimatePresence } from 'framer-motion';
import { Input } from '../../components/ui/Input';
import { MediaCard } from '../../components/media/MediaCard';
import TrendingBackground from '../../components/ui/TrendingBackground';
import api from '../../lib/api';
import { TMDB_GENRES, TMDB_TV_GENRES } from '../../lib/constants';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/utils';

interface SearchResult {
  _id: string;
  title: string;
  original_title?: string;
  posterPath?: string;
  backdropPath?: string;
  overview?: string;
  type: 'movie' | 'tv';
  mediaType: 'movie' | 'tv';
  tmdbId?: number;
  isTmdb?: boolean;
  filename: string;
  releaseDate?: string;
  rating?: number;
  genreIds?: number[];
}

interface RawSearchItem {
  _id?: string;
  id?: number;
  tmdbId?: number;
  title?: string;
  name?: string;
  poster_path?: string;
  posterPath?: string;
  backdrop_path?: string;
  backdropPath?: string;
  mediaType?: string;
  type?: string;
  filename?: string;
  release_date?: string;
  releaseDate?: string;
  first_air_date?: string;
  vote_average?: number;
  rating?: number;
  genre_ids?: number[];
  genreIds?: number[];
}

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [globalResults, setGlobalResults] = useState<SearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(!!initialQuery);
  const [isError, setIsError] = useState(false);

  // Filters State
  const [type, setType] = useState('All');
  const [genre, setGenre] = useState('All');
  const [rating, setRating] = useState('All');
  const [year, setYear] = useState('All');
  const [orderBy, setOrderBy] = useState('Latest');
  // Phones: filters fold away so results are visible without scrolling past five dropdowns
  const [showFilters, setShowFilters] = useState(false);
  const activeFilterCount = [type, genre, rating, year].filter(v => v !== 'All').length + (orderBy !== 'Latest' ? 1 : 0);

  // Filter Options
  const typeOptions = [
    { label: 'All', value: 'All' },
    { label: 'Movie', value: 'movie' },
    { label: 'TV Show', value: 'tv' },
  ];

  // Combine unique genres for display
  const allGenres = [...TMDB_GENRES, ...TMDB_TV_GENRES].reduce((acc, current) => {
    const x = acc.find(item => item.id === current.id);
    if (!x) {
      return acc.concat([current]);
    } else {
      return acc;
    }
  }, [] as typeof TMDB_GENRES).sort((a, b) => a.name.localeCompare(b.name));

  const genreOptions = [
    { label: 'All', value: 'All' },
    ...allGenres.map(g => ({ label: g.name, value: g.id.toString() }))
  ];

  const ratingOptions = [
    { label: 'All', value: 'All' },
    { label: 'IMDb 9+', value: '9' },
    { label: 'IMDb 8+', value: '8' },
    { label: 'IMDb 7+', value: '7' },
    { label: 'IMDb 6+', value: '6' },
  ];

  const years = Array.from({ length: 30 }, (_, i) => (new Date().getFullYear() - i).toString());
  const yearOptions = [{ label: 'All', value: 'All' }, ...years.map(y => ({ label: y, value: y }))];

  const orderByOptions = [
    { label: 'Latest', value: 'Latest' },
    { label: 'Oldest', value: 'Oldest' },
    { label: 'Top Rated', value: 'Top Rated' },
    { label: 'Alphabetical', value: 'Alphabetical' },
  ];

  const handleSearch = useCallback(async (searchQuery: string) => {
    // Allow search if query exists OR if any filter is active
    const isFilterActive = type !== 'All' || genre !== 'All' || year !== 'All';

    if (!searchQuery.trim() && !isFilterActive) {
      setResults([]);
      setGlobalResults([]);
      return;
    }

    setLoading(true);
    setHasSearched(true);

    // Update URL only if query exists, or manage filter params in URL (optional, skipping for now)
    if (searchQuery.trim()) {
      setSearchParams({ q: searchQuery }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }

    try {
      // Build Query Params
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('q', searchQuery);
      if (type !== 'All') params.append('type', type);
      if (genre !== 'All') params.append('genre', genre);
      if (year !== 'All') params.append('year', year);
      if (rating !== 'All') params.append('rating', rating);
      if (orderBy !== 'Latest') params.append('orderBy', orderBy);

      const queryString = params.toString();

      // allSettled: if one source is down (e.g. TMDB without an API key), still show the other
      const [localRes, globalRes] = await Promise.allSettled([
        api.get(`/search?${queryString}`),
        api.get(`/tmdb/search?${queryString}`),
      ]);
      const localData: RawSearchItem[] = localRes.status === 'fulfilled' ? localRes.value.data : [];
      const globalData: RawSearchItem[] = globalRes.status === 'fulfilled' ? globalRes.value.data : [];

      // Local media types are 'movie' | 'tv' | 'music' | 'photo'; only movies and shows belong here
      const toVideoType = (t?: string): 'movie' | 'tv' | null =>
        t === 'movie' || t === 'movies' ? 'movie' : t === 'tv' ? 'tv' : null;

      const localNormalized: SearchResult[] = localData
        .filter((item: RawSearchItem) => toVideoType(item.type) !== null)
        .map((item: RawSearchItem) => ({
        ...item,
        _id: item._id || '',
        posterPath: item.poster_path || item.posterPath,
        backdropPath: item.backdrop_path || item.backdropPath,
        mediaType: toVideoType(item.type)!,
        filename: item.filename || item.title || 'Unknown',
        type: toVideoType(item.type)!,
        title: item.title || item.name || '',
        // Local records use camelCase releaseDate
        releaseDate: item.releaseDate || item.release_date || item.first_air_date,
        rating: item.vote_average,
        genreIds: item.genreIds || item.genre_ids || [] // stored by the scanner (rescan fills older files)
      }));

      const libraryTmdbIds = new Set(localNormalized.map((i) => i.tmdbId));
      const globalNormalized: SearchResult[] = globalData
        .filter((item: RawSearchItem) => !libraryTmdbIds.has(item.tmdbId))
        .map((item: RawSearchItem) => ({
          ...item,
          // Backend results carry _id/tmdbId (not TMDB's raw id); "0" for all made keys collide
          _id: item._id || String(item.tmdbId ?? item.id ?? ''),
          posterPath: item.posterPath || item.poster_path, // Ensure camelCase
          backdropPath: item.backdropPath || item.backdrop_path,
          mediaType: (item.mediaType as 'movie' | 'tv') || 'movie',
          filename: 'TMDB Content',
          isTmdb: true,
          type: (item.mediaType as 'movie' | 'tv') || 'movie',
          title: item.title || item.name || '',
          releaseDate: item.releaseDate || item.release_date || item.first_air_date,
          rating: item.rating ?? item.vote_average,
          genreIds: item.genreIds || item.genre_ids || []
        }));

      setResults(localNormalized);
      setGlobalResults(globalNormalized);

    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setLoading(false);
    }
  }, [setSearchParams, type, genre, year, rating, orderBy]);

  // Run the search from the URL once on arrival (from Home's "View all" / Enter).
  // hasSearched starts true when ?q= is set, so it can't gate this, and re-running on
  // every keystroke (which resets hasSearched) would search the old URL query.
  const initialSearchDone = useRef(false);
  useEffect(() => {
    if (initialQuery && !initialSearchDone.current) {
      initialSearchDone.current = true;
      handleSearch(initialQuery);
    }
  }, [initialQuery, handleSearch]);

  const onSearchClick = () => {
    handleSearch(query);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSearch(query);
    }
  };

  // ---------------------------------------------
  // Filter Logic (Client-side refinement)
  // ---------------------------------------------
  const filterAndSort = (items: SearchResult[]) => {
    let filtered = [...items];

    // Filter by Type
    if (type !== 'All') {
      filtered = filtered.filter(item => item.mediaType === type);
    }

    // Filter by Genre (Real IDs)
    if (genre !== 'All') {
      const genreId = parseInt(genre);
      filtered = filtered.filter(item => item.genreIds && item.genreIds.includes(genreId));
    }

    // Filter by Rating
    if (rating !== 'All') {
      const minRating = parseInt(rating);
      filtered = filtered.filter(item => (item.rating || 0) >= minRating);
    }

    // Filter by Year
    if (year !== 'All') {
      filtered = filtered.filter(item => {
        const itemYear = item.releaseDate ? new Date(item.releaseDate).getFullYear().toString() : '';
        return itemYear === year;
      });
    }

    // Sort
    filtered.sort((a, b) => {
      if (orderBy === 'Latest') {
        const dateA = new Date(a.releaseDate || '1970-01-01').getTime();
        const dateB = new Date(b.releaseDate || '1970-01-01').getTime();
        return dateB - dateA;
      }
      if (orderBy === 'Oldest') {
        const dateA = new Date(a.releaseDate || '1970-01-01').getTime();
        const dateB = new Date(b.releaseDate || '1970-01-01').getTime();
        return dateA - dateB;
      }
      if (orderBy === 'Top Rated') {
        return (b.rating || 0) - (a.rating || 0);
      }
      if (orderBy === 'Alphabetical') {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });

    return filtered;
  };

  const filteredLocal = filterAndSort(results);
  const filteredGlobal = filterAndSort(globalResults);

  return (
    <div className="min-h-full relative">
      <div className="fixed inset-0 z-0">
        <TrendingBackground />
      </div>

      <div className="relative z-10 p-4 pt-6 md:p-8 md:pt-12 max-w-7xl mx-auto">
        <div className="max-w-4xl mx-auto mb-8 md:mb-12">
          {/* Header */}
          <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-6">Search Library & Global</h1>

          {/* Search Input */}
          <div className="flex gap-2 md:gap-4 mb-4 md:mb-6">
            <div className="relative group flex-1">
              <SearchIcon className={cn("absolute left-4 top-1/2 -translate-y-1/2 transition-colors z-10 w-5 h-5 md:w-6 md:h-6", isError ? "text-red-500" : "text-gray-400 group-focus-within:text-apple-blue")} />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHasSearched(false);
                  setIsError(false);
                }}
                onKeyDown={onKeyDown}
                placeholder={isError ? "Please enter a search term..." : "Search for movies, TV shows..."}
                className={cn(
                  "pl-11 md:pl-12 py-4 md:py-6 text-base md:text-lg bg-white/5 border-white/10 focus:border-apple-blue/50 rounded-2xl w-full transition-all",
                  isError && "border-red-500/50 focus:border-red-500/50 placeholder:text-red-400/50"
                )}
                autoFocus
              />
            </div>
            <Button
              onClick={onSearchClick}
              disabled={loading}
              className="h-auto px-5 md:px-8 py-3 md:py-4 text-base md:text-lg bg-apple-blue hover:bg-apple-blue/90 rounded-2xl font-medium md:min-w-[120px]"
            >
              {loading ? <Loader2 className="animate-spin" /> : 'Search'}
            </Button>
          </div>

          {/* Filters toggle (phones only) */}
          <button
            type="button"
            onClick={() => setShowFilters(v => !v)}
            aria-expanded={showFilters}
            aria-controls="search-filters"
            className="md:hidden flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-gray-300 mb-3"
          >
            <SlidersHorizontal size={16} />
            Filters
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-apple-blue text-white text-[10px] font-bold leading-none">{activeFilterCount}</span>
            )}
            <ChevronDown size={14} className={cn('transition-transform', showFilters && 'rotate-180')} />
          </button>

          {/* Filters Row */}
          <div id="search-filters" className={cn("grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4", !showFilters && "hidden md:grid")}>
            <Select
              label="Type"
              options={typeOptions}
              value={type}
              onChange={setType}
            />
            <Select
              label="Genre"
              options={genreOptions}
              value={genre}
              onChange={setGenre}
            />
            <Select
              label="IMDb Rating"
              options={ratingOptions}
              value={rating}
              onChange={setRating}
            />
            <Select
              label="Year"
              options={yearOptions}
              value={year}
              onChange={setYear}
            />
            <Select
              label="Order By"
              options={orderByOptions}
              value={orderBy}
              onChange={setOrderBy}
            />
          </div>
        </div>

        <AnimatePresence mode="wait">
          {!hasSearched && !loading ? (
            <div className="text-center text-gray-500 py-32 opacity-50">
              <FindIcon size={56} brand className="mx-auto mb-6" />
              <p className="text-xl">
                {query ? 'Press Enter or click Search to find results' : 'Start typing to search your collection and beyond'}
              </p>
            </div>
          ) : (
            <div className="space-y-12">
              {/* Local Results */}
              {filteredLocal.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                  <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                    <span className="w-2 h-8 bg-apple-blue rounded-full" />
                    In Your Library ({filteredLocal.length})
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-6">
                    {filteredLocal.map((item) => (
                      <MediaCard key={item._id} item={item} />
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Global Results */}
              {filteredGlobal.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                  <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-gray-400">
                    <span className="w-2 h-8 bg-gray-700 rounded-full" />
                    Global Results (TMDB) ({filteredGlobal.length})
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-6 opacity-80 hover:opacity-100 transition-opacity">
                    {filteredGlobal.map((item) => (
                      <MediaCard key={item._id} item={item} />
                    ))}
                  </div>
                </motion.div>
              )}

              {filteredLocal.length === 0 && filteredGlobal.length === 0 && !loading && (
                <div className="text-center text-gray-500 py-20">
                  <p className="text-xl">No results found matching your filters.</p>
                </div>
              )}
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
