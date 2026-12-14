import { useRef, useEffect, useState, useCallback } from 'react';
import { X, Play, Pause, Volume2, Volume1, VolumeX, Maximize, Minimize, FastForward, Rewind, ChevronLeft, ChevronRight, Loader2, RotateCcw, Wand2 } from 'lucide-react';
import api, { getStreamUrl, getTranscodeUrl } from '../../lib/api';
import { cn } from '../../lib/utils';
import { getPlaybackPrefs, setPlaybackPrefs, resumePoint } from '../../lib/playbackPrefs';

interface VideoPlayerProps {
  mediaId: string;
  onClose: () => void;
  title: string;
  posterPath?: string;
  tmdbId?: number;
  mediaType: 'movie' | 'tv';
  audioCodec?: string;
  isHdr?: boolean;
}

interface StreamInfo {
  duration: number;
  directPlay: boolean;
  transcodingEnabled: boolean;
}

interface NextUpMedia {
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  overview: string;
  backdropPath: string;
}

const Volume3 = ({ size = 24, className }: { size?: number, className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <polygon points="9 5 4 9 0 9 0 15 4 15 9 19 9 5" />
    <path d="M13.54 8.46a5 5 0 0 1 0 7.07" />
    <path d="M16.36 5.64a9 9 0 0 1 0 12.72" />
    <path d="M19.19 2.81a13 13 0 0 1 0 18.38" />
  </svg>
);

function formatTime(seconds: number) {
  if (!isFinite(seconds) || seconds < 0) seconds = 0;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const UP_NEXT_COUNTDOWN = 10;
const SAVE_EVERY_MS = 15_000;

export default function VideoPlayer({ mediaId, onClose, title, posterPath, tmdbId, mediaType, isHdr }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const [prefs] = useState(getPlaybackPrefs);

  // Source: the file as-is ("direct"), or converted on the server ("transcode").
  // A converted stream can't seek on its own, so it restarts at `offset` seconds and
  // the player adds that offset to the video's own clock.
  const [info, setInfo] = useState<StreamInfo | null>(null);
  const [mode, setMode] = useState<'direct' | 'transcode' | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const pendingSeekRef = useRef(0);
  const [resumeAt, setResumeAt] = useState<number | null>(null);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [volume, setVolume] = useState(prefs.rememberVolume ? prefs.volume : 1);
  const [muted, setMuted] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isVolAnimating, setIsVolAnimating] = useState(false);
  const volAnimTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [seekFeedback, setSeekFeedback] = useState<{ type: 'forward' | 'backward'; seconds: number } | null>(null);
  const seekAccumulatorRef = useRef(0);
  const seekTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [nextUpMedia, setNextUpMedia] = useState<NextUpMedia | null>(null);
  const [showNextUp, setShowNextUp] = useState(false);
  const [hasShownNextUp, setHasShownNextUp] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Length of the whole video: the server's probe, or the browser's when playing directly
  const duration = info?.duration || (isFinite(mediaDuration) ? mediaDuration : 0);

  const startSource = useCallback((chosenMode: 'direct' | 'transcode', position: number) => {
    setMode(chosenMode);
    setPlaybackError(null);
    setBuffering(true);
    if (chosenMode === 'transcode') {
      setOffset(position);
      pendingSeekRef.current = 0;
      setSrc(getTranscodeUrl(mediaId, position));
    } else {
      setOffset(0);
      pendingSeekRef.current = position;
      setSrc(getStreamUrl(mediaId));
    }
    setCurrentTime(position);
  }, [mediaId]);

  // Decide how to play, and where to start
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [infoRes, posRes] = await Promise.allSettled([
        api.get(`/stream/${mediaId}/info`),
        api.get(`/history/position/${mediaId}`),
      ]);
      if (cancelled) return;
      const streamInfo: StreamInfo | null = infoRes.status === 'fulfilled' ? infoRes.value.data : null;
      setInfo(streamInfo);

      const canTranscode = !!streamInfo?.transcodingEnabled;
      const convert = canTranscode && (
        prefs.quality === 'compatible' || (prefs.quality === 'auto' && streamInfo?.directPlay === false)
      );
      const chosen = convert ? 'transcode' : 'direct';

      const saved = posRes.status === 'fulfilled' ? posRes.value.data : null;
      const resume = saved ? resumePoint(saved.position, streamInfo?.duration || saved.duration) : null;

      if (resume && prefs.resume === 'ask') {
        setMode(chosen);
        setResumeAt(resume); // wait for the viewer's choice
      } else {
        startSource(chosen, resume && prefs.resume === 'always' ? resume : 0);
      }
    })();
    return () => { cancelled = true; };
  }, [mediaId, prefs.quality, prefs.resume, startSource]);

  const chooseResume = (fromPosition: boolean) => {
    const at = fromPosition ? resumeAt || 0 : 0;
    setResumeAt(null);
    startSource(mode || 'direct', at);
  };

  // Fetch Up Next
  useEffect(() => {
    if (!tmdbId) return;
    api.get(`/history/next/${tmdbId}?type=${mediaType}`)
      .then(res => setNextUpMedia(res.data))
      .catch(() => { /* no suggestion */ });
  }, [tmdbId, mediaType]);

  // ── Watch history and progress ────────────────────────────────────────────
  // Latest position for saves from timers and unmount (kept in sync by an effect)
  const latest = useRef({ time: 0, duration: 0 });
  useEffect(() => {
    latest.current = { time: currentTime, duration };
  }, [currentTime, duration]);
  const lastSavedRef = useRef(0);

  const saveProgress = useCallback((force = false) => {
    const { time, duration: total } = latest.current;
    if (!total || time <= 0) return;
    if (!force && Date.now() - lastSavedRef.current < SAVE_EVERY_MS) return;
    lastSavedRef.current = Date.now();
    api.post('/history', {
      // Always keep the local file id: History opens it to play again
      mediaId,
      tmdbId,
      mediaType,
      title,
      posterPath,
      position: Math.round(time),
      duration: Math.round(total),
      progress: Math.round((time / total) * 100),
    }).catch(() => { /* best effort */ });
  }, [mediaId, tmdbId, mediaType, title, posterPath]);

  // Record the visit right away (keeps "Recently watched" current even for a few seconds)
  useEffect(() => {
    api.post('/history', { mediaId, tmdbId, mediaType, title, posterPath }).catch(() => { /* best effort */ });
  }, [mediaId, tmdbId, mediaType, title, posterPath]);

  // Save where we are when the player closes
  useEffect(() => () => saveProgress(true), [saveProgress]);

  // ── Controls ──────────────────────────────────────────────────────────────
  const triggerVolAnim = useCallback(() => {
    setIsVolAnimating(true);
    if (volAnimTimeoutRef.current) clearTimeout(volAnimTimeoutRef.current);
    volAnimTimeoutRef.current = setTimeout(() => setIsVolAnimating(false), 200);
  }, []);

  const handleActivity = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    if (!videoRef.current?.paused) {
      controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3000);
    }
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => { /* blocked */ });
    else video.pause();
  }, []);

  const absoluteTime = useCallback(
    () => (mode === 'transcode' ? offset : 0) + (videoRef.current?.currentTime || 0),
    [mode, offset]
  );

  const seekTo = useCallback((target: number) => {
    const clamped = Math.max(0, duration ? Math.min(target, duration - 1) : target);
    if (mode === 'transcode') {
      // Restart the conversion at the new position
      setOffset(clamped);
      setBuffering(true);
      setSrc(getTranscodeUrl(mediaId, clamped));
    } else if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
    setCurrentTime(clamped);
  }, [duration, mode, mediaId]);

  const seek = useCallback((amount: number) => {
    seekTo(absoluteTime() + amount);
    if (seekTimeoutRef.current) clearTimeout(seekTimeoutRef.current);
    seekAccumulatorRef.current += amount;
    setSeekFeedback({
      type: seekAccumulatorRef.current > 0 ? 'forward' : 'backward',
      seconds: Math.abs(seekAccumulatorRef.current),
    });
    seekTimeoutRef.current = setTimeout(() => {
      setSeekFeedback(null);
      seekAccumulatorRef.current = 0;
    }, 1000);
  }, [seekTo, absoluteTime]);

  // The timeline moves freely while dragging; a converted stream only restarts on release
  const [dragTime, setDragTime] = useState<number | null>(null);
  const commitDrag = () => {
    if (dragTime !== null) seekTo(dragTime);
    setDragTime(null);
  };

  const applyVolume = useCallback((vol: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = vol;
    video.muted = vol === 0;
    setVolume(vol);
    setMuted(vol === 0);
    triggerVolAnim();
    if (prefs.rememberVolume) setPlaybackPrefs({ volume: vol });
  }, [triggerVolAnim, prefs.rememberVolume]);

  const toggleMute = useCallback(() => {
    if (videoRef.current) {
      const newMuted = !videoRef.current.muted;
      videoRef.current.muted = newMuted;
      setMuted(newMuted);
    }
  }, []);

  const adjustVolume = useCallback((delta: number) => {
    if (videoRef.current) applyVolume(Math.min(Math.max(videoRef.current.volume + delta, 0), 1));
  }, [applyVolume]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      playerRef.current?.requestFullscreen().catch(console.error);
    } else {
      document.exitFullscreen().catch(console.error);
    }
  }, []);

  // Keep the icon right when fullscreen ends some other way (Esc, browser UI)
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Start playing whenever the source changes (first load, resume choice, seek in a converted stream)
  useEffect(() => {
    if (!src) return;
    videoRef.current?.play().catch(() => {
      // Autoplay can be blocked by the browser; the play button still works
    });
  }, [src]);

  // Keyboard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (resumeAt !== null) return;
      handleActivity();
      switch (e.key) {
        case ' ':
        case 'k': e.preventDefault(); togglePlay(); break;
        case 'f': toggleFullscreen(); break;
        case 'm': toggleMute(); break;
        case 'ArrowRight': seek(prefs.skipSeconds); break;
        case 'ArrowLeft': seek(-prefs.skipSeconds); break;
        case 'ArrowUp': e.preventDefault(); adjustVolume(0.1); break;
        case 'ArrowDown': e.preventDefault(); adjustVolume(-0.1); break;
        case 'Escape': onClose(); break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleActivity, togglePlay, toggleFullscreen, toggleMute, seek, adjustVolume, onClose, prefs.skipSeconds, resumeAt]);

  const handleTimeUpdate = useCallback(() => {
    const time = absoluteTime();
    setCurrentTime(time);
    saveProgress();

    // Up Next in the last few minutes: 5 min for a film, 10% for shorter videos
    if (duration > 0 && time > 0) {
      const remaining = duration - time;
      const threshold = Math.min(300, duration * 0.1);
      if (remaining < threshold && !hasShownNextUp && !showNextUp && nextUpMedia) {
        setShowNextUp(true);
        setHasShownNextUp(true);
        if (prefs.autoplayNext) setCountdown(UP_NEXT_COUNTDOWN);
      }
    }
  }, [absoluteTime, saveProgress, duration, hasShownNextUp, showNextUp, nextUpMedia, prefs.autoplayNext]);

  const playNext = useCallback(() => {
    if (!nextUpMedia) return;
    saveProgress(true);
    window.location.href = `/media/tmdb/${nextUpMedia.mediaType}/${nextUpMedia.tmdbId}`;
  }, [nextUpMedia, saveProgress]);

  // Autoplay countdown for Up Next
  useEffect(() => {
    if (countdown === null || !showNextUp) return;
    if (countdown <= 0) {
      playNext();
      return;
    }
    const t = setTimeout(() => setCountdown(c => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown, showNextUp, playNext]);

  const dismissNextUp = () => {
    setShowNextUp(false);
    setCountdown(null);
  };

  const handleError = () => {
    // The browser can't play the file as-is: switch to the server's converted stream
    if (mode === 'direct' && info?.transcodingEnabled) {
      // Keep the resume point if the direct file failed before it could be applied
      startSource('transcode', pendingSeekRef.current || absoluteTime());
      return;
    }
    setBuffering(false);
    setPlaybackError(
      mode === 'transcode'
        ? "This video couldn't be converted for playback. The file may be damaged or missing from the server."
        : info && !info.transcodingEnabled
          ? "Your browser can't play this file's format. An admin can turn on Transcoding in Server Settings to convert it while you watch."
          : "This video can't be played. The file may be missing from the server, or its format isn't supported by your browser."
    );
  };

  const shownTime = dragTime ?? currentTime;
  const progressPct = duration > 0 ? Math.min((shownTime / duration) * 100, 100) : 0;

  return (
    <div
      ref={playerRef}
      className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center group"
      onMouseMove={handleActivity}
      onClick={handleActivity}
    >
      {src && (
        <video
          ref={videoRef}
          src={src}
          className="w-full h-full object-contain"
          playsInline
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={(e) => {
            const video = e.currentTarget;
            setMediaDuration(video.duration);
            setPlaybackError(null);
            video.volume = volume;
            if (pendingSeekRef.current > 0) {
              video.currentTime = pendingSeekRef.current;
              pendingSeekRef.current = 0;
            }
          }}
          onWaiting={() => setBuffering(true)}
          onPlaying={() => { setBuffering(false); setPlaying(true); }}
          onCanPlay={() => setBuffering(false)}
          onPlay={() => setPlaying(true)}
          onPause={() => { setPlaying(false); saveProgress(true); }}
          onClick={togglePlay}
          onEnded={() => { setPlaying(false); saveProgress(true); }}
          onError={handleError}
        />
      )}

      {/* Loading / converting */}
      {buffering && !playbackError && resumeAt === null && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 pointer-events-none">
          <Loader2 className="w-10 h-10 text-white/80 animate-spin" aria-hidden="true" />
          {mode === 'transcode' && <p className="text-sm text-white/70">Preparing the video for your browser...</p>}
        </div>
      )}

      {/* Resume prompt */}
      {resumeAt !== null && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-6">
          <div className="w-full max-w-sm rounded-3xl bg-[#111]/95 border border-white/10 p-6 text-center shadow-2xl">
            <p className="text-sm text-gray-400 mb-1">Continue watching</p>
            <h2 className="text-lg font-semibold text-white mb-6 line-clamp-2">{title}</h2>
            <div className="flex flex-col gap-3">
              <button
                onClick={() => chooseResume(true)}
                autoFocus
                className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white text-black font-semibold hover:bg-gray-200 transition-colors"
              >
                <Play size={18} fill="currentColor" /> Resume from {formatTime(resumeAt)}
              </button>
              <button
                onClick={() => chooseResume(false)}
                className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white/90 hover:bg-white/10 transition-colors"
              >
                <RotateCcw size={18} /> Start from the beginning
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Playback error instead of a silent black screen */}
      {playbackError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-black/80 p-8 text-center">
          <p className="max-w-md text-lg text-gray-200">{playbackError}</p>
          <button
            onClick={onClose}
            className="px-6 py-3 rounded-xl bg-white text-black font-semibold hover:bg-gray-200 transition-colors"
          >
            Close player
          </button>
        </div>
      )}

      {/* Seek feedback */}
      {seekFeedback && (
        <div className={cn(
          "absolute inset-0 flex items-center z-30 pointer-events-none px-8 md:px-20 animate-in fade-in zoom-in-95 duration-200",
          seekFeedback.type === 'backward' ? "justify-start" : "justify-end"
        )}>
          <div className="flex items-center gap-4 text-3xl font-bold text-white drop-shadow-md">
            {seekFeedback.type === 'backward' && <ChevronLeft size={48} />}
            <span>{seekFeedback.type === 'forward' ? '+' : '-'} {seekFeedback.seconds}</span>
            {seekFeedback.type === 'forward' && <ChevronRight size={48} />}
          </div>
        </div>
      )}

      {/* Overlay gradient */}
      <div className={cn(
        "absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40 pointer-events-none transition-opacity duration-300",
        showControls && !showNextUp ? "opacity-100" : "opacity-0"
      )} />

      {/* Up Next */}
      {showNextUp && nextUpMedia && (
        <div className="absolute inset-0 z-50 flex items-end md:items-center justify-end bg-black/80 backdrop-blur-sm animate-in fade-in duration-500">
          <div className="absolute inset-0 z-0 opacity-40">
            {nextUpMedia.backdropPath && (
              <img
                src={`https://image.tmdb.org/t/p/original${nextUpMedia.backdropPath}`}
                alt=""
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-l from-black via-black/80 to-transparent" />
          </div>

          <div className="relative z-10 p-6 md:p-12 max-w-2xl text-right flex flex-col items-end gap-4 md:gap-6 md:mr-10">
            <div className="space-y-2">
              <span className="text-gray-400 font-medium uppercase tracking-widest text-sm">
                {countdown !== null ? `Up next in ${countdown}s` : 'Up next'}
              </span>
              <h2 className="text-3xl md:text-5xl font-bold text-white leading-tight drop-shadow-2xl">
                {nextUpMedia.title}
              </h2>
              <p className="text-base md:text-lg text-gray-300 line-clamp-2 max-w-xl text-right drop-shadow-md">
                {nextUpMedia.overview}
              </p>
            </div>

            <div className="flex flex-wrap justify-end items-center gap-3 md:gap-4 mt-2 md:mt-4">
              <button
                onClick={dismissNextUp}
                className="px-6 md:px-8 py-3 md:py-4 rounded-xl font-semibold text-white/80 hover:text-white hover:bg-white/10 transition-all whitespace-nowrap"
              >
                Keep watching
              </button>
              <button
                onClick={playNext}
                className="px-8 md:px-10 py-3 md:py-4 bg-white text-black rounded-xl font-bold hover:bg-gray-200 transition-transform active:scale-95 flex items-center gap-3 shadow-xl whitespace-nowrap"
              >
                <Play fill="currentColor" size={24} />
                Play now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className={cn(
        "absolute bottom-0 left-0 right-0 p-4 md:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] transition-all duration-300 flex flex-col gap-2 z-20",
        showControls && resumeAt === null ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"
      )}>
        <div className="flex items-center gap-3 group/timeline cursor-pointer">
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={1}
            value={shownTime}
            aria-label="Seek"
            onChange={(e) => {
              const t = parseFloat(e.target.value);
              if (mode === 'transcode') setDragTime(t);
              else seekTo(t);
            }}
            onPointerUp={commitDrag}
            onKeyUp={commitDrag}
            className="w-full h-1.5 bg-white/20 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-red-600 transition-all hover:h-2"
            style={{
              background: `linear-gradient(to right, #dc2626 ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`
            }}
          />
        </div>

        <div className="flex items-center justify-between mt-1 md:mt-2 gap-2">
          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            <button onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} className="text-white hover:text-gray-200 transition-transform active:scale-95 focus:outline-none">
              {playing ? <Pause fill="currentColor" size={28} /> : <Play fill="currentColor" size={28} />}
            </button>

            <button onClick={() => seek(-prefs.skipSeconds)} aria-label={`Back ${prefs.skipSeconds} seconds`} className="text-gray-300 hover:text-white focus:outline-none">
              <Rewind size={22} />
            </button>
            <button onClick={() => seek(prefs.skipSeconds)} aria-label={`Forward ${prefs.skipSeconds} seconds`} className="text-gray-300 hover:text-white focus:outline-none">
              <FastForward size={22} />
            </button>

            <div className="hidden sm:flex items-center gap-2 group/vol">
              <button
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className={cn(
                  "text-white hover:text-gray-200 transition-transform duration-200 focus:outline-none",
                  isVolAnimating && "scale-125"
                )}
              >
                {muted || volume === 0 ? (
                  <VolumeX size={24} />
                ) : volume < 0.33 ? (
                  <Volume1 size={24} />
                ) : volume < 0.66 ? (
                  <Volume2 size={24} />
                ) : (
                  <Volume3 size={24} />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={muted ? 0 : volume}
                aria-label="Volume"
                onChange={(e) => applyVolume(parseFloat(e.target.value))}
                className="w-0 overflow-hidden group-hover/vol:w-28 transition-all duration-300 h-1 rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full hover:h-1.5"
                style={{
                  background: `linear-gradient(to right, #ffffff ${(muted ? 0 : volume) * 100}%, rgba(255,255,255,0.3) ${(muted ? 0 : volume) * 100}%)`
                }}
              />
            </div>

            <span className="text-xs sm:text-sm text-gray-300 font-medium whitespace-nowrap tabular-nums">
              {formatTime(shownTime)} / {formatTime(duration)}
            </span>

            {isHdr && (
              <span className="hidden sm:inline ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-200 border border-purple-500/30 select-none">
                HDR
              </span>
            )}
            {mode === 'transcode' && (
              <span
                className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-200 border border-blue-500/30 select-none"
                title="Converted on the server so your browser can play it"
              >
                <Wand2 size={10} aria-hidden="true" /> Converted
              </span>
            )}
          </div>

          <button
            onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
            className="text-white hover:text-gray-200 focus:outline-none shrink-0"
          >
            {fullscreen ? <Minimize size={24} /> : <Maximize size={24} />}
          </button>
        </div>
      </div>

      {/* Close */}
      <div className={cn(
        "absolute top-0 right-0 p-4 md:p-6 z-50 transition-opacity duration-300",
        showControls || resumeAt !== null ? "opacity-100" : "opacity-0"
      )}>
        <button
          onClick={onClose}
          aria-label="Close player"
          className="p-2 rounded-full bg-black/50 hover:bg-white/20 text-white backdrop-blur-md transition-colors focus:outline-none"
        >
          <X size={24} />
        </button>
      </div>
    </div>
  );
}
