import axios from 'axios';
import type { Readable } from 'stream';

// AI chat runs on the server so the Gemini API key never reaches the browser.
// Default: Google's alias for the newest Gemini Pro model, so the chat moves to new
// releases by itself instead of breaking when a pinned model is retired (as the old
// gemini-1.5-flash was). GEMINI_MODEL pins a specific model instead.
export const DEFAULT_MODEL = 'gemini-pro-latest';
// The Pro alias can point at a preview model; if Google rejects it, fall back to Flash
export const FALLBACK_MODEL = 'gemini-flash-latest';

export const getGeminiModels = (): string[] =>
  process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : [DEFAULT_MODEL, FALLBACK_MODEL];

export const MAX_MESSAGES = 40;
export const MAX_USER_MESSAGE_CHARS = 4000;
// Replies can be long; they come back as history on the next turn
export const MAX_ASSISTANT_MESSAGE_CHARS = 12000;
// Keeps requests under Express's 100kb JSON limit (the client trims old messages to fit)
export const MAX_TOTAL_CHARS = 80000;

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type ChatTopic = 'all' | 'movies' | 'music';

const SYSTEM_PROMPT = `You are CineTune AI, the entertainment companion built into Cineora, a personal media server. You help with:
- Movies: recommendations, plot analysis, directors and actors, genres, hidden gems, awards
- Music: recommendations, what songs are about, artists, genres, albums, playlists
- TV shows: episode guides, characters, seasons, comparisons
- Entertainment news and upcoming releases

Be conversational, warm and knowledgeable. Use light markdown when it helps: **bold**, *italic*, short bullet lists, and ### headings for longer answers. Keep answers concise; people often read on a phone. Don't reproduce song lyrics; summarise what a song is about instead. If asked about something unrelated to entertainment, briefly steer back to movies, music or TV.`;

const TOPIC_HINTS: Record<ChatTopic, string> = {
  all: '',
  movies: '\n\nThe user is on the Movies tab: lean towards films unless they ask otherwise.',
  music: '\n\nThe user is on the Music tab: lean towards music unless they ask otherwise.',
};

// Validates the conversation sent by the client. Returns an error message, or null if valid.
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

// Small per-user rate limit so one account can't burn through the API key
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 20;
const recentRequests = new Map<string, number[]>();

export const isRateLimited = (userId: string, now = Date.now()): boolean => {
  const recent = (recentRequests.get(userId) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    recentRequests.set(userId, recent);
    return true;
  }
  recent.push(now);
  recentRequests.set(userId, recent);
  return false;
};

export const resetRateLimits = () => recentRequests.clear();

// Pulls the text out of Gemini's server-sent events ("data: {json}" lines)
export const extractSseText = (line: string): string => {
  if (!line.startsWith('data:')) return '';
  try {
    const json = JSON.parse(line.slice(5).trim());
    const parts = json?.candidates?.[0]?.content?.parts || [];
    // Skip the model's internal reasoning if it is ever included
    return parts.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text || '').join('');
  } catch {
    return '';
  }
};

// Streams Gemini's reply, calling onText for each piece of text as it arrives.
export const streamGeminiChat = async (
  messages: ChatMessage[],
  topic: ChatTopic,
  onText: (text: string) => void,
  signal?: AbortSignal
): Promise<void> => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

  const body = {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT + TOPIC_HINTS[topic] }] },
    contents: messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    // Pro models think before answering and that counts towards the output limit,
    // so leave plenty of room or long thinking can leave the reply empty
    generationConfig: { temperature: 0.8, maxOutputTokens: 8192 },
  };

  const models = getGeminiModels();
  let response: { data: Readable } | null = null;
  for (let i = 0; i < models.length && !response; i++) {
    try {
      response = await axios.post<Readable>(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(models[i])}:streamGenerateContent?alt=sse`,
        body,
        {
          // Key in a header, not the URL, so it can't end up in request logs
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          responseType: 'stream',
          signal,
          // Pro models can take a while before the first words
          timeout: 120_000,
        }
      );
    } catch (err: any) {
      const status = err?.response?.status;
      const canFallBack = i < models.length - 1 && (status === 404 || status === 400);
      if (!canFallBack) throw err;
      console.warn(`[AI chat] ${models[i]} unavailable (${status}), falling back to ${models[i + 1]}`);
    }
  }
  if (!response) throw new Error('No Gemini model available');

  let buffer = '';
  for await (const chunk of response.data) {
    buffer += chunk.toString('utf8');
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    for (const line of lines) {
      const text = extractSseText(line);
      if (text) onText(text);
    }
  }
  const tail = extractSseText(buffer);
  if (tail) onText(tail);
};
