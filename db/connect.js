require('dotenv').config();
const { MongoClient } = require('mongodb');

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/findit?replicaSet=rs0';
const dbName = process.env.DB_NAME || 'findit';

let client;

async function getClient() {
  if (!client) {
    // ignoreUndefined: optional fields left undefined are omitted instead of stored as null
    client = new MongoClient(uri, { ignoreUndefined: true });
    await client.connect();
  }
  return client;
}

async function getDb(name = dbName) {
  return (await getClient()).db(name);
}

async function close() {
  if (client) await client.close();
  client = undefined;
}

module.exports = { getClient, getDb, close, dbName };
