// Claim workflow. Every step that touches more than one document runs in a transaction,
// so an approval either updates all four things or none of them.

class ClaimError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

const txnOptions = {
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
  readPreference: 'primary'
};

async function inTransaction(db, fn) {
  const session = db.client.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await fn(session); }, txnOptions);
    return result;
  } finally {
    await session.endSession();
  }
}

// Owner submits a claim: claim inserted as pending, found item moves to claim_pending.
async function submitClaim(db, { foundItemId, lostReportId = null, claimantId, verificationAnswer, at = new Date() }) {
  if (!verificationAnswer || !verificationAnswer.trim()) throw new ClaimError('verificationAnswer is required', 400);
  return inTransaction(db, async (session) => {
    const found = await db.collection('foundItems').findOne({ _id: foundItemId }, { session });
    if (!found) throw new ClaimError('found item does not exist', 404);
    if (!['unclaimed', 'claim_pending'].includes(found.status)) throw new ClaimError(`item is ${found.status}; it cannot be claimed`);

    const dup = await db.collection('claims').findOne({ foundItemId, claimantId, status: 'pending' }, { session });
    if (dup) throw new ClaimError('you already have a pending claim on this item');

    const claim = { foundItemId, lostReportId, claimantId, verificationAnswer: verificationAnswer.trim(), status: 'pending', createdAt: at };
    const { insertedId } = await db.collection('claims').insertOne(claim, { session });

    if (found.status === 'unclaimed') {
      await db.collection('foundItems').updateOne(
        { _id: foundItemId },
        { $set: { status: 'claim_pending' }, $push: { statusHistory: { status: 'claim_pending', at, by: claimantId } } },
        { session }
      );
    }
    return { _id: insertedId, ...claim };
  });
}

// Admin approves: found -> returned, lost -> resolved, claim -> approved, other pending claims -> rejected.
// All or nothing: if the item was already returned, nothing changes.
async function approveClaim(db, claimId, adminId, { at = new Date(), note = 'verification answer accepted' } = {}) {
  return inTransaction(db, async (session) => {
    const claims = db.collection('claims');
    const claim = await claims.findOne({ _id: claimId }, { session });
    if (!claim) throw new ClaimError('claim does not exist', 404);
    if (claim.status !== 'pending') throw new ClaimError(`claim is already ${claim.status}`);

    const found = await db.collection('foundItems').updateOne(
      { _id: claim.foundItemId, status: { $in: ['unclaimed', 'claim_pending'] } },
      { $set: { status: 'returned', returnedAt: at }, $push: { statusHistory: { status: 'returned', at, by: adminId, note: `claim ${claimId}` } } },
      { session }
    );
    if (found.modifiedCount !== 1) throw new ClaimError('item was already returned or disposed; approval rolled back');

    let lostResolved = 0;
    if (claim.lostReportId) {
      const lost = await db.collection('lostReports').updateOne(
        { _id: claim.lostReportId, status: { $in: ['open', 'matched'] } },
        { $set: { status: 'resolved', resolvedAt: at }, $push: { statusHistory: { status: 'resolved', at, by: adminId, note: `claim ${claimId}` } } },
        { session }
      );
      if (lost.modifiedCount !== 1) throw new ClaimError('lost report is already resolved or closed; approval rolled back');
      lostResolved = 1;
    }

    await claims.updateOne(
      { _id: claimId },
      { $set: { status: 'approved', decidedBy: adminId, decidedAt: at, decisionNote: note } },
      { session }
    );
    const others = await claims.updateMany(
      { foundItemId: claim.foundItemId, status: 'pending', _id: { $ne: claimId } },
      { $set: { status: 'rejected', decidedBy: adminId, decidedAt: at, decisionNote: 'another claim on this item was approved' } },
      { session }
    );
    return { claimId, foundItemId: claim.foundItemId, lostReportId: claim.lostReportId, lostResolved, otherClaimsRejected: others.modifiedCount };
  });
}

// Admin rejects; if no pending claims remain, the item goes back to unclaimed.
async function rejectClaim(db, claimId, adminId, { at = new Date(), note = 'verification answer did not match' } = {}) {
  return inTransaction(db, async (session) => {
    const claims = db.collection('claims');
    const res = await claims.updateOne(
      { _id: claimId, status: 'pending' },
      { $set: { status: 'rejected', decidedBy: adminId, decidedAt: at, decisionNote: note } },
      { session }
    );
    if (res.modifiedCount !== 1) throw new ClaimError('claim is not pending');
    const claim = await claims.findOne({ _id: claimId }, { session });
    const stillPending = await claims.countDocuments({ foundItemId: claim.foundItemId, status: 'pending' }, { session });
    if (!stillPending) {
      await db.collection('foundItems').updateOne(
        { _id: claim.foundItemId, status: 'claim_pending' },
        { $set: { status: 'unclaimed' }, $push: { statusHistory: { status: 'unclaimed', at, by: adminId, note: 'claims rejected' } } },
        { session }
      );
    }
    return { claimId, foundItemId: claim.foundItemId };
  });
}

module.exports = { submitClaim, approveClaim, rejectClaim, ClaimError, inTransaction };
