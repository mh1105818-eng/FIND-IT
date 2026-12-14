// npm run q -- <name>   runs queries/<name>.js in mongosh.
// Uses a local mongosh if installed, otherwise the one inside the findit-mongo container.
require('dotenv').config();
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const name = process.argv[2];
const dir = path.join(__dirname, '..', 'queries');
if (!name) {
  console.log('Usage: npm run q -- <name>\nAvailable:', fs.readdirSync(dir).map((f) => f.replace(/\.js$/, '')).join(', '));
  process.exit(1);
}
const file = path.join(dir, name.endsWith('.js') ? name : `${name}.js`);
if (!fs.existsSync(file)) { console.error(`No such script: ${file}`); process.exit(1); }

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/findit?replicaSet=rs0';
const local = spawnSync('mongosh', ['--version'], { shell: process.platform === 'win32' });

let res;
if (local.status === 0) {
  res = spawnSync('mongosh', [uri, '--quiet', file], { stdio: 'inherit', shell: process.platform === 'win32' });
} else {
  const container = process.env.MONGO_CONTAINER || 'findit-mongo';
  const target = `/tmp/${path.basename(file)}`;
  const cp = spawnSync('docker', ['cp', file, `${container}:${target}`], { stdio: 'inherit' });
  if (cp.status !== 0) process.exit(cp.status || 1);
  res = spawnSync('docker', ['exec', container, 'mongosh', '--quiet', 'mongodb://localhost:27017/findit', target], { stdio: 'inherit' });
}
process.exit(res.status || 0);
