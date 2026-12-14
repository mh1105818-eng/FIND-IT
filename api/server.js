require('dotenv').config();
const path = require('path');
const express = require('express');
const { MongoServerError } = require('mongodb');
const { getDb, close } = require('../db/connect');
const auth = require('./auth');
const { HttpError } = require('./util');
const { ClaimError } = require('../lib/claims');
const { CATEGORIES } = require('../db/schema/common');

async function createApp() {
  const db = await getDb();
  const app = express();
  app.use(express.json({ limit: '100kb' }));
  app.use(auth.authenticate);

  app.use('/api/auth', auth.router(db));
  app.use('/api/lost', require('./routes/lost')(db));
  app.use('/api/found', require('./routes/found')(db));
  app.use('/api/matches', require('./routes/matches')(db));
  app.use('/api/claims', require('./routes/claims')(db));
  app.use('/api/admin', require('./routes/admin')(db));

  app.get('/api/locations', async (_req, res) => {
    res.json(await db.collection('locations').find({}, { projection: { name: 1, type: 1, coordinates: 1 } }).sort({ type: 1, name: 1 }).toArray());
  });
  app.get('/api/categories', (_req, res) => res.json(CATEGORIES));

  app.use(express.static(path.join(__dirname, '..', 'web')));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'no such endpoint')));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError || err instanceof ClaimError) return res.status(err.status).json({ error: err.message });
    if (err instanceof MongoServerError && err.code === 121) {
      return res.status(400).json({ error: 'document failed schema validation', details: err.errInfo && err.errInfo.details });
    }
    if (err instanceof MongoServerError && err.code === 11000) return res.status(409).json({ error: 'duplicate value', key: err.keyValue });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON body' });
    console.error(err);
    res.status(500).json({ error: 'internal error' });
  });
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createApp().then((app) => {
    const server = app.listen(port, () => console.log(`FindIt running on http://localhost:${port}`));
    const stop = () => server.close(() => close().then(() => process.exit(0)));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  }).catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { createApp };
