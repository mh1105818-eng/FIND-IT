const express = require('express');
const { requireAuth, requireRole, isStaff } = require('../auth');
const { HttpError, oid, parseDate, resolveLocation, pickAttributes } = require('../util');
const { matchLostReport } = require('../../lib/matching');
const { CATEGORIES, LOST_STATUS } = require('../../db/schema/common');

module.exports = (db) => {
  const r = express.Router();
  const lostReports = db.collection('lostReports');

  async function loadOwned(req) {
    const lost = await lostReports.findOne({ _id: oid(req.params.id) });
    if (!lost) throw new HttpError(404, 'lost report not found');
    if (!isStaff(req.user) && !lost.reporterId.equals(req.user._id)) throw new HttpError(403, 'not your report');
    return lost;
  }

  // Create: insert, then run the matching pipeline straight away.
  r.post('/', requireAuth, async (req, res) => {
    const b = req.body || {};
    if (!CATEGORIES.includes(b.category)) throw new HttpError(400, `category must be one of ${CATEGORIES.join(', ')}`);
    const lostDate = parseDate(b.lostDate, 'lostDate');
    if (lostDate > new Date()) throw new HttpError(400, 'lostDate cannot be in the future');
    const loc = await resolveLocation(db, b);
    const now = new Date();
    const doc = {
      reporterId: req.user._id,
      title: String(b.title || '').trim(),
      description: String(b.description || '').trim(),
      category: b.category,
      attributes: pickAttributes(b.attributes),
      lastSeenLocation: loc.point,
      locationId: loc.locationId,
      locationName: loc.locationName,
      lostDate,
      status: 'open',
      statusHistory: [{ status: 'open', at: now, by: req.user._id }],
      createdAt: now
    };
    const { insertedId } = await lostReports.insertOne(doc);
    await matchLostReport(db, { _id: insertedId, ...doc }, { minScore: 0.5 });
    const matches = await db.collection('matches').countDocuments({ lostReportId: insertedId });
    res.status(201).json({ _id: insertedId, matches });
  });

  r.get('/mine', requireAuth, async (req, res) => {
    const docs = await lostReports.aggregate([
      { $match: { reporterId: req.user._id } },
      { $sort: { createdAt: -1 } },
      { $limit: 50 },
      { $lookup: { from: 'matches', localField: '_id', foreignField: 'lostReportId', as: 'm', pipeline: [{ $project: { matchScore: 1 } }] } },
      { $addFields: { matchCount: { $size: '$m' }, bestScore: { $max: '$m.matchScore' } } },
      { $project: { m: 0, statusHistory: 0 } }
    ]).toArray();
    res.json(docs);
  });

  // Staff: text search over lost reports.
  r.get('/search', requireRole('staff', 'admin'), async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) throw new HttpError(400, 'q is required');
    const docs = await lostReports
      .find({ $text: { $search: q } }, { projection: { score: { $meta: 'textScore' }, statusHistory: 0 } })
      .sort({ score: { $meta: 'textScore' } })
      .limit(20)
      .toArray();
    res.json(docs);
  });

  r.get('/:id', requireAuth, async (req, res) => res.json(await loadOwned(req)));

  // Status change is pushed onto statusHistory.
  r.patch('/:id/status', requireAuth, async (req, res) => {
    const lost = await loadOwned(req);
    const { status, note } = req.body || {};
    if (!LOST_STATUS.includes(status)) throw new HttpError(400, `status must be one of ${LOST_STATUS.join(', ')}`);
    if (!isStaff(req.user) && status !== 'closed') throw new HttpError(403, 'owners can only close their report');
    await lostReports.updateOne(
      { _id: lost._id },
      { $set: { status }, $push: { statusHistory: { status, at: new Date(), by: req.user._id, ...(note ? { note: String(note) } : {}) } } }
    );
    res.json({ _id: lost._id, status });
  });

  // Admin: delete an invalid record and its matches.
  r.delete('/:id', requireRole('admin'), async (req, res) => {
    const _id = oid(req.params.id);
    const { deletedCount } = await lostReports.deleteOne({ _id });
    if (!deletedCount) throw new HttpError(404, 'lost report not found');
    const m = await db.collection('matches').deleteMany({ lostReportId: _id });
    res.json({ deleted: 1, matchesDeleted: m.deletedCount });
  });

  return r;
};
