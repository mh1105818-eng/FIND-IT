// Description templates per category. The same physical item can be written several
// different ways, so planted lost/found pairs are reworded the way real reports are.
const { faker } = require('@faker-js/faker');

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const chance = (p) => Math.random() < p;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const someOf = (arr, min, max) => faker.helpers.arrayElements(arr, { min, max });

// Colour -> ways people describe it
const COLORS = {
  black: ['black', 'dark', 'jet black'],
  blue: ['blue', 'navy', 'dark blue'],
  grey: ['grey', 'gray', 'silver'],
  brown: ['brown', 'tan', 'dark brown'],
  red: ['red', 'maroon'],
  white: ['white', 'off-white', 'cream'],
  green: ['green', 'olive'],
  pink: ['pink', 'rose'],
  gold: ['gold', 'golden']
};

const CATS = {
  phone: {
    nouns: ['phone', 'mobile', 'smartphone', 'cell phone', 'handset'],
    colors: ['black', 'blue', 'grey', 'white', 'gold', 'green'],
    brands: [['Apple', 'iPhone 13'], ['Apple', 'iPhone 14'], ['Samsung', 'Galaxy A54'], ['Samsung', 'Galaxy S23'], ['Xiaomi', 'Redmi Note 12'], ['Oppo', 'A78'], ['Vivo', 'Y36'], ['Infinix', 'Hot 30'], ['Tecno', 'Spark 10']],
    extras: ['cracked screen protector', 'transparent cover', 'leather flip cover', 'sticker on the back', 'popsocket grip', 'scratch near the camera', 'dual SIM', 'wallpaper of a cat', 'broken corner'],
    hints: ['lock screen shows a beach photo', 'contact saved as "Ammi"', 'a folded receipt behind the cover', 'name written inside the cover', 'cracked back near the flash'],
    attrs: (s) => ({ color: s.color, brand: s.brand, model: s.model, imei: faker.string.numeric(15) })
  },
  wallet: {
    nouns: ['wallet', 'purse', 'billfold', 'card holder', 'money pouch'],
    colors: ['black', 'brown', 'blue', 'red', 'pink'],
    materials: ['leather', 'fake leather', 'fabric', 'canvas'],
    extras: ['student card inside', 'some cash', 'bank cards', 'a CNIC copy', 'a family photo', 'visiting cards', 'zip pocket', 'metro bus card', 'coins'],
    hints: ['photo of a child in the clear pocket', 'exactly 3 bank cards', 'a library card in the back slot', 'torn lining inside', 'initials stitched on the corner'],
    attrs: (s) => ({ color: s.color, material: s.material, contents: s.extras.slice(0, 2) })
  },
  id_card: {
    nouns: ['student card', 'ID card', 'CNIC', 'identity card', 'university card'],
    colors: ['white', 'blue', 'green'],
    issuers: ['IoBM', 'NADRA', 'Karachi University', 'NED University', 'Habib University'],
    extras: ['in a plastic sleeve', 'with a lanyard', 'with a blue strap', 'photo slightly faded', 'card holder clip'],
    hints: ['date of birth on the card', 'roll number on the card', 'photo with glasses', 'expiry year printed on the back'],
    attrs: (s) => ({ color: s.color, issuer: s.issuer, idNumber: faker.string.numeric({ length: 13 }) })
  },
  keys: {
    nouns: ['keys', 'key bunch', 'keychain', 'set of keys', 'car key'],
    colors: ['grey', 'gold', 'black', 'red'],
    brands: [['Honda', 'car key'], ['Toyota', 'car key'], ['Suzuki', 'car key'], ['Yamaha', 'bike key'], ['', 'house keys']],
    extras: ['three keys on a ring', 'a remote fob', 'a small torch on the ring', 'a cartoon keychain', 'a bottle opener', 'a locker key', 'a red tag'],
    hints: ['one key has tape on it', 'the tag says "room 12"', 'there are exactly 4 keys', 'keychain shaped like a football'],
    attrs: (s) => ({ color: s.color, brand: s.brand || undefined })
  },
  bag: {
    nouns: ['bag', 'backpack', 'rucksack', 'handbag', 'tote bag', 'laptop bag', 'school bag'],
    colors: ['black', 'blue', 'grey', 'brown', 'red', 'green'],
    brands: [['Nike', ''], ['Adidas', ''], ['JanSport', ''], ['Puma', ''], ['', '']],
    materials: ['canvas', 'nylon', 'leather', 'polyester'],
    extras: ['notebooks inside', 'a water bottle in the side pocket', 'a pencil case', 'a lunch box', 'a charger', 'a broken zip', 'a keychain on the strap', 'two front pockets', 'an umbrella'],
    hints: ['name tag inside the main pocket', 'a stain on the bottom', 'a calculator in the small pocket', 'the left strap is repaired'],
    attrs: (s) => ({ color: s.color, brand: s.brand || undefined, material: s.material, size: pick(['small', 'medium', 'large']), contents: s.extras.slice(0, 2) })
  },
  laptop: {
    nouns: ['laptop', 'notebook computer', 'MacBook', 'laptop computer'],
    colors: ['grey', 'black', 'blue'],
    brands: [['Apple', 'MacBook Air'], ['Dell', 'Inspiron 15'], ['HP', 'Pavilion 14'], ['Lenovo', 'ThinkPad E14'], ['Asus', 'VivoBook'], ['Acer', 'Aspire 5']],
    extras: ['stickers on the lid', 'in a sleeve', 'with the charger', 'a dent on one corner', 'a missing key', 'a webcam cover'],
    hints: ['the login screen shows a mountain wallpaper', 'a sticker of a coffee cup under the lid', 'serial number scratched on the bottom'],
    attrs: (s) => ({ color: s.color, brand: s.brand, model: s.model })
  },
  bottle: {
    nouns: ['water bottle', 'bottle', 'flask', 'tumbler', 'thermos'],
    colors: ['blue', 'black', 'pink', 'green', 'grey', 'red'],
    brands: [['Milton', ''], ['Hydro Flask', ''], ['Cello', ''], ['', '']],
    materials: ['steel', 'plastic', 'glass'],
    extras: ['stickers on it', 'a dent at the bottom', 'a straw lid', 'a carry handle', 'name written in marker'],
    hints: ['a scratch spelling a name', 'the lid is a different colour', 'a sticker of a planet'],
    attrs: (s) => ({ color: s.color, brand: s.brand || undefined, material: s.material })
  },
  book: {
    nouns: ['book', 'textbook', 'novel', 'notebook', 'register'],
    colors: ['blue', 'red', 'green', 'white', 'black'],
    titles: ['Database System Concepts', 'Principles of Marketing', 'Financial Accounting', 'Calculus', 'Organizational Behavior', 'The Alchemist', 'Introduction to Algorithms', 'Business Statistics'],
    extras: ['highlighted pages', 'a brown cover', 'notes in pencil', 'a bookmark', 'a torn spine', 'name on the first page'],
    hints: ['a receipt used as a bookmark at page 120', 'a phone number written on the last page', 'chapter 4 is dog-eared'],
    attrs: (s) => ({ color: s.color })
  },
  other: {
    nouns: ['umbrella', 'watch', 'earbuds', 'headphones', 'jacket', 'sunglasses', 'calculator', 'power bank', 'cap'],
    colors: ['black', 'blue', 'grey', 'red', 'white', 'brown'],
    brands: [['Casio', ''], ['Samsung', ''], ['Anker', ''], ['Ray-Ban', ''], ['', '']],
    extras: ['in a small case', 'slightly scratched', 'a strap', 'with a cable', 'a broken clip'],
    hints: ['a name sticker on the inside', 'one part is a different colour', 'serial number partly worn off'],
    attrs: (s) => ({ color: s.color, brand: s.brand || undefined })
  }
};

