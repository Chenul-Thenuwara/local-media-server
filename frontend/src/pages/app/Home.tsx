import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Info, Search, Loader2 } from 'lucide-react';
import { AddMediaIcon, FindMediaIcon, MoviesIcon, TvIcon } from '../../components/icons';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { FolderPicker } from '../../components/ui/FolderPicker';
import { MediaRow } from '../../components/media/MediaRow';
import TrendingBackground from '../../components/ui/TrendingBackground';
import api from '../../lib/api';

interface Movie {
  id: number;
  title: string;
  overview: string;
  backdrop_path: string;
  poster_path: string;
}

// Shown when TMDB has nothing to feature
const WELCOME: Movie = {
  id: 0,
  title: 'Welcome to Cineora',
  overview: 'Your movies, shows, music and photos in one place.',
  backdrop_path: '',
  poster_path: '',
};

const yearOf = (date?: string) => {
  const year = date ? new Date(date).getFullYear() : NaN;
  return Number.isNaN(year) ? null : year;
};

interface Library {
  _id: string;
  name: string;
  path: string;
  type: 'movie' | 'tv' | 'music' | 'photo' | 'auto';
}

interface SearchResult {
  _id: string;
  tmdbId?: number;
  title: string;
  posterPath?: string;
  mediaType: 'movie' | 'tv';
  releaseDate?: string;
  isTmdb?: boolean;
}

