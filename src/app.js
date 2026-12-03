const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { randomUUID } = require('node:crypto');
const db = require('./db');
const { validateInternship } = require('./validation');

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '32kb' }));

const selectAll = db.prepare('SELECT * FROM internships');
function toPublic(row) {
  if (!row) return null;
  return { ...row, skills: JSON.parse(row.skills) };
}
function ok(res, data, meta) {
  return res.json({ status: 'success', data, ...(meta ? { meta } : {}) });
}
function fail(res, status, code, message, details) {
  return res.status(status).json({
    status: 'error',
    error: { code, message, ...(details ? { details } : {}) }
  });
}
function parseId(req, res, next) {
  const id = String(req.params.id || '').trim();
  if (!id || id.length > 80) return fail(res, 400, 'INVALID_ID', 'A valid internship ID is required.');
  req.internshipId = id;
  next();
}
function parseBody(req, res, next) {
  const result = validateInternship(req.body);
  if (!result.success) {
    return fail(res, 400, 'VALIDATION_ERROR', 'Please correct the supplied fields.',
      result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })));
  }
  req.validatedBody = result.data;
  next();
}
function values(body) {
  return {
    title: body.title, domain: body.domain, mode: body.mode, location: body.location,
    skills: JSON.stringify(body.skills), openings: body.openings,
    description: body.description, company: body.company,
    application_url: body.application_url ?? null
  };
}

// API landing route: make the base URL useful in a browser.
app.get('/', (_req, res) => ok(res, {
  name: 'Internship Records REST API',
  message: 'API is running. Use the endpoints below.',
  endpoints: {
    health: 'GET /health',
    list: 'GET /api/internships',
    getOne: 'GET /api/internships/:id',
    create: 'POST /api/internships',
    update: 'PUT /api/internships/:id',
    delete: 'DELETE /api/internships/:id'
  }
}));

app.get('/health', (_req, res) => ok(res, { service: 'internship-records-api', database: 'connected' }));

// GET /api/internships?page=1&limit=10&search=api&domain=Full%20Stack%20Development&mode=Remote
app.get('/api/internships', (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
  const search = String(req.query.search || '').trim();
  const domain = String(req.query.domain || '').trim();
  const mode = String(req.query.mode || '').trim();
  if (mode && !['Remote', 'Hybrid', 'On-site'].includes(mode)) {
    return fail(res, 400, 'INVALID_FILTER', 'mode must be Remote, Hybrid, or On-site.');
  }
  const where = [];
  const params = [];
  if (search) { where.push('(title LIKE ? OR domain LIKE ? OR location LIKE ? OR company LIKE ?)'); params.push(...Array(4).fill(`%${search}%`)); }
  if (domain) { where.push('domain = ?'); params.push(domain); }
  if (mode) { where.push('mode = ?'); params.push(mode); }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS count FROM internships ${clause}`).get(...params).count;
  const rows = db.prepare(`SELECT * FROM internships ${clause} ORDER BY created_at DESC, id ASC LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);
  return ok(res, rows.map(toPublic), {
    page, limit, total, totalPages: Math.ceil(total / limit), hasNextPage: page * limit < total
  });
});

app.get('/api/internships/:id', parseId, (req, res) => {
  const row = db.prepare('SELECT * FROM internships WHERE id = ?').get(req.internshipId);
  if (!row) return fail(res, 404, 'NOT_FOUND', 'Internship record was not found.');
  return ok(res, toPublic(row));
});

app.post('/api/internships', parseBody, (req, res) => {
  const id = `INT-${randomUUID().slice(0, 8).toUpperCase()}`;
  const body = values(req.validatedBody);
  try {
    db.prepare(`INSERT INTO internships
      (id,title,domain,mode,location,skills,openings,description,company,application_url)
      VALUES (@id,@title,@domain,@mode,@location,@skills,@openings,@description,@company,@application_url)`)
      .run({ id, ...body });
    const created = db.prepare('SELECT * FROM internships WHERE id = ?').get(id);
    return res.status(201).json({ status: 'success', data: toPublic(created) });
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') return fail(res, 409, 'DUPLICATE_ID', 'That internship ID already exists.');
    throw error;
  }
});

app.put('/api/internships/:id', parseId, parseBody, (req, res) => {
  const existing = db.prepare('SELECT id FROM internships WHERE id = ?').get(req.internshipId);
  if (!existing) return fail(res, 404, 'NOT_FOUND', 'Internship record was not found.');
  db.prepare(`UPDATE internships SET title=@title, domain=@domain, mode=@mode, location=@location,
    skills=@skills, openings=@openings, description=@description, company=@company,
    application_url=@application_url, updated_at=CURRENT_TIMESTAMP WHERE id=@id`)
    .run({ id: req.internshipId, ...values(req.validatedBody) });
  return ok(res, toPublic(db.prepare('SELECT * FROM internships WHERE id = ?').get(req.internshipId)));
});

app.delete('/api/internships/:id', parseId, (req, res) => {
  const result = db.prepare('DELETE FROM internships WHERE id = ?').run(req.internshipId);
  if (!result.changes) return fail(res, 404, 'NOT_FOUND', 'Internship record was not found.');
  return res.status(200).json({ status: 'success', data: { id: req.internshipId, deleted: true } });
});

app.use((req, res) => fail(res, 404, 'ROUTE_NOT_FOUND', `No route found for ${req.method} ${req.path}.`));
app.use((err, _req, res, _next) => {
  if (err instanceof SyntaxError && 'body' in err) return fail(res, 400, 'INVALID_JSON', 'Request body must contain valid JSON.');
  // Do not log request bodies or applicant data.
  console.error('Unhandled API error:', err.message);
  return fail(res, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
});

module.exports = app;