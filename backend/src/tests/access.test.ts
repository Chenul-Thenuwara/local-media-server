import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import routes from '../routes';
import User from '../models/User';
import Library from '../models/Library';
import { getOwnerId, getAccessibleLibraries } from '../utils/libraryAccess';

const OWNER_ID = '507f1f77bcf86cd799439011';
const KID_ID = '507f1f77bcf86cd799439033';
const OTHER_ACCOUNT_USER_ID = '507f1f77bcf86cd799439044';
const LIB_A = '507f1f77bcf86cd7994390a1';
const LIB_B = '507f1f77bcf86cd7994390b2';

const libs = [
  { _id: LIB_A, userId: OWNER_ID, name: 'Movies' },
  { _id: LIB_B, userId: OWNER_ID, name: 'Kids' },
];

describe('Library access for managed profiles', () => {
  afterEach(() => jest.restoreAllMocks());

  it('resolves a managed profile to its owner account', () => {
    expect(getOwnerId({ _id: KID_ID, managedBy: OWNER_ID })).toBe(OWNER_ID);
    expect(getOwnerId({ _id: OWNER_ID })).toBe(OWNER_ID);
  });

  it('queries the owner\'s libraries, not the profile\'s own id', async () => {
    const find = jest.spyOn(Library, 'find').mockResolvedValue(libs as any);
    const result = await getAccessibleLibraries({ _id: KID_ID, managedBy: OWNER_ID, role: 'viewer' });
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ userId: OWNER_ID }));
    expect(result).toHaveLength(2);
  });

  it('treats an empty permissions list as no restriction', async () => {
    jest.spyOn(Library, 'find').mockResolvedValue(libs as any);
    const result = await getAccessibleLibraries({
      _id: KID_ID, managedBy: OWNER_ID, role: 'viewer', permissions: { libraries: [] },
    });
    expect(result).toHaveLength(2);
  });

  it('limits a managed viewer to the libraries in permissions.libraries', async () => {
    jest.spyOn(Library, 'find').mockResolvedValue(libs as any);
    const result = await getAccessibleLibraries({
      _id: KID_ID, managedBy: OWNER_ID, role: 'viewer', permissions: { libraries: [LIB_B] },
    });
    expect(result.map(l => String(l._id))).toEqual([LIB_B]);
  });
});

