import { Router } from 'express';
import axios from 'axios';
import googlePhotosService, { isGoogleMediaUrl } from '../services/googlePhotosService';
import User from '../models/User';
import { protect } from '../middleware/authMiddleware';

const router = Router();

// <img> tags can't send headers, so the image proxy also accepts ?token= (like video streams)
const protectWithQueryToken = (req: any, res: any, next: any) => {
  if (req.query.token) req.headers.authorization = `Bearer ${req.query.token}`;
  protect(req, res, next);
};

// Google rejected our stored token (revoked, or granted for the old Library API scope):
// forget it so the page offers to connect again
const isAuthProblem = (error: any) => {
  const status = error?.response?.status || error?.code;
  const message = String(error?.message || '');
  return status === 401 || status === 403 || /invalid_grant|insufficient authentication scopes|PERMISSION_DENIED/i.test(message);
};

const hydrateGoogleCredentials = async (req: any, res: any, next: any) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const user = await User.findById(userId);
    if (!user?.googleRefreshToken) {
      return res.status(401).json({ error: 'Google Photos not connected for your account', connected: false });
    }
    req.googleClient = googlePhotosService.getClientForRefreshToken(user.googleRefreshToken);
    req.googleUserId = user._id;
    next();
  } catch (err) {
    console.warn('Failed to load Google credentials', err);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

const handleGoogleError = async (req: any, res: any, error: any, what: string) => {
  if (isAuthProblem(error) && req.googleUserId) {
    await User.findByIdAndUpdate(req.googleUserId, { googleRefreshToken: null, googlePickerSessionId: null });
    return res.status(401).json({ error: 'Google Photos needs to be connected again', connected: false });
  }
  console.error(`[Google Photos] ${what} failed:`, error?.response?.status || error?.message);
  return res.status(502).json({ error: `Could not ${what}. Try again.` });
};

router.get('/auth/url', protect, (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({ error: 'Google Photos is not set up on this server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)' });
  }
  res.json({ url: googlePhotosService.generateAuthUrl() });
});

router.post('/auth/callback', protect, async (req: any, res: any) => {
  try {
    const { code } = req.body;
    // Only the signed-in user: never trust a userId from the request body
    const userId = req.user?.id || req.user?._id;
    if (!code) return res.status(400).json({ error: 'No code provided' });

    const tokens = await googlePhotosService.authenticate(code);
    if (userId && tokens.refresh_token) {
      await User.findByIdAndUpdate(userId, { googleRefreshToken: tokens.refresh_token, googlePickerSessionId: null });
    }
    // Keep the OAuth tokens on the server; the browser only needs to know it worked
    res.json({ connected: true, hasRefreshToken: !!tokens.refresh_token });
  } catch (error) {
    console.error('Google Auth Error:', (error as any)?.message);
    res.status(500).json({ error: 'Authentication failed' });
  }
});

// Connection state, and the last picker session (its photos stay viewable while it lasts)
router.get('/status', protect, async (req: any, res) => {
  const user = await User.findById(req.user?._id || req.user?.id).select('googleRefreshToken googlePickerSessionId');
  res.json({ connected: !!user?.googleRefreshToken, sessionId: user?.googlePickerSessionId || null });
});

router.post('/disconnect', protect, async (req: any, res) => {
  await User.findByIdAndUpdate(req.user?._id || req.user?.id, { googleRefreshToken: null, googlePickerSessionId: null });
  res.json({ connected: false });
});

// Start choosing photos: returns the Google picker link to open
router.post('/picker/session', protect, hydrateGoogleCredentials, async (req: any, res) => {
  try {
    const session = await googlePhotosService.createSession(req.googleClient);
    await User.findByIdAndUpdate(req.googleUserId, { googlePickerSessionId: session.id });
    res.json(session);
  } catch (error) {
    await handleGoogleError(req, res, error, 'open the Google Photos picker');
  }
});

// Poll until the user has finished picking (mediaItemsSet)
router.get('/picker/session/:id', protect, hydrateGoogleCredentials, async (req: any, res) => {
  try {
    res.json(await googlePhotosService.getSession(req.googleClient, String(req.params.id)));
  } catch (error: any) {
    if (error?.response?.status === 404) return res.status(404).json({ error: 'That selection has expired' });
    await handleGoogleError(req, res, error, 'check the picker');
  }
});

router.get('/picker/items', protect, hydrateGoogleCredentials, async (req: any, res) => {
  try {
    const sessionId = String(req.query.sessionId || '');
    if (!sessionId) return res.status(400).json({ error: 'sessionId is required' });
    const page = await googlePhotosService.listPicked(req.googleClient, sessionId, req.query.pageToken ? String(req.query.pageToken) : undefined);
    res.json({
      nextPageToken: page.nextPageToken || null,
      items: page.items
        .filter(i => i.mediaFile?.baseUrl)
        .map(i => ({
          id: i.id,
          type: i.type,
          createTime: i.createTime,
          filename: i.mediaFile!.filename,
          mimeType: i.mediaFile!.mimeType,
          width: i.mediaFile!.mediaFileMetadata?.width,
          height: i.mediaFile!.mediaFileMetadata?.height,
          baseUrl: i.mediaFile!.baseUrl,
        })),
    });
  } catch (error: any) {
    // Picked items can't be listed again once the session is gone (they expire after a while)
    if (error?.response?.status === 404 || error?.response?.status === 400) {
      await User.findByIdAndUpdate(req.googleUserId, { googlePickerSessionId: null });
      return res.status(410).json({ error: 'That selection has expired. Choose your photos again.' });
    }
    await handleGoogleError(req, res, error, 'load the chosen photos');
  }
});

// Image proxy: picked files need the user's Google token, which stays on the server.
// ?u=<baseUrl>&size=w400-h400 (thumbnails) or size=d for the original
router.get('/picker/image', protectWithQueryToken, hydrateGoogleCredentials, async (req: any, res) => {
  const base = String(req.query.u || '');
  const size = String(req.query.size || 'w512-h512');
  if (!isGoogleMediaUrl(base)) return res.status(400).json({ error: 'Invalid image address' });
  if (!/^(w\d{1,4}-h\d{1,4}(-c)?|d|dv)$/.test(size)) return res.status(400).json({ error: 'Invalid size' });
  try {
    const token = await googlePhotosService.accessToken(req.googleClient);
    const upstream = await axios.get(`${base}=${size}`, {
      headers: { Authorization: `Bearer ${token}` },
      responseType: 'stream',
      timeout: 30_000,
      maxRedirects: 3,
    });
    res.setHeader('Content-Type', upstream.headers['content-type'] || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3000');
    upstream.data.pipe(res);
  } catch (error) {
    await handleGoogleError(req, res, error, 'load the image');
  }
});

export default router;
