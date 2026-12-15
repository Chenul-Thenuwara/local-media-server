import { useEffect, useState } from 'react';
import { Server, Monitor, Pencil, Trash2, Check, X, Loader2, AlertCircle, LogOut } from 'lucide-react';
import api, { getTunnelUrl } from '../../../lib/api';
import { getDesktop } from '../../../lib/desktop';
import ProfileTabs from '../../../components/profile/ProfileTabs';
import RemoteAccessCard from '../../../components/profile/RemoteAccessCard';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../lib/utils';

interface Device {
  deviceId: string;
  name: string;
  lastSeen?: string;
  online: boolean;
  remoteAccess?: boolean; // missing from servers older than 1.0.1
  isThisServer: boolean;
  libraries: number;
}

const timeAgo = (iso?: string) => {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
};

// What this browser is, for the "This device" card
const describeBrowser = () => {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
};

const DeviceSettings = () => {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const isAdmin = (() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}').role === 'admin'; } catch { return false; }
  })();
  const connectedVia = getTunnelUrl();

  const load = () => {
    api.get('/devices')
      .then(res => { setDevices(res.data); setError(''); })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .catch(err => setError((err as any)?.response?.data?.message || 'Could not load your servers'));
  };
  useEffect(load, []);

  const rename = async (deviceId: string) => {
    setBusy(deviceId);
    try {
      const res = await api.patch(`/devices/${encodeURIComponent(deviceId)}`, { name });
      setDevices(prev => prev?.map(d => (d.deviceId === deviceId ? res.data : d)) || null);
      setEditing(null);
    } catch (err) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setError((err as any)?.response?.data?.message || 'Could not rename');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (device: Device) => {
    if (!window.confirm(`Forget "${device.name}"? It reappears if that computer runs the app again with your libraries.`)) return;
    setBusy(device.deviceId);
    try {
      await api.delete(`/devices/${encodeURIComponent(device.deviceId)}`);
      setDevices(prev => prev?.filter(d => d.deviceId !== device.deviceId) || null);
    } catch (err) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setError((err as any)?.response?.data?.message || 'Could not remove');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="p-4 sm:p-8 max-w-4xl mx-auto pb-20">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Devices</h1>
        <p className="text-gray-400 mt-2">The computers running your media server, and this device.</p>
      </div>
      <ProfileTabs />

      {error && <p className="flex items-center gap-2 text-sm text-red-400 mb-4"><AlertCircle size={14} /> {error}</p>}

      <RemoteAccessCard />

      <section className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 mb-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white mb-4">
          <Server size={20} strokeWidth={1.75} className="text-apple-blue" aria-hidden="true" /> Media servers
        </h2>
        {!devices ? (
          !error && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 size={14} className="animate-spin" /> Loading...</p>
        ) : devices.length === 0 ? (
          <p className="text-sm text-gray-400">No servers yet. Install the desktop app on the computer with your media and add a library.</p>
        ) : (
          <ul className="space-y-3">
            {devices.map(d => (
              <li key={d.deviceId} className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-black/20 border border-white/5">
                <span
                  className={cn('w-2.5 h-2.5 rounded-full shrink-0', d.online ? 'bg-green-400' : 'bg-gray-600')}
                  aria-label={d.online ? 'Online' : 'Offline'}
                />
                <div className="flex-1 min-w-[180px]">
                  {editing === d.deviceId ? (
                    <form onSubmit={e => { e.preventDefault(); rename(d.deviceId); }} className="flex gap-2">
                      <label htmlFor={`name-${d.deviceId}`} className="sr-only">Server name</label>
                      <input
                        id={`name-${d.deviceId}`}
                        autoFocus
                        maxLength={60}
                        value={name}
                        onChange={e => setName(e.target.value)}
                        className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-base sm:text-sm text-white focus:outline-none focus:border-apple-blue/60"
                      />
                      <button type="submit" aria-label="Save name" disabled={busy === d.deviceId} className="p-1.5 text-green-400 hover:bg-white/10 rounded-lg"><Check size={16} /></button>
                      <button type="button" aria-label="Cancel" onClick={() => setEditing(null)} className="p-1.5 text-gray-400 hover:bg-white/10 rounded-lg"><X size={16} /></button>
                    </form>
                  ) : (
                    <p className="font-medium text-white truncate">
                      {d.name}
                      {d.isThisServer && <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-apple-blue">Connected</span>}
                    </p>
                  )}
                  <p className="text-xs text-gray-500 mt-0.5">
                    {d.online ? 'Online' : `Last seen ${timeAgo(d.lastSeen)}`} · {d.libraries} {d.libraries === 1 ? 'library' : 'libraries'}
                    {d.remoteAccess !== undefined && !(d.isThisServer && getDesktop()) && ` · Remote access ${d.remoteAccess ? 'on' : 'off'}`}
                  </p>
                </div>
                {isAdmin && editing !== d.deviceId && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(d.deviceId); setName(d.name); }} aria-label={`Rename ${d.name}`}>
                      <Pencil size={14} /> Rename
                    </Button>
                    {!d.isThisServer && (
                      <Button variant="ghost" size="sm" onClick={() => remove(d)} disabled={busy === d.deviceId} className="text-red-300 hover:text-red-200" aria-label={`Forget ${d.name}`}>
                        <Trash2 size={14} /> Forget
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white mb-4">
          <Monitor size={20} strokeWidth={1.75} className="text-apple-blue" aria-hidden="true" /> This device
        </h2>
        <p className="text-sm text-white">{describeBrowser()}</p>
        <p className="text-xs text-gray-500 mt-1">
          {connectedVia ? `Connected to your server remotely through ${new URL(connectedVia).host}` : 'Connected directly to the server'}
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="mt-4 text-red-300 hover:text-red-200"
          onClick={() => { localStorage.clear(); sessionStorage.clear(); window.location.href = '/login'; }}
        >
          <LogOut size={14} /> Sign out on this device
        </Button>
      </section>
    </div>
  );
};

export default DeviceSettings;