describe('Admin and profile endpoints', () => {
  const secret = process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production';
  const app = express();
  app.use(express.json());
  app.use('/api', routes);

  const makeUser = (overrides: Record<string, unknown>) => {
    const user: any = {
      role: 'admin',
      watchlist: [],
      save: jest.fn().mockResolvedValue(true),
      comparePassword: jest.fn().mockResolvedValue(true),
      ...overrides,
    };
    user.id = String(user._id);
    user.select = jest.fn().mockResolvedValue(user);
    return user;
  };

  afterEach(() => jest.restoreAllMocks());

  it('does not let an admin delete a user from another account', async () => {
    const owner = makeUser({ _id: OWNER_ID });
    const stranger = makeUser({ _id: OTHER_ACCOUNT_USER_ID, role: 'viewer' }); // not managed by owner
    jest.spyOn(User, 'findById').mockImplementation((id: any) => {
      const target = String(id) === OTHER_ACCOUNT_USER_ID ? stranger : owner;
      return { select: jest.fn().mockResolvedValue(target), then: (r: any) => Promise.resolve(target).then(r) } as any;
    });
    const del = jest.spyOn(User, 'findByIdAndDelete').mockResolvedValue(null as any);

    const res = await request(app)
      .delete(`/api/admin/users/${OTHER_ACCOUNT_USER_ID}`)
      .set('Authorization', `Bearer ${jwt.sign({ id: OWNER_ID }, secret)}`);

    expect(res.status).toBe(403);
    expect(del).not.toHaveBeenCalled();
  });

  it('rejects a new password shorter than 6 characters', async () => {
    const owner = makeUser({ _id: OWNER_ID });
    jest.spyOn(User, 'findById').mockImplementation(() =>
      ({ select: jest.fn().mockResolvedValue(owner), then: (r: any) => Promise.resolve(owner).then(r) } as any));

    const res = await request(app)
      .put('/api/user/profile/password')
      .set('Authorization', `Bearer ${jwt.sign({ id: OWNER_ID }, secret)}`)
      .send({ currentPassword: 'right', newPassword: '' });

    expect(res.status).toBe(400);
    expect(owner.save).not.toHaveBeenCalled();
  });

  it('answers a wrong current password with 400, not 401 (401 signs the user out)', async () => {
    const owner = makeUser({ _id: OWNER_ID, comparePassword: jest.fn().mockResolvedValue(false) });
    jest.spyOn(User, 'findById').mockImplementation(() =>
      ({ select: jest.fn().mockResolvedValue(owner), then: (r: any) => Promise.resolve(owner).then(r) } as any));

    const res = await request(app)
      .put('/api/user/profile/password')
      .set('Authorization', `Bearer ${jwt.sign({ id: OWNER_ID }, secret)}`)
      .send({ currentPassword: 'wrong', newPassword: 'longenough' });

    expect(res.status).toBe(400);
  });

  it('rejects a history entry without a tmdbId or mediaId', async () => {
    const owner = makeUser({ _id: OWNER_ID });
    jest.spyOn(User, 'findById').mockImplementation(() =>
      ({ select: jest.fn().mockResolvedValue(owner), then: (r: any) => Promise.resolve(owner).then(r) } as any));

    const res = await request(app)
      .post('/api/history')
      .set('Authorization', `Bearer ${jwt.sign({ id: OWNER_ID }, secret)}`)
      .send({ title: 'No ids', mediaType: 'movie' });

    expect(res.status).toBe(400);
  });

  describe('PATCH /admin/users/:id/libraries', () => {
    const asOwner = () => `Bearer ${jwt.sign({ id: OWNER_ID }, secret)}`;
    const mockUsers = (byId: Record<string, any>) =>
      jest.spyOn(User, 'findById').mockImplementation((id: any) => {
        const target = byId[String(id)] ?? null;
        return { select: jest.fn().mockResolvedValue(target), then: (r: any, j: any) => Promise.resolve(target).then(r, j) } as any;
      });

    it('saves the chosen libraries for a managed profile', async () => {
      const owner = makeUser({ _id: OWNER_ID });
      const kid = makeUser({ _id: KID_ID, role: 'viewer', managedBy: OWNER_ID, permissions: { allowAdult: false, allowDelete: false, libraries: [] } });
      mockUsers({ [OWNER_ID]: owner, [KID_ID]: kid });
      const find = jest.spyOn(Library, 'find').mockResolvedValue([{ _id: LIB_B, userId: OWNER_ID }] as any);

      const res = await request(app)
        .patch(`/api/admin/users/${KID_ID}/libraries`)
        .set('Authorization', asOwner())
        .send({ libraries: [LIB_B] });

      expect(res.status).toBe(200);
      expect(res.body.libraries).toEqual([LIB_B]);
      expect(find).toHaveBeenCalledWith(expect.objectContaining({ userId: OWNER_ID }));
      expect(kid.permissions.libraries.map(String)).toEqual([LIB_B]);
      expect(kid.save).toHaveBeenCalled();
    });

    it('accepts an empty list (all libraries)', async () => {
      const owner = makeUser({ _id: OWNER_ID });
      const kid = makeUser({ _id: KID_ID, role: 'viewer', managedBy: OWNER_ID, permissions: { libraries: [LIB_B] } });
      mockUsers({ [OWNER_ID]: owner, [KID_ID]: kid });

      const res = await request(app)
        .patch(`/api/admin/users/${KID_ID}/libraries`)
        .set('Authorization', asOwner())
        .send({ libraries: [] });

      expect(res.status).toBe(200);
      expect(kid.permissions.libraries).toEqual([]);
    });

    it('rejects a library that belongs to another account', async () => {
      const owner = makeUser({ _id: OWNER_ID });
      const kid = makeUser({ _id: KID_ID, role: 'viewer', managedBy: OWNER_ID });
      mockUsers({ [OWNER_ID]: owner, [KID_ID]: kid });
      // The owner-scoped query finds nothing for the foreign id
      jest.spyOn(Library, 'find').mockResolvedValue([] as any);

      const res = await request(app)
        .patch(`/api/admin/users/${KID_ID}/libraries`)
        .set('Authorization', asOwner())
        .send({ libraries: ['507f1f77bcf86cd7994390cc'] });

      expect(res.status).toBe(400);
      expect(kid.save).not.toHaveBeenCalled();
    });

    it('rejects ids that are not a list of ObjectIds', async () => {
      const owner = makeUser({ _id: OWNER_ID });
      const kid = makeUser({ _id: KID_ID, role: 'viewer', managedBy: OWNER_ID });
      mockUsers({ [OWNER_ID]: owner, [KID_ID]: kid });

      for (const libraries of ['all', ['not-an-id'], [{ $gt: '' }]]) {
        const res = await request(app)
          .patch(`/api/admin/users/${KID_ID}/libraries`)
          .set('Authorization', asOwner())
          .send({ libraries });
        expect(res.status).toBe(400);
      }
      expect(kid.save).not.toHaveBeenCalled();
    });

    it('refuses to change a user from another account', async () => {
      const owner = makeUser({ _id: OWNER_ID });
      const stranger = makeUser({ _id: OTHER_ACCOUNT_USER_ID, role: 'viewer', managedBy: '507f1f77bcf86cd7994390dd' });
      mockUsers({ [OWNER_ID]: owner, [OTHER_ACCOUNT_USER_ID]: stranger });

      const res = await request(app)
        .patch(`/api/admin/users/${OTHER_ACCOUNT_USER_ID}/libraries`)
        .set('Authorization', asOwner())
        .send({ libraries: [] });

      expect(res.status).toBe(403);
      expect(stranger.save).not.toHaveBeenCalled();
    });

    it('is admin-only', async () => {
      const kid = makeUser({ _id: KID_ID, role: 'viewer', managedBy: OWNER_ID });
      mockUsers({ [KID_ID]: kid });

      const res = await request(app)
        .patch(`/api/admin/users/${KID_ID}/libraries`)
        .set('Authorization', `Bearer ${jwt.sign({ id: KID_ID }, secret)}`)
        .send({ libraries: [] });

      expect([401, 403]).toContain(res.status);
      expect(kid.save).not.toHaveBeenCalled();
    });
  });

  it('rejects a non-numeric TMDB id before calling TMDB', async () => {
    const res = await request(app).get('/api/tmdb/movie/..%2F..%2Fsomething');
    expect(res.status).toBe(400);
  });
});
