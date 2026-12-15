import { Router, Request, Response } from 'express';
import Device from '../models/Device';
import Library from '../models/Library';
import { protect, admin } from '../middleware/authMiddleware';
import { getOwnerId } from '../utils/libraryAccess';
import { claimByLibraries, isOnline } from '../services/deviceService';

// Profile > Devices: the desktop servers that belong to this account
const router = Router();

const toView = async (device: any) => ({
  deviceId: device.deviceId,
  name: device.name,
  lastSeen: device.lastSeen,
  online: isOnline(device.lastSeen),
  remoteAccess: !!device.tunnelUrl,
  isThisServer: device.deviceId === process.env.DEVICE_ID,
  libraries: await Library.countDocuments({ deviceId: device.deviceId }),
});

router.get('/', protect, async (req: Request, res: Response) => {
  try {
    // The server answering may not have been claimed yet (installed before devices had owners)
    await claimByLibraries(process.env.DEVICE_ID).catch(() => { /* not critical */ });
    const devices = await Device.find({ ownerId: getOwnerId(req.user) }).sort({ lastSeen: -1 });
    res.json(await Promise.all(devices.map(toView)));
  } catch (err) {
    console.error('[Devices] List failed:', err);
    res.status(500).json({ message: 'Could not load devices' });
  }
});

router.patch('/:deviceId', protect, admin, async (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 60) return res.status(400).json({ message: 'Name must be 1 to 60 characters' });
  const device = await Device.findOneAndUpdate(
    { deviceId: String(req.params.deviceId), ownerId: getOwnerId(req.user) },
    { $set: { name } },
    { new: true }
  );
  if (!device) return res.status(404).json({ message: 'Device not found' });
  res.json(await toView(device));
});

// Forget a server (e.g. an old computer). It is claimed again if it comes back with this account's libraries.
router.delete('/:deviceId', protect, admin, async (req: Request, res: Response) => {
  if (String(req.params.deviceId) === process.env.DEVICE_ID) {
    return res.status(400).json({ message: "You can't remove the server you're connected to" });
  }
  const result = await Device.deleteOne({ deviceId: String(req.params.deviceId), ownerId: getOwnerId(req.user) });
  if (!result.deletedCount) return res.status(404).json({ message: 'Device not found' });
  res.json({ message: 'Device removed' });
});

export default router;
