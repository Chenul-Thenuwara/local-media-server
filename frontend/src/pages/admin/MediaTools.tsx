import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, SearchCheck, Trash2, Loader2, Search, Check, AlertCircle, X } from 'lucide-react';
import { MissingIcon, MoviesIcon, RecheckIcon, RescanIcon, TvIcon, type IconType } from '../../components/icons';
import api from '../../lib/api';
import { adminService } from '../../services/adminService';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/utils';

interface MediaRow {
  _id: string;
  filename: string;
  title?: string;
  type: string;
  path: string;
}

interface TmdbResult {
  tmdbId: number;
  title: string;
  mediaType: 'movie' | 'tv';
  posterPath?: string;
  releaseDate?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const errorText = (err: any, fallback: string) => err?.response?.data?.message || fallback;

function ToolCard({ icon: Icon, title, description, action, busy, onRun, children }: {
  icon: IconType;
  title: string;
  description: string;
  action: string;
  busy: boolean;
  onRun: () => void;
  children?: React.ReactNode;
}) {
  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <Icon size={22} strokeWidth={1.75} className="text-apple-blue shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="font-semibold text-white">{title}</h2>
          <p className="text-sm text-gray-400 mt-0.5">{description}</p>
        </div>
      </div>
      {children}
      <Button onClick={onRun} disabled={busy} variant="secondary" size="sm" className="self-start bg-white/10 text-white hover:bg-white/20">
        {busy ? <Loader2 size={14} className="animate-spin" /> : null}
        {action}
      </Button>
    </section>
  );
}

