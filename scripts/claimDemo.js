// Transaction demo for the report:
//  A. a claim is approved: found item, lost report and claims change together
//  B. a second approval on the already-returned item fails
//  C. atomicity: an approval whose LAST step fails leaves the FIRST step undone too
const { ObjectId } = require('mongodb');
const { getDb, close } = require('../db/connect');
const { submitClaim, approveClaim } = require('../lib/claims');

const DAY = 86400000;

async function snapshot(db, label, { foundItemId, lostReportId, claimIds }) {
  const f = await db.collection('foundItems').findOne({ _id: foundItemId }, { projection: { status: 1 } });
  const l = lostReportId ? await db.collection('lostReports').findOne({ _id: lostReportId }, { projection: { status: 1 } }) : null;
  const cs = await db.collection('claims').find({ _id: { $in: claimIds } }, { projection: { status: 1 } }).toArray();
  console.log(`\n${label}`);
  console.table([{ foundItem: f.status, lostReport: l ? l.status : '-', ...Object.fromEntries(cs.map((c, i) => [`claim ${String.fromCharCode(65 + i)}`, c.status])) }]);
}

async function freshPair(db) {
  // an unclaimed found item and an open/matched lost report of the same category
  const found = await db.collection('foundItems').findOne({ status: 'unclaimed' }, { sort: { foundDate: -1 } });
  const lost = await db.collection('lostReports').findOne({ status: { $in: ['open', 'matched'] }, category: found.category });
  return { found, lost };
}

(async () => {
  const db = await getDb();
  const admin = await db.collection('users').findOne({ role: 'admin' });
  const other = await db.collection('users').findOne({ role: 'reporter', _id: { $ne: admin._id } }, { skip: 7 });

  // A. approve one claim, a competing claim is rejected in the same transaction
  const { found, lost } = await freshPair(db);
  const a = await submitClaim(db, { foundItemId: found._id, lostReportId: lost._id, claimantId: lost.reporterId, verificationAnswer: found.verificationHint || 'owner answer' });
  const b = await submitClaim(db, { foundItemId: found._id, claimantId: other._id, verificationAnswer: 'I think it is mine' });
  const ids = { foundItemId: found._id, lostReportId: lost._id, claimIds: [a._id, b._id] };
  await snapshot(db, 'A. Before approval (two pending claims on one item)', ids);
  console.log(await approveClaim(db, a._id, admin._id));
  await snapshot(db, 'A. After approving claim A — all four documents changed together', ids);

  // B. a second approval on the same, already-returned item
  const c = { _id: new ObjectId(), foundItemId: found._id, lostReportId: null, claimantId: other._id, verificationAnswer: 'late claim', status: 'pending', createdAt: new Date() };
  await db.collection('claims').insertOne(c); // inserted directly: the API would refuse to create it
  try {
    await approveClaim(db, c._id, admin._id);
  } catch (e) {
    console.log(`\nB. Approving a late claim C on the returned item -> ${e.message}`);
  }
  await snapshot(db, 'B. Claim C is still pending; nothing changed', { ...ids, claimIds: [a._id, b._id, c._id] });
  await db.collection('claims').deleteOne({ _id: c._id });

  // C. the found-item update succeeds inside the transaction, then the lost-report update fails
  const { found: f2 } = await freshPair(db);
  const resolved = await db.collection('lostReports').findOne({ status: 'resolved' });
  const d = { _id: new ObjectId(), foundItemId: f2._id, lostReportId: resolved._id, claimantId: other._id, verificationAnswer: 'claim tied to an already-resolved report', status: 'pending', createdAt: new Date(Date.now() - DAY) };
  await db.collection('claims').insertOne(d);
  const ids2 = { foundItemId: f2._id, lostReportId: resolved._id, claimIds: [d._id] };
  await snapshot(db, 'C. Before: item unclaimed, its claim points at a lost report that is already resolved', ids2);
  try {
    await approveClaim(db, d._id, admin._id);
  } catch (e) {
    console.log(`\nC. Approval -> ${e.message}`);
  }
  await snapshot(db, 'C. After: the item is still unclaimed — step 1 (found -> returned) was rolled back', ids2);
  await db.collection('claims').deleteOne({ _id: d._id });

  await close();
})().catch(async (e) => { console.error(e); await close(); process.exit(1); });
