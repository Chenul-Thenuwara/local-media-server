import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send, Bot, User, Sparkles, Film, Music, Trash2, ChevronDown, Square, Copy, Check, RotateCcw, AlertTriangle,
  Gem, Disc3, Tv, AudioLines, Rocket, Brain, Trophy, Clapperboard, ListMusic, Guitar, Mic2, Piano,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { getBaseUrl } from '../../lib/api';

// The chat goes through our own server (POST /api/ai/chat), which holds the Gemini
// API key. It used to call Gemini from the browser with the key built into the page.

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string; // ISO, so the conversation can be saved
  // Local-only messages (welcome text, errors) are never sent to the model
  local?: boolean;
  error?: boolean;
}

type Topic = 'all' | 'movies' | 'music';

// Mirrors the server's limits (backend/src/services/aiChatService.ts)
const MAX_INPUT_CHARS = 4000;
const HISTORY_CHAR_BUDGET = 60000;
const HISTORY_MAX_MESSAGES = 30;
const SAVED_MESSAGES = 60;

const TOPIC_STARTERS: Record<Topic, { icon: LucideIcon; text: string }[]> = {
  all: [
    { icon: Gem, text: 'Recommend me a hidden gem movie' },
    { icon: Disc3, text: 'What are the best albums of this decade?' },
    { icon: Tv, text: 'Best binge-worthy TV shows right now' },
    { icon: AudioLines, text: 'What makes a great film score?' },
  ],
  movies: [
    { icon: Rocket, text: 'Best sci-fi films of all time?' },
    { icon: Brain, text: 'Recommend a psychological thriller' },
    { icon: Trophy, text: 'Which movie deserved to win the Oscar?' },
    { icon: Clapperboard, text: 'Explain the ending of Inception' },
  ],
  music: [
    { icon: ListMusic, text: 'Recommend songs similar to Bohemian Rhapsody' },
    { icon: Guitar, text: 'Best rock albums ever made?' },
    { icon: Mic2, text: 'Who are the most influential artists of the 2010s?' },
    { icon: Piano, text: 'Explain jazz music theory simply' },
  ],
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code class="bg-white/10 rounded px-1 py-0.5 text-[0.85em] font-mono text-apple-blue">$1</code>');
}

// Small markdown renderer: headings, bullet/numbered lists, paragraphs.
// Input is HTML-escaped first, so model output can't inject markup.
function formatMessage(text: string): string {
  const lines = escapeHtml(text).split('\n');
  const html: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) html.push(`<p>${paragraph.map(formatInline).join('<br/>')}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (list) html.push(`</${list}>`);
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*(?:[-*•])\s+(.*)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const heading = line.match(/^(#{1,3})\s+(.*)$/);

    if (bullet || numbered) {
      flushParagraph();
      const kind = bullet ? 'ul' : 'ol';
      if (list !== kind) {
        closeList();
        list = kind;
        html.push(kind === 'ul' ? '<ul class="list-disc pl-5 space-y-1">' : '<ol class="list-decimal pl-5 space-y-1">');
      }
      html.push(`<li>${formatInline((bullet || numbered)![1])}</li>`);
    } else if (heading) {
      flushParagraph();
      closeList();
      html.push(`<h3 class="font-bold text-white text-[0.95em]">${formatInline(heading[2])}</h3>`);
    } else if (!line.trim()) {
      flushParagraph();
      closeList();
    } else {
      closeList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  closeList();
  return html.join('');
}

function getUser(): { id: string; firstName: string } {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    return { id: String(user.id || user._id || 'guest'), firstName: user.name?.split(' ')[0] || '' };
  } catch {
    return { id: 'guest', firstName: '' };
  }
}

function buildWelcome(): Message {
  const { firstName } = getUser();
  const greeting = firstName ? `Hey **${firstName}**!` : 'Hey there!';
  return {
    id: `welcome-${Date.now()}`,
    role: 'assistant',
    content: `${greeting} I'm your entertainment guide. Ask me anything about movies, music, TV shows, artists or directors. What are you in the mood for today?`,
    timestamp: new Date().toISOString(),
    local: true,
  };
}

// Each profile keeps its own conversation (profiles share a device)
const storageKey = () => `aiChat:${getUser().id}`;

function loadConversation(): Message[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()) || 'null');
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {
    // ignore a corrupt entry
  }
  return [buildWelcome()];
}

