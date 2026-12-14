import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Library, Check, AlertCircle, Film, Tv, Music, Image, Folder } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface AdminLibrary {
  _id: string;
  name: string;
  path: string;
  type: string;
}

interface LibraryAccessModalProps {
  profileName: string;
  libraries: AdminLibrary[];
  // The profile's saved permissions.libraries (empty = every library)
  selectedIds: string[];
  onClose: () => void;
  onSave: (libraryIds: string[]) => Promise<void>;
}

const typeIcon = (type: string) => {
  switch (type) {
    case 'movie': return Film;
    case 'tv': return Tv;
    case 'music': return Music;
    case 'photo': return Image;
    default: return Folder;
  }
};

const LibraryAccessModal = ({ profileName, libraries, selectedIds, onClose, onSave }: LibraryAccessModalProps) => {
  // Ids of libraries that no longer exist are ignored: only current libraries can be ticked
  const currentIds = libraries.map(l => l._id);
  const initialSelected = selectedIds.filter(id => currentIds.includes(id));

  const [mode, setMode] = useState<'all' | 'some'>(selectedIds.length === 0 ? 'all' : 'some');
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggle = (id: string) => {
    setError('');
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  // "Only selected" with nothing ticked would save an empty list, which means "all libraries"
  const canSave = mode === 'all' || selected.length > 0;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setError('');
    try {
      await onSave(mode === 'all' ? [] : selected);
      onClose();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save library access');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
        onMouseDown={e => { if (e.target === e.currentTarget && !saving) onClose(); }}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="library-access-title"
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2, ease: [0.25, 1, 0.5, 1] }}
          className="bg-[#0d0d0d] border border-white/10 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-white/8">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 shrink-0 rounded-2xl bg-apple-blue/15 flex items-center justify-center">
                <Library size={18} className="text-apple-blue" />
              </div>
              <div className="min-w-0">
                <h2 id="library-access-title" className="text-base font-bold text-white leading-tight">Library Access</h2>
                <p className="text-xs text-gray-500 leading-none mt-0.5 truncate">What {profileName} can see</p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={saving}
              aria-label="Close"
              className="w-8 h-8 flex items-center justify-center rounded-xl text-gray-500 hover:text-white hover:bg-white/8 transition-all"
            >
              <X size={16} />
            </button>
          </div>

          <div className="p-6 space-y-4">
            {error && (
              <div className="flex items-center gap-2.5 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-400 text-sm">
                <AlertCircle size={14} className="shrink-0" />
                {error}
              </div>
            )}

            {/* Mode */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-white/5 rounded-2xl border border-white/10" role="radiogroup">
              {([['all', 'All libraries'], ['some', 'Only selected']] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  onClick={() => { setMode(value); setError(''); }}
                  className={cn(
                    'py-2 rounded-xl text-sm font-medium transition-all',
                    mode === value ? 'bg-apple-blue text-white shadow' : 'text-gray-400 hover:text-white'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === 'all' ? (
              <p className="text-sm text-gray-400 leading-relaxed">
                {profileName} can browse every library on this server, including ones you add later.
              </p>
            ) : libraries.length === 0 ? (
              <p className="text-sm text-gray-400">There are no libraries on this server yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {libraries.map(lib => {
                  const Icon = typeIcon(lib.type);
                  const checked = selected.includes(lib._id);
                  return (
                    <label
                      key={lib._id}
                      className={cn(
                        'flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all',
                        checked ? 'border-apple-blue/40 bg-apple-blue/10' : 'border-white/10 bg-white/5 hover:bg-white/10'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(lib._id)}
                        className="sr-only"
                      />
                      <div className="w-9 h-9 shrink-0 rounded-xl bg-white/5 flex items-center justify-center">
                        <Icon size={16} className="text-gray-300" />
                      </div>
                      <div className="flex-1 min-w-0 text-left">
                        <p className="text-sm font-medium text-white truncate">{lib.name}</p>
                        <p className="text-xs text-gray-500 truncate" title={lib.path}>{lib.path}</p>
                      </div>
                      <div
                        aria-hidden="true"
                        className={cn(
                          'w-5 h-5 shrink-0 rounded-md border flex items-center justify-center transition-all',
                          checked ? 'bg-apple-blue border-apple-blue' : 'border-white/20'
                        )}
                      >
                        {checked && <Check size={12} strokeWidth={3} className="text-white" />}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {mode === 'some' && libraries.length > 0 && !canSave && (
              <p className="text-xs text-amber-400/90">Pick at least one library.</p>
            )}

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/6">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-5 py-2.5 text-sm font-medium text-gray-400 hover:text-white hover:bg-white/8 rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !canSave}
                className="flex items-center gap-2 px-6 py-2.5 rounded-2xl text-sm font-semibold transition-all shadow-lg bg-apple-blue hover:bg-blue-600 active:scale-95 text-white shadow-apple-blue/25 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
              >
                {saving ? (
                  <><span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Saving…</>
                ) : 'Save'}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default LibraryAccessModal;
