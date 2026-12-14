import { Request, Response } from 'express';
import Settings from '../models/Settings';
import { getOwnerId } from '../utils/libraryAccess';
import { invalidateSettings, SUPPORTED_LANGUAGES } from '../utils/serverSettings';

const publicFields = (s: any) => ({
  serverName: s.serverName,
  transcodingEnabled: s.transcodingEnabled,
  hardwareAcceleration: s.hardwareAcceleration,
  maintenanceMode: s.maintenanceMode,
  language: s.language,
  updatedAt: s.updatedAt,
});

// GET /api/settings: the signed-in account's settings
export const getSettings = async (req: Request, res: Response) => {
  try {
    // @ts-ignore
    const settings = await Settings.getSettings(getOwnerId(req.user));
    res.json(publicFields(settings));
  } catch (error) {
    console.error('Get Settings Error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// PUT /api/settings (admin)
export const updateSettings = async (req: Request, res: Response) => {
  try {
    const { serverName, transcodingEnabled, hardwareAcceleration, maintenanceMode, language } = req.body || {};

    if (serverName !== undefined && (typeof serverName !== 'string' || !serverName.trim() || serverName.length > 60)) {
      return res.status(400).json({ message: 'Server name must be 1 to 60 characters' });
    }
    for (const [key, value] of Object.entries({ transcodingEnabled, hardwareAcceleration, maintenanceMode })) {
      if (value !== undefined && typeof value !== 'boolean') {
        return res.status(400).json({ message: `${key} must be true or false` });
      }
    }
    if (language !== undefined && !SUPPORTED_LANGUAGES.includes(language)) {
      return res.status(400).json({ message: 'Unsupported language' });
    }

    const ownerId = getOwnerId(req.user);
    // @ts-ignore
    const settings = await Settings.getSettings(ownerId);

    if (serverName !== undefined) settings.serverName = serverName.trim();
    if (transcodingEnabled !== undefined) settings.transcodingEnabled = transcodingEnabled;
    if (hardwareAcceleration !== undefined) settings.hardwareAcceleration = hardwareAcceleration;
    if (maintenanceMode !== undefined) settings.maintenanceMode = maintenanceMode;
    if (language !== undefined) settings.language = language;

    await settings.save();
    invalidateSettings(ownerId);
    res.json(publicFields(settings));
  } catch (error) {
    console.error('Update Settings Error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
