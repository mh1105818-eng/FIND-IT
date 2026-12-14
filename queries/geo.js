// Geospatial queries. Run: npm run q -- geo
db = db.getSiblingDB('findit');
const IOBM = [67.1131, 24.8155];
const lib = db.locations.findOne({ name: 'IoBM Library' });

print('\n-- $near: unclaimed found items closest to the IoBM Library (within 300 m)');
db.foundItems.find(
  { foundLocation: { $near: { $geometry: lib.coordinates, $maxDistance: 300 } }, status: 'unclaimed' },
  { title: 1, locationName: 1 }
).limit(8).forEach((d) => print(`${d.title}  (${d.locationName})`));

print('\n-- $geoWithin: all found items inside the campus polygon');
const campus = {
  type: 'Polygon',
  coordinates: [[[IOBM[0] - 0.003, IOBM[1] - 0.0023], [IOBM[0] + 0.003, IOBM[1] - 0.0023], [IOBM[0] + 0.003, IOBM[1] + 0.0023], [IOBM[0] - 0.003, IOBM[1] + 0.0023], [IOBM[0] - 0.003, IOBM[1] - 0.0023]]]
};
print('inside campus: ' + db.foundItems.countDocuments({ foundLocation: { $geoWithin: { $geometry: campus } } }));
print('whole city:    ' + db.foundItems.estimatedDocumentCount());

print('\n-- $geoNear in an aggregation: found items within 1.5 km of IoBM, grouped by place (hotspots)');
db.foundItems.aggregate([
  { $geoNear: { near: { type: 'Point', coordinates: IOBM }, distanceField: 'distanceMeters', maxDistance: 1500, spherical: true } },
  { $group: { _id: '$locationName', items: { $sum: 1 }, nearest: { $min: '$distanceMeters' } } },
  { $sort: { items: -1 } },
  { $limit: 8 }
]).forEach((d) => print(`${String(d.items).padStart(4)}  ${d._id}  (${Math.round(d.nearest)} m)`));

print('\n-- Nearest named place to a raw GPS point (locations 2dsphere index)');
printjson(db.locations.findOne({ coordinates: { $near: { $geometry: { type: 'Point', coordinates: [67.0300, 24.8025] } } } }, { name: 1, type: 1 }));
