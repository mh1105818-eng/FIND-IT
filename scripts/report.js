// Prints the five dashboard reports plus the $geoNear hotspot report around IoBM.
const { getDb, close } = require('../db/connect');
const { dashboard, foundNear } = require('../lib/reports');
const { IOBM } = require('../seed/locations');

(async () => {
  const db = await getDb();
  const d = await dashboard(db);
  console.log('\n1. Most-lost categories');
  console.table(d.topCategories.map((c) => ({ category: c._id, lost: c.lost, resolved: c.resolved })));
  console.log('2. Loss hotspots');
  console.table(d.hotspots.map((h) => ({ location: h._id, lost: h.lost })));
  console.log(`3. Recovery rate: ${(d.recovery.recoveryRate * 100).toFixed(1)}% (${d.recovery.resolved} of ${d.recovery.total})`);
  console.log(`4. Average days to recovery: ${d.avgDaysToRecovery}`);
  console.table(d.daysToRecovery.map((r) => ({ category: r._id, avgDays: r.avgDays, resolved: r.count })));
  console.log('5. Monthly trend');
  console.table(d.monthlyTrend.map((m) => ({ month: m._id, lost: m.lost, resolved: m.resolved })));
  console.log('Found items within 1.5 km of IoBM ($geoNear)');
  console.table((await foundNear(db, { lng: IOBM[0], lat: IOBM[1] })).slice(0, 10).map((r) => ({ place: r._id, items: r.items, nearestMeters: r.nearestMeters })));
  await close();
})().catch(async (e) => { console.error(e); await close(); process.exit(1); });
