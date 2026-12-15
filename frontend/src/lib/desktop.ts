// The desktop app's own window (desktop/preload.js). Undefined in every browser, so only
// someone at the computer running the server can switch remote access.

export interface RemoteAccessState {
  enabled: boolean;
  url: string | null; // the public address once it is open
}

interface CineoraDesktop {
  remoteAccess: {
    get: () => Promise<RemoteAccessState>;
    set: (enabled: boolean) => Promise<RemoteAccessState>;
  };
}

declare global {
  interface Window {
    cineoraDesktop?: CineoraDesktop;
  }
}

export const getDesktop = () => window.cineoraDesktop;
