// Matching accuracy on the planted pairs (testPairs = ground truth).
// For each planted lost report: where does its true found item rank?
// Compares plain keyword ($regex) search, $text alone, and the full FindIt score.
//   node scripts/accuracy.js            default weights
//   node scripts/accuracy.js --tune     also grid-search the four weights
const { getDb, close } = require('../db/connect');
const { rankForLost, DEFAULT_WEIGHTS } = require('../lib/matching');
const { tokenize } = require('../lib/synonyms');

const DAY = 86400000;
const ANY_STATUS = { statuses: null, limit: 50 }; // planted items may since have been claimed or disposed

// Baseline: what a simple search box does — case-insensitive $regex on the title words,
// newest-closest date first.
async function regexRank(db, lost) {
  const words = tokenize(lost.title).filter((w) => !['lost', 'found'].includes(w));
  if (!words.length) return [];
  const re = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
  const t = lost.lostDate.getTime();
  const docs = await db.collection('foundItems')
    .find({ $or: [{ title: re }, { description: re }], foundDate: { $gte: new Date(t - DAY), $lte: new Date(t + 30 * DAY) } })
    .project({ _id: 1, foundDate: 1 })
    .toArray();
  docs.sort((a, b) => Math.abs(a.foundDate - t) - Math.abs(b.foundDate - t));
  return docs.map((d) => ({ foundItemId: d._id }));
}

function rankOf(list, foundItemId) {
  const i = list.findIndex((m) => m.foundItemId.equals(foundItemId));
  return i === -1 ? Infinity : i + 1;
}

function summarise(ranks) {
  const n = ranks.length;
  const pct = (k) => ((100 * ranks.filter((r) => r <= k).length) / n).toFixed(1);
  return { top1: pct(1), top5: pct(5), found: pct(50) };
}

async function evaluate(db, pairs, lostById, methods) {
  const ranks = Object.fromEntries(Object.keys(methods).map((k) => [k, []]));
  const differs = Object.fromEntries(Object.keys(methods).map((k) => [k, []]));
  for (const p of pairs) {
    const lost = lostById.get(p.lostReportId.toString());
    for (const [name, fn] of Object.entries(methods)) {
      const r = rankOf(await fn(lost), p.foundItemId);
      ranks[name].push(r);
      if (p.wordingDiffers) differs[name].push(r);
    }
  }
  return { ranks, differs };
}

(async () => {
  const db = await getDb();
  const pairs = await db.collection('testPairs').find().toArray();
  const lost = await db.collection('lostReports').find({ _id: { $in: pairs.map((p) => p.lostReportId) } }).toArray();
  const lostById = new Map(lost.map((l) => [l._id.toString(), l]));

  const methods = {
    'Keyword search ($regex)': (l) => regexRank(db, l),
    '$text only, no synonyms': (l) => rankForLost(db, l, { ...ANY_STATUS, useSynonyms: false, weights: { text: 1, category: 0, distance: 0, date: 0 } }),
    '$text + synonyms': (l) => rankForLost(db, l, { ...ANY_STATUS, weights: { text: 1, category: 0, distance: 0, date: 0 } }),
    'FindIt score (all 4 signals)': (l) => rankForLost(db, l, ANY_STATUS)
  };

  const { ranks, differs } = await evaluate(db, pairs, lostById, methods);
  console.log(`\nPlanted pairs: ${pairs.length} (${pairs.filter((p) => p.wordingDiffers).length} where the finder used a different word for the item)\n`);
  console.log('| Method | Top-1 % | Top-5 % | Top-1 % (different wording) | Top-5 % (different wording) |');
  console.log('| --- | --- | --- | --- | --- |');
  for (const name of Object.keys(methods)) {
    const a = summarise(ranks[name]);
    const d = summarise(differs[name]);
    console.log(`| ${name} | ${a.top1} | ${a.top5} | ${d.top1} | ${d.top5} |`);
  }
  console.log(`\nWeights: ${JSON.stringify(DEFAULT_WEIGHTS)}`);

  if (process.argv.includes('--tune')) {
    console.log('\nTuning weights (grid search, step 0.05; text >= 0.2)...');
    const results = [];
    const grid = [];
    for (let t = 20; t <= 70; t += 5)
      for (let c = 5; c <= 40; c += 5)
        for (let d = 5; d <= 40; d += 5) {
          const dt = 100 - t - c - d;
          if (dt >= 5) grid.push({ text: t / 100, category: c / 100, distance: d / 100, date: dt / 100 });
        }
    // rank lists don't depend on weights for $text candidates, but scores do: re-run per weight set on a sample
    const sample = pairs.slice(0, Math.min(pairs.length, 120));
    for (const weights of grid) {
      const r = [];
      for (const p of sample) r.push(rankOf(await rankForLost(db, lostById.get(p.lostReportId.toString()), { ...ANY_STATUS, weights }), p.foundItemId));
      const s = summarise(r);
      results.push({ weights, top1: +s.top1, top5: +s.top5 });
    }
    results.sort((a, b) => b.top1 - a.top1 || b.top5 - a.top5);
    console.log('Best 5 weight sets on a sample of', sample.length, 'pairs:');
    for (const r of results.slice(0, 5)) console.log(`  top-1 ${r.top1}%  top-5 ${r.top5}%  ${JSON.stringify(r.weights)}`);
  }
  await close();
})().catch(async (e) => { console.error(e); await close(); process.exit(1); });
