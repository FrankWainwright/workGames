// Paints the little pictures (numbers, tape, windows) with the browser game's own painter and writes them to assets/atlas.pic, which is
// a PNG under another name, so that Godot leaves it alone. Needs the headless browser the tests use.
//
//   NODE_PATH=$(npm root -g) node standalone/hobnail/tools/atlas.cjs
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), at = path.resolve(__dirname, '../../../games/_shared/vendor/three.min.js');
  await p.addScriptTag({ path: at }); await p.addScriptTag({ path: path.resolve(__dirname, '../../../games/hobnail/models.js') });
  const url = await p.evaluate(() => window.Hobnail.atlas.paint().image.toDataURL('image/png'));
  fs.writeFileSync(path.resolve(__dirname, '../assets/atlas.pic'), Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();
