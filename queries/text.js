// Text search with textScore ranking. Run: npm run q -- text
db = db.getSiblingDB('findit');

print('\n-- $text on foundItems: "black leather wallet", ranked by textScore');
db.foundItems.find(
  { $text: { $search: 'black leather wallet' }, status: 'unclaimed' },
  { title: 1, locationName: 1, score: { $meta: 'textScore' } }
).sort({ score: { $meta: 'textScore' } }).limit(8).forEach((d) => print(`${d.score.toFixed(2)}  ${d.title}  (${d.locationName})`));

print('\n-- Stemming: "wallets" also finds "wallet"');
print(db.foundItems.countDocuments({ $text: { $search: 'wallets' } }) + ' documents');

print('\n-- No synonyms: "wallet" vs "purse" find different documents');
print('wallet: ' + db.foundItems.countDocuments({ $text: { $search: 'wallet' } }));
print('purse:  ' + db.foundItems.countDocuments({ $text: { $search: 'purse' } }));
print('wallet purse billfold (what lib/synonyms.js sends): ' + db.foundItems.countDocuments({ $text: { $search: 'wallet purse billfold' } }));

print('\n-- Exact phrase and negation');
print('"student card" -lanyard: ' + db.foundItems.countDocuments({ $text: { $search: '"student card" -lanyard' } }));

print('\n-- Title weighs 3x description: same word, title hit ranks higher');
db.foundItems.find({ $text: { $search: 'laptop' } }, { title: 1, score: { $meta: 'textScore' } })
  .sort({ score: { $meta: 'textScore' } }).limit(3).forEach((d) => print(`${d.score.toFixed(2)}  ${d.title}`));
