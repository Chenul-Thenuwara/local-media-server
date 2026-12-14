import api from '../lib/api';

export const adminService = {
  getStats: async () => {
    const response = await api.get('/admin/stats');
    return response.data;
  },

  getUsers: async () => {
    const response = await api.get('/admin/users');
    return response.data;
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  createUser: async (userData: any) => {
    const response = await api.post('/admin/users', userData);
    return response.data;
  },

  deleteUser: async (id: string) => {
    const response = await api.delete(`/admin/users/${id}`);
    return response.data;
  },

  updateUserRole: async (id: string, role: string) => {
    const response = await api.patch(`/admin/users/${id}/role`, { role });
    return response.data;
  },

  // Set ('1234') or remove ('') a managed profile's PIN
  resetUserPin: async (id: string, pin: string) => (await api.patch(`/admin/users/${id}/pin`, { pin })).data,

  // Which libraries a managed profile can see ([] = all)
  updateUserLibraries: async (id: string, libraries: string[]) => {
    const response = await api.patch(`/admin/users/${id}/libraries`, { libraries });
    return response.data;
  },

  // Library Management
  getLibraries: async () => {
    const response = await api.get('/libraries');
    return response.data;
  },

  createLibrary: async (libraryData: { name: string; path: string; type: string }) => {
    const response = await api.post('/libraries', libraryData);
    return response.data;
  },

  refreshLibrary: async (id: string) => {
    const response = await api.post(`/libraries/${id}/refresh`);
    return response.data;
  },

  deleteLibrary: async (id: string) => {
    const response = await api.delete(`/libraries/${id}`);
    return response.data;
  },

  // Media Tools
  refreshAllLibraries: async () => (await api.post('/admin/libraries/refresh-all')).data,
  reclassifyMedia: async () => (await api.post('/admin/reclassify')).data,
  getUnmatchedMedia: async () => (await api.get('/admin/media/unmatched')).data,
  matchMedia: async (id: string, tmdbId: number, type: 'movie' | 'tv') =>
    (await api.patch(`/admin/media/${id}/match`, { tmdbId, type })).data,
  getMissingMedia: async () => (await api.get('/admin/media/missing')).data,
  cleanupMissingMedia: async () => (await api.post('/admin/media/cleanup')).data,

  // Logs
  getLogs: async (params: { level?: string; after?: number; search?: string }) =>
    (await api.get('/admin/logs', { params })).data,
  clearLogs: async () => (await api.delete('/admin/logs')).data,

  // System Settings
  getSettings: async () => {
    const response = await api.get('/settings');
    return response.data;
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  updateSettings: async (settings: any) => {
    const response = await api.put('/settings', settings);
    return response.data;
  }
};
