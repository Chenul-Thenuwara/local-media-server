import Device from '../models/Device';
import Library from '../models/Library';

// A "device" is one running desktop server (DEVICE_ID). It has a tunnel URL only while its
// owner has remote access turned on.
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

const REACHABLE = { tunnelUrl: { $nin: [null, ''] } };

// The account's most recently seen server that has a public address, for sign-in discovery
export const findOwnerDevice = async (ownerId: string) => {
  const claimed = await Device.findOne({ ownerId, ...REACHABLE }).sort({ lastSeen: -1 });
  if (claimed) return claimed;
  // Not claimed yet (older installs): a device that holds this account's libraries
  const deviceIds = await Library.distinct('deviceId', { userId: ownerId, deviceId: { $ne: null } });
  if (deviceIds.length === 0) return null;
  return Device.findOne({ deviceId: { $in: deviceIds }, ...REACHABLE }).sort({ lastSeen: -1 });
};

// Saves this server's public address, or clears it when there is none. One write at a
// time, each with the latest address, so an earlier change can't overwrite a later one.
let publishing: Promise<void> = Promise.resolve();
export const publishTunnelUrl = (deviceId: string | undefined, getTunnelUrl: () => string) => {
  if (!deviceId || deviceId === 'ANY') return Promise.resolve();
  publishing = publishing.then(async () => {
    const tunnelUrl = getTunnelUrl();
    try {
      await Device.updateOne({ deviceId }, { $set: { tunnelUrl, lastSeen: new Date() } }, { upsert: true });
      console.log(`[Discovery] Device ${deviceId}: ${tunnelUrl ? `reachable at ${tunnelUrl}` : 'no public address'}`);
    } catch (err) {
      console.error('[Discovery] Could not save the public address:', (err as Error).message);
    }
  });
  return publishing;
};

// Keeps "online" accurate on the Devices page, and the address if saving it failed earlier
export const startHeartbeat = (deviceId: string | undefined, getTunnelUrl: () => string, intervalMs = 60_000) => {
  if (!deviceId || deviceId === 'ANY') return null;
  const beat = () => Device.updateOne({ deviceId }, { $set: { tunnelUrl: getTunnelUrl(), lastSeen: new Date() } })
    .catch(() => { /* offline DB */ });
  return setInterval(beat, intervalMs);
};
