import { google } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';

// Google Photos through the Picker API. Since 2025 the Library API only returns photos
// an app uploaded itself, so listing someone's library no longer works; instead the
// user picks photos in Google's own picker and we show what they chose.
// https://developers.google.com/photos/picker
const PICKER = 'https://photospicker.googleapis.com/v1';
export const PICKER_SCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';

export interface PickerSession {
  id: string;
  pickerUri: string;
  mediaItemsSet?: boolean;
  expireTime?: string;
  pollingConfig?: { pollInterval?: string; timeoutIn?: string };
}

export interface PickedItem {
  id: string;
  createTime?: string;
  type?: 'PHOTO' | 'VIDEO' | 'TYPE_UNSPECIFIED';
  mediaFile?: {
    baseUrl: string;
    mimeType?: string;
    filename?: string;
    mediaFileMetadata?: { width?: number; height?: number };
  };
}

class GooglePhotosService {
  getOAuthClient(): OAuth2Client {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    return new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      `${frontendUrl}/google-callback`
    );
  }

  getClientForRefreshToken(refreshToken: string): OAuth2Client {
    const client = this.getOAuthClient();
    client.setCredentials({ refresh_token: refreshToken });
    return client;
  }

  generateAuthUrl() {
    return this.getOAuthClient().generateAuthUrl({
      access_type: 'offline',
      scope: [PICKER_SCOPE, 'openid', 'email'],
      prompt: 'consent', // make Google return a refresh token
    });
  }

  async authenticate(code: string) {
    const { tokens } = await this.getOAuthClient().getToken(code);
    return tokens;
  }

  async createSession(client: OAuth2Client): Promise<PickerSession> {
    const res = await client.request<PickerSession>({ url: `${PICKER}/sessions`, method: 'POST', data: {} });
    return res.data;
  }

  async getSession(client: OAuth2Client, sessionId: string): Promise<PickerSession> {
    const res = await client.request<PickerSession>({ url: `${PICKER}/sessions/${encodeURIComponent(sessionId)}` });
    return res.data;
  }

  async listPicked(client: OAuth2Client, sessionId: string, pageToken?: string) {
    const params = new URLSearchParams({ sessionId, pageSize: '100' });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await client.request<{ mediaItems?: PickedItem[]; nextPageToken?: string }>({ url: `${PICKER}/mediaItems?${params}` });
    return { items: res.data.mediaItems || [], nextPageToken: res.data.nextPageToken };
  }

  async deleteSession(client: OAuth2Client, sessionId: string) {
    await client.request({ url: `${PICKER}/sessions/${encodeURIComponent(sessionId)}`, method: 'DELETE' });
  }

  // Picked files are served from googleusercontent.com and need the user's access token
  async accessToken(client: OAuth2Client) {
    const { token } = await client.getAccessToken();
    return token;
  }
}

// Only Google's media hosts may be fetched through the image proxy (no open proxy / SSRF)
export const isGoogleMediaUrl = (raw: string) => {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && /(^|\.)googleusercontent\.com$/.test(url.hostname);
  } catch {
    return false;
  }
};

export default new GooglePhotosService();
