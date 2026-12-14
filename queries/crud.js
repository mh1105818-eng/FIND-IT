// CRUD on lostReports. Run: npm run q -- crud   (or: mongosh "<uri>" queries/crud.js)
db = db.getSiblingDB('findit');
const reporter = db.users.findOne({ email: 'ilsa@findit.test' });
const lib = db.locations.findOne({ name: 'IoBM Library' });

print('\n-- CREATE: insertOne a lost report');
const { insertedId } = db.lostReports.insertOne({
  reporterId: reporter._id,
  title: 'Blue water bottle',
  description: 'Steel Milton bottle with a dent at the bottom and a planet sticker',
  category: 'bottle',
  attributes: { color: 'blue', brand: 'Milton', material: 'steel' },
  lastSeenLocation: lib.coordinates,
  locationId: lib._id,
  locationName: lib.name,
  lostDate: new Date(),
  status: 'open',
  statusHistory: [{ status: 'open', at: new Date(), by: reporter._id }],
  createdAt: new Date()
});
printjson(insertedId);

print('\n-- READ: findOne with projection');
printjson(db.lostReports.findOne({ _id: insertedId }, { title: 1, status: 1, locationName: 1 }));

print('\n-- READ: open or matched wallet reports at IoBM, newest first');
db.lostReports.find({ category: 'wallet', status: { $in: ['open', 'matched'] }, locationName: /^IoBM/ }, { title: 1, locationName: 1, lostDate: 1 })
  .sort({ lostDate: -1 }).limit(5).forEach(printjson);

print('\n-- UPDATE: change status and push onto statusHistory in one update');
printjson(db.lostReports.updateOne(
  { _id: insertedId },
  { $set: { status: 'closed' }, $push: { statusHistory: { status: 'closed', at: new Date(), by: reporter._id, note: 'found it myself' } } }
));
printjson(db.lostReports.findOne({ _id: insertedId }, { status: 1, statusHistory: 1 }));

print('\n-- DELETE: remove the record');
printjson(db.lostReports.deleteOne({ _id: insertedId }));
