// Produces ~4,000 claims by running the REAL claim workflow (submitClaim / approveClaim / rejectClaim),
// so every claim, status change and resolution goes through the same transactions as the API.
const { submitClaim, approveClaim, rejectClaim, ClaimError } = require('../lib/claims');

const DAY = 86400000;

async function pool(items, size, fn) {
  let i = 0;
  const workers = Array.from({ length: size }, async () => {
    while (i < items.length) await fn(items[i++]);
  });
  await Promise.all(workers);
}

async function simulateClaims(db, { target = 4000, log = console.log } = {}) {
  const now = Date.now();
  const admins = await db.collection('users').find({ role: { $in: ['admin', 'staff'] } }).project({ _id: 1 }).toArray();
  const adminId = admins[0]._id;

  // Candidates: planted pairs first (the true owner claims), then each lost report's best match.
  const planted = await db.collection('testPairs').find().toArray();
  const best = await db.collection('matches').aggregate([
    { $sort: { lostReportId: 1, matchScore: -1 } },
    { $group: { _id: '$lostReportId', foundItemId: { $first: '$foundItemId' }, matchScore: { $first: '$matchScore' } } },
    { $sort: { matchScore: -1 } },
    { $limit: target * 2 }
  ]).toArray();

  const planned = [
    ...planted.map((p) => ({ lostReportId: p.lostReportId, foundItemId: p.foundItemId, genuine: true })),
    ...best.map((m) => ({ lostReportId: m._id, foundItemId: m.foundItemId, genuine: m.matchScore >= 0.8 && Math.random() < 0.6 }))
  ];

  const lostById = new Map();
  const foundById = new Map();
  for (const l of await db.collection('lostReports').find({}, { projection: { reporterId: 1, lostDate: 1 } }).toArray()) lostById.set(l._id.toString(), l);
  for (const f of await db.collection('foundItems').find({}, { projection: { foundDate: 1, verificationHint: 1 } }).toArray()) foundById.set(f._id.toString(), f);

  const seenLost = new Set();
  const work = [];
  for (const p of planned) {
    const key = p.lostReportId.toString();
    if (seenLost.has(key)) continue;
    seenLost.add(key);
    work.push(p);
    if (work.length >= target * 1.5) break; // some claims are refused (item already claimed)
  }

  const stats = { claims: 0, approved: 0, rejected: 0, pending: 0, skipped: 0 };
  await pool(work, 8, async (p) => {
    if (stats.claims >= target) return;
    const lost = lostById.get(p.lostReportId.toString());
    const found = foundById.get(p.foundItemId.toString());
    const start = Math.max(lost.lostDate.getTime(), found.foundDate.getTime());
    const claimAt = new Date(Math.min(now - 3600000, start + (0.2 + Math.random() * 3) * DAY));
    const decideAt = new Date(Math.min(now - 60000, claimAt.getTime() + (0.2 + Math.random() * 6) * DAY));
    const answer = p.genuine ? found.verificationHint : 'it is the one I lost, please check';
    try {
      const claim = await submitClaim(db, { foundItemId: p.foundItemId, lostReportId: p.lostReportId, claimantId: lost.reporterId, verificationAnswer: answer, at: claimAt });
      stats.claims++;
      const roll = Math.random();
      if (roll < 0.12) { stats.pending++; return; } // still waiting for the desk
      if (p.genuine) {
        await approveClaim(db, claim._id, adminId, { at: decideAt });
        stats.approved++;
      } else {
        await rejectClaim(db, claim._id, adminId, { at: decideAt });
        stats.rejected++;
      }
    } catch (e) {
      if (e instanceof ClaimError) { stats.skipped++; return; }
      throw e;
    }
  });
  log(`claims      ${stats.claims} (approved ${stats.approved}, rejected ${stats.rejected}, pending ${stats.pending}; ${stats.skipped} refused by the workflow)`);
  return stats;
}

module.exports = { simulateClaims, pool };