// Search TMDB and pick the right title for a file
function MatchDialog({ item, onClose, onMatched }: { item: MediaRow; onClose: () => void; onMatched: () => void }) {
  const [query, setQuery] = useState(item.filename.replace(/\.[^.]+$/, '').replace(/[._]+/g, ' ').replace(/\b(19|20)\d{2}\b.*$/, '').trim());
  const [results, setResults] = useState<TmdbResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState('');

  const search = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setSearching(true);
    setError('');
    try {
      const res = await api.get(`/tmdb/search?q=${encodeURIComponent(q)}`);
      setResults(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(errorText(err, 'Search failed'));
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => { search(query); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async (r: TmdbResult) => {
    setSaving(r.tmdbId);
    setError('');
    try {
      await adminService.matchMedia(item._id, r.tmdbId, r.mediaType);
      onMatched();
    } catch (err) {
      setError(errorText(err, 'Could not save the match'));
      setSaving(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="match-title" className="w-full max-w-lg max-h-[85vh] flex flex-col bg-[#0d0d0d] border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-white/10">
          <div className="min-w-0">
            <h2 id="match-title" className="text-base font-bold text-white">Fix match</h2>
            <p className="text-xs text-gray-500 truncate mt-0.5" title={item.filename}>{item.filename}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10"><X size={16} /></button>
        </div>
        <form onSubmit={e => { e.preventDefault(); search(query); }} className="flex gap-2 p-4 border-b border-white/10">
          <label htmlFor="match-query" className="sr-only">Title to search for</label>
          <input
            id="match-query"
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-apple-blue/60"
          />
          <Button type="submit" size="sm" disabled={searching}>{searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Search</Button>
        </form>
        {error && <p className="flex items-center gap-2 px-4 pt-3 text-sm text-red-400"><AlertCircle size={14} /> {error}</p>}
        <ul className="overflow-y-auto p-2">
          {results.length === 0 && !searching && <li className="p-4 text-sm text-gray-500 text-center">No results. Try a different title.</li>}
          {results.slice(0, 12).map(r => (
            <li key={`${r.mediaType}-${r.tmdbId}`}>
              <button
                onClick={() => choose(r)}
                disabled={saving !== null}
                className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 text-left disabled:opacity-60"
              >
                <div className="w-10 h-14 rounded-md overflow-hidden bg-white/5 shrink-0 flex items-center justify-center text-gray-500">
                  {r.posterPath
                    ? <img src={`https://image.tmdb.org/t/p/w92${r.posterPath}`} alt="" className="w-full h-full object-cover" />
                    : r.mediaType === 'tv' ? <TvIcon size={16} /> : <MoviesIcon size={16} />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">{r.title}</p>
                  <p className="text-xs text-gray-500">{r.mediaType === 'tv' ? 'TV show' : 'Movie'}{r.releaseDate ? ` · ${r.releaseDate.slice(0, 4)}` : ''}</p>
                </div>
                {saving === r.tmdbId ? <Loader2 size={16} className="animate-spin text-gray-400" /> : <Check size={16} className="text-gray-600" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const MediaTools = () => {
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [unmatched, setUnmatched] = useState<{ total: number; items: MediaRow[] } | null>(null);
  const [missing, setMissing] = useState<{ total: number; items: MediaRow[] } | null>(null);
  const [matching, setMatching] = useState<MediaRow | null>(null);

  const run = async (key: string, fn: () => Promise<{ message?: string }>, fallback: string) => {
    setBusy(key);
    setNotice(null);
    try {
      const result = await fn();
      setNotice({ type: 'success', text: result?.message || 'Done' });
    } catch (err) {
      setNotice({ type: 'error', text: errorText(err, fallback) });
    } finally {
      setBusy(null);
    }
  };

  const loadUnmatched = async () => {
    setBusy('unmatched');
    try {
      setUnmatched(await adminService.getUnmatchedMedia());
    } catch (err) {
      setNotice({ type: 'error', text: errorText(err, 'Could not list unmatched titles') });
    } finally {
      setBusy(null);
    }
  };

  const checkMissing = async () => {
    setBusy('missing');
    try {
      setMissing(await adminService.getMissingMedia());
    } catch (err) {
      setNotice({ type: 'error', text: errorText(err, 'Could not check for missing files') });
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => { loadUnmatched(); }, []);

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto pb-20">
      <h1 className="text-2xl sm:text-3xl font-bold text-white">Media Tools</h1>
      <p className="text-gray-400 mt-2 mb-6">Keep your libraries tidy: rescan, fix wrong matches and clear out deleted files.</p>

      {notice && (
        <div role="status" className={cn(
          'flex items-center gap-2 p-3 mb-6 rounded-xl text-sm border',
          notice.type === 'success' ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'
        )}>
          {notice.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />} {notice.text}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 mb-8">
        <ToolCard
          icon={RescanIcon}
          title="Rescan all libraries"
          description="Find new files, update details and remove entries for files that are gone."
          action="Rescan now"
          busy={busy === 'rescan'}
          onRun={() => run('rescan', adminService.refreshAllLibraries, 'Could not start the scans')}
        />
        <ToolCard
          icon={RecheckIcon}
          title="Re-check movie / TV types"
          description="Ask TMDB again whether each file is a movie or a TV episode. Can take a while."
          action="Re-check"
          busy={busy === 'reclassify'}
          onRun={() => run('reclassify', adminService.reclassifyMedia, 'Re-check failed')}
        />
        <ToolCard
          icon={MissingIcon}
          title="Deleted files"
          description="Entries whose file was moved or deleted from disk."
          action={missing ? 'Check again' : 'Check'}
          busy={busy === 'missing'}
          onRun={checkMissing}
        >
          {missing && (
            missing.total === 0
              ? <p className="text-sm text-green-400">Every entry has its file.</p>
              : (
                <div className="space-y-3">
                  <p className="text-sm text-amber-300">{missing.total} {missing.total === 1 ? 'entry points' : 'entries point'} to files that no longer exist.</p>
                  <ul className="max-h-32 overflow-y-auto text-xs text-gray-400 space-y-1">
                    {missing.items.slice(0, 20).map(m => <li key={m._id} className="truncate" title={m.path}>{m.filename}</li>)}
                  </ul>
                  <Button
                    size="sm"
                    disabled={busy === 'cleanup'}
                    className="bg-red-500/80 hover:bg-red-500"
                    onClick={async () => {
                      if (!window.confirm(`Remove ${missing.total} entries for deleted files? The files themselves are already gone.`)) return;
                      await run('cleanup', adminService.cleanupMissingMedia, 'Cleanup failed');
                      setMissing(null);
                    }}
                  >
                    {busy === 'cleanup' ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Remove {missing.total}
                  </Button>
                </div>
              )
          )}
        </ToolCard>
      </div>

      <section className="bg-white/5 border border-white/10 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <SearchCheck size={22} strokeWidth={1.75} className="text-apple-blue shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-semibold text-white">Unmatched titles</h2>
              <p className="text-sm text-gray-400 mt-0.5">Videos TMDB couldn't identify from the file name. Pick the right title for each.</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={loadUnmatched} disabled={busy === 'unmatched'}>
            <RefreshCw size={14} className={cn(busy === 'unmatched' && 'animate-spin')} /> Refresh
          </Button>
        </div>
        {!unmatched ? (
          <p className="text-sm text-gray-500">Loading...</p>
        ) : unmatched.total === 0 ? (
          <p className="text-sm text-green-400">Every video is matched.</p>
        ) : (
          <>
            <p className="text-sm text-gray-400 mb-3">{unmatched.total} unmatched{unmatched.total > unmatched.items.length ? ` (showing ${unmatched.items.length})` : ''}</p>
            <ul className="divide-y divide-white/5">
              {unmatched.items.map(item => (
                <li key={item._id} className="flex items-center gap-3 py-2.5">
                  {item.type === 'tv'
                    ? <TvIcon size={18} className="text-gray-500 shrink-0" />
                    : <MoviesIcon size={18} className="text-gray-500 shrink-0" />}
                  <span className="flex-1 min-w-0 text-sm text-gray-200 truncate" title={item.path}>{item.filename}</span>
                  <Button size="sm" variant="ghost" onClick={() => setMatching(item)}>Fix match</Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {matching && (
        <MatchDialog
          item={matching}
          onClose={() => setMatching(null)}
          onMatched={() => {
            setNotice({ type: 'success', text: `Matched ${matching.filename}` });
            setMatching(null);
            loadUnmatched();
          }}
        />
      )}
    </div>
  );
};

export default MediaTools;
