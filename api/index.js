// Vercel entrypoint: one serverless function serves the whole Express app (API + web/).
// The app and its MongoClient are cached across warm invocations.
const { createApp } = require('./server');

let appPromise;

module.exports = async (req, res) => {
  if (!appPromise) appPromise = createApp().catch((e) => { appPromise = undefined; throw e; });
  const app = await appPromise;
  return app(req, res);
};
