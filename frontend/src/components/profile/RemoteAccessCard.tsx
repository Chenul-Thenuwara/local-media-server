import { useEffect, useState } from 'react';
import { Globe, Loader2, AlertCircle } from 'lucide-react';
import { getDesktop, type RemoteAccessState } from '../../lib/desktop';
import { cn } from '../../lib/utils';

// Turns this computer's public address on and off. Shown only in the desktop app's window.
const RemoteAccessCard = () => {
  const remoteAccess = getDesktop()?.remoteAccess;
  const [state, setState] = useState<RemoteAccessState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const connecting = !!state?.enabled && !state.url;

  useEffect(() => {
    if (!remoteAccess) return;
    const refresh = () => remoteAccess.get().then(setState).catch(() => setError('Could not read the remote access setting'));
    refresh();
    // The address arrives a moment after switching on, and can change if the connection drops
    const timer = setInterval(refresh, connecting ? 2000 : 15000);
    return () => clearInterval(timer);
  }, [remoteAccess, connecting]);

  if (!remoteAccess) return null;

  const toggle = async () => {
    if (!state) return;
    setSaving(true);
    setError('');
    try {
      setState(await remoteAccess.set(!state.enabled));
    } catch {
      setError('Could not save the remote access setting');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 mb-6">
      <div className="flex items-start justify-between gap-4">
        <h2 id="remote-access-title" className="flex items-center gap-2 text-lg font-semibold text-white">
          <Globe size={20} strokeWidth={1.75} className="text-apple-blue" aria-hidden="true" /> Remote access
        </h2>
        <button
          type="button"
          role="switch"
          aria-checked={!!state?.enabled}
          aria-labelledby="remote-access-title"
          aria-describedby="remote-access-about"
          disabled={!state || saving}
          onClick={toggle}
          className={cn(
            'relative w-11 h-6 rounded-full shrink-0 transition-colors disabled:opacity-50',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue focus-visible:ring-offset-2 focus-visible:ring-offset-black',
            state?.enabled ? 'bg-apple-blue' : 'bg-white/20'
          )}
        >
          <span className={cn('absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform', state?.enabled && 'translate-x-5')} />
        </button>
      </div>
      <p id="remote-access-about" className="text-sm text-gray-400 mt-3">
        Lets you sign in on the Cineora website and watch away from home. It gives this computer a public web address
        through a free service called localtunnel: anyone who has the address can reach your sign-in page, and what you
        stream over it passes through localtunnel's servers. Your home network works without it.
      </p>
      <div className="text-sm mt-3" aria-live="polite">
        {error ? (
          <p className="flex items-center gap-2 text-red-400"><AlertCircle size={14} /> {error}</p>
        ) : state?.url ? (
          <p className="text-gray-300">On at <span className="text-white break-all">{state.url}</span></p>
        ) : connecting ? (
          <p className="flex items-center gap-2 text-gray-400"><Loader2 size={14} className="animate-spin" /> Connecting...</p>
        ) : state ? (
          <p className="text-gray-300">Off. This computer has no public address.</p>
        ) : null}
      </div>
    </section>
  );
};

export default RemoteAccessCard;
