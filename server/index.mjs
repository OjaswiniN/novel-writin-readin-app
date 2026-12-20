import { studio } from './studio.mjs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { extname } from 'node:path';

const db = new DatabaseSync(process.env.DB_PATH || 'catalog.sqlite');
db.exec(`CREATE TABLE IF NOT EXISTS stories (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  language TEXT,
  published_at INTEGER
)`);
const api = studio(db);
const catalog = db.prepare(`
  SELECT 'public-' || id AS id, title, author, description, category, language
  FROM stories WHERE published_at <= unixepoch()
  ORDER BY published_at DESC, id DESC LIMIT 100
`);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
};
const assets = new Map(
  readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const file = entry.parentPath + '/' + entry.name;
      return [file.replaceAll('\\', '/').slice(4), file];
    }),
);

createServer((req, res) => {
  let path;
  try {
    path = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return res.writeHead(400).end();
  }
  if (path.startsWith('/api/') && path !== '/api/stories')
    return api.route(req, res, path).catch(() => res.writeHead(500).end());
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
  if (path === '/api/stories') {
    const books = catalog
      .all()
      .reverse()
      .map((book) => ({ ...book, tags: [] }));
    return res
      .writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify([...books, ...api.catalog()]));
  }
  const file = assets.get(path === '/' ? '/index.html' : path);
  if (!file) return res.writeHead(404).end();
  res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
  if(path==='/service-worker.js'||path==='/app.html'||path==='/manifest.webmanifest')res.setHeader('Cache-Control','no-cache');
  if (extname(file) === '.mp4') {
    const size = statSync(file).size;
    res.setHeader('Accept-Ranges', 'bytes');
    const range = req.headers.range;
    let start = 0, end = size - 1;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
      if (!match[1]) start = Math.max(0, size - Number(match[2]));
      else {
        start = Number(match[1]);
        if (match[2]) end = Math.min(end, Number(match[2]));
      }
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size)
        return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
      res.statusCode = 206;
      res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    }
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD') return res.end();
    return createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  }
  if (req.method === 'HEAD') return res.end();
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
}).listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1');
