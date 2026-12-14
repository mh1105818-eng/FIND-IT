// The FindIt matching pipeline.
// One aggregation per report: $text finds and scores candidates, then the pipeline computes
// distance (haversine) and date gap itself and combines four signals into one matchScore.
// $geoNear and $text both have to be the first stage, so they cannot share a pipeline;
// computing distance in $addFields gets around that.
const { expand } = require('./synonyms');

const DAY = 86400000;
const R = 6371000; // earth radius, metres

const DEFAULT_WEIGHTS = { text: 0.40, category: 0.25, distance: 0.20, date: 0.15 };
const DEFAULTS = {
  weights: DEFAULT_WEIGHTS,
  distanceScaleMeters: 2000, // distance score = max(0, 1 - meters / 2000)
  dateScaleDays: 14,         // date score     = max(0, 1 - days / 14)
  limit: 10,
  minScore: 0,
  useSynonyms: true,
  statuses: undefined        // undefined = side default; null = any status (used by accuracy tests)
};

const toRad = (d) => (d * Math.PI) / 180;

// Haversine distance from a fixed point to the GeoJSON point at `field`, as an aggregation expression.
function haversineExpr(fromPoint, field) {
  const lat0 = toRad(fromPoint.coordinates[1]);
  const lng0 = toRad(fromPoint.coordinates[0]);
  const lat = { $degreesToRadians: { $arrayElemAt: [`$${field}.coordinates`, 1] } };
  const lng = { $degreesToRadians: { $arrayElemAt: [`$${field}.coordinates`, 0] } };
  return {
    $multiply: [2 * R, { $asin: { $sqrt: { $add: [
      { $pow: [{ $sin: { $divide: [{ $subtract: [lat, lat0] }, 2] } }, 2] },
      { $multiply: [Math.cos(lat0), { $cos: lat }, { $pow: [{ $sin: { $divide: [{ $subtract: [lng, lng0] }, 2] } }, 2] }] }
    ] } } }]
  };
}

// Same category scores 1; within the category, matching colour/brand lifts differently worded reports.
function categoryExpr(source) {
  const checks = ['color', 'brand']
    .filter((k) => source.attributes && source.attributes[k])
    .map((k) => ({ $cond: [{ $eq: [{ $toLower: { $ifNull: [`$attributes.${k}`, ''] } }, source.attributes[k].toLowerCase()] }, 1, 0] }));
  const attrMatch = checks.length ? { $divide: [{ $add: checks }, checks.length] } : 1;
  return { $cond: [{ $eq: ['$category', source.category] }, { $add: [0.7, { $multiply: [0.3, attrMatch] }] }, 0] };
}

const SIDES = {
  // a lost report looks for found items
  lost: {
    target: 'foundItems', locField: 'foundLocation', dateField: 'foundDate', sourceLoc: 'lastSeenLocation', sourceDate: 'lostDate',
    defaultStatuses: ['unclaimed'],
    window: (d) => ({ $gte: new Date(d - 1 * DAY), $lte: new Date(d + 30 * DAY) }),
    ids: (source) => ({ lostReportId: source._id, foundItemId: '$_id' })
  },
  // a found item looks for open lost reports (reverse matching)
  found: {
    target: 'lostReports', locField: 'lastSeenLocation', dateField: 'lostDate', sourceLoc: 'foundLocation', sourceDate: 'foundDate',
    defaultStatuses: ['open', 'matched'],
    window: (d) => ({ $gte: new Date(d - 30 * DAY), $lte: new Date(d + 1 * DAY) }),
    ids: (source) => ({ lostReportId: '$_id', foundItemId: source._id })
  }
};

