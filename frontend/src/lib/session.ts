// "Remember me" off: the sign-in lasts only while the browser is open.
//
// The app keeps its session in localStorage, which survives restarts. For a session-only
// sign-in we also mark the browser session in sessionStorage; on start-up a missing mark
// means the browser was closed, unless another open tab of the app still has the session
// (a new tab starts with empty sessionStorage), which we ask over a BroadcastChannel.

const SESSION_ONLY = 'sessionOnly';
const ALIVE = 'sessionAlive';
const CHANNEL = 'cineora-session';

export function markSignIn(remember: boolean) {
  if (remember) {
    localStorage.removeItem(SESSION_ONLY);
  } else {
    localStorage.setItem(SESSION_ONLY, '1');
    sessionStorage.setItem(ALIVE, '1');
  }
}

const clearSession = () => {
  ['token', 'user', 'tunnelUrl', SESSION_ONLY].forEach(k => localStorage.removeItem(k));
};

const askOtherTabs = (timeoutMs: number) =>
  new Promise<boolean>((resolve) => {
    if (typeof BroadcastChannel === 'undefined') return resolve(false);
    const channel = new BroadcastChannel(CHANNEL);
    const timer = setTimeout(() => { channel.close(); resolve(false); }, timeoutMs);
    channel.onmessage = (e) => {
      if (e.data === 'alive') {
        clearTimeout(timer);
        channel.close();
        resolve(true);
      }
    };
    channel.postMessage('ping');
  });

// Answer other tabs while this tab holds a live session-only sign-in
const answerOtherTabs = () => {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e) => {
    if (e.data === 'ping' && sessionStorage.getItem(ALIVE) && localStorage.getItem('token')) {
      channel.postMessage('alive');
    }
  };
};

// Run before the app renders
export async function restoreSession() {
  answerOtherTabs();
  if (!localStorage.getItem(SESSION_ONLY) || sessionStorage.getItem(ALIVE)) return;
  if (await askOtherTabs(300)) {
    sessionStorage.setItem(ALIVE, '1');
  } else {
    clearSession(); // the browser was closed since a session-only sign-in
  }
}
