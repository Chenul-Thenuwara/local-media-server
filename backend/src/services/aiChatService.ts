import axios from 'axios';
import type { Readable } from 'stream';

// AI chat runs on the server so the Gemini API key never reaches the browser.
// Default: Google's alias for the newest Gemini Pro model, so the chat moves to new
// releases by itself instead of breaking when a pinned model is retired (as the old
// gemini-1.5-flash was). GEMINI_MODEL pins a specific model instead.
export const DEFAULT_MODEL = 'gemini-pro-latest';
// The Pro alias can point at a preview model; if Google rejects it, fall back to Flash
export const FALLBACK_MODEL = 'gemini-flash-latest';
// Fastest, and the one with the most free-tier capacity (answers in about a second)
export const LAST_RESORT_MODEL = 'gemini-flash-lite-latest';

export const getGeminiModels = (): string[] =>
  process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : [DEFAULT_MODEL, FALLBACK_MODEL, LAST_RESORT_MODEL];

// How long a model may take to start answering before we try the next one. On free-tier
// keys Pro has no quota and Flash can take minutes, so the chat moves on instead of hanging.
export const START_TIMEOUT_MS = 25_000;

// Models that just failed are skipped for a while, so every message doesn't wait out the
// same quota error or 25s timeout first. The last model in the list is always tried.
const QUOTA_COOLDOWN_MS = 30 * 60_000;
const SLOW_COOLDOWN_MS = 10 * 60_000;
const modelCooldowns = new Map<string, number>();

const coolDown = (model: string, ms: number) => modelCooldowns.set(model, Date.now() + ms);
export const resetModelCooldowns = () => modelCooldowns.clear();

export const getAvailableModels = (now = Date.now()): string[] => {
  const all = getGeminiModels();
  const usable = all.filter((m, i) => i === all.length - 1 || (modelCooldowns.get(m) || 0) <= now);
  return usable;
};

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
  signal?: AbortSignal,
  onModel?: (model: string) => void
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

  const models = getAvailableModels();
  let response: { data: Readable } | null = null;
  let usedIndex = 0;
  for (let i = 0; i < models.length && !response; i++) {
    usedIndex = i;
    try {
      response = await axios.post<Readable>(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(models[i])}:streamGenerateContent?alt=sse`,
        body,
        {
          // Key in a header, not the URL, so it can't end up in request logs
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          responseType: 'stream',
          signal,
          // Give earlier models a short time to start, the last one longer
          timeout: i < models.length - 1 ? START_TIMEOUT_MS : 120_000,
        }
      );
    } catch (err: any) {
      const status = err?.response?.status;
      // 400/404: the alias isn't available to this key. 429: Pro's quota is used up, which is
      // what a free-tier key gets for Pro models. Flash has its own (free) quota.
      const timedOut = !err?.response && (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT') && !signal?.aborted;
      // 5xx: the model is overloaded or failing right now (common on the free tier)
      const canFallBack = i < models.length - 1 && ([400, 404, 429, 500, 502, 503, 504].includes(status) || timedOut);
      if (!canFallBack) throw err;
      coolDown(models[i], status === 429 ? QUOTA_COOLDOWN_MS : SLOW_COOLDOWN_MS);
      const why = status === 429 ? 'quota used up' : timedOut ? 'too slow to start' : `error ${status}`;
      console.warn(`[AI chat] ${models[i]} unavailable (${why}), using ${models[i + 1]} for now`);
    }
  }
  if (!response) throw new Error('No Gemini model available');
  onModel?.(models[usedIndex]);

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
