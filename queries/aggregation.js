// Aggregation: the matching pipeline for one lost report, step by step, and the report $facet.
// Run: npm run q -- aggregation
db = db.getSiblingDB('findit');

const pair = db.testPairs.findOne({ wordingDiffers: true });
const lost = db.lostReports.findOne({ _id: pair.lostReportId });
print('\nLost report: ' + lost.title + ' | ' + lost.description);
print('True found item: ' + db.foundItems.findOne({ _id: pair.foundItemId }).title);

const R = 6371000;
const toRad = (d) => (d * Math.PI) / 180;
const lat0 = toRad(lost.lastSeenLocation.coordinates[1]);
const lng0 = toRad(lost.lastSeenLocation.coordinates[0]);
const lat = { $degreesToRadians: { $arrayElemAt: ['$foundLocation.coordinates', 1] } };
const lng = { $degreesToRadians: { $arrayElemAt: ['$foundLocation.coordinates', 0] } };
const distanceMeters = { $multiply: [2 * R, { $asin: { $sqrt: { $add: [
  { $pow: [{ $sin: { $divide: [{ $subtract: [lat, lat0] }, 2] } }, 2] },
  { $multiply: [Math.cos(lat0), { $cos: lat }, { $pow: [{ $sin: { $divide: [{ $subtract: [lng, lng0] }, 2] } }, 2] }] }
] } } }] };
const DAY = 86400000;
const t = lost.lostDate.getTime();

print('\n-- Matching pipeline (the API adds synonym expansion; see lib/matching.js)');
db.foundItems.aggregate([
  { $match: { $text: { $search: lost.title + ' ' + lost.description }, foundDate: { $gte: new Date(t - DAY), $lte: new Date(t + 30 * DAY) } } },
  { $addFields: { textScore: { $meta: 'textScore' } } },
  { $setWindowFields: { output: { maxText: { $max: '$textScore', window: { documents: ['unbounded', 'unbounded'] } } } } },
  { $addFields: {
    text: { $divide: ['$textScore', '$maxText'] },
    category: { $cond: [{ $eq: ['$category', lost.category] }, 1, 0] },
    distanceMeters,
    dateGapDays: { $abs: { $divide: [{ $subtract: ['$foundDate', lost.lostDate] }, DAY] } }
  } },
  { $addFields: {
    distance: { $max: [0, { $subtract: [1, { $divide: ['$distanceMeters', 2000] }] }] },
    date: { $max: [0, { $subtract: [1, { $divide: ['$dateGapDays', 14] }] }] }
  } },
  { $addFields: { matchScore: { $add: [{ $multiply: [0.40, '$text'] }, { $multiply: [0.25, '$category'] }, { $multiply: [0.20, '$distance'] }, { $multiply: [0.15, '$date'] }] } } },
  { $sort: { matchScore: -1 } },
  { $limit: 5 },
  { $project: { _id: 0, title: 1, matchScore: { $round: ['$matchScore', 3] }, text: { $round: ['$text', 2] }, category: 1, meters: { $round: ['$distanceMeters', 0] }, days: { $round: ['$dateGapDays', 1] }, isTrueItem: { $eq: ['$_id', pair.foundItemId] } } }
]).forEach(printjson);

print('\n-- Stored matches for this report (written by $merge)');
db.matches.find({ lostReportId: lost._id }, { _id: 0, foundItemId: 1, matchScore: 1, breakdown: 1 }).sort({ matchScore: -1 }).limit(3).forEach(printjson);

print('\n-- Reports: one $facet, five answers');
const out = db.lostReports.aggregate([
  { $facet: {
    topCategories: [{ $group: { _id: '$category', lost: { $sum: 1 } } }, { $sort: { lost: -1 } }, { $limit: 3 }],
    hotspots: [{ $group: { _id: '$locationName', lost: { $sum: 1 } } }, { $sort: { lost: -1 } }, { $limit: 3 }],
    recovery: [{ $group: { _id: null, total: { $sum: 1 }, resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } } } }, { $project: { _id: 0, total: 1, resolved: 1, rate: { $round: [{ $divide: ['$resolved', '$total'] }, 3] } } }],
    avgDaysToRecovery: [{ $match: { status: 'resolved' } }, { $group: { _id: null, days: { $avg: { $divide: [{ $subtract: ['$resolvedAt', '$lostDate'] }, DAY] } } } }, { $project: { _id: 0, days: { $round: ['$days', 1] } } }],
    monthlyTrend: [{ $group: { _id: { $dateToString: { format: '%Y-%m', date: '$lostDate' } }, lost: { $sum: 1 } } }, { $sort: { _id: -1 } }, { $limit: 3 }]
  } }
]).toArray()[0];
printjson(out);
