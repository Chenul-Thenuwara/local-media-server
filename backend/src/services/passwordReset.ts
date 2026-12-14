import crypto from 'crypto';
import nodemailer from 'nodemailer';

// "Forgot password": email a one-time link (valid 30 minutes) to reset the password.
// Needs SMTP settings and the app's public address. The Vercel version lives in
// frontend/api/_lib/passwordReset.ts; keep the two in step.

export const RESET_TTL_MS = 30 * 60_000;

export const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

export const newResetToken = () => {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashToken(token), expires: new Date(Date.now() + RESET_TTL_MS) };
};

// The link must point at our own app. It is never built from request headers (Origin/Host):
// an attacker could otherwise send a victim a real reset email linking to their own site.
export const getAppUrl = (): string | null => {
  const url = process.env.APP_URL || process.env.FRONTEND_URL;
  if (!url) return null;
  return url.replace(/\/+$/, '');
};

export const isEmailConfigured = () => !!(process.env.SMTP_URL || process.env.SMTP_HOST) && !!getAppUrl();

const transport = () =>
  process.env.SMTP_URL
    ? nodemailer.createTransport(process.env.SMTP_URL)
    : nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      });

export const sendResetEmail = async (to: string, name: string, token: string) => {
  const link = `${getAppUrl()}/reset-password?token=${token}`;
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'Cineora <no-reply@localhost>';
  await transport().sendMail({
    from,
    to,
    subject: 'Reset your Cineora password',
    text: [
      `Hi ${name || 'there'},`,
      '',
      'Someone asked to reset the password for your Cineora account.',
      `Open this link within 30 minutes to choose a new one:`,
      link,
      '',
      "If it wasn't you, ignore this email: your password stays the same.",
    ].join('\n'),
    html: `<p>Hi ${escapeHtml(name || 'there')},</p>
<p>Someone asked to reset the password for your Cineora account. Open this link within 30 minutes to choose a new one:</p>
<p><a href="${link}">Reset my password</a></p>
<p>If it wasn't you, ignore this email: your password stays the same.</p>`,
  });
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
