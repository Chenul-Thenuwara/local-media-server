import { Router, Request, Response } from 'express';
import { protect } from '../middleware/authMiddleware';
import {
  validateMessages,
  isRateLimited,
  streamGeminiChat,
  ChatMessage,
  ChatTopic,
} from '../services/aiChatService';

const router = Router();

// POST /api/ai/chat  { messages: [{ role, content }], topic? }
// Streams the reply back as plain text chunks.
router.post('/chat', protect, async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ message: 'AI chat is not set up on this server. Add GEMINI_API_KEY to its environment.' });
  }

  const { messages, topic } = req.body || {};
  const error = validateMessages(messages);
  if (error) return res.status(400).json({ message: error });

  const userId = String(req.user?._id || req.user?.id || '');
  if (isRateLimited(userId)) {
    return res.status(429).json({ message: 'Too many messages. Wait a minute and try again.' });
  }

  const safeTopic: ChatTopic = topic === 'movies' || topic === 'music' ? topic : 'all';

  // Stop calling Gemini if the user closes the page or presses Stop
  const controller = new AbortController();
  res.on('close', () => controller.abort());

  let started = false;
  let model = '';
  try {
    await streamGeminiChat(
      (messages as ChatMessage[]).map(m => ({ role: m.role, content: m.content })),
      safeTopic,
      (text) => {
        if (!started) {
          started = true;
          res.status(200);
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
          res.setHeader('X-Accel-Buffering', 'no');
          // Which model answered (Pro, or Flash when Pro isn't available to this key)
          if (model) res.setHeader('X-AI-Model', model);
          res.setHeader('Access-Control-Expose-Headers', 'X-AI-Model');
        }
        res.write(text);
      },
      controller.signal,
      (m) => { model = m; }
    );
    if (!started) {
      return res.status(502).json({ message: 'The AI returned an empty reply. Try rephrasing your message.' });
    }
    res.end();
  } catch (err: any) {
    if (controller.signal.aborted) return;
    const status = err?.response?.status;
    console.error('[AI chat] Gemini request failed:', status || err?.message);
    if (started) {
      // Headers are already sent: end the stream with a note instead of a status code
      res.end('\n\n_(The reply was cut off. Please try again.)_');
      return;
    }
    if (status === 429) {
      return res.status(429).json({ message: 'The AI service is busy right now. Try again in a moment.' });
    }
    if (status === 400 || status === 403 || status === 404) {
      return res.status(502).json({ message: 'The AI service rejected the request. Check GEMINI_API_KEY and GEMINI_MODEL on the server.' });
    }
    res.status(502).json({ message: 'Could not reach the AI service. Try again.' });
  }
});

export default router;
