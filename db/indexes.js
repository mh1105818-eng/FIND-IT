// Every index from the plan's Indexes table.
// MongoDB allows one text index per collection, so all searchable text goes in it now.

const INDEXES = {
  foundItems: [
    { key: { title: 'text', description: 'text' }, name: 'text_title_description', weights: { title: 3, description: 1 }, default_language: 'english' },
    { key: { foundLocation: '2dsphere' }, name: 'geo_foundLocation' },
    { key: { category: 1, status: 1, foundDate: -1 }, name: 'category_status_foundDate' }
  ],
  lostReports: [
    { key: { title: 'text', description: 'text' }, name: 'text_title_description', weights: { title: 3, description: 1 }, default_language: 'english' },
    { key: { lastSeenLocation: '2dsphere' }, name: 'geo_lastSeenLocation' },
    { key: { category: 1, status: 1, lostDate: -1 }, name: 'category_status_lostDate' },
    { key: { reporterId: 1, createdAt: -1 }, name: 'reporter_createdAt' }
  ],
  locations: [
    { key: { coordinates: '2dsphere' }, name: 'geo_coordinates' }
  ],
  matches: [
    { key: { lostReportId: 1, foundItemId: 1 }, name: 'unique_lost_found', unique: true },
    { key: { lostReportId: 1, matchScore: -1 }, name: 'lost_matchScore' },
    { key: { foundItemId: 1, matchScore: -1 }, name: 'found_matchScore' }
  ],
  claims: [
    { key: { foundItemId: 1, status: 1 }, name: 'foundItem_status' },
    { key: { claimantId: 1, createdAt: -1 }, name: 'claimant_createdAt' }
  ],
  users: [
    { key: { email: 1 }, name: 'unique_email', unique: true }
  ],
  testPairs: [
    { key: { lostReportId: 1 }, name: 'lostReportId' }
  ]
};

async function createIndexes(db, only) {
  const out = {};
  for (const [coll, specs] of Object.entries(INDEXES)) {
    if (only && !only.includes(coll)) continue;
    out[coll] = await db.collection(coll).createIndexes(specs);
  }
  return out;
}

module.exports = { INDEXES, createIndexes };

if (require.main === module) {
  const { getDb, close } = require('./connect');
  (async () => {
    const res = await createIndexes(await getDb());
    for (const [c, names] of Object.entries(res)) console.log(c.padEnd(12), names.join(', '));
    await close();
  })().catch((e) => { console.error(e); process.exit(1); });
}
