// Matches every open lost report against unclaimed found items and $merges candidates into `matches`.
const { getDb, close } = require('../db/connect');
const { matchLostReport } = require('../lib/matching');
const { pool } = require('../seed/simulateClaims');

// Batch matching keeps the 5 strongest candidates per report with score >= 0.80 (~18k matches on the full data).
// New reports from the API use a lower bar (see api/routes) so users still see weaker leads.
const MIN_SCORE = 0.8;
const LIMIT = 5;

async function runMatching(db, { minScore = MIN_SCORE, limit = LIMIT, concurrency = 16, log = console.log } = {}) {
  const t0 = Date.now();
  const lost = await db.collection('lostReports').find({ status: { $in: ['open', 'matched'] } }).toArray();
  let done = 0;
  await pool(lost, concurrency, async (l) => {
    await matchLostReport(db, l, { minScore, limit });
    if (++done % 2000 === 0) log(`  matched ${done}/${lost.length} lost reports`);
  });
  const count = await db.collection('matches').countDocuments();
  log(`matches     ${count} (from ${lost.length} lost reports in ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  return count;
}

module.exports = { runMatching, MIN_SCORE };

if (require.main === module) {
  (async () => {
    await runMatching(await getDb());
    await close();
  })().catch((e) => { console.error(e); process.exit(1); });
}
