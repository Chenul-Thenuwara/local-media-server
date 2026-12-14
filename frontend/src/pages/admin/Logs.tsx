import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Trash2, Pause, Play, AlertTriangle, AlertCircle, Info, Search } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/utils';

interface LogEntry {
  id: number;
  time: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

const LEVELS = [
  { value: '', label: 'All' },
  { value: 'warn', label: 'Warnings' },
  { value: 'error', label: 'Errors' },
];

const levelStyle = {
  info: { icon: Info, className: 'text-gray-400' },
  warn: { icon: AlertTriangle, className: 'text-amber-400' },
  error: { icon: AlertCircle, className: 'text-red-400' },
};

const MAX_SHOWN = 1000;

const ServerLogs = () => {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [level, setLevel] = useState('');
  const [search, setSearch] = useState('');
  const [live, setLive] = useState(true);
  const [error, setError] = useState('');
  const lastId = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (reset = false) => {
    try {
      const data: LogEntry[] = await adminService.getLogs({
        level,
        search: search.trim() || undefined,
        after: reset ? 0 : lastId.current,
      });
      setError('');
      if (data.length) lastId.current = data[data.length - 1].id;
      setEntries(prev => (reset ? data : [...prev, ...data]).slice(-MAX_SHOWN));
    } catch (err) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setError((err as any)?.response?.data?.message || 'Could not load logs');
    }
  }, [level, search]);

  // Reload from scratch when the filters change
  useEffect(() => {
    lastId.current = 0;
    const t = setTimeout(() => load(true), 250);
    return () => clearTimeout(t);
  }, [load]);

  // Live: fetch new lines every few seconds
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => load(false), 4000);
    return () => clearInterval(t);
  }, [live, load]);

  // Follow new lines when already at the bottom
  useEffect(() => {
    const el = listRef.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 80) el.scrollTop = el.scrollHeight;
  }, [entries]);

  const clear = async () => {
    if (!window.confirm('Clear the log history kept by the server?')) return;
    await adminService.clearLogs().catch(() => { /* shown on next load */ });
    lastId.current = 0;
    setEntries([]);
  };

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto h-full flex flex-col">
      <div className="mb-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Logs</h1>
        <p className="text-gray-400 mt-2">Recent activity from this server: scans, playback, errors. Keys and tokens are hidden.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div role="radiogroup" aria-label="Level" className="flex gap-1 p-1 bg-white/5 border border-white/10 rounded-xl">
          {LEVELS.map(l => (
            <button
              key={l.value}
              role="radio"
              aria-checked={level === l.value}
              onClick={() => setLevel(l.value)}
              className={cn('px-3 py-1.5 rounded-lg text-sm whitespace-nowrap', level === l.value ? 'bg-apple-blue text-white' : 'text-gray-400 hover:text-white')}
            >
              {l.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[160px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" aria-hidden="true" />
          <label htmlFor="log-search" className="sr-only">Search logs</label>
          <input
            id="log-search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search"
            className="w-full bg-white/5 border border-white/10 rounded-xl py-2 pl-9 pr-3 text-base sm:text-sm text-white focus:outline-none focus:border-apple-blue/60"
          />
        </div>
        <Button variant="ghost" size="sm" onClick={() => setLive(v => !v)} aria-pressed={live}>
          {live ? <Pause size={14} /> : <Play size={14} />} {live ? 'Pause' : 'Live'}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => load(true)}><RefreshCw size={14} /> Refresh</Button>
        <Button variant="ghost" size="sm" onClick={clear} className="text-red-300 hover:text-red-200"><Trash2 size={14} /> Clear</Button>
      </div>

      {error && <p className="flex items-center gap-2 text-sm text-red-400 mb-3"><AlertCircle size={14} /> {error}</p>}

      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        className="flex-1 min-h-[300px] overflow-auto bg-black/40 border border-white/10 rounded-2xl p-3 font-mono text-xs leading-relaxed"
      >
        {entries.length === 0 ? (
          <p className="text-gray-500 p-2 font-sans text-sm">No log lines{level || search ? ' match these filters' : ' yet'}.</p>
        ) : entries.map(e => {
          const { icon: Icon, className } = levelStyle[e.level];
          return (
            <div key={e.id} className="flex gap-2 py-0.5 hover:bg-white/5 rounded px-1">
              <span className="text-gray-600 shrink-0 tabular-nums">{new Date(e.time).toLocaleTimeString()}</span>
              <Icon size={12} className={cn('shrink-0 mt-0.5', className)} aria-label={e.level} />
              <span className={cn('whitespace-pre-wrap break-all', e.level === 'info' ? 'text-gray-300' : className)}>{e.message}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ServerLogs;
