// Synthetic data: 2,000 users, 10,000 lost reports, 8,000 found items, ~300 planted lost/found
// pairs (reworded, nearby, close dates) saved in testPairs as ground truth.
// matches and claims are NOT generated here: they come from the real pipeline and claim workflow.
const bcrypt = require('bcryptjs');
const { faker } = require('@faker-js/faker');
const { LOCATIONS } = require('./locations');
const { itemSpec, writeReport, rewordFor, pick } = require('./templates');

const DAY = 86400000;

const DEMO_PASSWORD = 'password123';
const STORAGE = ['IoBM Lost & Found Desk', 'IoBM Security Office'];
const DEMO_USERS = [
  { name: 'Desk Admin', email: 'admin@findit.test', role: 'admin' },
  { name: 'Lost & Found Desk', email: 'staff@findit.test', role: 'staff' },
  { name: 'Ilsa Khan', email: 'ilsa@findit.test', role: 'reporter' },
  { name: 'Ahmed Habib', email: 'ahmed@findit.test', role: 'reporter' },
  { name: 'Murtaza Hussain', email: 'murtaza@findit.test', role: 'reporter' },
  { name: 'Rayyan Ahmed', email: 'rayyan@findit.test', role: 'reporter' }
];

// Move a point by up to `meters` in a random direction.
function jitter([lng, lat], meters) {
  const d = Math.random() * meters;
  const a = Math.random() * 2 * Math.PI;
  const dLat = (d * Math.cos(a)) / 111320;
  const dLng = (d * Math.sin(a)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return [+(lng + dLng).toFixed(6), +(lat + dLat).toFixed(6)];
}

// Campus spots are over-represented: most FindIt users are IoBM students.
function pickLocation(locs) {
  const campus = locs.filter((l) => l.type === 'campus');
  return Math.random() < 0.55 ? pick(campus) : pick(locs);
}

function randomPastDate(now, maxDays, minDays = 0) {
  return new Date(now - (minDays + Math.random() * (maxDays - minDays)) * DAY);
}

function lostDoc(spec, reporter, loc, point, lostDate, wording) {
  const r = writeReport(spec, 'lost', loc.name, wording);
  return {
    reporterId: reporter._id,
    title: r.title,
    description: r.description,
    category: spec.category,
    attributes: r.attributes,
    lastSeenLocation: { type: 'Point', coordinates: point },
    locationId: loc._id,
    locationName: loc.name,
    lostDate,
    status: 'open',
    statusHistory: [{ status: 'open', at: lostDate, by: reporter._id }],
    createdAt: lostDate
  };
}

function foundDoc(spec, finder, loc, point, foundDate, wording) {
  const r = writeReport(spec, 'found', loc.name, wording);
  return {
    finderId: finder._id,
    title: r.title,
    description: r.description,
    category: spec.category,
    attributes: r.attributes,
    foundLocation: { type: 'Point', coordinates: point },
    locationId: loc._id,
    locationName: loc.name,
    foundDate,
    status: 'unclaimed',
    statusHistory: [{ status: 'unclaimed', at: foundDate, by: finder._id }],
    verificationHint: spec.hint,
    storedAt: finder.role !== 'reporter' || Math.random() < 0.6 ? pick(STORAGE) : 'With the finder',
    finderContact: { name: finder.name, phone: finder.phone, email: finder.email },
    createdAt: foundDate
  };
}

async function insertInBatches(coll, docs, size = 2000) {
  const ids = [];
  for (let i = 0; i < docs.length; i += size) {
    const res = await coll.insertMany(docs.slice(i, i + size), { ordered: true });
    ids.push(...Object.values(res.insertedIds));
  }
  return ids;
}

async function generate(db, { users = 2000, lost = 10000, found = 8000, pairs = 300, days = 365, log = console.log } = {}) {
  const now = Date.now();
  faker.seed(42);

  // locations
  const locDocs = LOCATIONS.map((l) => ({ ...l }));
  await db.collection('locations').insertMany(locDocs);
  log(`locations   ${locDocs.length}`);

  // users (one bcrypt hash reused: hashing 2,000 passwords would take minutes)
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const userDocs = DEMO_USERS.map((u) => ({ ...u, passwordHash: hash, phone: faker.phone.number({ style: 'national' }), createdAt: new Date(now - days * DAY) }));
  const emails = new Set(userDocs.map((u) => u.email));
  while (userDocs.length < users) {
    const first = faker.person.firstName();
    const last = faker.person.lastName();
    const email = faker.internet.email({ firstName: first, lastName: last, provider: pick(['iobm.edu.pk', 'gmail.com', 'yahoo.com', 'outlook.com']) }).toLowerCase();
    if (emails.has(email)) continue;
    emails.add(email);
    userDocs.push({
      name: `${first} ${last}`,
      email,
      passwordHash: hash,
      role: Math.random() < 0.015 ? 'staff' : 'reporter',
      phone: faker.phone.number({ style: 'national' }),
      createdAt: randomPastDate(now, days + 30, days)
    });
  }
  await insertInBatches(db.collection('users'), userDocs);
  log(`users       ${userDocs.length}`);

  const staff = userDocs.filter((u) => u.role !== 'reporter');
  const reporters = userDocs.filter((u) => u.role === 'reporter');

  // planted pairs: one true item, written twice by two different people
  const plantedLost = [];
  const plantedFound = [];
  const plantedMeta = [];
  for (let i = 0; i < pairs; i++) {
    const spec = itemSpec();
    const loc = pickLocation(locDocs);
    const lostDate = randomPastDate(now, days, 5);
    const lostPoint = jitter(loc.coordinates.coordinates, 150);
    const foundPoint = jitter(lostPoint, 600);
    const foundDate = new Date(Math.min(now - DAY / 24, lostDate.getTime() + Math.random() * 3 * DAY));
    const finder = Math.random() < 0.5 ? pick(staff) : pick(reporters);
    const reword = rewordFor(spec);
    plantedLost.push(lostDoc(spec, pick(reporters), loc, lostPoint, lostDate));
    plantedFound.push(foundDoc(spec, finder, loc, foundPoint, foundDate, { noun: reword.noun, extras: reword.extras }));
    plantedMeta.push({ wordingDiffers: reword.wordingDiffers });
  }

  // background reports
  const lostDocs = [];
  for (let i = plantedLost.length; i < lost; i++) {
    const loc = pickLocation(locDocs);
    lostDocs.push(lostDoc(itemSpec(), pick(reporters), loc, jitter(loc.coordinates.coordinates, 150), randomPastDate(now, days)));
  }
  const foundDocs = [];
  for (let i = plantedFound.length; i < found; i++) {
    const loc = pickLocation(locDocs);
    const finder = Math.random() < 0.5 ? pick(staff) : pick(reporters);
    foundDocs.push(foundDoc(itemSpec(), finder, loc, jitter(loc.coordinates.coordinates, 150), randomPastDate(now, days)));
  }

  const plantedLostIds = await insertInBatches(db.collection('lostReports'), plantedLost);
  await insertInBatches(db.collection('lostReports'), lostDocs);
  const plantedFoundIds = await insertInBatches(db.collection('foundItems'), plantedFound);
  await insertInBatches(db.collection('foundItems'), foundDocs);
  log(`lostReports ${plantedLost.length + lostDocs.length}`);
  log(`foundItems  ${plantedFound.length + foundDocs.length}`);

  await db.collection('testPairs').insertMany(plantedLostIds.map((lostReportId, i) => ({
    lostReportId,
    foundItemId: plantedFoundIds[i],
    wordingDiffers: plantedMeta[i].wordingDiffers
  })));
  log(`testPairs   ${plantedLostIds.length} (${plantedMeta.filter((m) => m.wordingDiffers).length} with a different noun)`);
}

module.exports = { generate, DEMO_USERS, DEMO_PASSWORD };
