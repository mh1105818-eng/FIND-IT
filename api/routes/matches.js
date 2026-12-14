const express = require('express');
const { requireAuth, isStaff } = require('../auth');
const { HttpError, oid, PUBLIC_FOUND_PROJECTION } = require('../util');
const { matchLostReport } = require('../../lib/matching');

module.exports = (db) => {
  const r = express.Router();

  async function ownedLost(req) {
    const lost = await db.collection('lostReports').findOne({ _id: oid(req.params.lostId, 'lostId') });
    if (!lost) throw new HttpError(404, 'lost report not found');
    if (!isStaff(req.user) && !lost.reporterId.equals(req.user._id)) throw new HttpError(403, 'not your report');
    return lost;
  }

  // "My top matches": ranked candidates with the found item's public fields and the score breakdown.
  r.get('/lost/:lostId', requireAuth, async (req, res) => {
    const lost = await ownedLost(req);
    const matches = await db.collection('matches').aggregate([
      { $match: { lostReportId: lost._id } },
      { $sort: { matchScore: -1 } },
      { $limit: 10 },
      { $lookup: { from: 'foundItems', localField: 'foundItemId', foreignField: '_id', as: 'foundItem', pipeline: [{ $project: PUBLIC_FOUND_PROJECTION }] } },
      { $unwind: '$foundItem' },
      { $lookup: { from: 'claims', localField: 'foundItemId', foreignField: 'foundItemId', as: 'myClaims', pipeline: [{ $match: { claimantId: req.user._id } }, { $project: { status: 1 } }] } }
    ]).toArray();
    const { statusHistory, ...lostPublic } = lost;
    res.json({ lostReport: lostPublic, matches });
  });

  // Re-run the pipeline for one lost report (e.g. after new found items came in).
  r.post('/lost/:lostId/run', requireAuth, async (req, res) => {
    const lost = await ownedLost(req);
    await matchLostReport(db, lost, { minScore: 0.5 });
    res.json({ matches: await db.collection('matches').countDocuments({ lostReportId: lost._id }) });
  });

  return r;
};
