import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { VercelRequest, VercelResponse } from '@vercel/node';

interface IUser extends mongoose.Document {
  email: string;
  name: string;
  password?: string;
  role: string;
}

const UserSchema = new mongoose.Schema({
  email: { type: String, unique: true, sparse: true },
  name: { type: String, required: true },
  password: { type: String },
  role: { type: String, default: 'admin' }, // First user is usually admin
});

const User = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

interface IDevice extends mongoose.Document {
  deviceId: string;
  tunnelUrl: string;
  ownerId?: mongoose.Types.ObjectId;
}

const DeviceSchema = new mongoose.Schema({
  deviceId: { type: String, required: true, unique: true },
  tunnelUrl: { type: String, default: '' },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});
const Device = mongoose.models.Device || mongoose.model<IDevice>('Device', DeviceSchema);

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
    const { email, password, name } = req.body;

    let user = await User.findOne({ email });
    if (user) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    user = new User({ email, name, password: hashedPassword });
    await user.save();

    const JWT_SECRET = process.env.JWT_SECRET || '';
    if (!JWT_SECRET) throw new Error('JWT_SECRET environment variable is missing');
    // Same payload shape the desktop backend issues and its auth middleware reads
    const payload = { id: user.id };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

    const device = await Device.findOne({ tunnelUrl: { $nin: [null, ''] } }).sort({ lastSeen: -1 });

    res.status(201).json({
      token,
      tunnelUrl: device ? device.tunnelUrl : '',
      user: { id: user.id, email: user.email, name: user.name }
    });

  } catch (error) {
    const err = error as Error;
    console.error('Registration Error:', err);
    res.status(500).json({ message: err.message || 'Internal Server Error', stack: err.stack });
  }
}