export default function Home() {
  const navigate = useNavigate();
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [setupError, setSetupError] = useState('');

  // Dashboard Data
  const [featured, setFeatured] = useState<Movie | null>(null);
  const [recentMovies, setRecentMovies] = useState<any[]>([]); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [recentTV, setRecentTV] = useState<any[]>([]); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [recentState, setRecentState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);

  // Instant Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  // The query the results belong to, so "No results" never shows for text still being typed
  const [searchedFor, setSearchedFor] = useState('');
  const [searchFailed, setSearchFailed] = useState(false);
  const searchTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Only the newest search may update the dropdown: a slow earlier response
  // must not overwrite the results for what the user typed since
  const searchSeq = useRef(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const performSearch = async (query: string) => {
    // Also when the box is cleared, so a search still running can't reopen the list
    const seq = ++searchSeq.current;
    if (!query.trim()) {
      setSearchResults([]);
      setSearchedFor('');
      setShowDropdown(false);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);

    try {
      // Run requests in parallel but handle errors individually.
      // Encode the query: "Fast & Furious" would otherwise be cut at the '&'.
      const q = encodeURIComponent(query);
      const [localRes, globalRes] = await Promise.allSettled([
        api.get(`/search?q=${q}`),
        api.get(`/tmdb/search?q=${q}`)
      ]);
      if (seq !== searchSeq.current) return;

      let combinedResults: SearchResult[] = [];

      // Define interfaces for API responses
      interface LocalSearchItem {
        _id: string;
        title?: string;
        filename: string;
        posterPath?: string;
        type: 'movie' | 'tv' | 'movies'; // 'movies' handles legacy/singular mismatch
        tmdbId?: number;
        releaseDate?: string;
      }

      // Shape returned by the backend's /tmdb/search (already normalised)
      interface TmdbSearchItem {
        tmdbId: number;
        title?: string;
        posterPath?: string;
        mediaType?: 'movie' | 'tv';
        releaseDate?: string;
      }

      // Process Local Results
      if (localRes.status === 'fulfilled') {

        const localItems: SearchResult[] = (localRes.value.data as LocalSearchItem[])
          // Music and photos have no detail page to open from here
          .filter((item) => item.type === 'movie' || item.type === 'movies' || item.type === 'tv')
          .map((item) => ({
          _id: item._id,
          tmdbId: item.tmdbId,
          title: item.title || item.filename,
          posterPath: item.posterPath,
          mediaType: (item.type === 'movie' || item.type === 'movies') ? 'movie' : 'tv',
          releaseDate: item.releaseDate,
          isTmdb: false
        }));
        combinedResults = [...combinedResults, ...localItems];
      } else {
        console.error('Local search failed:', localRes.reason);
      }

      // Process Global Results
      if (globalRes.status === 'fulfilled') {

        // The backend returns an array here, not TMDB's raw { results } object
        const data = globalRes.value.data;
        const results: TmdbSearchItem[] = Array.isArray(data) ? data : (data?.results || []);
        const owned = new Set(combinedResults.map(item => `${item.mediaType}-${item.tmdbId}`));
        const globalItems: SearchResult[] = results
          // Already listed above, from the user's own library
          .filter((item) => !owned.has(`${item.mediaType || 'movie'}-${item.tmdbId}`))
          .slice(0, 5)
          .map((item) => ({
            _id: `tmdb-${item.tmdbId}`,
            tmdbId: item.tmdbId,
            title: item.title || 'Unknown',
            posterPath: item.posterPath,
            mediaType: item.mediaType || 'movie',
            releaseDate: item.releaseDate,
            isTmdb: true
          }));
        combinedResults = [...combinedResults, ...globalItems];
      } else {
        console.error('Global search failed:', globalRes.reason);
      }

      setSearchResults(combinedResults);
      setSearchedFor(query.trim());
      setSearchFailed(localRes.status === 'rejected' && globalRes.status === 'rejected');
      setShowDropdown(true);
    } catch (error) {
      console.error('Critical instant search error', error);
    } finally {
      if (seq === searchSeq.current) setIsSearching(false);
    }
  };

  const openSearchResult = (item: SearchResult) => {
    // TMDB results need the TMDB route; /media/:id only knows local media ids
    navigate(item.isTmdb ? `/media/tmdb/${item.mediaType}/${item.tmdbId}` : `/media/${item._id}`);
    setShowDropdown(false);
  };

  const goToFullSearch = () => {
    if (!searchQuery.trim()) return;
    navigate(`/search?q=${encodeURIComponent(searchQuery)}`);
    setShowDropdown(false);
  };

  const handleSearchInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);

    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    // Debounce 300ms
    searchTimeout.current = setTimeout(() => {
      performSearch(query);
    }, 300);
  };

  const [setupName, setSetupName] = useState('');
  const [setupPath, setSetupPath] = useState('');
  const [setupLoading, setSetupLoading] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  // Defined before checkLibraries to avoid dependency cycle
  const fetchFeatured = useCallback(async () => {
    try {
      const res = await api.get('/tmdb/trending');
      const movies: Movie[] = res.data.results || [];
      // A title without a backdrop would leave the top of the page empty
      const withArt = movies.filter(m => m.backdrop_path);
      const pool = withArt.length > 0 ? withArt : movies;
      setFeatured(pool[Math.floor(Math.random() * pool.length)] || WELCOME);
    } catch (err) {
      console.error('Failed to fetch trending', err);
      setFeatured(WELCOME);
    }
  }, []);

  const fetchRecent = useCallback(async () => {
    // Separately, so one failing doesn't empty the other
    const [moviesRes, tvRes] = await Promise.allSettled([
      api.get('/media/recent?type=movies'),
      api.get('/media/recent?type=tv')
    ]);
    if (moviesRes.status === 'fulfilled') setRecentMovies(moviesRes.value.data);
    if (tvRes.status === 'fulfilled') setRecentTV(tvRes.value.data);
    const failed = moviesRes.status === 'rejected' && tvRes.status === 'rejected';
    if (failed) console.error('Failed to fetch local media', moviesRes.reason);
    setRecentState(failed ? 'error' : 'ready');
  }, []);

  const checkLibraries = useCallback(async () => {
    setLoadError(false);
    try {
      const res = await api.get('/libraries');
      setLibraries(res.data);
      if (res.data.length > 0) {
        // Together: a slow TMDB must not hold back the user's own files
        fetchFeatured();
        fetchRecent();
      }
    } catch (err) {
      // Server unreachable is not the same as "no libraries yet": don't show the setup wizard
      console.error('Failed to fetch libraries', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [fetchFeatured, fetchRecent]);

  useEffect(() => {
    checkLibraries();
  }, [checkLibraries]);

  const handleAddLibrary = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupLoading(true);
    setSetupError('');
    try {
      await api.post('/libraries', {
        name: setupName,
        path: setupPath,
        type: 'auto'
      });
      // Refresh to switch to dashboard view
      await checkLibraries();
    } catch (err) {
      console.error('Failed to create library', err);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setSetupError((err as any)?.response?.data?.message || 'Failed to add folder');
    } finally {
      setSetupLoading(false);
    }
  };

  const triggerRefresh = async (type: 'movie' | 'tv') => {
    // Most libraries are 'auto' (mixed content), so include those as well as exact matches
    const targetLibs = libraries.filter(l => l.type === type || l.type === 'auto');
    if (targetLibs.length === 0 || refreshing) return;

    setRefreshing(true);
    await Promise.allSettled(targetLibs.map(lib => api.post(`/libraries/${lib._id}/refresh`)));
    // The scan runs in the background: give it a moment, then reload the rows only
    // (reloading everything also swapped the featured movie)
    await new Promise(resolve => setTimeout(resolve, 2000));
    await fetchRecent();
    setRefreshing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      goToFullSearch();
    } else if (e.key === 'Escape') {
      // Also drop a search still running, or its answer reopens the list
      clearTimeout(searchTimeout.current);
      searchSeq.current++;
      setIsSearching(false);
      setShowDropdown(false);
    }
  };

  if (loading) {
    return (
      <div role="status" className="h-full flex items-center justify-center text-gray-500">
        <Loader2 size={32} className="animate-spin" aria-hidden="true" />
        <span className="sr-only">Loading...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg text-gray-300">Can't reach your media server.</p>
        <p className="text-sm text-gray-500 max-w-sm">Make sure the desktop app is running, then try again.</p>
        <Button onClick={() => { setLoading(true); checkLibraries(); }}>Try again</Button>
      </div>
    );
  }

  // EMPTY STATE: Show Setup Wizard
  if (libraries.length === 0) {
    return (
      <div className="min-h-full flex flex-col items-center justify-center p-4 sm:p-6 relative">
        {/* Animated Background */}
        <TrendingBackground />

        {/* Overlay Darkener */}
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-0" />

        {showPicker && (
          <FolderPicker
            onCancel={() => setShowPicker(false)}
            onSelect={(path) => {
              setSetupPath(path);
              setShowPicker(false);
            }}
          />
        )}

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md space-y-6 text-center relative z-10"
        >
          <div className="space-y-3">
            <motion.div
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="flex justify-center mb-4"
            >
              <AddMediaIcon size={64} brand />
            </motion.div>

            <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow-xl">
              Add Your Media
            </h1>
            <p className="text-base text-gray-300 max-w-sm mx-auto leading-relaxed">
              Connect a folder on your computer to build your library.
            </p>
          </div>

          <form onSubmit={handleAddLibrary} className="bg-black/40 backdrop-blur-xl p-6 rounded-[24px] border border-white/10 space-y-5 text-left shadow-2xl ring-1 ring-white/5">
            {setupError && (
              <div role="alert" className="p-3 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl text-center">
                {setupError}
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="setup-name" className="text-xs font-semibold text-gray-300 ml-1 uppercase tracking-wider">Library Name</label>
              <Input
                id="setup-name"
                placeholder="e.g. My Movies"
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
                required
                className="bg-white/5 border-white/10 focus:border-apple-blue/50 focus:ring-apple-blue/50 h-10 text-base"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="setup-path" className="text-xs font-semibold text-gray-300 ml-1 uppercase tracking-wider">Folder Path</label>
              <div className="flex gap-2.5">
                <Input
                  id="setup-path"
                  placeholder="No folder selected"
                  value={setupPath}
                  readOnly
                  className="cursor-default text-gray-400 bg-white/5 border-white/10 border-dashed h-10"
                  required
                />
                <Button
                  type="button"
                  onClick={() => setShowPicker(true)}
                  className="shrink-0 px-4 h-10 bg-white/10 hover:bg-white/20 text-white backdrop-blur-md border border-white/10 text-sm"
                >
                  Browse
                </Button>
              </div>
            </div>


            <Button
              type="submit"
              size="lg"
              className="w-full h-12 text-base font-bold mt-4 bg-gradient-to-r from-apple-blue to-blue-600 hover:from-blue-500 hover:to-blue-700 shadow-xl shadow-blue-500/20 border-none rounded-xl"
              disabled={setupLoading}
            >
              {setupLoading ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="animate-spin" size={18} />
                  <span>Setting up...</span>
                </div>
              ) : 'Add Library'}
            </Button>
          </form>
        </motion.div>
      </div>
    );
  }

  const hasMedia = recentMovies.length > 0 || recentTV.length > 0;

  return (
    <div className="min-h-full pb-20 relative">
      {/* Hero Section */}
      {/* min-height and top padding, not a fixed height: a long title grows the section
          instead of running up under the search box */}
      <div className="relative min-h-[60vh] md:min-h-[70vh] w-full overflow-hidden z-10 flex items-end pt-20 md:pt-28">
        <div className="absolute inset-0">
          {featured?.backdrop_path ? (
            <img
              src={`https://image.tmdb.org/t/p/w1280${featured.backdrop_path}`}
              srcSet={`https://image.tmdb.org/t/p/w780${featured.backdrop_path} 780w, https://image.tmdb.org/t/p/w1280${featured.backdrop_path} 1280w, https://image.tmdb.org/t/p/original${featured.backdrop_path} 3840w`}
              sizes="(max-width: 767px) 150vw, 100vw"
              alt=""
              className="w-full h-full object-cover object-top"
            />
          ) : (
            // No backdrop (fallback hero or missing art): avoid a broken image
            <div className="w-full h-full bg-gradient-to-br from-gray-900 via-black to-blue-950/40" />
          )}
          {/* Gradient overlay for text readability */}
          <div className="absolute inset-0 bg-gradient-to-t from-black from-[4%] via-black/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-transparent to-transparent" />
        </div>

        {featured ? (
        <div className="relative w-full px-4 pb-24 md:px-12 md:pb-32 max-w-2xl z-10">
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-3xl md:text-5xl leading-tight md:leading-tight font-bold tracking-tight mb-2 md:mb-3 drop-shadow-2xl line-clamp-3 [overflow-wrap:anywhere]"
          >
            {featured.title}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-sm sm:text-base md:text-lg text-gray-200 line-clamp-3 mb-5 md:mb-8 drop-shadow-md"
          >
            {featured.overview}
          </motion.p>

          {featured.id !== 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="flex items-center gap-4"
          >
            <Button
              size="lg"
              className="bg-gray-500/30 hover:bg-gray-500/40 backdrop-blur-md border border-white/10 text-white px-6 md:px-8 md:h-14 text-base md:text-lg font-semibold rounded-2xl shadow-lg transition-all duration-300"
              onClick={() => navigate(`/media/tmdb/movie/${featured.id}`)}
            >
              <Info className="w-5 h-5 md:w-6 md:h-6 opacity-80" aria-hidden="true" />
              More Info
            </Button>
          </motion.div>
          )}
        </div>
        ) : (
          <div aria-hidden="true" className="relative w-full px-4 pb-24 md:px-12 md:pb-32 max-w-2xl z-10 animate-pulse">
            <div className="h-9 md:h-12 w-2/3 rounded-lg bg-white/10 mb-4" />
            <div className="h-4 w-full rounded bg-white/10 mb-2" />
            <div className="h-4 w-4/5 rounded bg-white/10 mb-6 md:mb-8" />
            <div className="h-12 md:h-14 w-40 rounded-2xl bg-white/10" />
          </div>
        )}
      </div>

      {/* Search, outside the hero because that clips its overflow. Below z-40: the phone's top
          bar is z-40, and the box must pass under it when the page scrolls */}
      <div className="absolute top-0 right-0 p-4 md:p-8 z-30 w-full md:w-auto flex justify-end" ref={dropdownRef}>
        <div className="relative group w-full md:w-72 md:focus-within:w-96 transition-all duration-300">
          <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/70 group-focus-within:text-white transition-colors z-10 pointer-events-none" size={18} />
          <input
            type="search"
            aria-label="Search movies and shows"
            placeholder="Search movies and shows"
            value={searchQuery}
            onChange={handleSearchInput}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (searchedFor) setShowDropdown(true);
            }}
            className="w-full bg-black/50 backdrop-blur-md border border-white/15 rounded-full py-2.5 pl-10 pr-10 text-base md:text-sm text-white placeholder-white/60 focus:outline-none focus:bg-black/70 focus:border-white/40 transition-all shadow-lg [&::-webkit-search-cancel-button]:hidden"
          />
          {isSearching && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 text-white/70 animate-spin" size={16} aria-hidden="true" />
          )}

          {/* Instant Search Dropdown */}
          <AnimatePresence>
            {showDropdown && searchedFor && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute top-full mt-2 w-full bg-[#1c1c1e]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden max-h-[min(400px,60vh)] overflow-y-auto scrollbar-hide"
              >
                <div className="p-2 space-y-1">
                  {searchResults.length === 0 && (
                    <p role="status" className="px-3 py-4 text-sm text-gray-400 text-center [overflow-wrap:anywhere]">{searchFailed ? "Search isn't available right now" : `No results for "${searchedFor}"`}</p>
                  )}
                  {searchResults.map((item) => (
                    <button
                      type="button"
                      key={`${item.isTmdb ? 'tmdb' : 'local'}-${item._id}`}
                      onClick={() => openSearchResult(item)}
                      className="w-full text-left flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 focus:outline-none focus-visible:bg-white/10 transition-colors group/item"
                    >
                      <div className="w-10 h-14 bg-gray-800 rounded-md overflow-hidden shrink-0">
                        {item.posterPath ? (
                          <img src={`https://image.tmdb.org/t/p/w92${item.posterPath}`} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-500">{item.mediaType === 'tv' ? <TvIcon size={16} /> : <MoviesIcon size={16} />}</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-medium text-white truncate group-hover/item:text-apple-blue transition-colors">{item.title}</h4>
                        <div className="flex items-center gap-2 text-xs text-gray-400">
                          {yearOf(item.releaseDate) && <><span>{yearOf(item.releaseDate)}</span><span>•</span></>}
                          <span>{item.mediaType === 'tv' ? 'TV show' : 'Movie'}</span>
                          {item.isTmdb && <span className="text-[10px] bg-apple-blue/20 text-apple-blue px-1.5 py-0.5 rounded">TMDB</span>}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
                {searchResults.length > 0 && (
                <button
                  type="button"
                  onClick={goToFullSearch}
                  className="w-full p-3 text-center text-xs font-medium text-apple-blue border-t border-white/5 hover:bg-white/5 focus:outline-none focus-visible:bg-white/10 transition-colors truncate"
                >
                  View all results for "{searchQuery}"
                </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Media Rows */}
      <div className="px-4 -mt-16 md:px-12 md:-mt-20 relative z-20 space-y-8 md:space-y-12">
        {recentMovies.length > 0 && (
          <MediaRow
            title="Recent Movies"
            items={recentMovies}
            onRefresh={() => triggerRefresh('movie')}
            refreshing={refreshing}
          />
        )}

        {recentTV.length > 0 && (
          <MediaRow
            title="Recent TV Shows"
            items={recentTV}
            onRefresh={() => triggerRefresh('tv')}
            refreshing={refreshing}
          />
        )}

        {recentState === 'loading' && !hasMedia && (
          <div role="status" className="flex gap-4 md:gap-6 overflow-hidden animate-pulse">
            <span className="sr-only">Loading your media...</span>
            {[0, 1, 2, 3, 4, 5].map(i => <div key={i} aria-hidden="true" className="flex-none w-[140px] md:w-[200px] aspect-[2/3] rounded-xl bg-white/5" />)}
          </div>
        )}

        {recentState !== 'loading' && !hasMedia && (
          <div className="rounded-2xl border border-white/10 bg-[#0d0d0d] px-6 py-10 text-center">
            <FindMediaIcon size={56} brand className="mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-white mb-2">
              {recentState === 'error' ? "Couldn't load your media" : 'No movies or shows yet'}
            </h2>
            <p className="text-sm text-gray-400 max-w-md mx-auto mb-6">
              {recentState === 'error'
                ? 'Your server answered, but the list of recent files failed to load.'
                : "If you just added a folder, it's still being scanned. Otherwise, check that it has video files in it."}
            </p>
            <Button
              disabled={refreshing}
              onClick={() => (recentState === 'error' ? fetchRecent() : triggerRefresh('movie'))}
            >
              {refreshing && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {recentState === 'error' ? 'Try again' : refreshing ? 'Scanning...' : 'Scan again'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
