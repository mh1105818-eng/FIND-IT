// npm run setup — drop and rebuild the whole database in a known state:
// validators -> indexes -> roles + view -> seed -> matching -> claims -> cleanup
const { getDb, getClient, close, dbName } = require('../db/connect');
const { createCollections } = require('../db/createCollections');
const { createIndexes } = require('../db/indexes');
const { createViews } = require('../db/views');
const { createRolesAndUsers } = require('../db/roles');
const { generate } = require('../seed/generate');
const { simulateClaims } = require('../seed/simulateClaims');
const { runMatching } = require('./runMatching');
const { flagForDisposal } = require('../lib/cleanup');

const small = process.argv.includes('--small'); // quick run for testing: 10% of the data

(async () => {
  const t0 = Date.now();
  const db = await getDb();
  const step = (s) => console.log(`\n== ${s}`);

  step('collections + $jsonSchema validators');
  console.log((await createCollections(db)).join(', '));

  step('indexes');
  const idx = await createIndexes(db);
  for (const [c, names] of Object.entries(idx)) console.log(`${c.padEnd(12)}${names.join(', ')}`);

  step('views + roles');
  console.log((await createViews(db)).join(', '));
  try {
    console.log((await createRolesAndUsers(await getClient(), dbName)).join(', '));
  } catch (e) {
    console.log(`skipped (${e.codeName || e.message}) — run with an admin connection to create DB users`);
  }

  step('seed data');
  await generate(db, small ? { users: 300, lost: 1000, found: 800, pairs: 60 } : {});

  step('matching pipeline');
  await runMatching(db);

  step('claim workflow (transactions)');
  await simulateClaims(db, { target: small ? 400 : 4000 });

  step('cleanup job');
  const { flagged } = await flagForDisposal(db);
  console.log(`flagged ${flagged} found items unclaimed for 60+ days as for_disposal`);

  step('counts');
  for (const c of ['users', 'locations', 'lostReports', 'foundItems', 'matches', 'claims', 'testPairs']) {
    console.log(`${c.padEnd(12)}${await db.collection(c).estimatedDocumentCount()}`);
  }
  console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(0)}s. Demo logins (password: password123): admin@findit.test, staff@findit.test, ilsa@findit.test`);
  await close();
})().catch(async (e) => {
  console.error(e);
  await close();
  process.exit(1);
});
