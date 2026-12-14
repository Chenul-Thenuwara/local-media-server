import mongoose from 'mongoose';
import Settings, { ISettings } from '../models/Settings';
import { getOwnerId } from './libraryAccess';

export const SUPPORTED_LANGUAGES = ['en-US', 'es-ES', 'fr-FR', 'de-DE'];

export interface ServerSettings {
  serverName: string;
  transcodingEnabled: boolean;
  hardwareAcceleration: boolean;
  maintenanceMode: boolean;
  language: string;
}

const DEFAULTS: ServerSettings = {
  serverName: 'My Media Server',
  transcodingEnabled: true,
  hardwareAcceleration: false,
  maintenanceMode: false,
  language: 'en-US',
};

// Settings are read on many requests (maintenance check, TMDB language, streaming),
// so keep them in memory for a short while; saving clears the entry.
const TTL_MS = 30_000;
const cache = new Map<string, { value: ServerSettings; at: number }>();

const toPlain = (doc: ISettings | null): ServerSettings => ({
  serverName: doc?.serverName || DEFAULTS.serverName,
  transcodingEnabled: doc?.transcodingEnabled ?? DEFAULTS.transcodingEnabled,
  hardwareAcceleration: doc?.hardwareAcceleration ?? DEFAULTS.hardwareAcceleration,
  maintenanceMode: doc?.maintenanceMode ?? DEFAULTS.maintenanceMode,
  language: SUPPORTED_LANGUAGES.includes(doc?.language || '') ? doc!.language : DEFAULTS.language,
});

export const getSettingsForOwner = async (ownerId: string): Promise<ServerSettings> => {
  if (!ownerId) return { ...DEFAULTS };
  // Database not connected: use defaults now rather than wait for Mongoose's 10s buffer timeout
  if (mongoose.connection.readyState !== 1) return { ...DEFAULTS };
  const hit = cache.get(ownerId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  try {
    const value = toPlain(await Settings.findOne({ ownerId }));
    cache.set(ownerId, { value, at: Date.now() });
    return value;
  } catch {
    return { ...DEFAULTS };
  }
};

export const getSettingsForUser = (user: any) => getSettingsForOwner(getOwnerId(user));

// TMDB language for this user's account (falls back to en-US for anonymous requests)
export const getLanguageForUser = async (user: any): Promise<string> =>
  user ? (await getSettingsForUser(user)).language : DEFAULTS.language;

export const invalidateSettings = (ownerId: string) => cache.delete(ownerId);
export const clearSettingsCache = () => cache.clear();
