import { Request, Response } from 'express';
import os from 'os';
import mongoose from 'mongoose';
import User from '../models/User';
import Library from '../models/Library';
import History from '../models/History';
import Media from '../models/Media';
import fs from 'fs';
import ffmpegStatic from 'ffmpeg-static';
import { getOwnerId, resolveOwnLibraryIds } from '../utils/libraryAccess';
import { isPublishedSecret } from '../utils/jwtSecret';
import { getActiveStreams } from '../utils/activeStreams';

// Real checks behind the dashboard's health badge (it used to always say "Good")
const checkHealth = (libraries: { name: string; path?: string }[]) => {
  const issues: string[] = [];
  if (mongoose.connection.readyState !== 1) issues.push('Database connection is down');
  if (!process.env.TMDB_API_KEY) issues.push('TMDB_API_KEY is not set: no posters or movie details');
  if (isPublishedSecret()) issues.push('JWT_SECRET is an example value anyone can look up: replace it with your own');
  const ffmpegPath = String(ffmpegStatic || '').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) issues.push('The video converter (ffmpeg) is missing: transcoding will fail');
  if (os.freemem() / os.totalmem() < 0.05) issues.push('The computer is almost out of memory');
  for (const lib of libraries) {
    if (lib.path && !fs.existsSync(lib.path)) issues.push(`Library folder not found: ${lib.name}`);
  }
  return issues;
};

export const getSystemStats = async (req: Request, res: Response) => {
  try {
    // A managed admin profile manages its owner's server, so scope everything to the owner
    const ownerId = getOwnerId(req.user);

    // Count the owner and the profiles they manage
    const userCount = await User.countDocuments({
      $or: [{ _id: ownerId }, { managedBy: ownerId }]
    });

    // Only the owner's libraries on THIS device (same filter as libraryController)
    const deviceQuery = process.env.DEVICE_ID ? { deviceId: process.env.DEVICE_ID } : {};
    const libraries = await Library.find({ userId: ownerId, ...deviceQuery }, 'name type path createdAt');
    const libraryIds = libraries.map(lib => lib._id);
    const libraryCount = libraries.length;

    // Fetch recent media only from this user's libraries
    const recentMedia = await Media.find({ libraryId: { $in: libraryIds } }, 'title filename type createdAt')
      .sort({ createdAt: -1 })
      .limit(5);

    // Aggregate size/counts scoped to this user's libraries
    const mediaStats = await Media.aggregate([
      { $match: { libraryId: { $in: libraryIds } } },
      {
        $group: {
          _id: null,
          totalSize: { $sum: '$size' },
          totalCount: { $sum: 1 },
          moviesCount: { $sum: { $cond: [{ $eq: ['$type', 'movie'] }, 1, 0] } },
          tvCount: { $sum: { $cond: [{ $eq: ['$type', 'tv'] }, 1, 0] } }
        }
      }
    ]);

    const stats = mediaStats[0] || { totalSize: 0, totalCount: 0, moviesCount: 0, tvCount: 0 };
    const healthIssues = checkHealth(libraries);
    const storageUsed = (stats.totalSize / (1024 * 1024 * 1024)).toFixed(2) + ' GB';

    const timeAgo = (date: Date) => {
      if (!date) return 'Just now';
      const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
      let interval = seconds / 31536000;
      if (interval > 1) return Math.floor(interval) + ' years ago';
      interval = seconds / 2592000;
      if (interval > 1) return Math.floor(interval) + ' months ago';
      interval = seconds / 86400;
      if (interval > 1) return Math.floor(interval) + ' days ago';
      interval = seconds / 3600;
      if (interval > 1) return Math.floor(interval) + ' hours ago';
      interval = seconds / 60;
      if (interval > 1) return Math.floor(interval) + ' mins ago';
      return 'Just now';
    };

    // Activity: recent media + this user's libraries
    const activityList = [
      ...recentMedia.map(m => ({
        id: m._id,
        title: `Added: ${m.title || m.filename}`,
        time: timeAgo(m.createdAt),
        type: m.type,
        timestamp: m.createdAt ? new Date(m.createdAt).getTime() : 0
      })),
      ...libraries.map(lib => ({
        id: lib._id,
        title: `Library: ${lib.name}`,
        time: lib.createdAt ? `Created ${timeAgo(lib.createdAt as Date)}` : 'Active',
        type: 'library',
        timestamp: lib.createdAt ? new Date(lib.createdAt).getTime() : 0
      }))
    ].sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);

    // RAM Usage
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMemGB = ((totalMem - freeMem) / (1024 * 1024 * 1024)).toFixed(2);
    const totalMemGB = (totalMem / (1024 * 1024 * 1024)).toFixed(2);

    // Local IP
    const nets = os.networkInterfaces();
    let localIp = 'localhost';
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        if (net.family === 'IPv4' && !net.internal) {
          localIp = net.address;
          break;
        }
      }
      if (localIp !== 'localhost') break;
    }

    res.json({
      users: userCount,
      libraries: libraryCount,
      mediaItems: stats.totalCount,
      movies: stats.moviesCount,
      tvShows: stats.tvCount,
      storage: storageUsed,
      ramUsage: usedMemGB,
      ramTotal: totalMemGB,
      activeStreams: getActiveStreams(String(ownerId)).length,
      transcoding: getActiveStreams(String(ownerId)).filter(s => s.transcoding).length,
      healthIssues,
      systemHealth: healthIssues.length ? 'Needs attention' : 'All systems normal',
      localIp,
      port: process.env.PORT || 3000,
      recentActivity: activityList
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    res.status(500).json({ message: 'Error fetching stats' });
  }
};


