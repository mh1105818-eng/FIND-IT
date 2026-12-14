// Shared $jsonSchema pieces and the enums every collection agrees on.

const CATEGORIES = ['phone', 'wallet', 'id_card', 'keys', 'bag', 'laptop', 'bottle', 'book', 'other'];

const LOST_STATUS = ['open', 'matched', 'resolved', 'closed'];
const FOUND_STATUS = ['unclaimed', 'claim_pending', 'returned', 'for_disposal'];
const CLAIM_STATUS = ['pending', 'approved', 'rejected'];
const ROLES = ['reporter', 'staff', 'admin'];

// GeoJSON Point, longitude first.
const point = {
  bsonType: 'object',
  required: ['type', 'coordinates'],
  additionalProperties: false,
  properties: {
    type: { enum: ['Point'] },
    coordinates: {
      bsonType: 'array',
      minItems: 2,
      maxItems: 2,
      items: [
        { bsonType: ['double', 'int'], minimum: -180, maximum: 180, description: 'longitude' },
        { bsonType: ['double', 'int'], minimum: -90, maximum: 90, description: 'latitude' }
      ]
    }
  }
};

const statusHistory = (statuses) => ({
  bsonType: 'array',
  items: {
    bsonType: 'object',
    required: ['status', 'at'],
    properties: {
      status: { enum: statuses },
      at: { bsonType: 'date' },
      by: { bsonType: ['objectId', 'null'] },
      note: { bsonType: 'string' }
    }
  }
});

const attributes = {
  bsonType: 'object',
  description: 'category-specific fields, e.g. phone: brand, model, color, imei',
  properties: {
    color: { bsonType: 'string' },
    brand: { bsonType: 'string' },
    model: { bsonType: 'string' },
    imei: { bsonType: 'string' },
    size: { enum: ['small', 'medium', 'large'] },
    material: { bsonType: 'string' },
    contents: { bsonType: 'array', items: { bsonType: 'string' } },
    issuer: { bsonType: 'string' },
    idNumber: { bsonType: 'string' }
  }
};

module.exports = { CATEGORIES, LOST_STATUS, FOUND_STATUS, CLAIM_STATUS, ROLES, point, statusHistory, attributes };