function buildPipeline(source, side, options = {}) {
  const o = { ...DEFAULTS, ...options, weights: { ...DEFAULT_WEIGHTS, ...(options.weights || {}) } };
  const s = SIDES[side];
  const w = o.weights;
  const sourceDate = source[s.sourceDate].getTime();
  const rawText = `${source.title} ${source.description}`;
  const search = o.useSynonyms ? expand(rawText) : rawText;
  const statuses = o.statuses === undefined ? s.defaultStatuses : o.statuses;

  const match = { $text: { $search: search }, [s.dateField]: s.window(sourceDate) };
  if (statuses) match.status = { $in: statuses };

  return [
    // 1. text search + status + date window
    { $match: match },
    // 2. raw text score
    { $addFields: { textScore: { $meta: 'textScore' } } },
    // 3. best text score in the candidate set, to normalise text to 0-1
    { $setWindowFields: { output: { maxTextScore: { $max: '$textScore', window: { documents: ['unbounded', 'unbounded'] } } } } },
    // 4. the other three signals
    {
      $addFields: {
        distanceMeters: haversineExpr(source[s.sourceLoc], s.locField),
        dateGapDays: { $abs: { $divide: [{ $subtract: [`$${s.dateField}`, new Date(sourceDate)] }, DAY] } },
        sameCategory: { $cond: [{ $eq: ['$category', source.category] }, 1, 0] },
        'breakdown.category': categoryExpr(source),
        'breakdown.text': { $divide: ['$textScore', '$maxTextScore'] }
      }
    },
    {
      $addFields: {
        'breakdown.distance': { $max: [0, { $subtract: [1, { $divide: ['$distanceMeters', o.distanceScaleMeters] }] }] },
        'breakdown.date': { $max: [0, { $subtract: [1, { $divide: ['$dateGapDays', o.dateScaleDays] }] }] }
      }
    },
    // 5. weighted sum
    {
      $addFields: {
        matchScore: { $add: [
          { $multiply: [w.text, '$breakdown.text'] },
          { $multiply: [w.category, '$breakdown.category'] },
          { $multiply: [w.distance, '$breakdown.distance'] },
          { $multiply: [w.date, '$breakdown.date'] }
        ] }
      }
    },
    ...(o.minScore > 0 ? [{ $match: { matchScore: { $gte: o.minScore } } }] : []),
    // 6. best first
    { $sort: { matchScore: -1, _id: 1 } },
    { $limit: o.limit },
    {
      $project: {
        _id: 0,
        ...s.ids(source),
        matchScore: { $round: ['$matchScore', 4] },
        breakdown: {
          text: { $round: ['$breakdown.text', 3] },
          category: { $round: ['$breakdown.category', 3] },
          distance: { $round: ['$breakdown.distance', 3] },
          date: { $round: ['$breakdown.date', 3] }
        },
        distanceMeters: { $round: ['$distanceMeters', 0] },
        dateGapDays: { $round: ['$dateGapDays', 1] },
        createdAt: '$$NOW'
      }
    }
  ];
}

const MERGE_STAGE = {
  $merge: { into: 'matches', on: ['lostReportId', 'foundItemId'], whenMatched: 'merge', whenNotMatched: 'insert' }
};

// Ranked candidates for a lost report (no writes). Used by the API preview and the accuracy test.
async function rankForLost(db, lost, options) {
  return db.collection('foundItems').aggregate(buildPipeline(lost, 'lost', options)).toArray();
}

// Runs the pipeline and writes candidates into `matches` with $merge.
async function matchLostReport(db, lostOrId, options = {}) {
  const lost = lostOrId._id ? lostOrId : await db.collection('lostReports').findOne({ _id: lostOrId });
  if (!lost) throw new Error('lost report not found');
  await db.collection('foundItems').aggregate([...buildPipeline(lost, 'lost', options), MERGE_STAGE]).toArray();
  return markMatched(db, [lost._id]);
}

// Reverse matching: a newly found item against open lost reports.
async function matchFoundItem(db, foundOrId, options = {}) {
  const found = foundOrId._id ? foundOrId : await db.collection('foundItems').findOne({ _id: foundOrId });
  if (!found) throw new Error('found item not found');
  await db.collection('lostReports').aggregate([...buildPipeline(found, 'found', options), MERGE_STAGE]).toArray();
  const lostIds = await db.collection('matches').distinct('lostReportId', { foundItemId: found._id });
  return markMatched(db, lostIds);
}

// open -> matched for any lost report that now has at least one candidate.
async function markMatched(db, lostIds) {
  if (!lostIds.length) return 0;
  const withMatches = await db.collection('matches').distinct('lostReportId', { lostReportId: { $in: lostIds } });
  if (!withMatches.length) return 0;
  const now = new Date();
  const res = await db.collection('lostReports').updateMany(
    { _id: { $in: withMatches }, status: 'open' },
    { $set: { status: 'matched' }, $push: { statusHistory: { status: 'matched', at: now, note: 'matching pipeline found candidates' } } }
  );
  return res.modifiedCount;
}

module.exports = { buildPipeline, rankForLost, matchLostReport, matchFoundItem, DEFAULT_WEIGHTS, DEFAULTS };
