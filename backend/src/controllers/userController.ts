import { Request, Response } from 'express';
import User from '../models/User';

// @desc    Get current user profile
// @route   GET /api/user/profile
// @access  Private
export const getProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    // @ts-ignore
    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      joinedAt: user.createdAt
    });
  } catch (error) {
    console.error('Get Profile Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update user profile
// @route   PUT /api/user/profile
// @access  Private
export const updateProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    // @ts-ignore
    const user = await User.findById(req.user.id);
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const { name, email } = req.body;

    if (typeof name === 'string' && name.trim()) user.name = name.trim();
    if (typeof email === 'string' && email.trim() && email.trim() !== user.email) {
      const normalizedEmail = email.trim();
      // Login looks users up by email, so two accounts with one address would clash
      const taken = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
      if (taken) {
        res.status(400).json({ message: 'That email is already in use' });
        return;
      }
      user.email = normalizedEmail; // Note: In a real app, email change might require re-verification
    }

    const updatedUser = await user.save();

    res.json({
      _id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
      role: updatedUser.role,
    });
  } catch (error) {
    console.error('Update Profile Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Change password
// @route   PUT /api/user/profile/password
// @access  Private
export const changePassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    // @ts-ignore
    const user = await User.findById(req.user.id);

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    // Verify current password
    // The User model should have a method to compare password, but we'll use bcrypt directly if needed or the model method if exported
    // Checking User model... it has comparePassword
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ message: 'New password must be at least 6 characters' });
      return;
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      // 400, not 401: the session is fine, and the frontend treats 401 as "signed out"
      res.status(400).json({ message: 'Incorrect current password' });
      return;
    }

    user.password = newPassword; // The pre-save hook will hash this
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change Password Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Set/Update Profile PIN
// @route   PUT /api/user/profile/pin
// @access  Private
export const setPin = async (req: Request, res: Response): Promise<void> => {
  try {
    // Accept a number too (JSON clients may send 1234); bcrypt only hashes strings
    const pin = req.body.pin === undefined || req.body.pin === null ? '' : String(req.body.pin);
    // @ts-ignore
    const user = await User.findById(req.user.id);

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    // Validate PIN (numeric, 4 digits)
    if (pin && (!/^\d{4}$/.test(pin))) {
      res.status(400).json({ message: 'PIN must be exactly 4 digits' });
      return;
    }

    user.pin = pin || undefined; // If empty string, remove PIN
    await user.save();

    res.json({ message: `PIN ${pin ? 'updated' : 'removed'} successfully` });
  } catch (error) {
    console.error('Set PIN Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
