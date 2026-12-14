const express = require('express');
const { requireRole } = require('../auth');
const { dashboard, foundNear } = require('../../lib/reports');
const { flagForDisposal } = require('../../lib/cleanup');
const { IOBM } = require('../../seed/locations');

module.exports = (db) => {
  const r = express.Router();

  r.get('/dashboard', requireRole('staff', 'admin'), async (req, res) => {
    const since = req.query.since ? new Date(req.query.since) : undefined;
    const out = await dashboard(db, { since });
    out.inStorage = await db.collection('foundItems').countDocuments({ status: { $in: ['unclaimed', 'claim_pending'] } });
    res.json(out);
  });

  // Found items unclaimed for 60+ days that the cleanup job would flag.
  r.get('/stale', requireRole('staff', 'admin'), async (req, res) => {
    const days = Number(req.query.days) || 60;
    const filter = { status: 'unclaimed', foundDate: { $lt: new Date(Date.now() - days * 86400000) } };
    const [count, items] = await Promise.all([
      db.collection('foundItems').countDocuments(filter),
      db.collection('foundItems').find(filter, { projection: { title: 1, locationName: 1, foundDate: 1, storedAt: 1 } }).sort({ foundDate: 1 }).limit(8).toArray()
    ]);
    res.json({ days, count, items });
  });

  // $geoNear hotspot report around a point (default: IoBM).
  r.get('/hotspots', requireRole('staff', 'admin'), async (req, res) => {
    const lng = Number(req.query.lng) || IOBM[0];
    const lat = Number(req.query.lat) || IOBM[1];
    res.json(await foundNear(db, { lng, lat, maxMeters: Number(req.query.maxMeters) || 1500 }));
  });

  r.post('/cleanup', requireRole('admin'), async (req, res) => {
    res.json(await flagForDisposal(db, { days: Number(req.body && req.body.days) || 60 }));
  });

  return r;
};
