import crypto from 'crypto';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import bcrypt from 'bcryptjs';

// Vercel version of backend/src/services/passwordReset.ts (forgot / reset password).
// Files under api/_lib are shared code, not functions.

export const RESET_TTL_MS = 30 * 60_000;

export const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

export const connectDB = async () => {
  if (mongoose.connections[0].readyState) return;
  const mongoURI = process.env.MONGO_URI || '';
  if (!mongoURI) throw new Error('MONGO_URI environment variable is missing');
  await mongoose.connect(mongoURI);
};

const users = () => mongoose.connection.collection('users');

// Never built from request headers: a forged Origin/Host would put the attacker's site in the email
export const getAppUrl = (): string | null => {
  const url = process.env.APP_URL || process.env.FRONTEND_URL
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  return url ? url.replace(/\/+$/, '') : null;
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

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Creates a token and emails the link. Silently does nothing for unknown addresses.
export const requestReset = async (email: string) => {
  const user = await users().findOne({ email: { $regex: `^${escapeRegex(email)}$`, $options: 'i' } });
  if (!user || !user.password) return;
  const token = crypto.randomBytes(32).toString('hex');
  await users().updateOne(
    { _id: user._id },
    { $set: { resetPasswordHash: hashToken(token), resetPasswordExpires: new Date(Date.now() + RESET_TTL_MS) } }
  );
  const link = `${getAppUrl()}/reset-password?token=${token}`;
  const name = String(user.name || 'there');
  await transport().sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER || 'Cineora <no-reply@localhost>',
    to: String(user.email),
    subject: 'Reset your Cineora password',
    text: `Hi ${name},\n\nSomeone asked to reset the password for your Cineora account.\nOpen this link within 30 minutes to choose a new one:\n${link}\n\nIf it wasn't you, ignore this email: your password stays the same.`,
    html: `<p>Hi ${escapeHtml(name)},</p><p>Someone asked to reset the password for your Cineora account. Open this link within 30 minutes to choose a new one:</p><p><a href="${link}">Reset my password</a></p><p>If it wasn't you, ignore this email: your password stays the same.</p>`,
  });
};

// Returns false when the token is unknown or expired
export const applyReset = async (token: string, password: string): Promise<boolean> => {
  const user = await users().findOne({ resetPasswordHash: hashToken(token), resetPasswordExpires: { $gt: new Date() } });
  if (!user) return false;
  const hashed = await bcrypt.hash(password, await bcrypt.genSalt(10));
  await users().updateOne(
    { _id: user._id },
    { $set: { password: hashed }, $unset: { resetPasswordHash: '', resetPasswordExpires: '' } }
  );
  return true;
};
