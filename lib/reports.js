// Admin dashboard reports. One $facet returns all five in a single round trip.
const DAY = 86400000;

function dashboardPipeline({ since } = {}) {
  return [
    ...(since ? [{ $match: { lostDate: { $gte: since } } }] : []),
    {
      $facet: {
        // 1. most-lost categories
        topCategories: [
          { $group: { _id: '$category', lost: { $sum: 1 }, resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } } } },
          { $sort: { lost: -1 } }
        ],
        // 2. loss hotspots by named location
        hotspots: [
          { $match: { locationName: { $exists: true } } },
          { $group: { _id: '$locationName', lost: { $sum: 1 }, point: { $first: '$lastSeenLocation' } } },
          { $sort: { lost: -1 } },
          { $limit: 10 }
        ],
        // 3. recovery rate
        recovery: [
          { $group: { _id: null, total: { $sum: 1 }, resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } } } },
          { $project: { _id: 0, total: 1, resolved: 1, recoveryRate: { $round: [{ $divide: ['$resolved', '$total'] }, 4] } } }
        ],
        // 4. average days from loss to recovery, overall and per category
        daysToRecovery: [
          { $match: { status: 'resolved', resolvedAt: { $exists: true } } },
          { $project: { category: 1, days: { $divide: [{ $subtract: ['$resolvedAt', '$lostDate'] }, DAY] } } },
          { $group: { _id: '$category', avgDays: { $avg: '$days' }, count: { $sum: 1 } } },
          { $project: { avgDays: { $round: ['$avgDays', 1] }, count: 1 } },
          { $sort: { avgDays: 1 } }
        ],
        // 5. monthly trend: reports filed vs recovered
        monthlyTrend: [
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m', date: '$lostDate' } },
              lost: { $sum: 1 },
              resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } }
            }
          },
          { $sort: { _id: 1 } }
        ]
      }
    },
    {
      $project: {
        topCategories: 1,
        hotspots: 1,
        recovery: { $first: '$recovery' },
        daysToRecovery: 1,
        avgDaysToRecovery: {
          $round: [{
            $divide: [
              { $sum: { $map: { input: '$daysToRecovery', in: { $multiply: ['$$this.avgDays', '$$this.count'] } } } },
              { $max: [1, { $sum: '$daysToRecovery.count' }] }
            ]
          }, 1]
        },
        monthlyTrend: 1
      }
    }
  ];
}

async function dashboard(db, opts) {
  const [out] = await db.collection('lostReports').aggregate(dashboardPipeline(opts)).toArray();
  return out;
}

// Geospatial hotspot report: found items within `maxMeters` of a point, grouped by place.
// $geoNear must be the first stage, so this is a separate pipeline.
async function foundNear(db, { lng, lat, maxMeters = 1500 }) {
  return db.collection('foundItems').aggregate([
    { $geoNear: { near: { type: 'Point', coordinates: [lng, lat] }, distanceField: 'distanceMeters', maxDistance: maxMeters, spherical: true } },
    { $group: { _id: '$locationName', items: { $sum: 1 }, nearest: { $min: '$distanceMeters' }, categories: { $addToSet: '$category' } } },
    { $sort: { items: -1 } },
    { $project: { items: 1, nearestMeters: { $round: ['$nearest', 0] }, categories: 1 } }
  ]).toArray();
}

module.exports = { dashboard, dashboardPipeline, foundNear };
