import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { studio } from '../server/studio.mjs';
import { Readable } from 'node:stream';

test('author permissions, revision conflicts, independent publication and reader accounts', async () => {
  const db = new DatabaseSync(':memory:');
  const api = studio(db);
  async function post(path, data = {}, token = '', expected = 200) {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(data))]), {
      method: 'POST',
      socket: { remoteAddress: 'test' },
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    });
    let result;
    const res = {
      writeHead(code) {
        assert.equal(code, expected, path);
        return this;
      },
      end(data) {
        result = JSON.parse(data);
      },
    };
    await api.route(req, res, '/api/' + path);
    return result;
  }
  const user = { name: 'first', password: 'a1234567' };
  await post('register', { ...user, password: '1234567' }, '', 400);
  await post('register', user);
  await post('register', user, '', 409);
  await post('login', { ...user, password: 'incorrect' }, '', 401);
  const { token } = await post('login', user);
  const other = (await post('register', { ...user, name: 'second' })).token;
  await post('shelf', {}, '', 401);
  await post('save', {}, '', 401);
  const book = {
    title: 'A',
    description: '',
    language: 'English',
    tags: [],
    category: 'Fiction',
    author: 'Sam',
    chapters: [
      {
        title: 'Fall',
        body: 'Secret',
        font: 'Playfair',
        size: 20,
        spacing: 1.7,
        marks: [{ start: 0, end: 6, attributes: { bold: true } }],
      },
    ],
  };
  const v1 = await post('save', { book }, token);
  assert.deepEqual(api.catalog(), []);
  assert.deepEqual(await post('works', {}, other), []);
  await post('save', { ...v1, book, publish: true }, other, 404);
  await post('revision', v1, other, 404);
  const invalid = structuredClone(book);
  invalid.chapters[0].marks[0].attributes = { unsupported: true };
  await post('save', { ...v1, book: invalid }, token, 400);
  const v2 = await post('save', { ...v1, book, publish: true }, token);
  assert.equal(api.catalog()[0].chapters[0].body, 'Secret');
  await post('save', { ...v1, book }, token, 409);
  book.chapters[0].body = 'New private text';
  assert.deepEqual(api.catalog()[0].chapters[0].marks, book.chapters[0].marks);
  const v3 = await post('save', { ...v2, book }, token);
  assert.equal(api.catalog()[0].chapters[0].body, 'Secret');
  assert.equal((await post('revision', v1, token)).chapters[0].body, 'Secret');
  const state = { saved: true, position: 3, progress: 42 };
  await post('shelf', { id: v1.id, state }, other);
  assert.deepEqual(await post('shelf', {}, token), {});
  assert.deepEqual((await post('shelf', {}, other))[v1.id], state);
  await post('save', { ...v3, book, withdraw: true }, token);
  assert.deepEqual(api.catalog(), []);
  await post('logout', {}, token);
  await post('works', {}, token, 401);
  db.close();
});
