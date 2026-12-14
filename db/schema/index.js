// $jsonSchema validators for the six collections (+ testPairs ground truth).
const { CATEGORIES, LOST_STATUS, FOUND_STATUS, CLAIM_STATUS, ROLES, point, statusHistory, attributes } = require('./common');

const users = {
  bsonType: 'object',
  required: ['name', 'email', 'passwordHash', 'role', 'createdAt'],
  properties: {
    name: { bsonType: 'string', minLength: 1 },
    email: { bsonType: 'string', pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' },
    passwordHash: { bsonType: 'string', minLength: 20 },
    role: { enum: ROLES },
    phone: { bsonType: 'string' },
    createdAt: { bsonType: 'date' }
  }
};

const locations = {
  bsonType: 'object',
  required: ['name', 'type', 'coordinates'],
  properties: {
    name: { bsonType: 'string' },
    type: { enum: ['campus', 'mall', 'bus_stop', 'cafe', 'landmark', 'market', 'park', 'transport', 'university', 'restaurant'] },
    area: { bsonType: 'string' },
    coordinates: point
  }
};

const itemCore = {
  title: { bsonType: 'string', minLength: 3, maxLength: 120 },
  description: { bsonType: 'string', minLength: 5, maxLength: 2000 },
  category: { enum: CATEGORIES },
  attributes,
  locationId: { bsonType: ['objectId', 'null'] },
  locationName: { bsonType: 'string' },
  createdAt: { bsonType: 'date' }
};

const lostReports = {
  bsonType: 'object',
  required: ['reporterId', 'title', 'description', 'category', 'lastSeenLocation', 'lostDate', 'status', 'statusHistory', 'createdAt'],
  properties: {
    ...itemCore,
    reporterId: { bsonType: 'objectId' },
    lastSeenLocation: point,
    lostDate: { bsonType: 'date' },
    resolvedAt: { bsonType: 'date' },
    status: { enum: LOST_STATUS },
    statusHistory: statusHistory(LOST_STATUS)
  }
};

const foundItems = {
  bsonType: 'object',
  required: ['finderId', 'title', 'description', 'category', 'foundLocation', 'foundDate', 'status', 'statusHistory', 'createdAt'],
  properties: {
    ...itemCore,
    finderId: { bsonType: 'objectId' },
    foundLocation: point,
    foundDate: { bsonType: 'date' },
    returnedAt: { bsonType: 'date' },
    status: { enum: FOUND_STATUS },
    statusHistory: statusHistory(FOUND_STATUS),
    verificationHint: { bsonType: 'string', description: 'private detail only the owner would know; hidden from public view' },
    storedAt: { bsonType: 'string', description: 'where the item is kept now, e.g. the Lost & Found desk' },
    finderContact: {
      bsonType: 'object',
      properties: { name: { bsonType: 'string' }, phone: { bsonType: 'string' }, email: { bsonType: 'string' } }
    }
  }
};

const matches = {
  bsonType: 'object',
  required: ['lostReportId', 'foundItemId', 'matchScore', 'createdAt'],
  properties: {
    lostReportId: { bsonType: 'objectId' },
    foundItemId: { bsonType: 'objectId' },
    matchScore: { bsonType: ['double', 'int'], minimum: 0, maximum: 1 },
    breakdown: {
      bsonType: 'object',
      properties: {
        text: { bsonType: ['double', 'int'] },
        category: { bsonType: ['double', 'int'] },
        distance: { bsonType: ['double', 'int'] },
        date: { bsonType: ['double', 'int'] }
      }
    },
    distanceMeters: { bsonType: ['double', 'int'] },
    dateGapDays: { bsonType: ['double', 'int'] },
    createdAt: { bsonType: 'date' }
  }
};

const claims = {
  bsonType: 'object',
  required: ['foundItemId', 'claimantId', 'verificationAnswer', 'status', 'createdAt'],
  properties: {
    foundItemId: { bsonType: 'objectId' },
    lostReportId: { bsonType: ['objectId', 'null'] },
    claimantId: { bsonType: 'objectId' },
    verificationAnswer: { bsonType: 'string', minLength: 1 },
    status: { enum: CLAIM_STATUS },
    decidedBy: { bsonType: ['objectId', 'null'] },
    decidedAt: { bsonType: 'date' },
    decisionNote: { bsonType: 'string' },
    createdAt: { bsonType: 'date' }
  }
};

const testPairs = {
  bsonType: 'object',
  required: ['lostReportId', 'foundItemId'],
  properties: {
    lostReportId: { bsonType: 'objectId' },
    foundItemId: { bsonType: 'objectId' },
    wordingDiffers: { bsonType: 'bool' }
  }
};

module.exports = { users, locations, lostReports, foundItems, matches, claims, testPairs };
