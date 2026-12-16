import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Globe, AlertTriangle } from 'lucide-react';
import { GaugeIcon, LibraryIcon, LogsIcon, MoviesIcon, ProfilesIcon, ServerIcon, SettingsIcon, TidyIcon, TvIcon } from '../../components/icons';
import { Link } from 'react-router-dom';
import { adminService } from '../../services/adminService';

const AdminDashboard = () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const data = await adminService.getStats();
        setStats(data);
        setLoadFailed(false);
      } catch (error) {
        console.error('Failed to fetch admin stats', error);
        // Keep the last good numbers on screen; say the server can't be reached
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();

    // Poll for real-time updates every 5 seconds
    const interval = setInterval(fetchStats, 5000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return <div className="p-8 text-white">Loading dashboard...</div>;
  }

  const issues: string[] = stats?.healthIssues || [];
  const healthy = !loadFailed && issues.length === 0;

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-apple-blue to-purple-500 bg-clip-text text-transparent tracking-wide">
            Cineora Admin
          </h1>
          <p className="text-gray-400 mt-1">System overview and management</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {stats?.localIp && (
            <div className="flex items-center gap-2 px-4 py-2 bg-blue-500/10 rounded-full border border-blue-500/20 text-sm text-blue-400">
              <Globe size={14} />
              <span className="font-mono">{stats.localIp}:{window.location.port}</span>
            </div>
          )}
          <div
            role="status"
            className={`flex items-center gap-2 px-4 py-2 bg-white/5 rounded-full border border-white/10 text-sm whitespace-nowrap ${healthy ? 'text-green-400' : 'text-amber-400'}`}
          >
            <div className={`w-2 h-2 rounded-full ${healthy ? 'bg-green-500 animate-pulse' : 'bg-amber-500'}`} />
            {loadFailed ? "Can't reach the server" : stats?.systemHealth}
          </div>
        </div>
      </div>

      {!loadFailed && issues.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
          <p className="flex items-center gap-2 text-sm font-medium text-amber-300 mb-2">
            <AlertTriangle size={16} aria-hidden="true" /> Needs attention
          </p>
          <ul className="list-disc pl-6 space-y-1 text-sm text-amber-100/80">
            {issues.map(issue => <li key={issue}>{issue}</li>)}
          </ul>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 sm:gap-6">
        <StatCard
          title="Total Users"
          value={stats?.users || 0}
          trend="Active"
          icon={ProfilesIcon}
          color="blue"
        />
        <StatCard
          title="Now Playing"
          value={stats?.activeStreams || 0}
          trend={stats?.transcoding ? `${stats.transcoding} converting` : 'Streams'}
          icon={TvIcon}
          color="sky"
        />
        <StatCard
          title="Storage Used"
          value={stats?.storage || "0 GB"}
          trend="Total"
          icon={ServerIcon}
          color="purple"
        />
        <StatCard
          title="RAM Usage"
          value={`${stats?.ramUsage || 0} GB`}
          trend={`of ${stats?.ramTotal || 0} GB`}
          icon={GaugeIcon}
          color="orange"
        />
        <StatCard
          title="Media Items"
          value={stats?.mediaItems || 0}
          trend={`${stats?.movies || 0} Movies, ${stats?.tvShows || 0} TV`}
          icon={MoviesIcon}
          color="pink"
        />
        <StatCard
          title="Libraries"
          value={stats?.libraries || 0}
          trend="Connected"
          icon={LibraryIcon}
          color="emerald"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Quick Actions */}
        <div className="lg:col-span-2 space-y-6">
          <h2 className="text-xl font-semibold text-white/90">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ActionCard
              to="/admin/users"
              title="User Management"
              description="Manage access, roles, and permissions"
              icon={ProfilesIcon}
              gradient="from-blue-500/20 to-cyan-500/20"
            />
            <ActionCard
              to="/admin/libraries"
              title="Media Libraries"
              description="Manage content, paths, and scans"
              icon={MoviesIcon}
              gradient="from-purple-500/20 to-pink-500/20"
            />
            <ActionCard
              to="/admin/settings"
              title="Server Settings"
              description="Configure network, transcoding, and system"
              icon={SettingsIcon}
              gradient="from-emerald-500/20 to-green-500/20"
            />
            <ActionCard
              to="/admin/tools"
              title="Media Tools"
              description="Fix matches, rescan, clean up deleted files"
              icon={TidyIcon}
              gradient="from-sky-500/20 to-indigo-500/20"
            />
            <ActionCard
              to="/admin/logs"
              title="System Logs"
              description="View error logs and activity history"
              icon={LogsIcon}
              gradient="from-orange-500/20 to-red-500/20"
            />
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white/5 rounded-2xl border border-white/10 p-6 backdrop-blur-xl">
          <h2 className="text-xl font-semibold text-white/90 mb-6">Active Libraries</h2>
          <div className="space-y-6">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {stats?.recentActivity?.map((activity: any, i: number) => (
              <ActivityItem
                key={i}
                icon={activity.type === 'movies' ? MoviesIcon : LibraryIcon}
                color="text-green-400"
                title={activity.title}
                time={activity.time}
              />
            ))}
            {!stats?.recentActivity?.length && (
              <p className="text-gray-500 text-sm">No libraries found.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// Fixed class names: Tailwind only ships classes it can see in the source, so
// template-built ones like `bg-${color}-500/20` silently had no colour
const STAT_COLORS: Record<string, { icon: string; glow: string }> = {
  blue: { icon: 'text-blue-400', glow: 'bg-blue-500/10' },
  purple: { icon: 'text-purple-400', glow: 'bg-purple-500/10' },
  orange: { icon: 'text-orange-400', glow: 'bg-orange-500/10' },
  pink: { icon: 'text-pink-400', glow: 'bg-pink-500/10' },
  emerald: { icon: 'text-emerald-400', glow: 'bg-emerald-500/10' },
  sky: { icon: 'text-sky-400', glow: 'bg-sky-500/10' },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const StatCard = ({ title, value, trend, icon: Icon, color }: any) => {
  const c = STAT_COLORS[color] || STAT_COLORS.blue;
  return (
    <motion.div
      whileHover={{ y: -2 }}
      className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-sm relative overflow-hidden"
    >
      <div className={`absolute -right-4 -top-4 w-24 h-24 rounded-full blur-2xl ${c.glow}`} />
      <div className="flex justify-between items-start gap-2 mb-4 relative z-10">
        <Icon size={22} strokeWidth={1.75} className={`shrink-0 ${c.icon}`} aria-hidden="true" />
        <span className="text-xs font-medium text-gray-300 bg-white/5 px-2 py-1 rounded-lg whitespace-nowrap truncate">
          {trend}
        </span>
      </div>
      <div className="relative z-10">
        <h3 className="text-gray-400 text-sm font-medium">{title}</h3>
        <p className="text-2xl font-bold text-white mt-1 truncate">{value}</p>
      </div>
    </motion.div>
  );
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ActionCard = ({ to, title, description, icon: Icon, gradient }: any) => (
  <Link to={to}>
    <motion.div
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="group relative overflow-hidden rounded-2xl border border-white/10 p-5 sm:p-6 h-full transition-all duration-300 hover:border-white/20"
    >
      <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-0 group-hover:opacity-100 transition-opacity`} />
      <div className="relative z-10 flex items-start gap-4">
        <Icon size={24} strokeWidth={1.75} className="text-white shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="font-semibold text-white text-lg">{title}</h3>
          <p className="text-gray-400 text-sm mt-1">{description}</p>
        </div>
      </div>
    </motion.div>
  </Link>
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ActivityItem = ({ icon: Icon, color, title, time }: any) => (
  <div className="flex items-start gap-3">
    <div className={`mt-1 ${color}`}>
      <Icon size={16} />
    </div>
    <div>
      <p className="text-sm text-gray-200 font-medium">{title}</p>
      <p className="text-xs text-gray-500">{time}</p>
    </div>
  </div>
);

export default AdminDashboard;
