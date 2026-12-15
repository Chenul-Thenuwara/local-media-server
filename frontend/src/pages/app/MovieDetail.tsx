import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Play, ArrowLeft, Calendar, HardDrive } from 'lucide-react';
import { ProfileIcon, VideoFileIcon } from '../../components/icons';
import { Button } from '../../components/ui/Button';
import api from '../../lib/api';

// Interfaces matching components
interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

interface CrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
  profile_path: string | null;
}

interface Season {
  id: number;
  name: string;
  season_number: number;
  episode_count: number;
  air_date: string;
  poster_path: string;
}

interface MediaDetail {
  _id: string;
  filename: string;
  path: string;
  size: number;
  title?: string;
  overview?: string;
  posterPath?: string;
  backdropPath?: string;
  releaseDate?: string;
  type: 'movie' | 'tv';
  tmdbId?: number;
  credits?: {
    cast: CastMember[];
    crew: CrewMember[];
  };
  isTmdb?: boolean;
  seasons?: Season[];
  // Technical Info
  mediaInfo?: {
    resolution?: '4K' | '1080p' | '720p' | 'SD';
    videoCodec?: string;
    audioCodec?: string;
    isHdr?: boolean;
    audioChannels?: number;
  };
}

import VideoPlayer from '../../components/player/VideoPlayer';
import { CastCarousel } from '../../components/media/CastCarousel';
import { SeasonView } from '../../components/media/SeasonView';