export const getUsers = async (req: Request, res: Response) => {
  try {
    const ownerId = getOwnerId(req.user);

    const users = await User.find({
      $or: [
        { _id: ownerId },
        { managedBy: ownerId }
      ]
    }, '-password -pin -googleRefreshToken -spotifyAccessToken -spotifyRefreshToken').sort({ createdAt: -1 });

    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching users' });
  }
};

export const createUser = async (req: Request, res: Response) => {
  try {
    const { name, email, password, managed, pin, permissions, role } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Name is required' });
    }
    if (role && !['admin', 'viewer', 'guest'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }
    if (pin !== undefined && pin !== null && pin !== '' && !/^\d{4}$/.test(String(pin))) {
      return res.status(400).json({ message: 'PIN must be exactly 4 digits' });
    }
    // An unmanaged account needs credentials, and would not show up in this admin's user list
    if (!managed && (!email || !password)) {
      return res.status(400).json({ message: 'Email and password are required for a non-managed account' });
    }

    // Check if user exists (only if email is provided)
    if (email) {
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        // @ts-ignore
        return res.status(400).json({ message: 'User already exists' });
      }
    }

    const userData: any = {
      name,
      password,
      // Profiles always hang off the owner account, also when a managed admin creates them
      managedBy: managed ? getOwnerId(req.user) : undefined,
      pin: managed && pin ? String(pin) : undefined,
      role: role || 'viewer', // Use provided role or default to viewer
      // Never store the request body's permissions as-is: library ids must be this account's
      permissions: managed ? {
        allowAdult: permissions?.allowAdult === true,
        allowDelete: permissions?.allowDelete === true,
        libraries: [],
      } : undefined
    };

    if (managed && permissions?.libraries !== undefined) {
      const libraries = await resolveOwnLibraryIds(getOwnerId(req.user), permissions.libraries);
      if (!libraries) {
        return res.status(400).json({ message: 'Unknown library in permissions' });
      }
      userData.permissions.libraries = libraries;
    }

    if (email) {
      userData.email = email;
    }

    const newUser = new User(userData);

    await newUser.save();

    res.status(201).json({
      message: 'User created successfully',
      user: {
        id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        managedBy: newUser.managedBy
      }
    });
  } catch (error: any) {
    console.error('Create User Error:', error);
    res.status(500).json({ message: 'Error creating user: ' + (error.message || error) });
  }
};

