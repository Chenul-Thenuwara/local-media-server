import { Request, Response } from 'express';
import User from '../models/User';
import jwt from 'jsonwebtoken';
import { findOwnerDevice } from '../services/deviceService';
import { newResetToken, hashToken, isEmailConfigured, sendResetEmail } from '../services/passwordReset';

// "Remember me" keeps the session for 30 days; otherwise it lasts a day
// (and the web app also forgets it when the browser closes)
const generateToken = (id: string, remember = true) => {
  const secret = process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production';
  return jwt.sign({ id }, secret, {
    expiresIn: remember ? '30d' : '1d',
  });
};

export const register = async (req: Request, res: Response): Promise<void> => {
  const { name, email, password } = req.body;

  try {
    let user = await User.findOne({ email });
    if (user) {
      res.status(400).json({ message: 'User already exists' });
      return;
    }

    // First user to register becomes admin; subsequent users default to viewer
    const isFirstUser = (await User.countDocuments()) === 0;
    const role = isFirstUser ? 'admin' : 'viewer';

    user = new User({ name, email, password, role });
    await user.save();

    res.status(201).json({
      _id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user.id),
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Server Error');
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password, remember } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      res.status(400).json({ message: 'Invalid Credentials' });
      return;
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      res.status(400).json({ message: 'Invalid Credentials' });
      return;
    }

    // A desktop server answers for itself: its public address would send someone at home
    // out through the tunnel and back. Elsewhere, only this account's own server: the old
    // fallback ("most recently seen device") could point a user at another account's server.
    const device = process.env.DEVICE_ID ? null : await findOwnerDevice(String(user.managedBy || user._id));

    res.json({
      _id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user.id, remember !== false),
      tunnelUrl: device?.tunnelUrl || null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Server Error');
  }
}; // Added missing brace here

export const getProfiles = async (req: Request, res: Response) => {
  try {
    // @ts-ignore
    const userId = req.user._id;

    // Determine the "Family ID" (Main Account ID)
    // @ts-ignore
    const familyId = req.user.managedBy || req.user._id;

    // Find all profiles in this family (The Main User + All Users managed by them)
    const profiles = await User.find({
      $or: [
        { _id: familyId },
        { managedBy: familyId }
      ]
    }).select('name avatar role managedBy pin');

    // Return friendly format
    const formattedProfiles = profiles.map(p => ({
      id: p._id,
      name: p.name,
      avatar: (p as any).avatar,
      role: p.role,
      isManaged: !!p.managedBy,
      hasPin: !!p.pin
    }));

    res.json(formattedProfiles);
  } catch (error) {
    console.error('Get Profiles Error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

export const switchProfile = async (req: Request, res: Response) => {
  try {
    const { profileId, pin, password } = req.body;
    // @ts-ignore
    const tokenUserId = req.user._id;

    const targetProfile = await User.findById(profileId);

    if (!targetProfile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    // Security Check: Are we in the same family?
    // @ts-ignore
    const currentFamilyId = (req.user.managedBy || req.user._id).toString();
    const targetFamilyId = (targetProfile.managedBy || targetProfile._id).toString();

    if (currentFamilyId !== targetFamilyId) {
      return res.status(403).json({ message: 'Not authorized to access this profile' });
    }

    // AUTH CHECKLOGIC
    // 1. PIN Check (If PIN exists, it overrides password check usually, or is the primary method)
    if (targetProfile.pin) {
      if (!pin) return res.status(400).json({ message: 'PIN required', requirePin: true });

      const isPinMatch = await targetProfile.comparePin(pin);
      if (!isPinMatch) {
        return res.status(401).json({ message: 'Invalid PIN' });
      }
    }
    // 2. Password Fallback (Only for Admin/Main Account if NO PIN is set)
    // We only enforce this if we are switching FROM a different user context (e.g. kid trying to access parent)
    // Or if the frontend explicitly asks for it?
    // Let's enforce it if the target is an Admin (not managed) and has no PIN.
    else if (!targetProfile.managedBy) {
      // If I am ALREADY the admin (tokenUserId == targetProfile._id), I don't need password.
      if (tokenUserId.toString() !== targetProfile._id.toString()) {
        if (!password) return res.status(400).json({ message: 'Password required', requirePassword: true });

        const isPasswordMatch = await targetProfile.comparePassword(password);
        if (!isPasswordMatch) {
          return res.status(401).json({ message: 'Invalid Password' });
        }
      }
    }

    // Generate new token for the target profile
    res.json({
      token: generateToken(targetProfile.id),
      user: {
        id: targetProfile._id,
        name: targetProfile.name,
        role: targetProfile.role,
        isManaged: !!targetProfile.managedBy
      }
    });

  } catch (error) {
    console.error('Switch Profile Error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const recentResetRequests = new Map<string, number>();

// POST /api/auth/forgot-password { email }
// Same answer whether or not the address has an account, so it can't be used to find accounts.
export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ message: 'Enter a valid email address' });
    return;
  }
  if (!isEmailConfigured()) {
    res.status(503).json({ message: "Password reset by email isn't set up on this server. Ask the server owner to reset it for you." });
    return;
  }
  const done = { message: "If that email has an account, we've sent a link to reset the password. It's valid for 30 minutes." };
  // At most one email per address per minute, so the form can't be used to flood an inbox
  const last = recentResetRequests.get(email) || 0;
  if (Date.now() - last < 60_000) {
    res.json(done);
    return;
  }
  recentResetRequests.set(email, Date.now());
  try {
    const user = await User.findOne({ email: { $regex: `^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } });
    if (!user || !user.password) {
      res.json(done);
      return;
    }
    const { token, hash, expires } = newResetToken();
    await User.updateOne({ _id: user._id }, { $set: { resetPasswordHash: hash, resetPasswordExpires: expires } });
    await sendResetEmail(user.email, user.name, token);
    res.json(done);
  } catch (err) {
    console.error('[Auth] Forgot password failed:', (err as Error).message);
    res.status(500).json({ message: "Couldn't send the email. Try again later." });
  }
};

// POST /api/auth/reset-password { token, password }
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    res.status(400).json({ message: 'This reset link is invalid. Ask for a new one.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters' });
    return;
  }
  try {
    const user = await User.findOne({ resetPasswordHash: hashToken(token), resetPasswordExpires: { $gt: new Date() } })
      .select('+resetPasswordHash +resetPasswordExpires');
    if (!user) {
      res.status(400).json({ message: 'This reset link has expired or was already used. Ask for a new one.' });
      return;
    }
    user.password = password; // hashed by the model's save hook
    user.resetPasswordHash = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    res.json({ message: 'Password updated. You can sign in with it now.' });
  } catch (err) {
    console.error('[Auth] Reset password failed:', (err as Error).message);
    res.status(500).json({ message: "Couldn't reset the password. Try again." });
  }
};
