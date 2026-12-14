// Schema validation demo: a bad category and a bad GeoJSON point are rejected.
// Run: npm run q -- validationError
db = db.getSiblingDB('findit');
const u = db.users.findOne();

function tryInsert(label, doc) {
  print(`\n-- ${label}`);
  try {
    db.foundItems.insertOne(doc);
    print('inserted (unexpected)');
  } catch (e) {
    print(`${e.codeName || e.name}: ${e.message}`);
    if (e.errInfo) printjson(e.errInfo.details.schemaRulesNotSatisfied);
  }
}

const base = {
  finderId: u._id, title: 'Test item', description: 'A test item for validation', category: 'phone',
  foundLocation: { type: 'Point', coordinates: [67.1131, 24.8155] }, foundDate: new Date(),
  status: 'unclaimed', statusHistory: [{ status: 'unclaimed', at: new Date() }], createdAt: new Date()
};

tryInsert('category not in the enum ("umbrella-ish")', { ...base, category: 'umbrella-ish' });
tryInsert('coordinates with latitude first and out of range', { ...base, foundLocation: { type: 'Point', coordinates: [24.8155, 167.1131] } });
tryInsert('status not allowed ("lost")', { ...base, status: 'lost' });
tryInsert('foundDate as a string, not a BSON date', { ...base, foundDate: '2026-12-01' });