export const deleteUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    // @ts-ignore
    const currentUserId = req.user.id || req.user._id;

    // Prevent self-deletion from the admin panel for safety
    if (id.toString() === currentUserId.toString()) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }

    const userToDelete = await User.findById(id);
    if (!userToDelete) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Only profiles managed by this account can be deleted. Being an unmanaged
    // admin is not enough: the database is shared, and other accounts' users are off limits.
    if (userToDelete.managedBy?.toString() !== getOwnerId(req.user)) {
      return res.status(403).json({ message: 'Not authorized to delete this user' });
    }

    // Cascade delete user libraries, media and watch history
    const userLibs = await Library.find({ userId: id });
    const libIds = userLibs.map(l => l._id);
    if (libIds.length > 0) {
      await Media.deleteMany({ libraryId: { $in: libIds } });
      await Library.deleteMany({ userId: id });
    }
    await History.deleteMany({ userId: id });

    await User.findByIdAndDelete(id);

    res.json({ message: 'User and associated data deleted successfully' });
  } catch (error) {
    console.error('Delete User Error:', error);
    res.status(500).json({ message: 'Error deleting user' });
  }
};

export const updateUserRole = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    // @ts-ignore
    const currentUserId = req.user.id || req.user._id;

    const validRoles = ['admin', 'viewer', 'guest'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ message: `Invalid role. Must be one of: ${validRoles.join(', ')}` });
    }

    // Can't change your own role
    if (id.toString() === currentUserId.toString()) {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }

    const userToUpdate = await User.findById(id);
    if (!userToUpdate) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Only profiles managed by this account can be changed (see deleteUser)
    if (userToUpdate.managedBy?.toString() !== getOwnerId(req.user)) {
      return res.status(403).json({ message: 'Not authorized to modify this user' });
    }

    userToUpdate.role = role as 'admin' | 'viewer' | 'guest';
    await userToUpdate.save();

    res.json({ message: 'Role updated', role: userToUpdate.role });
  } catch (error) {
    console.error('Update Role Error:', error);
    res.status(500).json({ message: 'Error updating role' });
  }
};

// Choose which libraries a managed profile can see. An empty list means all of
// the owner's libraries (see getAccessibleLibraries). Admin profiles always see everything.
export const updateUserLibraries = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { libraries } = req.body;

    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return res.status(404).json({ message: 'User not found' });
    }

    const userToUpdate = await User.findById(id);
    if (!userToUpdate) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Same rule as role changes: only this account's managed profiles
    const ownerId = getOwnerId(req.user);
    if (userToUpdate.managedBy?.toString() !== ownerId) {
      return res.status(403).json({ message: 'Not authorized to modify this user' });
    }

    const libraryIds = await resolveOwnLibraryIds(ownerId, libraries);
    if (!libraryIds) {
      return res.status(400).json({ message: 'libraries must be a list of this server\'s library ids' });
    }

    userToUpdate.permissions = {
      allowAdult: userToUpdate.permissions?.allowAdult ?? false,
      allowDelete: userToUpdate.permissions?.allowDelete ?? false,
      libraries: libraryIds,
    };
    await userToUpdate.save();

    res.json({ message: 'Library access updated', libraries: libraryIds.map(String) });
  } catch (error) {
    console.error('Update Libraries Error:', error);
    res.status(500).json({ message: 'Error updating library access' });
  }
};

// Set or remove a managed profile's PIN (for a profile whose owner forgot it).
// PATCH /api/admin/users/:id/pin { pin: '1234' | '' }
export const resetUserPin = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const pin = req.body?.pin === undefined || req.body?.pin === null ? '' : String(req.body.pin);
    if (pin && !/^\d{4}$/.test(pin)) return res.status(400).json({ message: 'PIN must be exactly 4 digits' });
    if (!mongoose.Types.ObjectId.isValid(String(id))) return res.status(404).json({ message: 'User not found' });

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.managedBy?.toString() !== getOwnerId(req.user)) {
      return res.status(403).json({ message: 'Not authorized to modify this user' });
    }
    user.pin = pin || undefined; // hashed by the model's save hook
    await user.save();
    res.json({ message: pin ? 'PIN updated' : 'PIN removed', hasPin: !!pin });
  } catch (error) {
    console.error('Reset PIN Error:', error);
    res.status(500).json({ message: 'Error updating PIN' });
  }
};
