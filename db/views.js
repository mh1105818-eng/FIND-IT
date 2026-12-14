// publicFoundItems: what anyone may browse. Hides the verification hint, IMEI,
// ID-card numbers and the finder's contact details.

const PUBLIC_FOUND_PIPELINE = [
  { $match: { status: { $in: ['unclaimed', 'claim_pending'] } } },
  {
    $project: {
      verificationHint: 0,
      'attributes.imei': 0,
      'attributes.idNumber': 0,
      finderContact: 0,
      finderId: 0,
      statusHistory: 0
    }
  }
];

async function createViews(db) {
  const existing = await db.listCollections({ name: 'publicFoundItems' }).toArray();
  if (existing.length) await db.collection('publicFoundItems').drop();
  await db.createCollection('publicFoundItems', { viewOn: 'foundItems', pipeline: PUBLIC_FOUND_PIPELINE });
  return ['publicFoundItems'];
}

module.exports = { createViews, PUBLIC_FOUND_PIPELINE };

if (require.main === module) {
  const { getDb, close } = require('./connect');
  (async () => {
    console.log('Created views:', (await createViews(await getDb())).join(', '));
    await close();
  })().catch((e) => { console.error(e); process.exit(1); });
}
