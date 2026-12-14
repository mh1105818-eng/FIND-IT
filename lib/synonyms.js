// Synonym map used to expand a search string before $text runs.
// $text stems words ("wallets" -> "wallet") but knows no synonyms, so "wallet" would never find "purse".
// Deliberately smaller than the seed vocabulary (seed/templates.js): unknown wordings stay a real test.

const GROUPS = [
  // wallet
  ['wallet', 'purse', 'billfold'],
  ['cardholder', 'card holder'],
  // phone
  ['phone', 'mobile', 'cell', 'cellphone', 'smartphone'],
  ['iphone', 'apple'],
  // id card
  ['card', 'id', 'cnic', 'identity'],
  ['student', 'university'],
  // keys
  ['keys', 'key', 'keychain', 'keyring'],
  // bag
  ['bag', 'backpack', 'rucksack', 'schoolbag'],
  ['handbag', 'tote', 'purse'],
  // laptop
  ['laptop', 'notebook', 'macbook'],
  ['charger', 'adapter'],
  // bottle
  ['bottle', 'flask', 'tumbler'],
  // book
  ['book', 'textbook', 'novel', 'notebook'],
  // colours
  ['black', 'dark'],
  ['grey', 'gray', 'silver'],
  ['blue', 'navy'],
  ['brown', 'tan']
];

// word -> set of all words in its groups
const MAP = new Map();
for (const group of GROUPS) {
  for (const w of group) {
    if (!MAP.has(w)) MAP.set(w, new Set());
    group.forEach((g) => MAP.get(w).add(g));
  }
}

const STOP = new Set(['a', 'an', 'the', 'my', 'i', 'it', 'is', 'was', 'with', 'and', 'or', 'of', 'in', 'on', 'at', 'near', 'found', 'lost', 'has', 'had', 'some', 'inside', 'to', 'from', 'by', 'for', 'this', 'that', 'left', 'please', 'contact']);

function tokenize(text) {
  return (text || '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
}

// Returns the original terms plus their synonyms, as a $text search string.
// Multi-word synonyms are dropped to single words; $text ORs every term.
function expand(text) {
  const out = new Set();
  for (const w of tokenize(text)) {
    out.add(w);
    const syn = MAP.get(w) || MAP.get(w.replace(/s$/, ''));
    if (syn) syn.forEach((s) => s.split(' ').forEach((p) => out.add(p)));
  }
  return [...out].join(' ');
}

module.exports = { expand, tokenize, GROUPS, STOP };
