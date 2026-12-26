import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = +process.env.PORT || 8080;
const MAX_BYTES = 2 * 1024 ** 3; // per uploaded file

const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png', wasm: 'application/wasm', pdf: 'application/pdf',
  md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
};
const ext = name => path.extname(name).slice(1).toLowerCase();
const kindOf = name => ({ pdf: 'pdf', md: 'nav', txt: 'nav', mp3: 'media', m4a: 'media', wav: 'media', ogg: 'media', mp4: 'media', webm: 'media', mov: 'media' })[ext(name)];
const safeName = n => n.length <= 200 && !n.startsWith('.') && !/[\\/\0]/.test(n) && path.basename(n) === n;

const BLOBS = path.join(DATA, 'blobs');
fs.mkdirSync(path.join(DATA, 'files'), { recursive: true });
fs.mkdirSync(BLOBS, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'app.db'));
const addColumn = sql => { try { db.exec(sql); } catch { /* column already there */ } };
db.exec(`CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  position REAL NOT NULL DEFAULT 0,
  updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);

addColumn('ALTER TABLE sessions ADD COLUMN duration REAL NOT NULL DEFAULT 0'); // length of the recording, for the progress bar

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const dirOf = id => path.join(DATA, 'files', String(id));

function json(res, body, status = 200) {
  res.writeHead(status, { 'Content-Type': TYPES.json, 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new HttpError(415, 'Send JSON');
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 10_000) throw new HttpError(413, 'Body too large'); }
  try { return JSON.parse(raw); } catch { throw new HttpError(400, 'Bad JSON'); }
}

// Caching matters once the app is reached over the internet: without it every visit downloads the
// PDF engine (about 2 MB) and every document again. `cache` is the Cache-Control value;
// 'no-cache' means "keep a copy, but ask first": an unchanged file is then answered with a short 304.
const WEEK = 'public, max-age=604800', FOREVER = 'public, max-age=31536000, immutable';
async function sendFile(req, res, file, cache = 'no-cache') {
  const st = await fsp.stat(file).catch(() => null);
  if (!st?.isFile()) throw new HttpError(404, 'Not found');
  const etag = `"${st.size}-${Math.round(st.mtimeMs)}"`;
  const head = { 'Content-Type': TYPES[ext(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', ETag: etag, 'Cache-Control': cache };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); return res.end(); }
  if (req.headers['if-range'] && req.headers['if-range'] !== etag) delete req.headers.range; // the file changed: send all of it
  let start = 0, end = st.size - 1, status = 200;
  // Range support: browsers need it to seek in audio and video, and pdf.js uses it to load pages on demand.
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], end); }
    else start = Math.max(0, st.size - +m[2]);
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    status = 206;
    head['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
  }
  head['Content-Length'] = end - start + 1;
  res.writeHead(status, head);
  if (req.method === 'HEAD' || st.size === 0) return res.end();
  fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}

function inside(base, parts) {
  const file = path.join(base, ...parts);
  if (!file.startsWith(base + path.sep)) throw new HttpError(404, 'Not found');
  return file;
}

// `shared` is how many other places hold the very same file (see unify).
async function listFiles(id) {
  const names = await fsp.readdir(dirOf(id)).catch(() => []);
  return Promise.all(names.filter(n => !n.startsWith('.')).sort().map(async name => {
    const st = await fsp.stat(path.join(dirOf(id), name));
    return { name, kind: kindOf(name), size: st.size, v: Math.round(st.mtimeMs), shared: Math.max(0, st.nlink - 2) };
  }));
}

// Identical files are stored once, whatever session or name they have: each copy is a hard link
// to one blob named by its SHA-256. Files are never changed in place, so sharing them is safe.
async function unify(file, hex) {
  const blob = path.join(BLOBS, hex);
  try { await fsp.link(file, blob); } // first copy: the blob is this file
  catch (e) {
    if (e.code !== 'EEXIST') throw e;
    await fsp.rm(file);
    await fsp.link(blob, file);
  }
}
// Blobs that no session uses any more are removed.
async function sweep() {
  for (const n of await fsp.readdir(BLOBS)) {
    const f = path.join(BLOBS, n);
    if ((await fsp.stat(f)).nlink === 1) await fsp.rm(f);
  }
}
// Files uploaded before sharing existed are unified once, in the background, at start.
async function unifyOld() {
  for (const id of await fsp.readdir(path.join(DATA, 'files'))) for (const f of await listFiles(id)) {
    const file = path.join(dirOf(id), f.name);
    if ((await fsp.stat(file)).nlink > 1) continue;
    const hash = createHash('sha256');
    await pipeline(fs.createReadStream(file), hash);
    await unify(file, hash.digest('hex'));
  }
}

async function upload(req, id, name) {
  const kind = kindOf(name);
  if (!safeName(name) || !kind) throw new HttpError(415, 'Allowed files: pdf, md, txt, mp3, m4a, wav, ogg, mp4, webm, mov');
  if (+req.headers['content-length'] > MAX_BYTES) throw new HttpError(413, 'File is larger than 2 GB');
  const dir = dirOf(id), tmp = path.join(dir, '.upload-' + randomUUID());
  await fsp.mkdir(dir, { recursive: true });
  let size = 0;
  const hash = createHash('sha256');
  try {
    await pipeline(req, async function* (src) {
      for await (const chunk of src) {
        if ((size += chunk.length) > MAX_BYTES) throw new HttpError(413, 'File is larger than 2 GB');
        hash.update(chunk);
        yield chunk;
      }
    }, fs.createWriteStream(tmp));
    await unify(tmp, hash.digest('hex'));
    await fsp.rename(tmp, path.join(dir, name));
  } catch (e) {
    await fsp.rm(tmp, { force: true });
    throw e;
  }
  // A session has one navigation file and one recording: a new one replaces the old one.
  if (kind !== 'pdf') {
    for (const f of await listFiles(id)) if (f.kind === kind && f.name !== name) await fsp.rm(path.join(dir, f.name));
  }
  await sweep();
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x'), p = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const get = req.method === 'GET' || req.method === 'HEAD';

  if (get && p.length === 0) return sendFile(req, res, path.join(ROOT, 'public', 'index.html'));
  if (get && p.length === 1 && p[0] === 'navigation-prompt.md') return sendFile(req, res, path.join(ROOT, 'navigation-prompt.md'));
  if (get && p[0] === 'icons') return sendFile(req, res, inside(path.join(ROOT, 'node_modules', 'lucide-static', 'icons'), p.slice(1)), WEEK);
  if (get && p[0] === 'pdfjs') return sendFile(req, res, inside(path.join(ROOT, 'node_modules', 'pdfjs-dist'), p.slice(1)), WEEK);
  if (get && p[0] === 'files' && p.length === 3 && /^\d+$/.test(p[1]) && safeName(p[2])) return sendFile(req, res, path.join(dirOf(p[1]), p[2]), url.searchParams.has('v') ? FOREVER : 'no-cache'); // an address with its version (?v=) never changes
  if (get && p.length === 1) return sendFile(req, res, inside(path.join(ROOT, 'public'), p));

  if (p[0] !== 'api' || p[1] !== 'sessions') throw new HttpError(404, 'Not found');

  if (p.length === 2) {
    if (get) {
      const rows = db.prepare('SELECT * FROM sessions ORDER BY updated DESC, id DESC').all();
      return json(res, await Promise.all(rows.map(async s => ({ ...s, files: await listFiles(s.id) }))));
    }
    if (req.method === 'POST') {
      const name = String((await readJson(req)).name || '').trim().slice(0, 100);
      if (!name) throw new HttpError(400, 'Name is required');
      const { lastInsertRowid } = db.prepare('INSERT INTO sessions (name) VALUES (?)').run(name);
      return json(res, { id: Number(lastInsertRowid) }, 201);
    }
    throw new HttpError(405, 'Method not allowed');
  }

  if (!/^\d+$/.test(p[2])) throw new HttpError(404, 'Not found');
  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(p[2]);
  if (!session) throw new HttpError(404, 'Session not found');

  if (p.length === 3) {
    if (get) return json(res, { ...session, files: await listFiles(session.id) });
    if (req.method === 'PATCH') {
      const body = await readJson(req);
      const name = body.name === undefined ? session.name : String(body.name).trim().slice(0, 100);
      const position = body.position === undefined ? session.position : +body.position;
      const duration = body.duration === undefined ? session.duration : +body.duration;
      const ok = n => n >= 0 && Number.isFinite(n);
      if (!name || !ok(position) || !ok(duration)) throw new HttpError(400, 'Bad name, position or duration');
      db.prepare('UPDATE sessions SET name = ?, position = ?, duration = ?, updated = CURRENT_TIMESTAMP WHERE id = ?').run(name, position, duration, session.id);
      res.writeHead(204); return res.end();
    }
    if (req.method === 'DELETE') {
      await fsp.rm(dirOf(session.id), { recursive: true, force: true });
      db.prepare('DELETE FROM sessions WHERE id = ?').run(session.id);
      await sweep();
      res.writeHead(204); return res.end();
    }
    throw new HttpError(405, 'Method not allowed');
  }

  if (p.length === 5 && p[3] === 'files' && req.method === 'PUT') {
    await upload(req, session.id, p[4]);
    res.writeHead(204); return res.end();
  }
  throw new HttpError(404, 'Not found');
}

http.createServer((req, res) => {
  handle(req, res).catch(e => {
    const status = e.status || (e instanceof URIError ? 400 : 500);
    if (status === 500) console.error(e);
    if (res.headersSent) return res.destroy();
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
    res.end(status === 500 ? 'Server error' : e.message);
  });
}).listen(PORT, HOST, () => console.log(`Context Highlighter on http://${HOST}:${PORT}  (data in ${DATA})`));
unifyOld().catch(e => console.error('Could not unify old files:', e.message));
