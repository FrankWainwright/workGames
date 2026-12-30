// Loads the rules of Hobnail into Node, in their order, with every machine: const H = await rules();
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const AT = path.resolve(__dirname, '../../games/hobnail');
const load = (name) => vm.runInThisContext(fs.readFileSync(path.join(AT, `${name}.js`), 'utf8'), { filename: `${name}.js` });
globalThis.window = globalThis;
const FILES = ['joints', 'models', 'places', 'land-data', 'land', 'weather', 'grip', 'rope', 'rail', 'chain', 'route', 'haul', 'work', 'trains', 'finds', 'mile', 'life', 'towns', 'talk', 'solid', 'walk', 'home', 'tow', 'drive'];

async function rules() {
  FILES.forEach(load);
  const H = globalThis.Hobnail;
  ['bough', 'dray', 'slip'].forEach((id) => load(`models/${id}`)); // makeLife asks whether these are there
  await H.Land.load();
  for (const id of new Set(H.WHO().map((w) => w.is))) load(`models/${id}`);
  return H;
}
module.exports = { rules, load, FILES };
