const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');

const testDb = path.join(__dirname, '..', 'data', 'test.sqlite');
process.env.DATABASE_FILE = testDb;
const db = require('../src/db');
const app = require('../src/app');

const valid = {
  title: 'Backend Intern', domain: 'Engineering', mode: 'Remote',
  location: 'India', skills: ['Node.js', 'SQLite'], openings: 2,
  description: 'Build APIs', company: 'Test Company',
  application_url: 'https://example.com/apply'
};

before(() => {
  db.prepare('DELETE FROM internships').run();
});
after(() => {
  db.close();
  for (const suffix of ['', '-shm', '-wal']) {
    try { fs.unlinkSync(testDb + suffix); } catch {}
  }
});

test('root endpoint lists available API routes', async () => {
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.name, 'Internship Records REST API');
  assert.equal(res.body.data.endpoints.list, 'GET /api/internships');
});

test('health endpoint responds', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.database, 'connected');
});

test('create, read, update and delete an internship', async () => {
  const created = await request(app).post('/api/internships').send(valid);
  assert.equal(created.status, 201);
  const id = created.body.data.id;
  assert.deepEqual(created.body.data.skills, valid.skills);

  const detail = await request(app).get(`/api/internships/${id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.title, valid.title);

  const updated = await request(app).put(`/api/internships/${id}`).send({ ...valid, title: 'Updated Intern' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.title, 'Updated Intern');

  const deleted = await request(app).delete(`/api/internships/${id}`);
  assert.equal(deleted.status, 200);
  const missing = await request(app).get(`/api/internships/${id}`);
  assert.equal(missing.status, 404);
});

test('rejects invalid payload and unsafe URL', async () => {
  const invalid = await request(app).post('/api/internships').send({ ...valid, title: 'x' });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');

  const unsafe = await request(app).post('/api/internships').send({ ...valid, application_url: 'javascript:alert(1)' });
  assert.equal(unsafe.status, 400);
});

test('list endpoint returns pagination metadata and filters', async () => {
  await request(app).post('/api/internships').send(valid);
  await request(app).post('/api/internships').send({ ...valid, title: 'QA Intern', mode: 'Hybrid' });
  const res = await request(app).get('/api/internships?page=1&limit=1&domain=Engineering');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.meta.total, 2);
  assert.equal(res.body.meta.totalPages, 2);
});

test('returns 404 for unknown IDs and routes', async () => {
  assert.equal((await request(app).get('/api/internships/no-such-id')).status, 404);
  assert.equal((await request(app).get('/unknown')).status, 404);
});