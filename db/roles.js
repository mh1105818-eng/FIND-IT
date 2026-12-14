// Database users and custom roles.
//  - findit_admin: root-level admin (created in the admin db)
//  - findit_app:   readWrite on findit only — what the Express API connects as
//  - publicReader: custom role that can read ONLY the publicFoundItems view
//  - findit_public: a user holding publicReader, for the "hidden fields" demo
// Run before enabling --auth (docker-compose.auth.yml). Re-running is safe.
require('dotenv').config();

const env = (k, d) => process.env[k] || d;

async function upsertUser(db, user, pwd, roles) {
  const info = await db.command({ usersInfo: user });
  if (info.users.length) {
    await db.command({ updateUser: user, pwd, roles });
    return `${user} (updated)`;
  }
  await db.command({ createUser: user, pwd, roles });
  return `${user} (created)`;
}

async function upsertRole(db, role, privileges, roles = []) {
  const info = await db.command({ rolesInfo: role });
  if (info.roles.length) {
    await db.command({ updateRole: role, privileges, roles });
    return `${role} (updated)`;
  }
  await db.command({ createRole: role, privileges, roles });
  return `${role} (created)`;
}

async function createRolesAndUsers(client, dbName = 'findit') {
  const admin = client.db('admin');
  const app = client.db(dbName);
  const done = [];

  done.push(await upsertUser(admin, env('MONGO_ADMIN_USER', 'findit_admin'), env('MONGO_ADMIN_PASSWORD', 'findit_admin_pw'), [{ role: 'root', db: 'admin' }]));

  done.push(await upsertRole(app, 'publicReader', [
    { resource: { db: dbName, collection: 'publicFoundItems' }, actions: ['find'] }
  ]));

  done.push(await upsertUser(app, env('MONGO_APP_USER', 'findit_app'), env('MONGO_APP_PASSWORD', 'findit_app_pw'), [{ role: 'readWrite', db: dbName }]));
  done.push(await upsertUser(app, env('MONGO_PUBLIC_USER', 'findit_public'), env('MONGO_PUBLIC_PASSWORD', 'findit_public_pw'), [{ role: 'publicReader', db: dbName }]));
  return done;
}

module.exports = { createRolesAndUsers };

if (require.main === module) {
  const { getClient, close, dbName } = require('./connect');
  (async () => {
    console.log((await createRolesAndUsers(await getClient(), dbName)).join('\n'));
    await close();
  })().catch((e) => { console.error(e); process.exit(1); });
}