// The "true" item: what both the owner and the finder are looking at.
function itemSpec(category = pick(Object.keys(CATS))) {
  const c = CATS[category];
  const [brand, model] = c.brands ? pick(c.brands) : ['', ''];
  const spec = {
    category,
    color: pick(c.colors),
    brand,
    model,
    material: c.materials ? pick(c.materials) : undefined,
    issuer: c.issuers ? pick(c.issuers) : undefined,
    bookTitle: c.titles ? pick(c.titles) : undefined,
    extras: someOf(c.extras, 2, 4),
    hint: pick(c.hints),
    noun: pick(c.nouns)
  };
  return spec;
}

function typo(text, p = 0.12) {
  return text.split(' ').map((w) => {
    if (w.length > 4 && chance(p)) {
      const i = 1 + Math.floor(Math.random() * (w.length - 3));
      return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
    }
    return w;
  }).join(' ');
}

function colorWord(color) {
  return pick(COLORS[color] || [color]);
}

function describeNoun(spec, noun) {
  const parts = [];
  if (spec.material && chance(0.6)) parts.push(spec.material);
  if (spec.brand && chance(0.6)) parts.push(spec.brand);
  if (spec.model && spec.category !== 'keys' && chance(0.4)) parts.push(spec.model);
  parts.push(noun);
  return parts.join(' ');
}

