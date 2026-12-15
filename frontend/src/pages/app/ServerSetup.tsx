import { Download } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout';

const REPO_URL = 'https://github.com/Chenul-Thenuwara/local-media-server';

const steps = [
  { title: 'Install the desktop app', text: 'Use the Windows computer that has your movies, shows, music and photos.' },
  { title: 'Sign in there and add a library', text: 'Use the same email and password as here.' },
  { title: 'Turn on remote access', text: 'It is in the desktop app under Profile > Devices.' },
  { title: 'Sign in here again', text: 'This website then connects to your server.' },
];

// Shown on the hosted site to a signed-in account without a server (components/auth/ServerRoute.tsx)
export default function ServerSetup() {
  // Signing in is what looks up the account's server
  const signInAgain = () => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.href = '/login';
  };

  return (
    <AuthLayout title="Set up your server" subtitle="You're signed in. Cineora plays media from your own computer, so it needs the desktop app.">
      <ol className="space-y-5">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-4">
            <span aria-hidden="true" className="w-7 h-7 shrink-0 rounded-full bg-apple-blue/20 text-apple-blue text-sm font-semibold flex items-center justify-center">{i + 1}</span>
            <div>
              <p className="font-medium text-white">{step.title}</p>
              <p className="text-sm text-gray-400 mt-0.5">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <a
        href={`${REPO_URL}/releases/latest`}
        target="_blank"
        rel="noreferrer"
        className="mt-8 w-full h-12 inline-flex items-center justify-center gap-2 rounded-full bg-apple-blue hover:bg-blue-600 text-white font-medium transition-colors"
      >
        <Download size={18} aria-hidden="true" /> Get the desktop app
      </a>
      <button
        type="button"
        onClick={signInAgain}
        className="mt-3 w-full h-12 rounded-full text-gray-300 hover:bg-white/10 hover:text-white font-medium transition-colors"
      >
        Sign in again
      </button>

      <p className="mt-6 pt-6 border-t border-white/10 text-xs text-gray-400">
        The desktop app must use the same database as this website, or it won't know your account.{' '}
        <a href={`${REPO_URL}/blob/HEAD/VERCEL_DEPLOYMENT_GUIDE.md#connecting-the-desktop-app`} target="_blank" rel="noreferrer" className="underline hover:text-white transition-colors">
          How to connect them
        </a>
      </p>
    </AuthLayout>
  );
}
