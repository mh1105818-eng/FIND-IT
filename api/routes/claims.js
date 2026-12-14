const express = require('express');
const { requireAuth, requireRole } = require('../auth');
const { HttpError, oid } = require('../util');
const { submitClaim, approveClaim, rejectClaim } = require('../../lib/claims');
const { CLAIM_STATUS } = require('../../db/schema/common');

module.exports = (db) => {
  const r = express.Router();

  r.post('/', requireAuth, async (req, res) => {
    const b = req.body || {};
    const foundItemId = oid(b.foundItemId, 'foundItemId');
    let lostReportId = null;
    if (b.lostReportId) {
      lostReportId = oid(b.lostReportId, 'lostReportId');
      const lost = await db.collection('lostReports').findOne({ _id: lostReportId });
      if (!lost || !lost.reporterId.equals(req.user._id)) throw new HttpError(403, 'that lost report is not yours');
    }
    const claim = await submitClaim(db, { foundItemId, lostReportId, claimantId: req.user._id, verificationAnswer: String(b.verificationAnswer || '') });
    res.status(201).json(claim);
  });

  r.get('/mine', requireAuth, async (req, res) => {
    const docs = await db.collection('claims').aggregate([
      { $match: { claimantId: req.user._id } },
      { $sort: { createdAt: -1 } },
      { $limit: 50 },
      { $lookup: { from: 'foundItems', localField: 'foundItemId', foreignField: '_id', as: 'foundItem', pipeline: [{ $project: { title: 1, category: 1, locationName: 1, status: 1 } }] } },
      { $unwind: '$foundItem' }
    ]).toArray();
    res.json(docs);
  });

  // Desk view: the claimant's answer next to the private verification hint, for comparison.
  // Only staff and admins ever see the hint.
  r.get('/', requireRole('staff', 'admin'), async (req, res) => {
    const status = CLAIM_STATUS.includes(req.query.status) ? req.query.status : 'pending';
    const docs = await db.collection('claims').aggregate([
      { $match: { status } },
      { $sort: { createdAt: -1 } }, // newest first
      { $limit: Math.min(200, Number(req.query.limit) || 50) },
      { $lookup: { from: 'foundItems', localField: 'foundItemId', foreignField: '_id', as: 'foundItem', pipeline: [{ $project: { title: 1, description: 1, category: 1, locationName: 1, foundDate: 1, status: 1, verificationHint: 1 } }] } },
      { $lookup: { from: 'lostReports', localField: 'lostReportId', foreignField: '_id', as: 'lostReport', pipeline: [{ $project: { title: 1, description: 1, lostDate: 1, locationName: 1, status: 1 } }] } },
      { $lookup: { from: 'users', localField: 'claimantId', foreignField: '_id', as: 'claimant', pipeline: [{ $project: { name: 1, email: 1 } }] } },
      { $lookup: { from: 'matches', let: { l: '$lostReportId', f: '$foundItemId' }, as: 'match', pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$lostReportId', '$$l'] }, { $eq: ['$foundItemId', '$$f'] }] } } }, { $project: { matchScore: 1, breakdown: 1 } }] } },
      { $set: { foundItem: { $first: '$foundItem' }, lostReport: { $first: '$lostReport' }, claimant: { $first: '$claimant' }, match: { $first: '$match' } } }
    ]).toArray();
    res.json(docs);
  });

  // Only admins approve; the transaction updates found item, lost report and claims together.
  r.post('/:id/approve', requireRole('admin'), async (req, res) => {
    res.json(await approveClaim(db, oid(req.params.id), req.user._id, { note: (req.body && req.body.note) || undefined }));
  });

  r.post('/:id/reject', requireRole('admin'), async (req, res) => {
    res.json(await rejectClaim(db, oid(req.params.id), req.user._id, { note: (req.body && req.body.note) || undefined }));
  });

  return r;
};
