// Backup and recovery demo:
//   1. mongodump --db findit --gzip --archive
//   2. drop a collection to simulate data loss, show the empty count
//   3. mongorestore --gzip --archive, show the counts are back
// Uses the database tools inside the findit-mongo container; the archive lands in ./backups.
//   npm run backup              full demo (dump, drop claims, restore)
//   npm run backup -- dump      dump only
//   npm run backup -- restore   restore only
const { spawnSync } = require('child_process');
const { getDb, close } = require('../db/connect');

const container = process.env.MONGO_CONTAINER || 'findit-mongo';
const ARCHIVE = '/backups/findit.gz';
const DROP = process.env.DROP_COLLECTION || 'claims';

function tool(args) {
  console.log(`$ ${args.join(' ')}`);
  const r = spawnSync('docker', ['exec', container, ...args], { encoding: 'utf8' });
  const out = (r.stdout + r.stderr).trim().split('\n').filter((l) => !l.includes('index: &idx'));
  console.log(out.slice(-4).map((l) => `  ${l}`).join('\n'));
  if (r.status !== 0) throw new Error(`${args[0]} failed`);
}

async function counts(db, label) {
  const names = ['users', 'lostReports', 'foundItems', 'matches', 'claims'];
  const row = {};
  for (const n of names) row[n] = await db.collection(n).countDocuments();
  console.log(`\n${label}`);
  console.table([row]);
}

(async () => {
  const mode = process.argv[2] || 'demo';
  const db = await getDb();
  if (mode === 'dump' || mode === 'demo') {
    await counts(db, 'Before backup');
    tool(['mongodump', '--db', 'findit', '--gzip', `--archive=${ARCHIVE}`]);
  }
  if (mode === 'demo') {
    await db.collection(DROP).drop();
    await counts(db, `After dropping "${DROP}" (simulated data loss)`);
  }
  if (mode === 'restore' || mode === 'demo') {
    // --drop replaces what is there, so the restore is exact; indexes and validators come back too.
    tool(['mongorestore', '--gzip', `--archive=${ARCHIVE}`, '--drop', '--nsInclude=findit.*']);
    await counts(db, 'After restore');
    const v = (await db.listCollections({ name: DROP }).toArray())[0];
    console.log(`"${DROP}" validator restored: ${Boolean(v && v.options && v.options.validator)}; indexes: ${(await db.collection(DROP).indexes()).map((i) => i.name).join(', ')}`);
  }
  console.log(`\nArchive: ./backups/findit.gz`);
  await close();
})().catch(async (e) => { console.error(e.message); await close(); process.exit(1); });