// side: 'lost' | 'found'. opts.noun / opts.extras let a planted pair use different wording.
function writeReport(spec, side, place, opts = {}) {
  const noun = opts.noun || spec.noun;
  const col = colorWord(spec.color);
  const thing = describeNoun(spec, noun);
  const extras = opts.extras || spec.extras;
  const extraText = extras.length ? extras.join(', ') : '';
  const bookPart = spec.bookTitle && chance(0.7) ? ` ("${spec.bookTitle}")` : '';
  const issuerPart = spec.issuer && chance(0.7) ? ` issued by ${spec.issuer}` : '';

  const title = cap(pick([
    `${col} ${noun}`,
    `${col} ${thing}`,
    `${side === 'lost' ? 'Lost' : 'Found'} ${col} ${noun}`,
    `${thing}${spec.brand ? '' : ` (${col})`}`
  ])).slice(0, 110);

  const lostTemplates = [
    `I lost my ${col} ${thing}${bookPart}${issuerPart} near ${place}. It has ${extraText}.`,
    `Lost a ${col} ${thing}${issuerPart} somewhere around ${place}. Details: ${extraText}. Please contact me if found.`,
    `My ${thing}${bookPart} went missing at ${place}. Colour is ${col}; ${extraText}.`,
    `Left my ${col} ${noun} at ${place}${issuerPart}. ${cap(extraText)}.`,
    `Can't find my ${thing} since I was at ${place}. It's ${col} with ${extraText}.`,
    `${cap(col)} ${thing} lost${bookPart}. Last seen at ${place}. Has ${extraText}.`
  ];
  const foundTemplates = [
    `Found a ${col} ${thing}${bookPart}${issuerPart} at ${place}. It has ${extraText}.`,
    `Someone left a ${col} ${noun} near ${place}. ${cap(extraText)}. Handed to the desk.`,
    `Picked up a ${thing} (${col}) at ${place}. Noticed ${extraText}.`,
    `${cap(col)} ${thing} found lying at ${place}${issuerPart}; ${extraText}.`,
    `A ${col} ${thing}${bookPart} was found near ${place}. Owner can collect with proof. ${cap(extraText)}.`,
    `Found this ${noun} at ${place}: ${col}, ${extraText}.`
  ];

  const description = typo(pick(side === 'lost' ? lostTemplates : foundTemplates));
  return { title, description, attributes: CATS[spec.category].attrs({ ...spec, extras }) };
}

// For a planted pair: a different noun and a different subset of extras for the finder's report.
function rewordFor(spec) {
  const c = CATS[spec.category];
  const otherNouns = c.nouns.filter((n) => n !== spec.noun);
  const noun = otherNouns.length && chance(0.75) ? pick(otherNouns) : spec.noun;
  const extras = faker.helpers.arrayElements(spec.extras, { min: 1, max: spec.extras.length });
  return { noun, extras, wordingDiffers: noun !== spec.noun };
}

module.exports = { CATS, COLORS, itemSpec, writeReport, rewordFor, pick, chance };
