import util from 'util';

// Keeps the server's recent console output for the admin Logs page.
export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  id: number;
  time: string;
  level: LogLevel;
  message: string;
}

const MAX_ENTRIES = 1000;
const MAX_MESSAGE = 2000;
const entries: LogEntry[] = [];
let nextId = 1;
let installed = false;

// Never show secrets on the Logs page
export const redact = (text: string) =>
  text
    .replace(/(\b(?:token|api_key|apikey|key|access_token|refresh_token|code|password|pass|secret)=)[^&\s"']+/gi, '$1[hidden]')
    // The same inside a printed object, such as the request in an axios error: { api_key: '...' }
    .replace(/(\b(?:token|api_key|apikey|access_token|refresh_token|password|pass|secret|client_secret)["']?:\s*)(["'])[^"']*\2/gi, '$1$2[hidden]$2')
    .replace(/((?:Bearer|Basic)\s+)[A-Za-z0-9._~+/=-]+/g, '$1[hidden]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[token hidden]')
    .replace(/(mongodb(?:\+srv)?:\/\/[^:\s]+:)[^@\s]+@/gi, '$1[hidden]@');

export const addLog = (level: LogLevel, args: unknown[]) => {
  const message = redact(util.format(...args)).slice(0, MAX_MESSAGE);
  entries.push({ id: nextId++, time: new Date().toISOString(), level, message });
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
};

export const installLogCapture = () => {
  if (installed) return;
  installed = true;
  const original = { log: console.log, info: console.info, warn: console.warn, error: console.error };
  console.log = (...args: unknown[]) => { addLog('info', args); original.log(...args); };
  console.info = (...args: unknown[]) => { addLog('info', args); original.info(...args); };
  console.warn = (...args: unknown[]) => { addLog('warn', args); original.warn(...args); };
  console.error = (...args: unknown[]) => { addLog('error', args); original.error(...args); };
};

export const getLogs = (opts: { level?: string; after?: number; limit?: number; search?: string } = {}) => {
  const levels: LogLevel[] =
    opts.level === 'error' ? ['error'] : opts.level === 'warn' ? ['warn', 'error'] : ['info', 'warn', 'error'];
  const search = opts.search?.toLowerCase();
  const limit = Math.min(Math.max(opts.limit || 300, 1), MAX_ENTRIES);
  return entries
    .filter(e => e.id > (opts.after || 0) && levels.includes(e.level) && (!search || e.message.toLowerCase().includes(search)))
    .slice(-limit);
};

export const clearLogs = () => {
  entries.length = 0;
};
