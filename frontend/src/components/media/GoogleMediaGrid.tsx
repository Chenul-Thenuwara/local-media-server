import { useEffect, useState, useCallback, useRef } from 'react';
import { Loader2, Images, ImagePlus, Link2, Unlink, X, Play, AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import api, { getBaseUrl } from '../../lib/api';

// Google Photos via Google's photo picker: you choose photos in Google's own window and
// they show here. (Google no longer lets apps list a whole library.)

interface PickedItem {
  id: string;
  type?: string;
  filename?: string;
  mimeType?: string;
  baseUrl: string;
}

interface GoogleMediaGridProps {
  filter?: 'PHOTO' | 'VIDEO';
}

// Images come through our server, which adds the Google sign-in Google requires
const proxied = (baseUrl: string, size: string) => {
  const params = new URLSearchParams({ u: baseUrl, size, token: localStorage.getItem('token') || '' });
  return `${getBaseUrl()}/google-photos/picker/image?${params}`;
};

const errorOf = (err: unknown, fallback: string) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (err as any)?.response?.data?.error || fallback;

// Google gives poll timing as "5s" / "1800.000s"
const seconds = (value?: string, fallback = 5) => {
  const n = parseFloat(value || '');
  return isFinite(n) && n > 0 ? n : fallback;
};

export function GoogleMediaGrid({ filter }: GoogleMediaGridProps) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [items, setItems] = useState<PickedItem[]>([]);
  const [busy, setBusy] = useState<'connect' | 'picking' | 'loading' | null>(null);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<PickedItem | null>(null);
  const cancelPoll = useRef(false);

  const loadItems = useCallback(async (sessionId: string) => {
    setBusy('loading');
    try {
      const all: PickedItem[] = [];
      let pageToken: string | null = null;
      do {
        const params = new URLSearchParams({ sessionId });
        if (pageToken) params.set('pageToken', pageToken);
        const res = await api.get(`/google-photos/picker/items?${params}`);
        all.push(...res.data.items);
        pageToken = res.data.nextPageToken;
      } while (pageToken && all.length < 2000);
      setItems(all);
      setError('');
    } catch (err) {
      setItems([]);
      setError(errorOf(err, 'Could not load the chosen photos'));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((err as any)?.response?.data?.connected === false) setConnected(false);
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    api.get('/google-photos/status')
      .then(res => {
        setConnected(res.data.connected);
        if (res.data.connected && res.data.sessionId) loadItems(res.data.sessionId);
      })
      .catch(() => setConnected(false));
    return () => { cancelPoll.current = true; };
  }, [loadItems]);

  const connect = async () => {
    setError('');
    setBusy('connect');
    try {
      const res = await api.get('/google-photos/auth/url');
      const width = 450, height = 730;
      const popup = window.open(
        res.data.url, 'Google Login',
        `width=${width},height=${height},top=${window.screen.height / 2 - height / 2},left=${window.screen.width / 2 - width / 2}`
      );
      const timer = setInterval(async () => {
        if (popup && !popup.closed) return;
        clearInterval(timer);
        const status = await api.get('/google-photos/status').catch(() => null);
        setConnected(!!status?.data.connected);
        setBusy(null);
      }, 600);
    } catch (err) {
      setError(errorOf(err, 'Could not start the Google sign-in'));
      setBusy(null);
    }
  };

  const disconnect = async () => {
    if (!window.confirm('Disconnect Google Photos from this account?')) return;
    await api.post('/google-photos/disconnect').catch(() => { /* ignore */ });
    setConnected(false);
    setItems([]);
  };

  const choosePhotos = async () => {
    setError('');
    setBusy('picking');
    cancelPoll.current = false;
    // Open the window first (in the click) so popup blockers allow it
    const picker = window.open('', 'google-photos-picker', 'width=1000,height=760');
    try {
      const { data: session } = await api.post('/google-photos/picker/session');
      // "/autoclose" makes Google close its window once you press Done
      const pickerUrl = `${session.pickerUri.replace(/\/$/, '')}/autoclose`;
      if (picker) picker.location.href = pickerUrl;
      else window.open(pickerUrl, '_blank');

      const interval = seconds(session.pollingConfig?.pollInterval, 4) * 1000;
      const deadline = Date.now() + seconds(session.pollingConfig?.timeoutIn, 1200) * 1000;
      while (!cancelPoll.current && Date.now() < deadline) {
        await new Promise(r => setTimeout(r, interval));
        const { data } = await api.get(`/google-photos/picker/session/${session.id}`);
        if (data.mediaItemsSet) {
          await loadItems(session.id);
          return;
        }
      }
      setError('The picker closed before any photos were chosen.');
    } catch (err) {
      picker?.close();
      setError(errorOf(err, 'Could not open Google Photos'));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((err as any)?.response?.data?.connected === false) setConnected(false);
    } finally {
      setBusy(b => (b === 'picking' ? null : b));
    }
  };

  const shown = items.filter(i =>
    !filter || (filter === 'VIDEO' ? i.type === 'VIDEO' || i.mimeType?.startsWith('video/') : i.type !== 'VIDEO')
  );

  if (connected === null) {
    return (
      <div className="h-64 flex items-center justify-center">
        <Loader2 className="animate-spin text-apple-blue" size={32} />
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center bg-white/5 rounded-2xl border border-white/10">
        <Images size={40} strokeWidth={1.5} className="text-gray-400 mb-4" aria-hidden="true" />
        <h2 className="text-xl font-bold text-white mb-2">Connect Google Photos</h2>
        <p className="text-gray-400 max-w-sm mb-6 text-sm">
          Sign in with Google, then choose the photos you want to see here. Cineora only sees the photos you pick.
        </p>
        {error && <p className="flex items-center gap-2 text-sm text-red-400 mb-4"><AlertCircle size={14} /> {error}</p>}
        <Button onClick={connect} disabled={busy === 'connect'} className="bg-white text-black hover:bg-gray-200">
          {busy === 'connect' ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />} Connect Google Photos
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <Button onClick={choosePhotos} disabled={busy !== null}>
          {busy === 'picking' ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
          {busy === 'picking' ? 'Waiting for your selection...' : items.length ? 'Choose different photos' : 'Choose photos'}
        </Button>
        {busy === 'picking' && (
          <Button variant="ghost" size="sm" onClick={() => { cancelPoll.current = true; setBusy(null); }}>Cancel</Button>
        )}
        <Button variant="ghost" size="sm" onClick={disconnect} className="ml-auto text-gray-400">
          <Unlink size={14} /> Disconnect
        </Button>
      </div>

      {error && <p className="flex items-center gap-2 text-sm text-red-400 mb-4"><AlertCircle size={14} /> {error}</p>}

      {busy === 'loading' ? (
        <div className="h-48 flex items-center justify-center"><Loader2 className="animate-spin text-apple-blue" size={28} /></div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-gray-500 text-center">
          <Images size={40} strokeWidth={1.5} className="mb-4 opacity-50" aria-hidden="true" />
          <p>Press "Choose photos" to pick {filter === 'VIDEO' ? 'videos' : 'photos'} from your Google Photos.</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-1.5 sm:gap-3">
          {shown.map(item => (
            <button
              key={item.id}
              onClick={() => setViewing(item)}
              className="aspect-square rounded-lg overflow-hidden bg-white/5 relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue"
              aria-label={`Open ${item.filename || 'photo'}`}
            >
              <img
                src={proxied(item.baseUrl, 'w400-h400-c')}
                alt={item.filename || ''}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
              {(item.type === 'VIDEO' || item.mimeType?.startsWith('video/')) && (
                <span className="absolute bottom-1.5 right-1.5 bg-black/60 p-1 rounded-full"><Play size={12} fill="currentColor" /></span>
              )}
            </button>
          ))}
        </div>
      )}

      {viewing && (
        <div className="fixed inset-0 z-[80] bg-black/95 flex items-center justify-center p-4" onClick={() => setViewing(null)}>
          <button onClick={() => setViewing(null)} aria-label="Close" className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white">
            <X size={20} />
          </button>
          {viewing.type === 'VIDEO' || viewing.mimeType?.startsWith('video/') ? (
            <video src={proxied(viewing.baseUrl, 'dv')} controls autoPlay className="max-w-full max-h-full" onClick={e => e.stopPropagation()} />
          ) : (
            <img src={proxied(viewing.baseUrl, 'w2048-h2048')} alt={viewing.filename || ''} className="max-w-full max-h-full object-contain" onClick={e => e.stopPropagation()} />
          )}
        </div>
      )}
    </div>
  );
}
