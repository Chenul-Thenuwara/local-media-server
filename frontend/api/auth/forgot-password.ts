import type { VercelRequest, VercelResponse } from '@vercel/node';
import { connectDB, isEmailConfigured, isValidEmail, requestReset } from '../_lib/passwordReset';

// POST /api/auth/forgot-password { email }: emails a reset link (Vercel version)
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Bypass-Tunnel-Reminder');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method not allowed' });

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !isValidEmail(email)) return res.status(400).json({ message: 'Enter a valid email address' });
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: "Password reset by email isn't set up on this server. Ask the server owner to reset it for you." });
  }
  try {
    await connectDB();
    await requestReset(email);
    // Same answer either way, so the form can't reveal which emails have accounts
    return res.status(200).json({ message: "If that email has an account, we've sent a link to reset the password. It's valid for 30 minutes." });
  } catch (error) {
    console.error('Forgot password error:', (error as Error).message);
    return res.status(500).json({ message: "Couldn't send the email. Try again later." });
  }
}
