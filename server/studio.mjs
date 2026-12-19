import { OAuth2Client } from 'google-auth-library';
const google = new OAuth2Client();
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const random = () => randomBytes(32).toString('hex');
const attempts = new Map();

function validChapter(c) {
  if (typeof c?.title !== 'string' || typeof c.body !== 'string') return false;
  if (c.font !== undefined && !['Serif', 'Playfair', 'Manrope', 'Mono'].includes(c.font)) return false;
  if (c.size !== undefined && (!Number.isInteger(c.size) || c.size < 14 || c.size > 30)) return false;
  if (c.spacing !== undefined && ![1.2, 1.5, 1.7, 2].includes(c.spacing)) return false;
  if (c.marks === undefined) return true;
  let last = 0;
  return (
    Array.isArray(c.marks) &&
    c.marks.every((m) => {
      if (
        !Number.isInteger(m?.start) ||
        !Number.isInteger(m.end) ||
        m.start < last ||
        m.end <= m.start ||
        m.end > c.body.length + 1
      )
        return false;
      last = m.end;
      return (
        m.attributes &&
        typeof m.attributes === 'object' &&
        Object.entries(m.attributes).every(([key, value]) => {
          if (key === 'background') return value === '#ffe88f';
          if (key === 'align') return ['center', 'right'].includes(value);
          if (key === 'header') return Number.isInteger(value) && value >= 1 && value <= 6;
          return ['bold', 'italic', 'strike', 'underline', 'blockquote'].includes(key) && value === true;
        })
      );
    })
  );
}
export function studio(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (name TEXT PRIMARY KEY, salt TEXT, digest BLOB);
    CREATE TABLE IF NOT EXISTS sessions (key TEXT PRIMARY KEY, owner TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS works (id INTEGER PRIMARY KEY, owner TEXT, version INTEGER, published INTEGER, released INTEGER);
    CREATE TABLE IF NOT EXISTS revisions (work INTEGER, version INTEGER, content TEXT, PRIMARY KEY(work,version));
    CREATE TABLE IF NOT EXISTS role_profiles (owner TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('reader','writer')), handle TEXT NOT NULL COLLATE NOCASE, display_name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', PRIMARY KEY(owner,role), UNIQUE(role,handle));
    CREATE TABLE IF NOT EXISTS shelves (owner TEXT, book TEXT, data TEXT, PRIMARY KEY(owner,book));
  `);
  const publicRows = db.prepare(
    'SELECT w.id, r.content FROM works w JOIN revisions r ON r.work=w.id AND r.version=w.published ORDER BY w.released,w.id',
  );
  const decode = (row) => ({ ...JSON.parse(row.content), id: 'story-' + row.id });
  function catalog() {
    return publicRows.all().map(decode);
  }
  async function route(req, res, path) {
    const send = (status, data) =>
      res
        .writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(JSON.stringify(data));
    const error = (status, message) => send(status, { error: message });
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
      return error(405, 'Use JSON POST');
    let length = 0;
    const chunks = [];
    for await (const part of req) {
      length += part.length;
      if (length > 1000000) return error(413, 'Manuscript exceeds 1 MB');
      chunks.push(part);
    }
    let input;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return error(400, 'Invalid JSON');
    }
    if (!input || typeof input !== 'object') return error(400, 'Missing data');
    function issue(name, display = name) {
      const token = random();
      db.prepare('DELETE FROM sessions WHERE expires<=unixepoch()').run();
      db.prepare('INSERT INTO sessions VALUES(?,?,unixepoch()+86400)').run(hash(token), name);
      return send(200, { token, id: hash(name), name: display });
    }
    if (['/api/login', '/api/register', '/api/google'].includes(path)) {
      const ip = req.socket.remoteAddress;
      const now = Date.now();
      const recent = (attempts.get(ip) || []).filter((t) => now - t < 60000);
      if (recent.length >= 15) return error(429, 'Try again in one minute');
      attempts.set(ip, [...recent, now]);
      if (path === '/api/google') {
        const audience = process.env.GOOGLE_CLIENT_ID;
        if (!audience) return error(503, 'Google sign-in is not configured');
        try {
          if (typeof input.credential !== 'string' || input.credential.length > 8192) throw Error();
          const ticket = await google.verifyIdToken({ idToken: input.credential, audience });
          const payload = ticket.getPayload();
          if (!payload?.sub || !payload.email_verified) throw Error();
          const identity = 'google:' + payload.sub;
          db.prepare('INSERT OR IGNORE INTO accounts(name) VALUES(?)').run(identity);
          return issue(identity, payload.name || 'Google account');
        } catch {
          return error(401, 'Unable to verify Google account');
        }
      }
      const { name, password } = input;
      if (
        typeof name !== 'string' ||
        !/^[a-z0-9_]{3,32}$/.test(name) ||
        typeof password !== 'string' ||
        Array.from(password).length < 8 ||
        Array.from(password).length > 256
      )
        return error(400, 'Use 3–32 letters, digits or underscores and a password of 8–256 characters.');
      const account = db.prepare('SELECT * FROM accounts WHERE name=?').get(name);
      const salt = account?.salt ?? random();
      const digest = await derive(password, salt, 64);
      if (path === '/api/register') {
        if (!db.prepare('INSERT OR IGNORE INTO accounts VALUES(?,?,?)').run(name, salt, digest).changes)
          return error(409, 'Choose a different username');
      } else if (!account || !timingSafeEqual(account.digest, digest))
        return error(401, 'Incorrect username or password');
      return issue(name);
    }
    const key = hash(req.headers.authorization?.replace(/^Bearer /, '') || '');
    const owner = db
      .prepare('SELECT owner FROM sessions WHERE key=? AND expires>unixepoch()')
      .get(key)?.owner;
    if (!owner) return error(401, 'Sign in again to continue');
    if (path === '/api/logout') {
      db.prepare('DELETE FROM sessions WHERE key=?').run(key);
      return send(200, {});
    }
    if (path === '/api/profiles') {
      const { role, profile } = input;
      if (profile !== undefined) {
        if (!['reader','writer'].includes(role) || !profile || typeof profile !== 'object' ||
            typeof profile.handle !== 'string' || !/^[a-zA-Z0-9_]{3,32}$/.test(profile.handle) ||
            typeof profile.displayName !== 'string' || !profile.displayName.trim() || profile.displayName.length > 80 ||
            typeof profile.bio !== 'string' || profile.bio.length > 1000)
          return error(400, 'Invalid profile');
        const existing = db.prepare('SELECT owner FROM role_profiles WHERE role=? AND handle=?').get(role, profile.handle);
        if (existing && existing.owner !== owner) return error(409, 'Username unavailable');
        db.prepare('INSERT INTO role_profiles(owner,role,handle,display_name,bio) VALUES(?,?,?,?,?) ON CONFLICT(owner,role) DO UPDATE SET handle=excluded.handle,display_name=excluded.display_name,bio=excluded.bio').run(owner,role,profile.handle.toLowerCase(),profile.displayName.trim(),profile.bio);
      }
      return send(200, Object.fromEntries(db.prepare('SELECT role,handle,display_name AS displayName,bio FROM role_profiles WHERE owner=?').all(owner).map(({role,...profile})=>[role,profile])));
    }
    if (path === '/api/shelf') {
      const { id, state } = input;
      if (id !== undefined) {
        if (
          typeof id !== 'string' ||
          !/^(story|public|sample)-\d+$/.test(id) ||
          !state ||
          JSON.stringify(state).length > 1024
        )
          return error(400, 'Invalid reading state');
        const clean = { saved: state.saved === true };
        for (const field of ['progress', 'position', 'lastReadAt', 'savedAt', 'archivedAt']) {
          if (Number.isSafeInteger(state[field]) && state[field] >= 0) clean[field] = state[field];
        }
        db.prepare('INSERT OR REPLACE INTO shelves VALUES(?,?,?)').run(owner, id, JSON.stringify(clean));
      }
      return send(
        200,
        Object.fromEntries(
          db
            .prepare('SELECT * FROM shelves WHERE owner=?')
            .all(owner)
            .map((row) => [row.book, JSON.parse(row.data)]),
        ),
      );
    }
    if (path === '/api/works') {
      const rows = db
        .prepare(
          'SELECT w.*,r.content FROM works w JOIN revisions r ON r.work=w.id AND r.version=w.version WHERE w.owner=? ORDER BY w.id DESC',
        )
        .all(owner);
      return send(
        200,
        rows.map((row) => ({ ...decode(row), version: row.version, published: row.published })),
      );
    }
    const { id, version, book } = input;
    const work =
      typeof id === 'string' &&
      /^story-\d+$/.test(id) &&
      db.prepare('SELECT * FROM works WHERE id=? AND owner=?').get(Number(id.slice(6)), owner);
    if (id !== undefined && !work) return error(404, 'Story unavailable');
    if (path === '/api/revision' && work && Number.isInteger(version)) {
      const row = db
        .prepare('SELECT content FROM revisions WHERE work=? AND version=?')
        .get(work.id, version);
      return row ? send(200, JSON.parse(row.content)) : error(404, 'Revision unavailable');
    }
    if (path !== '/api/save') return error(404, 'Unknown operation');
    if (work && work.version !== version)
      return error(409, 'A newer version exists. Export your changes before reopening.');
    if (
      !book ||
      !['title', 'author', 'category', 'description', 'language'].every((k) => typeof book[k] === 'string') ||
      !Array.isArray(book.tags) ||
      !book.tags.every((x) => typeof x === 'string') ||
      !Array.isArray(book.chapters) ||
      book.chapters.length < 1 ||
      !book.chapters.every(validChapter)
    )
      return error(400, 'Invalid story');
    const publish = input.publish === true;
    if (
      publish &&
      (!book.title.trim() ||
        !book.author.trim() ||
        book.chapters.some((c) => !c.body.trim() || !c.title.trim()))
    )
      return error(400, 'Add a title, author and text for each chapter before publishing.');
    const { title, author, category, description, language, tags } = book;
    const content = JSON.stringify({
      title,
      author,
      category,
      description,
      language,
      tags,
      chapters: book.chapters.map(({ title, body, font, size, spacing, marks }) => ({
        title,
        body,
        font,
        size,
        spacing,
        marks,
      })),
    });
    db.exec('BEGIN IMMEDIATE');
    try {
      const num =
        work?.id ?? db.prepare('INSERT INTO works(owner,version) VALUES(?,0)').run(owner).lastInsertRowid;
      const next = (work?.version ?? 0) + 1;
      db.prepare('INSERT INTO revisions VALUES(?,?,?)').run(num, next, content);
      const published = publish ? next : input.withdraw === true ? null : (work?.published ?? null);
      db.prepare('UPDATE works SET version=?,published=?,released=? WHERE id=?').run(
        next,
        published,
        publish ? Date.now() : (work?.released ?? null),
        num,
      );
      db.exec('COMMIT');
      return send(200, { id: 'story-' + num, version: next, published });
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return { catalog, route };
}
