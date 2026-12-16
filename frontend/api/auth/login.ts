import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { VercelRequest, VercelResponse } from '@vercel/node';

interface IUser extends mongoose.Document {
  email: string;
  name: string;
  password?: string;
  role: string;
  managedBy?: mongoose.Types.ObjectId;
}

const UserSchema = new mongoose.Schema({
  email: { type: String, unique: true, sparse: true },
  name: { type: String, required: true },
  password: { type: String },
  role: { type: String, default: 'admin' },
  managedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});
const User = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

// Inline Device Model
interface IDevice extends mongoose.Document {
  deviceId: string;
  tunnelUrl: string;
  ownerId?: mongoose.Types.ObjectId;
  lastSeen?: Date;
}

const DeviceSchema = new mongoose.Schema({
  deviceId: { type: String, required: true, unique: true },
  tunnelUrl: { type: String, default: '' },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lastSeen: { type: Date },
});
const Device = mongoose.models.Device || mongoose.model<IDevice>('Device', DeviceSchema);

// A server has a public address only while its owner has remote access turned on
const REACHABLE = { tunnelUrl: { $nin: [null, ''] } };

const connectDB = async () => {
  if (mongoose.connections[0].readyState) return;
  const mongoURI = process.env.MONGO_URI || '';
  if (!mongoURI) throw new Error('MONGO_URI environment variable is missing');
  await mongoose.connect(mongoURI);
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    await connectDB();
    const { email, password, remember } = req.body;

    const user = await User.findOne({ email });
    if (!user || !user.password) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // This account's own server only. The old fallback ("the most recently active device")
    // could send one account to another account's server.
    const ownerId = user.managedBy || user._id;
    let device = await Device.findOne({ ownerId, ...REACHABLE }).sort({ lastSeen: -1 });
    if (!device) {
      // Not claimed yet (older installs): a server that holds this account's libraries
      const deviceIds = await mongoose.connection.collection('libraries')
        .distinct('deviceId', { userId: ownerId, deviceId: { $ne: null } });
      if (deviceIds.length) device = await Device.findOne({ deviceId: { $in: deviceIds }, ...REACHABLE }).sort({ lastSeen: -1 });
    }

    if (!device || !device.tunnelUrl) {
      return res.status(404).json({ message: "Can't reach your media server. On the computer with your media, open the desktop app (install it first if you haven't) and turn on remote access in Profile > Devices." });
    }

    // Generate standard token used by frontend
    const JWT_SECRET = process.env.JWT_SECRET || '';
    if (!JWT_SECRET) throw new Error('JWT_SECRET environment variable is missing');
    // Same payload shape the desktop backend issues and its auth middleware reads
    const payload = { id: user.id };
    // "Remember me": 30 days; otherwise a day (the web app also forgets it when the browser closes)
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: remember === false ? '1d' : '30d' });

    console.log('Discovery Success. Pointing user to:', device.tunnelUrl);

    res.status(200).json({
      token,
      tunnelUrl: device.tunnelUrl,
      user: { id: user.id, email: user.email }
    });

  } catch (error) {
    console.error('Discovery Error:', error);
    res.status(500).json({ message: 'Internal Server Error' });
  }
}
