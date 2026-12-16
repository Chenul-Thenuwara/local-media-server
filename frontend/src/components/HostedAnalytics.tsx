import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';

// Page views and loading times, for the hosted site only. __HOSTED__ is true only in builds
// made on Vercel (vite.config.ts), so the desktop app doesn't contain this code at all.
const HostedAnalytics = () => (
  <>
    <Analytics />
    <SpeedInsights />
  </>
);

export default HostedAnalytics;
