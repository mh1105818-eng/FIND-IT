// explain("executionStats") for the main queries, as run in mongosh.
// For the before/after-indexing table use: npm run explain
// Run: npm run q -- explain
db = db.getSiblingDB('findit');

function show(label, exp) {
  const s = exp.executionStats;
  let p = exp.queryPlanner.winningPlan;
  p = p.queryPlan || p;
  const stages = [];
  (function walk(x) { if (!x) return; stages.push(x.stage + (x.indexName ? `(${x.indexName})` : '')); walk(x.inputStage); (x.inputStages || []).forEach(walk); })(p);
  print(`\n${label}\n  returned ${s.nReturned}, docs examined ${s.totalDocsExamined}, keys examined ${s.totalKeysExamined}, ${s.executionTimeMillis} ms\n  plan: ${stages.join(' < ')}`);
}

show('Phone found items, unclaimed, newest first',
  db.foundItems.find({ category: 'phone', status: 'unclaimed' }).sort({ foundDate: -1 }).limit(20).explain('executionStats'));
show('Text search "black wallet"',
  db.foundItems.find({ $text: { $search: 'black wallet' } }).explain('executionStats'));
show('$near the IoBM Library, 300 m',
  db.foundItems.find({ foundLocation: { $near: { $geometry: { type: 'Point', coordinates: [67.1131, 24.8155] }, $maxDistance: 300 } } }).explain('executionStats'));
const m = db.matches.findOne();
show('Top 5 matches for one lost report',
  db.matches.find({ lostReportId: m.lostReportId }).sort({ matchScore: -1 }).limit(5).explain('executionStats'));
show('Login by email (unique index)',
  db.users.find({ email: 'ilsa@findit.test' }).explain('executionStats'));
show('Same phone query forced to a collection scan ($natural hint)',
  db.foundItems.find({ category: 'phone', status: 'unclaimed' }).sort({ foundDate: -1 }).limit(20).hint({ $natural: 1 }).explain('executionStats'));