export default function MovieDetail() {
  const { id, type } = useParams<{ id: string; type?: string }>();
  const navigate = useNavigate();
  const [media, setMedia] = useState<MediaDetail | null>(null);
  const [cast, setCast] = useState<CastMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [playingEpisodeId, setPlayingEpisodeId] = useState<string | null>(null);
  const [displayPoster, setDisplayPoster] = useState<string | undefined>(undefined);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [localEpisodes, setLocalEpisodes] = useState<any[]>([]);

  useEffect(() => {
    // Ignore responses for a page we already left (e.g. Up Next or a cast link
    // switching ids while the previous request is still in flight)
    let cancelled = false;

    // Reset everything from the previous title, otherwise its data shows until the new one loads
    setLoading(true);
    setMedia(null);
    setCast([]);
    setLocalEpisodes([]);
    setPlaying(false);
    setPlayingEpisodeId(null);

    const fetchMedia = async () => {
      try {
        let endpoint = `/media/${id}`;
        let isTmdbItem = false;

        // If 'type' param is present, it's a global TMDB item (via new route)
        if (type) {
          endpoint = `/tmdb/${type}/${id}`;
          isTmdbItem = true;
        }
        // Fallback for legacy ID check (optional, but good for safety)
        else if (!id?.match(/^[0-9a-fA-F]{24}$/)) {
          // Default to movie if we just have a number and no type (shouldn't happen with new routing)
          endpoint = `/tmdb/movie/${id}`;
          isTmdbItem = true;
        }

        const res = await api.get(endpoint);
        if (cancelled) return;
        const mediaData = res.data;
        if (isTmdbItem) mediaData.isTmdb = true;

        // A local TV episode has no season list or credits of its own: borrow them from
        // TMDB so the page shows the Episodes guide and the show's cast
        if (!isTmdbItem && mediaData.type === 'tv' && mediaData.tmdbId) {
          try {
            const showRes = await api.get(`/tmdb/tv/${mediaData.tmdbId}`);
            mediaData.seasons = showRes.data.seasons;
            mediaData.credits = showRes.data.credits;
            mediaData.backdropPath = mediaData.backdropPath || showRes.data.backdropPath;
          } catch (e) {
            console.error('Failed to load show details', e);
          }
          if (cancelled) return;
        }

        setMedia(mediaData);
        setDisplayPoster(mediaData.posterPath);

        // Handle Cast
        if (mediaData.credits?.cast) {
          setCast(mediaData.credits.cast);
        } else if (mediaData.tmdbId) {
          try {
            // TV and movie ids are separate namespaces on TMDB: a TV id on the movie
            // credits endpoint returns an unrelated film's cast
            const creditsPath = mediaData.type === 'tv'
              ? `/tmdb/credits/tv/${mediaData.tmdbId}`
              : `/tmdb/credits/${mediaData.tmdbId}`;
            const castRes = await api.get(creditsPath);
            if (!cancelled) setCast(castRes.data.cast || []);
          } catch (e) {
            console.error('Failed to load local cast', e);
          }
        }

        // Fetch local episode files if this is a TV show
        const resolvedTmdbId = mediaData.tmdbId || (isTmdbItem ? id : null);
        const resolvedType = mediaData.type || (type === 'tv' ? 'tv' : 'movie');
        if (resolvedType === 'tv' && resolvedTmdbId) {
          try {
            // Use the dedicated episodes endpoint — avoids the grouped TV query bug
            const epRes = await api.get(`/media/tv/${resolvedTmdbId}/episodes`);
            if (!cancelled) setLocalEpisodes(epRes.data || []);
          } catch (e) {
            console.error('Failed to load local episodes', e);
          }
        }

      } catch (err) {
        console.error('Failed to fetch media', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchMedia();
    return () => { cancelled = true; };
  }, [id, type]);

  if (loading) return <div className="h-full flex items-center justify-center text-gray-400">Loading...</div>;
  if (!media) return <div className="h-full flex items-center justify-center text-gray-400">Media not found</div>;

  const resolvedType = media.type || (type === 'tv' ? 'tv' : 'movie');
  const isTvShow = resolvedType === 'tv';

  const backdropUrl = media.backdropPath
    ? `https://image.tmdb.org/t/p/original${media.backdropPath}`
    : null;

  return (
    // ... (wrapper and backdrop code remains same) ...
    <div className="relative min-h-screen text-white w-full lg:-ml-64 lg:w-[calc(100%+16rem)]">
      {/* Video Player Overlay — single episode or main play */}
      {playing && !playingEpisodeId && (
        <VideoPlayer
          mediaId={id!}
          onClose={() => setPlaying(false)}
          title={media.title || media.filename}
          posterPath={media.posterPath}
          tmdbId={media.tmdbId}
          mediaType={media.type}
          audioCodec={media.mediaInfo?.audioCodec}
          isHdr={media.mediaInfo?.isHdr}
        />
      )}
      {/* Episode player */}
      {playingEpisodeId && (
        <VideoPlayer
          mediaId={playingEpisodeId}
          onClose={() => setPlayingEpisodeId(null)}
          title={localEpisodes.find(e => e._id === playingEpisodeId)?.title || ''}
          posterPath={media.posterPath}
          tmdbId={media.tmdbId}
          mediaType="tv"
        />
      )}

      {/* Backdrop - Fixed & Full Screen */}
      <div className="fixed inset-0 h-screen w-full overflow-hidden z-0">
        {backdropUrl ? (
          <img src={backdropUrl} className="w-full h-full object-cover object-top opacity-50" alt="Backdrop" />
        ) : (
          <div className="w-full h-full bg-gradient-to-b from-gray-800 to-black" />
        )}
        {/* Gradient Overlays */}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/30" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/40 to-transparent" />
      </div>

      {/* Content */}
      {/* Mobile: the layout already reserves the top bar, so no extra top padding */}
      <div className="relative z-10 px-4 pt-4 pb-10 md:pt-24 lg:px-12 lg:pt-8 lg:pl-[calc(16rem+3rem)]">
        <Button variant="ghost" onClick={() => navigate(-1)} className="text-gray-300 hover:text-white mb-2 md:mb-8 -ml-2 md:ml-0">
          <ArrowLeft size={20} /> Back
        </Button>

        <div className="flex flex-col lg:flex-row gap-5 md:gap-8 lg:gap-12 md:mt-4">
          {/* Poster */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-[150px] sm:w-[200px] md:w-[300px] shrink-0 rounded-xl overflow-hidden shadow-2xl border border-white/10 bg-gray-900 mx-auto lg:mx-0"
          >
            {displayPoster ? (
              <img
                src={`https://image.tmdb.org/t/p/w500${displayPoster}`}
                alt={media.title}
                key={displayPoster} // Add key to trigger animation on change
                className="w-full h-full object-cover animate-in fade-in duration-300"
              />
            ) : (
              <div className="aspect-[2/3] flex items-center justify-center flex-col gap-4 text-gray-500">
                <VideoFileIcon size={48} />
                <span>No Poster</span>
              </div>
            )}
          </motion.div>

          {/* Info */}
          <div className="flex-1 min-w-0 max-w-4xl lg:pt-8 text-center lg:text-left">
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-2xl sm:text-3xl md:text-5xl font-bold mb-3 md:mb-4 break-words"
            >
              {media.title || media.filename}
            </motion.h1>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="flex items-center justify-center lg:justify-start gap-x-4 gap-y-2 md:gap-6 text-gray-300 mb-5 md:mb-8 flex-wrap"
            >
              {/* ... (metadata) ... */}
              {media.releaseDate && (
                <span className="flex items-center gap-2">
                  <Calendar size={18} />
                  {new Date(media.releaseDate).getFullYear()}
                </span>
              )}
              <span className="px-3 py-1 bg-white/10 rounded-full text-sm font-medium uppercase tracking-wide">
                {media.type}
              </span>
              {/* File details (TMDB-only titles have no file; their filename is a "TMDB Content" placeholder) */}
              {!media.isTmdb && media.filename && (
                <span className="flex items-center gap-2 text-gray-500 text-sm min-w-0 max-w-full">
                  <HardDrive size={16} className="shrink-0" />
                  <span className="truncate">{media.filename}</span>
                </span>
              )}


            </motion.div>

            <div className="flex items-center justify-center lg:justify-start gap-3 md:gap-4 mb-8 md:mb-10 flex-wrap">
              {/* TMDB Button */}
              {!media.isTmdb && (
                <Button
                  size="lg"
                  onClick={() => setPlaying(true)}
                  className="bg-gradient-to-r from-blue-600/60 to-indigo-600/60 hover:from-blue-500/70 hover:to-indigo-500/70 backdrop-blur-md border border-white/20 text-white px-8 py-6 md:px-10 md:py-7 text-lg md:text-xl font-bold rounded-2xl shadow-lg shadow-blue-500/30 hover:shadow-blue-500/50 transition-all duration-300 transform hover:scale-105 active:scale-95 group"
                >
                  <Play fill="currentColor" className="mr-3 w-5 h-5 md:w-6 md:h-6 group-hover:scale-110 transition-transform" />
                  Play Now
                </Button>
              )}

              {/* Technical Badges */}
              {media.mediaInfo && (
                <div className="flex items-center gap-3 pl-0 lg:pl-4 lg:ml-2 select-none">
                  {media.mediaInfo.resolution && (
                    <span title="Resolution" className="px-2 py-1 bg-white/5 border border-white/10 rounded-md text-xs font-semibold text-gray-200 cursor-help hover:bg-white/10 hover:border-white/20 transition-all shadow-sm backdrop-blur-sm">
                      {media.mediaInfo.resolution}
                    </span>
                  )}
                  {media.mediaInfo.isHdr && (
                    <span title="High Dynamic Range" className="px-2 py-1 bg-purple-500/10 border border-purple-500/20 rounded-md text-xs font-semibold text-purple-200 cursor-help hover:bg-purple-500/20 hover:border-purple-500/30 transition-all shadow-sm backdrop-blur-sm">
                      HDR
                    </span>
                  )}

                  {media.mediaInfo.audioCodec && (
                    <span title="Audio Codec" className="px-2 py-1 bg-white/5 border border-white/10 rounded-md text-xs font-semibold text-gray-200 cursor-help hover:bg-white/10 hover:border-white/20 transition-all shadow-sm backdrop-blur-sm">
                      {media.mediaInfo.audioCodec}
                    </span>
                  )}
                  {!!media.mediaInfo.audioChannels && (
                    <span title="Audio Channels" className="flex items-center gap-1.5 text-xs font-medium text-gray-400 cursor-help group">
                      <span className="bg-blue-500/10 border border-blue-500/20 text-blue-200 px-2 py-1 rounded-md group-hover:bg-blue-500/20 group-hover:border-blue-500/30 transition-all shadow-sm backdrop-blur-sm font-semibold">
                        {media.mediaInfo.audioChannels === 2 ? '2.0' :
                          media.mediaInfo.audioChannels === 6 ? '5.1' :
                            media.mediaInfo.audioChannels === 8 ? '7.1' :
                              `${media.mediaInfo.audioChannels}ch`}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <h3 className="text-xl font-semibold mb-3 text-gray-200">Synopsis</h3>
              <p className="text-lg text-gray-400 leading-relaxed max-w-3xl mb-12 text-justify md:text-left">
                {media.overview || "No overview available for this title."}
              </p>
            </motion.div>
          </div>
        </div>

        {/* Cast Carousel (Full Width) */}
        <div className="mt-12">
          <CastCarousel cast={cast} />
        </div>

        {/* Director Section */}
        {media.credits?.crew && media.credits.crew.filter(c => c.job === 'Director').length > 0 && (
          <div className="mt-12">
            <h3 className="text-xl font-semibold text-gray-200 mb-4">Director</h3>
            <div className="flex gap-6 overflow-x-auto pb-4 scrollbar-hide">
              {media.credits.crew
                .filter(c => c.job === 'Director')
                .map(director => (
                  <Link
                    to={`/person/${director.id}`}
                    key={director.id}
                    className="flex items-center gap-4 bg-gray-800/50 rounded-xl p-3 pr-6 border border-white/5 hover:border-apple-blue transition-colors group min-w-[200px]"
                  >
                    <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-700 shrink-0">
                      {director.profile_path ? (
                        <img
                          src={`https://image.tmdb.org/t/p/w185${director.profile_path}`}
                          alt={director.name}
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-500">
                          <ProfileIcon size={24} />
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-white group-hover:text-apple-blue transition-colors">{director.name}</p>
                      <p className="text-xs text-gray-400">Director</p>
                    </div>
                  </Link>
                ))}
            </div>
          </div>
        )}

        {/* Episodes — combined TMDB guide + local play buttons */}
        {isTvShow && media.seasons && media.tmdbId && (
          <div className="mt-12">
            <SeasonView
              tmdbId={media.tmdbId}
              seasons={media.seasons}
              localEpisodes={localEpisodes}
              onPlayEpisode={(epId) => setPlayingEpisodeId(epId)}
              onSeasonSelect={async (seasonNum, poster) => {
                setDisplayPoster(poster);
                if (media.tmdbId) {
                  try {
                    const res = await api.get(`/tmdb/tv/${media.tmdbId}/season/${seasonNum}/credits`);
                    if (res.data.cast) setCast(res.data.cast);
                  } catch (e) {
                    console.error('Failed to fetch season credits', e);
                  }
                }
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

