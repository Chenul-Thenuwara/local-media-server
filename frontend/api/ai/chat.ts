import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Readable } from 'stream';
import axios from 'axios';
import jwt from 'jsonwebtoken';

// Vercel version of the media server's POST /api/ai/chat (backend/src/routes/ai.ts),
// used when the web app isn't connected to a desktop server. Keep the two in step.

const MAX_MESSAGES = 40;
const MAX_USER_MESSAGE_CHARS = 4000;
const MAX_ASSISTANT_MESSAGE_CHARS = 12000;
const MAX_TOTAL_CHARS = 80000;

const SYSTEM_PROMPT = `You are CineTune AI, the entertainment companion built into Cineora, a personal media server. You help with:
- Movies: recommendations, plot analysis, directors and actors, genres, hidden gems, awards
- Music: recommendations, what songs are about, artists, genres, albums, playlists
- TV shows: episode guides, characters, seasons, comparisons
- Entertainment news and upcoming releases

Be conversational, warm and knowledgeable. Use light markdown when it helps: **bold**, *italic*, short bullet lists, and ### headings for longer answers. Keep answers concise; people often read on a phone. Don't reproduce song lyrics; summarise what a song is about instead. If asked about something unrelated to entertainment, briefly steer back to movies, music or TV.`;

const TOPIC_HINTS: Record<string, string> = {
  movies: '\n\nThe user is on the Movies tab: lean towards films unless they ask otherwise.',
  music: '\n\nThe user is on the Music tab: lean towards music unless they ask otherwise.',
};

interface ChatMessage { role: 'user' | 'assistant'; content: string }

export const validateMessages = (messages: unknown): string | null => {
  if (!Array.isArray(messages) || messages.length === 0) return 'messages must be a non-empty list';
  if (messages.length > MAX_MESSAGES) return `At most ${MAX_MESSAGES} messages per request`;
  for (const m of messages) {
    if (!m || typeof m !== 'object') return 'Invalid message';
    const { role, content } = m as Record<string, unknown>;
    if (role !== 'user' && role !== 'assistant') return 'Invalid message role';
    if (typeof content !== 'string' || !content.trim()) return 'Message content must be text';
    const limit = role === 'user' ? MAX_USER_MESSAGE_CHARS : MAX_ASSISTANT_MESSAGE_CHARS;
    if (content.length > limit) return `Messages are limited to ${limit} characters`;
  }
  const total = (messages as ChatMessage[]).reduce((n, m) => n + m.content.length, 0);
  if (total > MAX_TOTAL_CHARS) return 'The conversation is too long. Start a new chat.';
  if ((messages[messages.length - 1] as ChatMessage).role !== 'user') return 'The last message must be from the user';
  return null;
};

const extractSseText = (line: string): string => {
  if (!line.startsWith('data:')) return '';
  try {
    const json = JSON.parse(line.slice(5).trim());
    const parts = json?.candidates?.[0]?.content?.parts || [];
    return parts.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text || '').join('');
  } catch {
    return '';
  }
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Bypass-Tunnel-Reminder');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method not allowed' });

  // Signed-in users only: the API key is billed to the server owner
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ message: 'Not authorized, no token' });
  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET || '') as { id?: string; user?: { id?: string } };
    if (!decoded.id && !decoded.user?.id) return res.status(401).json({ message: 'Not authorized, token failed' });
  } catch {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ message: 'AI chat is not set up on this server. Add GEMINI_API_KEY to its environment.' });
  }

  const { messages, topic } = (req.body || {}) as { messages?: unknown; topic?: string };
  const error = validateMessages(messages);
  if (error) return res.status(400).json({ message: error });

  // Newest Gemini Pro by default, falling back to Flash if the Pro alias is rejected
  const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : ['gemini-pro-latest', 'gemini-flash-latest'];
  const body = {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT + (TOPIC_HINTS[topic || ''] || '') }] },
    contents: (messages as ChatMessage[]).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    // Room for Pro's thinking plus the reply
    generationConfig: { temperature: 0.8, maxOutputTokens: 8192 },
  };
  let started = false;
  try {
    let response: { data: Readable } | null = null;
    for (let i = 0; i < models.length && !response; i++) {
      try {
        response = await axios.post<Readable>(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(models[i])}:streamGenerateContent?alt=sse`,
          body,
          {
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            responseType: 'stream',
            timeout: 120_000,
          }
        );
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (!(i < models.length - 1 && (status === 404 || status === 400))) throw err;
      }
    }
    if (!response) throw new Error('No Gemini model available');

    const write = (text: string) => {
      if (!text) return;
      if (!started) {
        started = true;
        res.status(200);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
      }
      res.write(text);
    };

    let buffer = '';
    for await (const chunk of response.data) {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      lines.forEach(line => write(extractSseText(line)));
    }
    write(extractSseText(buffer));

    if (!started) return res.status(502).json({ message: 'The AI returned an empty reply. Try rephrasing your message.' });
    res.end();
  } catch (err) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    console.error('[AI chat] Gemini request failed:', status || (err as Error).message);
    if (started) {
      res.end('\n\n_(The reply was cut off. Please try again.)_');
      return;
    }
    if (status === 429) return res.status(429).json({ message: 'The AI service is busy right now. Try again in a moment.' });
    if (status === 400 || status === 403 || status === 404) {
      return res.status(502).json({ message: 'The AI service rejected the request. Check GEMINI_API_KEY and GEMINI_MODEL on the server.' });
    }
    return res.status(502).json({ message: 'Could not reach the AI service. Try again.' });
  }
}
