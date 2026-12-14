import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Save, Server, Cpu, Activity, ShieldAlert, Globe } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

const ServerSettings = () => {
  const [settings, setSettings] = useState({
    serverName: '',
    transcodingEnabled: true,
    hardwareAcceleration: false,
    maintenanceMode: false,
    language: 'en-US'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const data = await adminService.getSettings();
      setSettings(data);
    } catch (err) {
      console.error(err);
      setMessage({ type: 'error', text: 'Failed to load settings' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const updated = await adminService.updateSettings(settings);
      setSettings(updated);
      // The sidebar and page title show the server name
      window.dispatchEvent(new CustomEvent('server-settings-updated', { detail: updated }));
      setMessage({ type: 'success', text: 'Settings saved' });
    } catch (err) {
      console.error(err);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setMessage({ type: 'error', text: (err as any)?.response?.data?.message || 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-white">Loading configuration...</div>;

  return (
    <div className="p-4 sm:p-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2">Server Settings</h1>
        <p className="text-gray-400">Configure core system preferences and performance options.</p>
      </div>

      {message && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-4 rounded-xl mb-6 ${message.type === 'success'
              ? 'bg-green-500/10 text-green-400 border border-green-500/20'
              : 'bg-red-500/10 text-red-400 border border-red-500/20'
            }`}
        >
          {message.text}
        </motion.div>
      )}

      <form onSubmit={handleSave} className="space-y-8">

        {/* General Settings */}
        <section className="bg-[#1a1a1a] border border-white/10 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <Server size={24} strokeWidth={1.75} className="text-blue-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-semibold text-white">General</h2>
              <p className="text-sm text-gray-400">How your server appears, and the language for titles and descriptions.</p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="server-name" className="text-sm font-medium text-gray-300">Server Name</label>
              <Input
                id="server-name"
                maxLength={60}
                value={settings.serverName}
                onChange={(e) => setSettings({ ...settings, serverName: e.target.value })}
                className="bg-black/30 border-white/10"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="server-language" className="text-sm font-medium text-gray-300">Language</label>
              <div className="relative">
                <Globe size={16} className="absolute left-3 top-3 text-gray-500" />
                <select
                  id="server-language"
                  value={settings.language}
                  onChange={(e) => setSettings({ ...settings, language: e.target.value })}
                  className="w-full bg-black/30 border border-white/10 rounded-xl py-2 pl-10 pr-4 text-white focus:outline-none focus:border-apple-blue"
                >
                  <option value="en-US">English (United States)</option>
                  <option value="es-ES">Spanish (Spain)</option>
                  <option value="fr-FR">French (France)</option>
                  <option value="de-DE">German (Germany)</option>
                </select>
              </div>
              <p className="text-xs text-gray-500">Movie and TV details from TMDB. Rescan a library to update its titles.</p>
            </div>
          </div>
        </section>

        {/* Transcoding Settings */}
        <section className="bg-[#1a1a1a] border border-white/10 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <Cpu size={24} strokeWidth={1.75} className="text-purple-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-semibold text-white">Transcoding</h2>
              <p className="text-sm text-gray-400">Convert videos your browser can't play, while you watch.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 p-4 bg-white/5 rounded-xl">
              <div className="flex items-center gap-3">
                <Activity size={20} className="text-gray-400" />
                <div>
                  <p className="text-white font-medium">Enable Transcoding</p>
                  <p className="text-xs text-gray-400">Plays files with formats like HEVC, AVI or DTS/AC3 audio by converting them to H.264 + AAC.</p>
                </div>
              </div>
              <Toggle
                label="Enable transcoding"
                checked={settings.transcodingEnabled}
                onChange={(v) => setSettings({ ...settings, transcodingEnabled: v })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 p-4 bg-white/5 rounded-xl">
              <div className="flex items-center gap-3">
                <Cpu size={20} className="text-gray-400" />
                <div>
                  <p className="text-white font-medium">Hardware Acceleration</p>
                  <p className="text-xs text-gray-400">Decode on the graphics card when one is available; uses less CPU while converting.</p>
                </div>
              </div>
              <Toggle
                label="Hardware acceleration"
                checked={settings.hardwareAcceleration}
                onChange={(v) => setSettings({ ...settings, hardwareAcceleration: v })}
              />
            </div>
          </div>
        </section>

        {/* Advanced / Maintenance */}
        <section className="bg-[#1a1a1a] border border-white/10 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <ShieldAlert size={24} strokeWidth={1.75} className="text-red-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-semibold text-white">Maintenance</h2>
              <p className="text-sm text-gray-400">System availability control.</p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 p-4 bg-red-500/5 border border-red-500/10 rounded-xl">
            <div className="flex items-center gap-3">
              <ShieldAlert size={20} className="text-red-400" />
              <div>
                <p className="text-red-200 font-medium">Maintenance Mode</p>
                <p className="text-xs text-red-400/70">Only admins can use the server. Everyone else sees a maintenance message.</p>
              </div>
            </div>
            <Toggle
              label="Maintenance mode"
              checked={settings.maintenanceMode}
              onChange={(v) => setSettings({ ...settings, maintenanceMode: v })}
              variant="danger"
            />
          </div>
        </section>

        <div className="flex justify-end pt-4">
          <Button type="submit" disabled={saving} className="bg-apple-blue hover:bg-blue-600 px-8">
            <Save size={18} />
            Save Changes
          </Button>
        </div>
      </form>
    </div>
  );
};

// Simple Toggle Component
const Toggle = ({ checked, onChange, label, variant = 'primary' }: { checked: boolean, onChange: (v: boolean) => void, label: string, variant?: 'primary' | 'danger' }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`w-12 h-6 shrink-0 rounded-full transition-colors relative ${checked
        ? (variant === 'danger' ? 'bg-red-500' : 'bg-apple-blue')
        : 'bg-white/20'
      }`}
  >
    <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all transform ${checked ? 'left-7' : 'left-1'
      }`} />
  </button>
);

export default ServerSettings;
