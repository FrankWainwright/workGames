// A scripted rider for the Chase in Hock and Hoof, in Node. Lets the horse follow the tracks, rides straight across country, or
// makes for a list of places with the map. Used by t-hock-and-hoof-chase.cjs. By hand:
//   node dev/tests/hock-roamer.cjs [place] [pace 1-4]      rides there from the yard and prints how it went
const path = require('path');
const { H, bonesOf, Moves } = require('./hock-rider.cjs');
for (const f of ['course', 'trail', 'chase']) require(path.join(__dirname, '../../games/hock-and-hoof', `${f}.js`));
const DT = 1 / 60;

/**
 * One ride. to: the place to make for (with `at`, { x, z }, for a spot that is none); without it nobody steers. pace: gait to
 * ride at. Ends when it is there, or after secs. Returns { far, time, there, inside: seconds inside something solid,
 * stuck: the longest stop, off: the part of it off the tracks, news: { kind: times }, out, horse }.
 */
function roam({ from = null, to = null, at = null, pace = 3, secs = 60, who = H.HORSES[1], seed = 1, follow = true, out = {} } = {}) {
  const land = H.chase();
  const { x, z, h } = from || land.start;
  const horse = Moves.create({ bones: bonesOf(), x, z, heading: h, seed, ground: land.ground });
  const rider = H.rider(horse, { ...who, ring: { long: 1e4, wide: 1e4 } });
  const ride = H.roaming(horse, rider, land, land.day(seed), { ...who, seed }, { follow, ...out });
  const news = {};
  let [inside, stop, stuck, off, t] = [0, 0, 0, 0, 0];
  let way = null;
  let ask = 0;
  let there = false;
  for (; t < secs && !there; t += DT) {
    let steer = 0;
    if (to || at) {
      if (Math.floor(t / 0.6) !== Math.floor((t - DT) / 0.6) || !way) way = to ? land.way(horse.at.x, horse.at.z, to, horse.at.heading) : { points: [[at.x, at.z]], length: Math.hypot(at.x - horse.at.x, at.z - horse.at.z) };
      // the point of the way a little ahead
      let left = 5 + horse.speed * 0.9;
      let aim = way.points[way.points.length - 1];
      let [a, b] = [horse.at.x, horse.at.z];
      for (const p of way.points) {
        const d = Math.hypot(p[0] - a, p[1] - b);
        if (d >= left) {
          aim = p;
          break;
        }
        left -= d;
        [a, b] = p;
      }
      const turn = H.near(Math.atan2(-(aim[1] - horse.at.z), aim[0] - horse.at.x) - horse.at.heading);
      steer = Math.max(-1, Math.min(1, turn * 1.6));
      if (Math.abs(steer) < 0.12) steer = 0;
      ask = Math.abs(turn) > 1.2 || way.length < 14 ? Math.min(2, pace) : pace;
    } else ask = pace;
    if (horse.doing !== 'refuse') {
      if (rider.gait < ask) rider.faster();
      else if (rider.gait > ask) rider.slower();
    }
    rider.step(DT, { steer, stride: 0 });
    ride.before(DT);
    horse.step(DT);
    ride.after(DT);
    let hit = false;
    const look = (o) => (hit = hit || Math.hypot(o.x - horse.at.x, o.z - horse.at.z) < o.r + 0.25);
    land.eachTree(horse.at.x, horse.at.z, 1.5, look);
    land.eachSolid(horse.at.x, horse.at.z, 3, look);
    if (hit) inside += DT;
    stop = horse.speed < 0.4 ? stop + DT : 0;
    stuck = Math.max(stuck, stop);
    if (!ride.on || Math.abs(ride.on.off) > ride.on.e.half + 0.6) off += DT;
    for (const n of ride.news) {
      news[n.kind] = (news[n.kind] || 0) + 1;
      if (to && n.kind === 'place' && n.place.id === to) there = true;
    }
    if (at && Math.hypot(at.x - horse.at.x, at.z - horse.at.z) < 3) there = true;
  }
  return { far: ride.far, time: t, there, inside, stuck, off: off / t, news, ride, horse };
}

module.exports = { roam, H };

if (require.main === module) {
  const [to = 'tower', pace = 3] = process.argv.slice(2);
  const r = roam({ to, pace: +pace, secs: 400 });
  console.log(`${to}: ${r.there ? 'there' : 'not there'} after ${r.time.toFixed(0)} s and ${r.far.toFixed(0)} m; ${(r.off * 100).toFixed(0)}% off the tracks, longest stop ${r.stuck.toFixed(1)} s`, r.news);
}
