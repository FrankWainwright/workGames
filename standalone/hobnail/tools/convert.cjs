// Takes what the browser game is made of over to the standalone one: the land, the map and the machines.
//
//   node standalone/hobnail/tools/convert.cjs            everything in MODELS below
//   node standalone/hobnail/tools/convert.cjs burrow     only that model
//
// It writes assets/land.bin, assets/world.json, assets/models/<id>.hob and assets/dwarves/<id>.hob. Change the browser game's files
// (or what makes them, in dev/models/hobnail), never the ones written here.
//
// A .hob file: 'HOB1', then how many bytes the header has (4 bytes, low end first), the header (JSON), and what is left are the packed
// corners and triangles exactly as they are in the browser's file. `blocks` in the header says where each of them is: [start, length].
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FROM = path.resolve(__dirname, '../../../games/hobnail');
const TO = path.resolve(__dirname, '../assets');
const load = (name) => vm.runInThisContext(fs.readFileSync(path.join(FROM, `${name}.js`), 'utf8'), { filename: `${name}.js` });
globalThis.window = globalThis;

/** What the standalone game has so far. A machine that is not here yet only needs its name in this list. */
const MODELS = ['burrow', 'snug', 'dray', 'cloudwader', 'graveyard', 'lamplighter', 'hulk', 'terracea', 'terraceb', 'moot', 'market', 'works', 'pier', 'windmill', 'garden', 'kiosk', 'tank', 'beacon', 'bench', 'crates', 'kegs', 'fence', 'cargo', 'pipes', 'boards', 'pad', 'depot', 'logs', 'felled', 'stock'];
const DWARVES = ['visor', 'plated', 'driller', 'snow'];

function hob(header, blocks) {
  let at = 0;
  header.blocks = blocks.map((b) => { const r = [at, b.length]; at += b.length; return r; });
  const head = Buffer.from(JSON.stringify(header)), size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return Buffer.concat([Buffer.from('HOB1'), size, head, ...blocks]);
}

async function main() {
  const only = process.argv.slice(2);
  ['joints', 'places', 'land-data', 'land', 'weather', 'grip', 'rope', 'rail', 'mile', 'life', 'towns'].forEach(load);
  const H = globalThis.Hobnail, P = H.PLACES, wanted = (id) => !only.length || only.includes(id);
  fs.mkdirSync(path.join(TO, 'models'), { recursive: true });
  fs.mkdirSync(path.join(TO, 'dwarves'), { recursive: true });

  if (!only.length) {
    const { N, COARSE, data } = H.LAND, size = Buffer.alloc(8);
    size.writeUInt32LE(N, 0); size.writeUInt32LE(COARSE, 4);
    fs.writeFileSync(path.join(TO, 'land.bin'), Buffer.concat([size, Buffer.from(data, 'base64')]));
    await H.Land.load();
    const things = H.townThings().map((o) => ({ is: o.is, town: o.town, x: o.x, y: o.y, z: o.z, yaw: o.yaw }));
    const world = {
      size: P.SIZE, kinds: P.KINDS, names: P.NAMES, labels: P.LABELS, hole: P.hole, mine: P.mine, home: P.home,
      towns: P.towns.map((t) => ({ id: t.id, name: t.name, about: t.about, x: t.x, z: t.z, r: t.r, y: t.y, port: t.port })),
      roads: P.roads.map((r) => ({ id: r.id, name: r.name, logs: !!r.logs, way: r.way })),
      trods: Object.fromEntries(Object.entries(P.trods).map(([k, t]) => [k, t.knots])),
      // where people work and drive about: hard ground, whatever the country is (see yard() in grip.js)
      yards: [...P.towns.map((t) => [t.x, t.z, t.r + 25]), [P.mine.x, P.mine.z, P.mine.out], ...P.beds.map((b) => [b[0], b[1], b[2] + b[3] * 0.3]), ...H.rail().halts.map((t) => [t.x, t.z, 85]), ...P.stores.map((s) => [s.x, s.z, 40])],
      things,
      grows: Object.fromEntries(['trees', 'stumps', 'saplings', 'rocks', 'spires', 'crystals', 'stones', 'bergs'].map((k) => [k, H.Land.scatter(k).map((r) => r.map((v) => Math.round(v * 1000) / 1000))])),
    };
    fs.writeFileSync(path.join(TO, 'world.json'), JSON.stringify(world));
    console.log('world', things.length, 'things in towns,', Object.entries(world.grows).map(([k, v]) => `${v.length} ${k}`).join(', '));
  }
  for (const id of MODELS.filter(wanted)) {
    load(`models/${id}`);
    const { data, lod, ...head } = globalThis.HobnailModels[id];
    fs.writeFileSync(path.join(TO, 'models', `${id}.hob`), hob(head, [Buffer.from(data, 'base64'), Buffer.from(lod, 'base64')]));
  }
  for (const id of DWARVES.filter(wanted)) {
    load(`models/${id}`);
    const { data, ...head } = (globalThis.DWARVES || {})[id] || globalThis.DWARF_LOOKS[id];
    fs.writeFileSync(path.join(TO, 'dwarves', `${id}.hob`), hob(head, [Buffer.from(data, 'base64')]));
  }
}
main();
