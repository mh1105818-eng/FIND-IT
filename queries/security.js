// Security demo: what the public view hides, and the roles that exist.
// Run: npm run q -- security
// With auth enabled (docker-compose.auth.yml), also try connecting as findit_public:
//   mongosh "mongodb://findit_public:findit_public_pw@localhost:27017/findit?authSource=findit&directConnection=true"
//   > db.publicFoundItems.findOne()   // works
//   > db.foundItems.findOne()         // MongoServerError: not authorized
db = db.getSiblingDB('findit');

const phone = db.foundItems.findOne({ category: 'phone', status: 'unclaimed' });
print('\n-- foundItems (staff view): includes IMEI, verification hint, finder contact');
printjson({ title: phone.title, attributes: phone.attributes, verificationHint: phone.verificationHint, finderContact: phone.finderContact });

print('\n-- publicFoundItems view: same item, sensitive fields removed');
printjson(db.publicFoundItems.findOne({ _id: phone._id }));

print('\n-- View definition');
printjson(db.getCollectionInfos({ name: 'publicFoundItems' })[0].options);

print('\n-- Custom roles and users in findit');
printjson(db.getRoles({ showPrivileges: true }).map((r) => ({ role: r.role, privileges: r.privileges })));
printjson(db.getUsers().users.map((u) => ({ user: u.user, roles: u.roles })));

print('\n-- Passwords are bcrypt hashes');
printjson(db.users.findOne({}, { email: 1, passwordHash: 1 }));
