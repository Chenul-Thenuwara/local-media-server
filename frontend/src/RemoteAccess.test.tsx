import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { getBaseUrl, getStreamUrl, getTunnelUrl } from './lib/api';
import RemoteAccessCard from './components/profile/RemoteAccessCard';
import Welcome from './pages/public/Welcome';

const TUNNEL = 'https://fast-rabbit-12.loca.lt';

beforeEach(() => localStorage.clear());
afterEach(() => {
  delete window.cineoraDesktop;
  document.head.querySelector('meta[name="cineora-server"]')?.remove();
  localStorage.clear();
});

const inDesktopApp = (state = { enabled: false, url: null as string | null }) => {
  const remoteAccess = {
    get: vi.fn(async () => ({ ...state })),
    set: vi.fn(async (enabled: boolean) => {
      state = { enabled, url: enabled ? TUNNEL : null };
      return { ...state };
    }),
  };
  window.cineoraDesktop = { remoteAccess };
  return remoteAccess;
};

describe('Which server the web app talks to', () => {
  it('uses the public address on the hosted site', () => {
    localStorage.setItem('tunnelUrl', TUNNEL);
    expect(getTunnelUrl()).toBe(TUNNEL);
  });

  it('ignores a saved public address in the desktop app', () => {
    localStorage.setItem('tunnelUrl', TUNNEL);
    inDesktopApp();
    expect(getBaseUrl()).toBe('/api');
    expect(getStreamUrl('m1')).toBe('/api/stream/m1');
  });

  it('ignores a saved public address on pages the server serves itself', () => {
    localStorage.setItem('tunnelUrl', TUNNEL);
    const meta = document.createElement('meta');
    meta.name = 'cineora-server';
    document.head.append(meta);
    expect(getBaseUrl()).toBe('/api');
  });
});

describe('Remote access setting', () => {
  it('is not offered in a browser', () => {
    const { container } = render(<RemoteAccessCard />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows that it is off, and switches on and off', async () => {
    const remoteAccess = inDesktopApp();
    render(<RemoteAccessCard />);
    const toggle = screen.getByRole('switch', { name: 'Remote access' });
    await screen.findByText(/no public address/);
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(toggle);
    await screen.findByText(TUNNEL);
    expect(remoteAccess.set).toHaveBeenLastCalledWith(true);

    fireEvent.click(toggle);
    await screen.findByText(/no public address/);
    expect(remoteAccess.set).toHaveBeenLastCalledWith(false);
  });

  it('says so when the choice could not be saved', async () => {
    const remoteAccess = inDesktopApp();
    remoteAccess.set.mockRejectedValue(new Error('disk full'));
    render(<RemoteAccessCard />);
    await screen.findByText(/no public address/);
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(screen.getByText(/Could not save/)).toBeInTheDocument());
  });
});

describe('Welcome page claims', () => {
  it('promises nothing the app does not do, and links the privacy policy', () => {
    const { container } = render(<MemoryRouter><Welcome /></MemoryRouter>);
    expect(container.textContent).not.toMatch(/no (data )?tracking|end-to-end|guaranteed|100%/i);
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', expect.stringContaining('PRIVACY.md'));
  });
});
