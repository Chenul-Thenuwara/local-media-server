import type { VercelRequest, VercelResponse } from '@vercel/node';
import { connectDB, applyReset } from '../_lib/passwordReset';

// POST /api/auth/reset-password { token, password } (Vercel version)
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Bypass-Tunnel-Reminder');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method not allowed' });

  const { token, password } = (req.body || {}) as { token?: unknown; password?: unknown };
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).json({ message: 'This reset link is invalid. Ask for a new one.' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }
  try {
    await connectDB();
    if (!(await applyReset(token, password))) {
      return res.status(400).json({ message: 'This reset link has expired or was already used. Ask for a new one.' });
    }
    return res.status(200).json({ message: 'Password updated. You can sign in with it now.' });
  } catch (error) {
    console.error('Reset password error:', (error as Error).message);
    return res.status(500).json({ message: "Couldn't reset the password. Try again." });
  }
}
