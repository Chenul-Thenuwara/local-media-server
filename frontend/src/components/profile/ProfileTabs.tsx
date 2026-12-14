import { NavLink } from 'react-router-dom';
import { UserRound, MonitorPlay, MonitorSmartphone } from 'lucide-react';
import { cn } from '../../lib/utils';

const TABS = [
  { to: '/profile/account', label: 'Account', icon: UserRound },
  { to: '/profile/playback', label: 'Playback', icon: MonitorPlay },
  { to: '/profile/devices', label: 'Devices', icon: MonitorSmartphone },
];

// Switches between the profile pages (they had no links to each other)
export default function ProfileTabs() {
  return (
    <nav aria-label="Profile settings" className="flex gap-1 p-1 mb-8 bg-white/5 border border-white/10 rounded-xl w-full sm:w-fit overflow-x-auto scrollbar-hide">
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => cn(
            'flex flex-1 sm:flex-none items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors',
            isActive ? 'bg-apple-blue text-white shadow' : 'text-gray-400 hover:text-white hover:bg-white/5'
          )}
        >
          <Icon size={16} aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
