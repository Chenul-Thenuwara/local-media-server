import { useState } from 'react';
import { Check } from 'lucide-react';
import { ConvertIcon, HistoryIcon, SkipIcon, UpNextIcon, VolumeIcon, type IconType } from '../../../components/icons';
import ProfileTabs from '../../../components/profile/ProfileTabs';
import { cn } from '../../../lib/utils';
import {
  getPlaybackPrefs, setPlaybackPrefs, DEFAULT_PREFS,
  type PlaybackPrefs, type ResumeMode, type QualityMode,
} from '../../../lib/playbackPrefs';

function Choice<T extends string | number>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-3">
      {options.map(o => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'text-left p-3 rounded-xl border transition-colors',
            value === o.value ? 'border-apple-blue/60 bg-apple-blue/10' : 'border-white/10 bg-white/5 hover:bg-white/10'
          )}
        >
          <span className="flex items-center justify-between gap-2 text-sm font-medium text-white">
            {o.label}
            {value === o.value && <Check size={14} className="text-apple-blue shrink-0" aria-hidden="true" />}
          </span>
          {o.hint && <span className="block text-xs text-gray-400 mt-1">{o.hint}</span>}
        </button>
      ))}
    </div>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex items-center justify-between gap-4 p-4 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
      <span>
        <span className="block text-sm font-medium text-white">{label}</span>
        <span className="block text-xs text-gray-400 mt-0.5">{hint}</span>
      </span>
      <input type="checkbox" className="sr-only peer" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span
        aria-hidden="true"
        className="relative shrink-0 w-11 h-6 rounded-full bg-white/15 peer-checked:bg-apple-blue transition-colors after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-apple-blue/60"
      />
    </label>
  );
}

function Section({ icon: Icon, title, hint, children }: { icon: IconType; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6">
      <div className="flex items-start gap-3 mb-5">
        <Icon size={22} strokeWidth={1.75} className="text-apple-blue shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          <p className="text-sm text-gray-400">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

const PlaybackSettings = () => {
  const [prefs, setPrefs] = useState<PlaybackPrefs>(getPlaybackPrefs);
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<PlaybackPrefs>) => {
    setPrefs(setPlaybackPrefs(patch));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div className="p-4 sm:p-8 max-w-4xl mx-auto pb-20">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Playback</h1>
        <p className="text-gray-400 mt-2">How videos play on this device. Saved automatically.</p>
      </div>
      <ProfileTabs />

      <div className="grid gap-6">
        <Section icon={HistoryIcon} title="Continue watching" hint="When you open something you stopped partway through">
          <Choice<ResumeMode>
            label="Resume behaviour"
            value={prefs.resume}
            onChange={v => update({ resume: v })}
            options={[
              { value: 'ask', label: 'Ask me', hint: 'Resume or start over' },
              { value: 'always', label: 'Always resume', hint: 'Pick up where you left off' },
              { value: 'never', label: 'Start over', hint: 'Always from the beginning' },
            ]}
          />
        </Section>

        <Section icon={ConvertIcon} title="Video format" hint="Some files need converting before a browser can play them">
          <Choice<QualityMode>
            label="Video format"
            value={prefs.quality}
            onChange={v => update({ quality: v })}
            options={[
              { value: 'auto', label: 'Automatic', hint: 'Convert only when needed' },
              { value: 'original', label: 'Original file', hint: 'Never convert (may not play)' },
              { value: 'compatible', label: 'Always convert', hint: 'Most compatible, uses server power' },
            ]}
          />
          <p className="text-xs text-gray-500 mt-3">Converting needs Transcoding turned on in Server Settings.</p>
        </Section>

        <Section icon={SkipIcon} title="Skipping" hint="Forward and back buttons, and the arrow keys">
          <Choice<5 | 10 | 15 | 30>
            label="Skip length"
            value={prefs.skipSeconds}
            onChange={v => update({ skipSeconds: v })}
            options={[5, 10, 30].map(n => ({ value: n as 5 | 10 | 30, label: `${n} seconds` }))}
          />
        </Section>

        <Section icon={UpNextIcon} title="Up next" hint="Near the end of a movie or episode">
          <Toggle
            label="Play the next title automatically"
            hint="Starts after a 10 second countdown you can cancel"
            checked={prefs.autoplayNext}
            onChange={v => update({ autoplayNext: v })}
          />
        </Section>

        <Section icon={VolumeIcon} title="Volume" hint="The player's starting volume">
          <Toggle
            label="Remember my volume"
            hint="Otherwise every video starts at full volume"
            checked={prefs.rememberVolume}
            onChange={v => update({ rememberVolume: v })}
          />
        </Section>

        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => update({ ...DEFAULT_PREFS })}
            className="text-sm text-gray-400 hover:text-white underline underline-offset-4"
          >
            Reset to defaults
          </button>
          <span role="status" className={cn('text-sm text-green-400 transition-opacity', saved ? 'opacity-100' : 'opacity-0')}>
            Saved
          </span>
        </div>
      </div>
    </div>
  );
};

export default PlaybackSettings;