// The most recent messages that fit the server's limits, oldest first
function buildHistory(msgs: Message[]) {
  const usable = msgs.filter(m => !m.local && !m.error && m.content.trim());
  const picked: { role: 'user' | 'assistant'; content: string }[] = [];
  let chars = 0;
  for (let i = usable.length - 1; i >= 0 && picked.length < HISTORY_MAX_MESSAGES; i--) {
    const m = usable[i];
    const content = m.role === 'assistant' ? m.content.slice(0, 12000) : m.content;
    if (chars + content.length > HISTORY_CHAR_BUDGET) break;
    chars += content.length;
    picked.unshift({ role: m.role, content });
  }
  // The model expects the conversation to start with the user
  while (picked.length && picked[0].role !== 'user') picked.shift();
  return picked;
}

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export default function AiChat() {
  const [messages, setMessages] = useState<Message[]>(loadConversation);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [topic, setTopic] = useState<Topic>('all');
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Which Gemini answered last: Pro, or Flash when Pro isn't available to the server's key
  const [modelName, setModelName] = useState('Gemini');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stickToBottom = useRef(true);

  const { firstName } = getUser();

  // Save the conversation (without a half-streamed reply's loading state)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(messages.slice(-SAVED_MESSAGES)));
    } catch {
      // storage full or unavailable: the chat still works, it just isn't saved
    }
  }, [messages]);

  // Stop a running reply when leaving the page
  useEffect(() => () => abortRef.current?.abort(), []);

  const scrollToBottom = useCallback((smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' });
  }, []);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const handleScroll = () => {
      const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 120;
      stickToBottom.current = nearBottom;
      setShowScrollBtn(!nearBottom);
    };
    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, []);

  // Follow the reply as it streams in, unless the user scrolled up to read
  useEffect(() => {
    if (stickToBottom.current) scrollToBottom(!isLoading);
  }, [messages, isLoading, scrollToBottom]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`;
    }
  }, [input]);

  const sendMessage = async (messageText: string, baseMessages: Message[] = messages) => {
    const text = messageText.trim().slice(0, MAX_INPUT_CHARS);
    if (!text || isLoading) return;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    const replyId = `ai-${Date.now()}`;
    const conversation = [...baseMessages, userMessage];

    setMessages([...conversation, { id: replyId, role: 'assistant', content: '', timestamp: new Date().toISOString() }]);
    setInput('');
    setIsLoading(true);
    stickToBottom.current = true;

    const controller = new AbortController();
    abortRef.current = controller;
    const updateReply = (patch: Partial<Message>) =>
      setMessages(prev => prev.map(m => (m.id === replyId ? { ...m, ...patch } : m)));

    let received = '';
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${getBaseUrl()}/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Bypass-Tunnel-Reminder': 'true',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ messages: buildHistory(conversation), topic }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        let message = 'Something went wrong. Please try again.';
        try {
          const data = await response.json();
          if (data?.message) message = data.message;
        } catch {
          // non-JSON error body
        }
        if (response.status === 401) message = 'Your session has expired. Sign in again to keep chatting.';
        throw new Error(message);
      }

      const model = response.headers.get('X-AI-Model') || '';
      if (model) setModelName(/pro/i.test(model) ? 'Gemini Pro' : /lite/i.test(model) ? 'Gemini Flash-Lite' : /flash/i.test(model) ? 'Gemini Flash' : 'Gemini');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        received += decoder.decode(value, { stream: true });
        updateReply({ content: received });
      }
      received += decoder.decode();
      updateReply({ content: received || 'Sorry, I could not come up with a reply.', timestamp: new Date().toISOString() });
    } catch (error) {
      if (controller.signal.aborted) {
        // Stopped by the user: keep what arrived, drop an empty bubble
        if (received.trim()) updateReply({ content: received });
        else setMessages(prev => prev.filter(m => m.id !== replyId));
      } else {
        const errMsg = error instanceof Error ? error.message : 'Something went wrong.';
        updateReply({ content: errMsg, error: true });
      }
    } finally {
      abortRef.current = null;
      setIsLoading(false);
    }
  };

  const stop = () => abortRef.current?.abort();

  // Re-send the user message before a failed reply
  const retry = (errorId: string) => {
    const index = messages.findIndex(m => m.id === errorId);
    const lastUser = [...messages.slice(0, index)].reverse().find(m => m.role === 'user');
    if (!lastUser) return;
    const base = messages.slice(0, messages.indexOf(lastUser));
    sendMessage(lastUser.content, base);
  };

  const copy = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      setTimeout(() => setCopiedId(id => (id === message.id ? null : id)), 1500);
    } catch {
      // clipboard not available (e.g. insecure context)
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends on keyboards; on phones Enter adds a line and the Send button sends
    const isTouch = window.matchMedia('(hover: none)').matches;
    if (e.key === 'Enter' && !e.shiftKey && !isTouch && !e.nativeEvent.isComposing) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const clearChat = () => {
    abortRef.current?.abort();
    setMessages([buildWelcome()]);
  };

  const isFresh = messages.every(m => m.local);
  const lastId = messages[messages.length - 1]?.id;

  return (
    <div className="h-full flex flex-col bg-black relative">

      {/* ── Header ── */}
      <div className="px-4 md:px-8 pt-4 md:pt-8 pb-3 md:pb-4 shrink-0 border-b border-white/5 md:border-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 md:gap-4">
          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            <Sparkles strokeWidth={1.75} className="w-7 h-7 md:w-8 md:h-8 text-apple-blue shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">AI Chat</h1>
                <span className="text-[10px] font-medium px-2 py-0.5 bg-apple-blue/15 text-apple-blue rounded-full border border-apple-blue/20 whitespace-nowrap">{modelName}</span>
              </div>
              <p className="text-gray-400 text-xs md:text-sm mt-0.5 md:mt-1 truncate">
                {firstName ? `Welcome back, ${firstName}` : 'Ask about movies, music & TV shows'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Topic tabs */}
            <div className="flex flex-1 lg:flex-none items-center gap-1 bg-gray-800/60 rounded-xl p-1" role="tablist" aria-label="Topic">
              {([
                { key: 'all',    label: 'All',    icon: Sparkles },
                { key: 'movies', label: 'Movies', icon: Film    },
                { key: 'music',  label: 'Music',  icon: Music   },
              ] as const).map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={topic === key}
                  onClick={() => setTopic(key)}
                  className={cn(
                    'flex flex-1 lg:flex-none items-center justify-center gap-1.5 px-3 py-2 md:py-1.5 rounded-lg text-xs font-medium transition-all duration-200',
                    topic === key ? 'bg-apple-blue text-white shadow-md' : 'text-gray-400 hover:text-white'
                  )}
                >
                  <Icon size={12} />
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={clearChat}
              title="New chat"
              aria-label="Start a new chat"
              className="w-10 h-10 md:w-9 md:h-9 shrink-0 flex items-center justify-center rounded-xl text-gray-500 hover:text-red-400 hover:bg-gray-800 transition-all duration-200"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Messages ── */}
      <div
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto overscroll-contain px-3 md:px-8 py-4 space-y-4 md:space-y-5"
        style={{ scrollbarWidth: 'none' }}
        aria-live="polite"
      >
        <AnimatePresence initial={false}>
          {messages.map((message) => {
            const streaming = isLoading && message.id === lastId && message.role === 'assistant';
            return (
              <motion.div
                key={message.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className={cn('flex gap-2 md:gap-3', message.role === 'user' ? 'justify-end' : 'justify-start')}
              >
                {message.role === 'assistant' && (
                  <div className="hidden sm:flex w-8 h-8 rounded-xl bg-gray-800 border border-white/10 items-center justify-center shrink-0 mt-1 text-apple-blue">
                    <Bot size={15} />
                  </div>
                )}

                <div className={cn(
                  'max-w-[88%] sm:max-w-[80%] md:max-w-[70%] min-w-0 rounded-2xl px-4 py-3',
                  message.role === 'user'
                    ? 'bg-apple-blue text-white rounded-tr-sm'
                    : message.error
                      ? 'bg-red-500/10 border border-red-500/20 text-red-200 rounded-tl-sm'
                      : 'bg-gray-800/70 border border-white/8 text-gray-100 rounded-tl-sm'
                )}>
                  {streaming && !message.content ? (
                    // Waiting for the first words
                    <div className="flex items-center gap-1.5 py-1.5" aria-label="AI is typing">
                      {[0, 1, 2].map(i => (
                        <motion.div
                          key={i}
                          className="w-1.5 h-1.5 bg-apple-blue rounded-full"
                          animate={{ y: ['0%', '-60%', '0%'] }}
                          transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
                        />
                      ))}
                    </div>
                  ) : message.error ? (
                    <p className="flex items-start gap-2 text-[15px] md:text-sm leading-relaxed break-words">
                      <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-300" aria-hidden="true" />
                      <span>{message.content}</span>
                    </p>
                  ) : message.role === 'user' ? (
                    <p className="text-[15px] md:text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>
                  ) : (
                    <div
                      className="text-[15px] md:text-sm leading-relaxed break-words space-y-2"
                      dangerouslySetInnerHTML={{ __html: formatMessage(message.content) }}
                    />
                  )}

                  {!streaming && (
                    <div className={cn(
                      'flex items-center gap-3 mt-2',
                      message.role === 'user' ? 'justify-end' : 'justify-between'
                    )}>
                      <p className={cn('text-[10px] leading-none', message.role === 'user' ? 'text-white/50' : 'text-gray-500')}>
                        {formatTime(message.timestamp)}
                      </p>
                      {message.role === 'assistant' && !message.local && (
                        message.error ? (
                          <button
                            onClick={() => retry(message.id)}
                            disabled={isLoading}
                            className="flex items-center gap-1 text-[11px] font-medium text-red-200 hover:text-white disabled:opacity-50"
                          >
                            <RotateCcw size={11} /> Try again
                          </button>
                        ) : (
                          <button
                            onClick={() => copy(message)}
                            aria-label="Copy reply"
                            className="flex items-center gap-1 text-[11px] text-gray-500 hover:text-white"
                          >
                            {copiedId === message.id ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>

                {message.role === 'user' && (
                  <div className="hidden sm:flex w-8 h-8 rounded-xl bg-gray-800 border border-white/10 items-center justify-center shrink-0 mt-1 text-gray-400">
                    <User size={15} />
                  </div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>

        <div ref={messagesEndRef} />
      </div>

      {/* Scroll-to-bottom button */}
      <AnimatePresence>
        {showScrollBtn && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => { stickToBottom.current = true; scrollToBottom(); }}
            aria-label="Scroll to latest message"
            className="absolute bottom-28 md:bottom-32 right-4 md:right-8 z-20 w-10 h-10 md:w-9 md:h-9 bg-apple-blue hover:bg-blue-600 rounded-full flex items-center justify-center shadow-lg transition-colors"
          >
            <ChevronDown size={16} className="text-white" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* ── Starter prompts (fresh chat only) ── swipeable row on phones, grid on larger screens */}
      {isFresh && (
        <div className="px-3 md:px-8 pb-2 md:pb-3 shrink-0">
          <div className="flex md:grid md:grid-cols-2 gap-2 overflow-x-auto scrollbar-hide -mx-3 px-3 md:mx-0 md:px-0 snap-x">
            {TOPIC_STARTERS[topic].map(({ icon: Icon, text }, i) => (
              <motion.button
                key={text}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07 }}
                onClick={() => sendMessage(text)}
                className="snap-start shrink-0 w-[72%] sm:w-[45%] md:w-auto flex items-start gap-3 text-left px-4 py-3 bg-gray-800/60 hover:bg-gray-800 border border-white/8 hover:border-apple-blue/40 rounded-2xl text-sm text-gray-300 hover:text-white transition-all duration-200"
              >
                <Icon size={16} className="shrink-0 mt-0.5 text-apple-blue" aria-hidden="true" />
                <span>{text}</span>
              </motion.button>
            ))}
          </div>
        </div>
      )}

      {/* ── Input bar ── */}
      <div className="px-3 md:px-8 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-8 shrink-0 border-t border-white/5">
        <form onSubmit={handleSubmit} className="flex items-end gap-2 md:gap-3">
          <label htmlFor="ai-chat-input" className="sr-only">Message</label>
          <textarea
            id="ai-chat-input"
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value.slice(0, MAX_INPUT_CHARS))}
            onKeyDown={handleKeyDown}
            placeholder="Ask about movies, music, shows..."
            rows={1}
            enterKeyHint="send"
            // 16px on phones: smaller text makes iOS zoom the page when the field is focused
            className="flex-1 min-w-0 bg-gray-800/60 border border-white/10 hover:border-white/20 focus:border-apple-blue/60 rounded-2xl py-3 px-4 text-base md:text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-apple-blue/30 resize-none transition-all duration-200 leading-relaxed scrollbar-hide"
            style={{ maxHeight: '140px' }}
          />

          {isLoading ? (
            <button
              type="button"
              onClick={stop}
              aria-label="Stop generating"
              className="w-12 h-12 md:w-11 md:h-11 rounded-2xl flex items-center justify-center shrink-0 bg-gray-700 hover:bg-gray-600 text-white transition-colors"
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <motion.button
              type="submit"
              disabled={!input.trim()}
              whileTap={{ scale: 0.95 }}
              aria-label="Send message"
              className={cn(
                'w-12 h-12 md:w-11 md:h-11 rounded-2xl flex items-center justify-center shrink-0 transition-all duration-200',
                input.trim()
                  ? 'bg-apple-blue hover:bg-blue-600 text-white shadow-lg shadow-apple-blue/20'
                  : 'bg-gray-800 text-gray-600 cursor-not-allowed'
              )}
            >
              <Send size={16} />
            </motion.button>
          )}
        </form>
        <p className="hidden md:block text-center text-[11px] text-gray-600 mt-2.5">
          Press <kbd className="px-1 py-0.5 bg-gray-800 rounded text-gray-500 text-[10px]">Enter</kbd> to send ·{' '}
          <kbd className="px-1 py-0.5 bg-gray-800 rounded text-gray-500 text-[10px]">Shift+Enter</kbd> for new line
        </p>
      </div>
    </div>
  );
}
