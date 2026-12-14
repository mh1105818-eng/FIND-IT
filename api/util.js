const { ObjectId } = require('mongodb');
const { PUBLIC_FOUND_PIPELINE } = require('../db/views');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function oid(value, name = 'id') {
  if (!value || !ObjectId.isValid(value)) throw new HttpError(400, `invalid ${name}`);
  return new ObjectId(value);
}

// Same fields the publicFoundItems view hides, for queries that can't run on a view ($text, $near).
const PUBLIC_FOUND_PROJECTION = PUBLIC_FOUND_PIPELINE.find((s) => s.$project).$project;

function parseDate(value, name) {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `invalid ${name}`);
  return d;
}

// Resolves a report's location from a named place (locationId) or raw lng/lat.
async function resolveLocation(db, body) {
  if (body.locationId) {
    const loc = await db.collection('locations').findOne({ _id: oid(body.locationId, 'locationId') });
    if (!loc) throw new HttpError(400, 'unknown locationId');
    return { point: loc.coordinates, locationId: loc._id, locationName: loc.name };
  }
  const lng = Number(body.lng);
  const lat = Number(body.lat);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) throw new HttpError(400, 'give locationId or lng + lat');
  const nearest = await db.collection('locations').findOne({ coordinates: { $near: { $geometry: { type: 'Point', coordinates: [lng, lat] }, $maxDistance: 500 } } });
  return {
    point: { type: 'Point', coordinates: [lng, lat] },
    locationId: nearest ? nearest._id : null,
    locationName: nearest ? nearest.name : body.locationName || 'Unnamed place'
  };
}

function pickAttributes(attrs = {}) {
  const allowed = ['color', 'brand', 'model', 'imei', 'size', 'material', 'contents', 'issuer', 'idNumber'];
  const out = {};
  for (const k of allowed) {
    const v = attrs[k];
    if (v === undefined || v === null || v === '') continue;
    out[k] = k === 'contents' ? [].concat(v).map(String) : String(v).trim();
  }
  if (out.color) out.color = out.color.toLowerCase();
  return out;
}

module.exports = { HttpError, oid, PUBLIC_FOUND_PROJECTION, parseDate, resolveLocation, pickAttributes };
