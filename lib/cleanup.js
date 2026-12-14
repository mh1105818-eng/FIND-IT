// Found items nobody has claimed for 60+ days are flagged for disposal.
const DAY = 86400000;

async function flagForDisposal(db, { days = 60, now = new Date() } = {}) {
  const cutoff = new Date(now.getTime() - days * DAY);
  const res = await db.collection('foundItems').updateMany(
    { status: 'unclaimed', foundDate: { $lt: cutoff } },
    { $set: { status: 'for_disposal' }, $push: { statusHistory: { status: 'for_disposal', at: now, note: `unclaimed for ${days}+ days` } } }
  );
  return { cutoff, flagged: res.modifiedCount };
}

module.exports = { flagForDisposal };
