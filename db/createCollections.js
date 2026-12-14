// Drops the database and recreates every collection with its $jsonSchema validator.
const schemas = require('./schema');

async function createCollections(db, { drop = true } = {}) {
  if (drop) await db.dropDatabase();
  for (const [name, $jsonSchema] of Object.entries(schemas)) {
    await db.createCollection(name, {
      validator: { $jsonSchema },
      validationLevel: 'strict',
      validationAction: 'error'
    });
  }
  return Object.keys(schemas);
}

module.exports = { createCollections };

if (require.main === module) {
  const { getDb, close } = require('./connect');
  (async () => {
    const names = await createCollections(await getDb());
    console.log('Created with validators:', names.join(', '));
    await close();
  })().catch((e) => { console.error(e); process.exit(1); });
}
