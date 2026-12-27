// Somebody who leads a young horse past frightening things in Hock and Hoof, in Node. For setting the numbers in lead.js.
//   node dev/tests/hock-leader.cjs [horses]      // prints what is met, how long it takes and how it goes, by skill
const { H, Moves, DT } = require('./hock-trainer.cjs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..', 'games');
require(path.join(root, 'hock-and-hoof', 'lead.js'));
const rigs = {};
const stand = (age, seed, at) => {
  const rig = (rigs[age] = rigs[age] || window.HorseRig(window.THREE || require(path.join(root, '_shared', 'vendor', 'three.min.js')), { age, rider: false, tack: 'collar' }));
  return { rig, horse: Moves.create({ bones: rig.frame.bones, seed, x: at.x, z: at.z, heading: at.h }) };
};

/** stops: how worried the horse is when they stop. slow: seconds until they see it. steadies: whether they use a hand. heeds: whether they stop for the wind. */
function lead({ age = 1.5, trust = 0.4, bold = 0.5, led = 0, seed = 1, stops = 0.4, steadies = true, heeds = true, slow = 0.25, each } = {}) {
  const { rig, horse } = stand(age, seed, H.Leading.START);
  const s = H.leading(horse, { trust, bold, led, seed }, { seed, tall: rig.frame.height / 1.6 });
  let goal = null;
  let lined = false;
  let wait = 0;
  let stroke = 0;
  const seen = []; // what they have not noticed yet
  while (!s.over && s.time < 260) {
    const { x, z, heading } = horse.at;
    if (!goal || goal.done) {
      goal = s.things.filter((t) => !t.done).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] || null;
      lined = false;
    }
    seen.push(s.fear);
    const fear = seen.length > slow / DT ? seen.shift() : 0;
    const cmd = { walk: 0, steer: 0, hand: false };
    if (goal) {
      const [a] = H.Leading.local(goal, x, z);
      const side = a > 0 ? 1 : -1;
      const c = Math.cos(goal.turn);
      const n = Math.sin(goal.turn);
      let to = goal;
      if (goal.how === 'through' || goal.id === 'sheet') {
        // straight on to it: first a place in front of it, then through
        const off = (goal.how === 'through' ? 4.2 : 3.4) * side;
        const front = { x: goal.x + c * off, z: goal.z - n * off };
        if (!lined && Math.hypot(front.x - x, front.z - z) < 1.3) lined = true;
        if (!lined) to = front;
        else if (goal.how === 'through') to = { x: goal.x - c * side * 3, z: goal.z + n * side * 3 };
      }
      const q = H.near(Math.atan2(-(to.z - z), to.x - x) - heading);
      cmd.steer = Math.abs(q) < 0.07 ? 0 : Math.sign(q);
      cmd.walk = 1;
      if (s.round) cmd.steer = 0; // it knows the way round
      const windy = heeds && s.wind > 0 && s.minds && s.minds.flaps;
      if (fear > stops || windy) wait = steadies ? 0.5 : 2.2;
      if ((wait -= DT) > 0 || s.sniffs) {
        cmd.walk = 0;
        cmd.steer = 0;
        cmd.hand = steadies;
      }
      // and wait there while it is still getting used to it
      if (steadies && s.minds && fear > stops * 0.55 && wait <= 0 && horse.speed < 0.1) (cmd.walk = 0), (cmd.steer = 0), (cmd.hand = steadies);
    }
    // stroke, let go, and stroke again
    if (cmd.hand && (stroke += DT) > 2.8) cmd.hand = stroke < 3.2 ? false : ((stroke = 0), true);
    s.step(DT, cmd);
    horse.step(DT);
    if (each) each(s, horse, rig);
  }
  return s;
}
const LEADERS = { poor: { stops: 0.68, steadies: false, heeds: false, slow: 0.8 }, fair: { stops: 0.5, steadies: true, heeds: false, slow: 0.5 }, good: { stops: 0.32, steadies: true, heeds: true, slow: 0.25 } };
module.exports = { lead, LEADERS, H, Moves, DT };
if (require.main === module) {
  const n = Number(process.argv[2]) || 12;
  for (const [who, foal] of [['timid', { trust: 0.2, bold: 0.25, led: 0, age: 1 }], ['usual', { trust: 0.45, bold: 0.5, led: 0.3, age: 1.5 }], ['steady', { trust: 0.75, bold: 0.75, led: 1, age: 2.5 }]])
    for (const [name, how] of Object.entries(LEADERS)) {
      const all = Array.from({ length: n }, (_, i) => lead({ ...foal, ...how, seed: i * 7 + 3 }));
      const mean = (f) => all.reduce((a, s) => a + f(s), 0) / n;
      console.log(who.padEnd(7), name.padEnd(5), `quality ${mean((s) => s.quality()).toFixed(2)}, met ${mean((s) => s.met).toFixed(1)} of ${all[0].things.length}, ${mean((s) => s.time).toFixed(0)} s, off ${mean((s) => s.spooks).toFixed(1)} times, planted ${mean((s) => s.plants).toFixed(1)}, worried ${mean((s) => s.worry).toFixed(1)} s`);
    }
}
