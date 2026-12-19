import { studio } from './studio.mjs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createReadStream, readdirSync } from 'node:fs';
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
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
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
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
}).listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1');
