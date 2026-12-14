import mongoose from 'mongoose';
import Library, { ILibrary } from '../models/Library';

// The account that owns the server's libraries. Managed profiles (kids, family
// members) belong to their owner's account, so their libraries are the owner's.
export const getOwnerId = (user: any): string => {
  const id = user?.managedBy || user?._id || user?.id;
  return id ? id.toString() : '';
};

const deviceQuery = () => (process.env.DEVICE_ID ? { deviceId: process.env.DEVICE_ID } : {});

// Libraries this user may see on this device.
// - Owners and admins see every library of the owner account.
// - Managed non-admin profiles see the libraries listed in permissions.libraries.
//   An empty list means "no restriction configured", so they see everything:
//   there is no UI for choosing libraries per profile yet, and without this rule
//   every managed profile would see an empty server.
export const getAccessibleLibraries = async (user: any): Promise<ILibrary[]> => {
  const ownerId = getOwnerId(user);
  if (!ownerId) return [];

  const libraries = await Library.find({ userId: ownerId, ...deviceQuery() });

  const isRestrictedProfile = !!user.managedBy && user.role !== 'admin';
  const allowed: string[] = (user.permissions?.libraries || []).map((id: any) => id.toString());
  if (!isRestrictedProfile || allowed.length === 0) return libraries;

  return libraries.filter(lib => allowed.includes(lib._id.toString()));
};

export const getAccessibleLibraryIds = async (user: any): Promise<mongoose.Types.ObjectId[]> => {
  const libraries = await getAccessibleLibraries(user);
  return libraries.map(lib => lib._id as mongoose.Types.ObjectId);
};

export const canAccessLibrary = async (user: any, libraryId: unknown): Promise<boolean> => {
  if (!libraryId) return false;
  const ids = await getAccessibleLibraryIds(user);
  const target = libraryId.toString();
  return ids.some(id => id.toString() === target);
};
