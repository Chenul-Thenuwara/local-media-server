import Device from '../models/Device';
import Library from '../models/Library';

// A "device" is one running desktop server (DEVICE_ID), reachable at its tunnel URL.
// Devices used to have no owner, and sign-in fell back to "the most recently active
// device", which could hand one account another account's server. Now a device
// belongs to the account whose libraries it holds.

const ONLINE_WINDOW_MS = 3 * 60_000;

export const isOnline = (lastSeen?: Date | null, now = Date.now()) =>
  !!lastSeen && now - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS;

// Give an unclaimed device to an account (never takes a device from another account)
export const claimDevice = async (deviceId: string | undefined, ownerId: string) => {
  if (!deviceId || deviceId === 'ANY' || !ownerId) return;
  await Device.updateOne(
    { deviceId, $or: [{ ownerId: { $exists: false } }, { ownerId: null }] },
    { $set: { ownerId } }
  );
};

// At startup: a device whose libraries all belong to one account is that account's
export const claimByLibraries = async (deviceId: string | undefined) => {
  if (!deviceId || deviceId === 'ANY') return;
  const owners = await Library.distinct('userId', { deviceId });
  if (owners.length === 1) await claimDevice(deviceId, String(owners[0]));
};

// The account's most recently seen server, for sign-in discovery
export const findOwnerDevice = async (ownerId: string) => {
  const claimed = await Device.findOne({ ownerId }).sort({ lastSeen: -1 });
  if (claimed) return claimed;
  // Not claimed yet (older installs): a device that holds this account's libraries
  const deviceIds = await Library.distinct('deviceId', { userId: ownerId, deviceId: { $ne: null } });
  if (deviceIds.length === 0) return null;
  return Device.findOne({ deviceId: { $in: deviceIds } }).sort({ lastSeen: -1 });
};

// Keeps "online" accurate on the Devices page
export const startHeartbeat = (deviceId: string | undefined, intervalMs = 60_000) => {
  if (!deviceId || deviceId === 'ANY') return null;
  const beat = () => Device.updateOne({ deviceId }, { $set: { lastSeen: new Date() } }).catch(() => { /* offline DB */ });
  return setInterval(beat, intervalMs);
};
