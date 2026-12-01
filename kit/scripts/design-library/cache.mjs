// Content-hash cache. Each entry is keyed by a hash of the input text plus everything else that changes the result,
// and the whole cache is keyed by a hash of the scanner's own source, so editing the scanner throws the cache away.
// Entries not used in a run are dropped when the cache is saved, so it never grows past the repo's size.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const hash = (...parts) => crypto.createHash('sha1').update(parts.join('\u0000')).digest('hex');
const scannerVersion = () => hash(...fs.readdirSync(HERE).filter((f) => f.endsWith('.mjs')).sort().map((f) => f + fs.readFileSync(path.join(HERE, f), 'utf8')));

export function openCache(dir, enabled = true) {
  const file = dir ? path.join(dir, 'scan-cache.json') : null;
  const version = scannerVersion();
  let store = {};
  if (enabled && file && fs.existsSync(file)) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (j.version === version && j.entries && typeof j.entries === 'object') store = j.entries; } catch { /* corrupt cache: start empty */ } }
  const used = {}; const stats = { hits: 0, misses: 0, enabled: !!(enabled && file) };
  return {
    stats,
    memo(kind, key, fn) {
      if (!stats.enabled) return fn();
      const k = kind + ':' + key;
      if (k in store) { stats.hits++; used[k] = store[k]; return structuredClone(store[k]); }
      stats.misses++; const v = fn(); used[k] = v; return structuredClone(v);
    },
    save() {
      if (!stats.enabled) return;
      try { fs.mkdirSync(dir, { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify({ version, saved: new Date().toISOString(), entries: used })); fs.renameSync(tmp, file); } catch { /* cache is optional */ }
    },
  };
}
