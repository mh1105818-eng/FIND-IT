const express = require('express');
const { requireAuth, requireRole, isStaff } = require('../auth');
const { HttpError, oid, parseDate, resolveLocation, pickAttributes, PUBLIC_FOUND_PROJECTION } = require('../util');
const { matchFoundItem } = require('../../lib/matching');
const { CATEGORIES, FOUND_STATUS } = require('../../db/schema/common');
const { CAMPUS_POLYGON } = require('../../seed/locations');

module.exports = (db) => {
  const r = express.Router();
  const foundItems = db.collection('foundItems');
  const limitOf = (q, max = 50) => Math.min(max, Math.max(1, Number(q.limit) || 20));

  // Create: insert, then reverse-match against open lost reports.
  r.post('/', requireAuth, async (req, res) => {
    const b = req.body || {};
    if (!CATEGORIES.includes(b.category)) throw new HttpError(400, `category must be one of ${CATEGORIES.join(', ')}`);
    const foundDate = parseDate(b.foundDate, 'foundDate');
    if (foundDate > new Date()) throw new HttpError(400, 'foundDate cannot be in the future');
    const loc = await resolveLocation(db, b);
    const finder = await db.collection('users').findOne({ _id: req.user._id });
    const now = new Date();
    const doc = {
      finderId: req.user._id,
      title: String(b.title || '').trim(),
      description: String(b.description || '').trim(),
      category: b.category,
      attributes: pickAttributes(b.attributes),
      foundLocation: loc.point,
      locationId: loc.locationId,
      locationName: loc.locationName,
      foundDate,
      status: 'unclaimed',
      statusHistory: [{ status: 'unclaimed', at: now, by: req.user._id }],
      ...(b.verificationHint ? { verificationHint: String(b.verificationHint).trim() } : {}),
      storedAt: String(b.storedAt || '').trim() || (isStaff(req.user) ? 'IoBM Lost & Found Desk' : 'With the finder'),
      finderContact: { name: finder.name, email: finder.email, ...(finder.phone ? { phone: finder.phone } : {}) },
      createdAt: now
    };
    const { insertedId } = await foundItems.insertOne(doc);
    await matchFoundItem(db, { _id: insertedId, ...doc }, { minScore: 0.5 });
    const matches = await db.collection('matches').countDocuments({ foundItemId: insertedId });
    res.status(201).json({ _id: insertedId, matchedLostReports: matches });
  });

  // Public browse goes through the publicFoundItems VIEW (sensitive fields removed by the view).
  r.get('/', async (req, res) => {
    const filter = {};
    if (req.query.category) filter.category = String(req.query.category);
    const docs = await db.collection('publicFoundItems').find(filter).sort({ foundDate: -1 }).limit(limitOf(req.query)).toArray();
    res.json(docs);
  });

  // $text search with textScore ranking ($text cannot run on a view, so project the same fields out).
  r.get('/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) throw new HttpError(400, 'q is required');
    const docs = await foundItems
      .find({ $text: { $search: q }, status: { $in: ['unclaimed', 'claim_pending'] } }, { projection: { ...PUBLIC_FOUND_PROJECTION, textScore: { $meta: 'textScore' } } })
      .sort({ textScore: { $meta: 'textScore' } })
      .limit(limitOf(req.query))
      .toArray();
    res.json(docs);
  });

  // $near: found items nearest to a point.
  r.get('/near', async (req, res) => {
    const lng = Number(req.query.lng);
    const lat = Number(req.query.lat);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) throw new HttpError(400, 'lng and lat are required');
    const maxMeters = Math.min(20000, Number(req.query.maxMeters) || 1000);
    const docs = await foundItems
      .find({ foundLocation: { $near: { $geometry: { type: 'Point', coordinates: [lng, lat] }, $maxDistance: maxMeters } }, status: { $in: ['unclaimed', 'claim_pending'] } }, { projection: PUBLIC_FOUND_PROJECTION })
      .limit(limitOf(req.query))
      .toArray();
    res.json(docs);
  });

  // $geoWithin: everything found inside the campus polygon.
  r.get('/campus', async (req, res) => {
    const docs = await foundItems
      .find({ foundLocation: { $geoWithin: { $geometry: CAMPUS_POLYGON } }, status: { $in: ['unclaimed', 'claim_pending'] } }, { projection: PUBLIC_FOUND_PROJECTION })
      .sort({ foundDate: -1 })
      .limit(limitOf(req.query, 200))
      .toArray();
    res.json(docs);
  });

  // How many items are waiting for their owners (public view).
  r.get('/stats', async (_req, res) => {
    res.json({ waiting: await db.collection('publicFoundItems').countDocuments() });
  });

  // Staff see the full document (hint, contact); everyone else the public fields.
  r.get('/:id', async (req, res) => {
    const _id = oid(req.params.id);
    const doc = isStaff(req.user)
      ? await foundItems.findOne({ _id })
      : await foundItems.findOne({ _id }, { projection: PUBLIC_FOUND_PROJECTION });
    if (!doc) throw new HttpError(404, 'found item not found');
    res.json(doc);
  });

  r.patch('/:id/status', requireRole('staff', 'admin'), async (req, res) => {
    const { status, note } = req.body || {};
    if (!FOUND_STATUS.includes(status)) throw new HttpError(400, `status must be one of ${FOUND_STATUS.join(', ')}`);
    const _id = oid(req.params.id);
    const { matchedCount } = await foundItems.updateOne(
      { _id },
      { $set: { status }, $push: { statusHistory: { status, at: new Date(), by: req.user._id, ...(note ? { note: String(note) } : {}) } } }
    );
    if (!matchedCount) throw new HttpError(404, 'found item not found');
    res.json({ _id, status });
  });

  r.delete('/:id', requireRole('admin'), async (req, res) => {
    const _id = oid(req.params.id);
    const { deletedCount } = await foundItems.deleteOne({ _id });
    if (!deletedCount) throw new HttpError(404, 'found item not found');
    const m = await db.collection('matches').deleteMany({ foundItemId: _id });
    res.json({ deleted: 1, matchesDeleted: m.deletedCount });
  });

  return r;
};
