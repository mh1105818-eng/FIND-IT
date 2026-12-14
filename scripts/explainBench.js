// explain("executionStats") before and after indexing.
// "Before" runs on findit_noidx: a copy of the data with only the default _id index
// (indexes are created before seeding, so there is no unindexed moment in `findit` itself).
const { getClient, close, dbName } = require('../db/connect');
const { IOBM } = require('../seed/locations');

const COPY = `${dbName}_noidx`;

function winningStages(plan) {
  const stages = [];
  (function walk(p) {
    if (!p) return;
    stages.push(p.stage + (p.indexName ? `(${p.indexName})` : ''));
    walk(p.inputStage);
    (p.inputStages || []).forEach(walk);
  })(plan.queryPlan || plan);
  return stages.join(' < ');
}

async function explainFind(db, q) {
  let cur = db.collection(q.coll).find(q.filter);
  if (q.sort) cur = cur.sort(q.sort);
  if (q.limit) cur = cur.limit(q.limit);
  const times = [];
  let last;
  for (let i = 0; i < 3; i++) {
    last = await cur.clone().explain('executionStats');
    times.push(last.executionStats.executionTimeMillis);
  }
  times.sort((a, b) => a - b);
  const s = last.executionStats;
  return { examined: s.totalDocsExamined, keys: s.totalKeysExamined, returned: s.nReturned, ms: times[1], plan: winningStages(last.queryPlanner.winningPlan) };
}

(async () => {
  const client = await getClient();
  const db = client.db(dbName);
  const noidx = client.db(COPY);

  const someLost = await db.collection('matches').findOne({}, { sort: { matchScore: -1 } });
  const someUser = await db.collection('users').findOne({ role: 'reporter' });

  const queries = [
    {
      name: 'Open phone reports, newest first',
      coll: 'foundItems', filter: { category: 'phone', status: 'unclaimed' }, sort: { foundDate: -1 }, limit: 20
    },
    {
      name: 'Found items within 500 m of Dolmen Mall Clifton ($geoWithin)',
      coll: 'foundItems', filter: { foundLocation: { $geoWithin: { $centerSphere: [[67.0297, 24.8021], 500 / 6378100] } } }
    },
    {
      name: 'Top matches for one lost report',
      coll: 'matches', filter: { lostReportId: someLost.lostReportId }, sort: { matchScore: -1 }, limit: 5
    },
    {
      name: 'Login lookup by email',
      coll: 'users', filter: { email: someUser.email }
    }
  ];

  console.log(`Copying ${[...new Set(queries.map((q) => q.coll))].join(', ')} to ${COPY} without indexes...`);
  await noidx.dropDatabase();
  for (const coll of new Set(queries.map((q) => q.coll))) {
    await db.collection(coll).aggregate([{ $out: { db: COPY, coll } }]).toArray();
  }

  const rows = [];
  for (const q of queries) {
    const before = await explainFind(noidx, q);
    const after = await explainFind(db, q);
    rows.push({ q, before, after });
  }

  // Text search: no index means no $text at all, so the "before" is a $regex scan.
  const re = { $or: [{ title: /black wallet/i }, { description: /black wallet/i }] };
  const textBefore = await explainFind(noidx, { coll: 'foundItems', filter: re });
  const textAfter = await explainFind(db, { coll: 'foundItems', filter: { $text: { $search: 'black wallet' } } });

  console.log('\n| Query | Docs examined (before → after) | Keys examined (after) | Returned | Time ms (before → after) | Plan after |');
  console.log('| --- | --- | --- | --- | --- | --- |');
  for (const { q, before, after } of rows) {
    console.log(`| ${q.name} | ${before.examined} → ${after.examined} | ${after.keys} | ${after.returned} | ${before.ms} → ${after.ms} | ${after.plan} |`);
  }
  console.log(`| "black wallet": $regex scan → $text index | ${textBefore.examined} → ${textAfter.examined} | ${textAfter.keys} | ${textBefore.returned} → ${textAfter.returned} | ${textBefore.ms} → ${textAfter.ms} | ${textAfter.plan} |`);
  console.log('\nBefore plans:');
  for (const { q, before } of rows) console.log(`  ${q.name}: ${before.plan}`);

  await noidx.dropDatabase();
  await close();
})().catch(async (e) => { console.error(e); await close(); process.exit(1); });
