import { Request, Response } from 'express';
import Library from '../models/Library';
import { scanLibrary } from '../services/scannerService';
import { getAccessibleLibraries, getOwnerId } from '../utils/libraryAccess';
import { claimDevice } from '../services/deviceService';

export const getLibraries = async (req: Request, res: Response): Promise<void> => {
  try {
    // Owner's libraries on this device, filtered by permissions for managed profiles
    res.json(await getAccessibleLibraries(req.user));
  } catch (error) {
    res.status(500).json({ message: 'Error fetching libraries' });
  }
};

export const createLibrary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, path, type } = req.body;
    if (!name || !path) {
      res.status(400).json({ message: 'Name and path are required' });
      return;
    }
    // Libraries always belong to the owner account, even when a managed admin profile adds them
    const userId = getOwnerId(req.user);

    // Check for duplicates
    const existing = await Library.findOne({ userId, path });
    if (existing) {
      res.status(409).json({ message: 'Library with this path already exists' });
      return;
    }

    const newLibrary = new Library({
      name,
      path,
      type,
      userId,
      deviceId: process.env.DEVICE_ID
    });

    await newLibrary.save();
    // The server holding this account's libraries is this account's device
    await claimDevice(process.env.DEVICE_ID, userId).catch(() => { /* not critical */ });

    // Trigger async scan (don't await response)
    scanLibrary((newLibrary._id as unknown) as string, path, type);

    res.status(201).json(newLibrary);
  } catch (error) {
    res.status(500).json({ message: 'Error creating library' });
  }
};

export const refreshLibrary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = getOwnerId(req.user);

    const deviceQuery = process.env.DEVICE_ID ? { deviceId: process.env.DEVICE_ID } : {};
    const library = await Library.findOne({ _id: id, userId, ...deviceQuery });
    if (!library) {
      res.status(404).json({ message: 'Library not found' });
      return;
    }

    // Trigger scan
    scanLibrary((library._id as unknown) as string, library.path, library.type);

    res.json({ message: 'Scan started' });

  } catch (error) {
    res.status(500).json({ message: 'Error refreshing library' });
  }
};

export const deleteLibrary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const ownerId = getOwnerId(req.user);

    const library = await Library.findById(id);
    if (!library) {
      res.status(404).json({ message: 'Library not found' });
      return;
    }

    // Admin role alone is not enough: the library must belong to this account
    if (library.userId.toString() !== ownerId) {
      res.status(403).json({ message: 'Not authorized to delete this library' });
      return;
    }

    const Media = (await import('../models/Media')).default;
    await Media.deleteMany({ libraryId: id });
    await Library.findByIdAndDelete(id);

    res.json({ message: 'Library and associated media deleted successfully' });
  } catch (error) {
    console.error('Error deleting library:', error);
    res.status(500).json({ message: 'Error deleting library' });
  }
};
