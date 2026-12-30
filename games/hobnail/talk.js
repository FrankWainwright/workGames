// Hobnail: what people say. No page code, so it also runs in Node (after towns.js).
//
// Whoever is close enough gets one short line, now and then, and only if there is something to say: what the weather is about to
// do, what goes over, what the town still waits for, what was built here, what one can find near by.
//   const talk = Hobnail.makeTalk(life, folk, haul, { knows: (id) => bool });      knows: is it in the logbook already
//   const said = talk.step(dt, { x, z, t, dusk })      { who, text, left } while somebody speaks, or null
//   talk.lines(walker, { x, z, t, dusk })              everything this one could say now, the most pressing first: [{ id, text, n }]
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { hypot, floor, min } = Math;
  /** What each town talks about when nothing goes on: about the place, the work and living under giants. */
  const TOWN = {
    rimside: ['Mind the edge. It is 300 metres down and they never put up a rail.', 'Seven parts, seven towns, one truck. Good luck.', 'That hum? That is the Pit. You stop hearing it after a year.', 'Ore comes down the road, ore goes over the water. I count it.'],
    coldharbour: ['Last warm room before the snow. Close the door.', 'Count four, then listen. That is a foot coming down out there.', 'We keep the lamps lit so that the giants know where we are.', 'Go west if you like. Nobody stops you. Nobody fetches you either.'],
    thaw: ['The ice carries a truck. It does not carry two.', 'The hot water comes up by itself. We only put pipes on it.', 'Stand back from the holes in the ice. They blow.'],
    clinker: ['Do not lean on the walls. They are warm for a reason.', 'We cast at night. You can see it from across the Sound.', 'The Sleeper? My gran used to sweep out his ear.', 'The mountain grumbles when it wants attention.'],
    ledge: ['Millstone goes round once and that is a day of flour. Stone flour.', 'My house is the third from the edge. It used to be the fifth.', 'You get used to the wind. Your hat does not.'],
    bellows: ['Biggest town there is. You can walk across it before lunch.', 'Boats bring boards, trains bring gossip.', 'If the grass lies flat, something is flying over.', 'When the wind engines stop, everybody wakes up. That quiet, you know?'],
    rootfast: ['One trunk makes boards for a street.', 'A Longhorn has the right of way. Always.', 'The saw never stops. If it does, run and see who is under it.'],
    topple: ['Everything here hangs on something. Me too.', 'Dawdle never lets go with two hands at once. That is the whole trick.', 'We live in the tree we felled. It seemed rude not to.'],
    cut: ['The digger eats a house an hour. Do not park there.', 'Ore up, ore down, ore up. That is the job.', 'I drive number four. She pulls to the left.'],
  };
  const ANY = ['Nice truck. Does it swim?', 'You are the one with the wagon?', 'Six o\'clock already?', 'Watch your toes, there are carts.', 'Bit much, that helmet.', 'Never stand where the ground is flat and round.'];
  H.makeTalk = (life, folk, haul, { knows = () => true } = {}) => {
    const { WEATHER, PLACES } = H, heard = new Map(), rested = new Map(); let now = null, next = 0; const minutes = (s) => (s < 50 ? 'any moment' : s < 90 ? 'in a minute' : `in ${Math.round(s / 60)} minutes`);
    const near = (town) => PLACES.towns.find((q) => q.id === town), mile = life.find('mile'), giants = life.all.filter((a) => a.tall > 90 && a.gait);
    function lines(w, { x, z, t, dusk = 0 }) {
      const out = [], say = (id, text, n) => out.push({ id, text, n }), here = near(w.town), W = H.weatherAt(t, x, z), soon = H.weatherIn(t, x, z);
      if (W.k > 0.35) say('storm', { snow: 'Get inside! You will not see your own boots in a minute.', rain: 'Good for the moss, they say. I am not moss.', sand: 'Shut your visor and hold on to something!', ash: 'Ash again. Do not wipe it, it scratches.', bloom: 'Spores. Pretty, but do not breathe in.' }[W.kind], 5);
      else if (soon && soon < 420) say('soon', `${{ snow: 'Blizzard', rain: 'Rain', sand: 'Sandstorm', ash: 'Ash', bloom: 'Spores' }[W.kind]} coming, ${minutes(soon)}. My knees told me.`, 4);
      for (const a of giants) { const d = hypot(a.x - x, a.z - z); if (d < 750) say(`giant ${a.id}`, d < 260 ? `${a.name} is on top of us. Do not run. They step over people who stand still.` : `That is ${a.name}. ${Math.round(a.tall / 10) * 10} metres. You feel it in your teeth first.`, 4.5); }
      { const d = hypot(mile.x - x, mile.z - z); if (d < 1300) say('mile', 'Look up. No, further. That is all one ship.', 4.6); else for (const s of ['moor', 'heath']) { const q = PLACES.mile.stops.find((e) => e.id === s), i = H.mileIn(t, s); if (hypot(q.x - x, q.z - z) < 1600 && i < 400) say('mile soon', `The Long Mile lets her lift down at ${q.name} ${minutes(i)}.`, 3); } }
      if (here) { const o = haul.orders.find((q) => q.town === here.id), name = o && H.PARTS[o.part].name; if (haul.awake) say('awake', 'He opened his eyes. I dropped my soup.', 3.5); else if (o) say(`order ${o.state}`, [`They want us to build the ${name}. Out of what? Bring boards or iron and we start.`, `They are building the ${name}. Cover your ears.`, `The ${name} is ready. Somebody has to take it to the Sleeper. Somebody with a wagon.`, `Our ${name} is on its way. Do not drop it.`, `Our ${name} is in him. Ours!`][o.state], [2.6, 3.2, 3.6, 3.2, 2.4][o.state]); }
      for (const f of PLACES.finds) { const d = hypot(f.x - x, f.z - z); if (d < 3200 && !knows(f.id) && f.hint) say(`find ${f.id}`, f.hint, 2.2); }
      if (dusk > 0.6) say('dusk', W.snow + W.k < 0.2 && H.Land.mix(x, z)[0] + H.Land.mix(x, z)[1] > 0.5 ? 'The lights are out tonight. My mother said they are old engines, still running.' : 'Lamps on. Now you can see how big they are.', 2.5);
      (TOWN[w.town] || []).forEach((s, i) => say(`${w.town} ${i}`, s, 1.4)); ANY.forEach((s, i) => say(`any ${i}`, s, 0.8)); return out.sort((a, b) => b.n - a.n);
    }
    return {
      lines, TOWN, get now() { return now; },
      step(dt, o) {
        if (now && ((now.left -= dt) <= 0 || hypot(now.who.x - o.x, now.who.z - o.z) > 13)) { now = null; next = 4.5; } if (now || (next -= dt) > 0) return now; next = 0.4;
        let who = null, best = 6.5; for (const w of folk.all) { if (!(w.far < 12) || w.id === 'longjohn') continue; const d = hypot(w.x - o.x, w.z - o.z); if (d < best && !(o.t - (rested.get(w) ?? -999) < 45)) { best = d; who = w; } } if (!who) return null;
        const q = lines(who, o).map((l) => ({ ...l, n: l.n - (heard.has(l.id) ? 3 * min(1, Math.max(0, 1 - (o.t - heard.get(l.id)) / 700)) + 0.3 : 0) + ((who.seed * 7 + floor(o.t / 40) * 13 + l.id.length * 5) % 10) * 0.06 })).sort((a, b) => b.n - a.n)[0];
        heard.set(q.id, o.t); rested.set(who, o.t); who.wait = Math.max(who.wait, 2.5 + q.text.length * 0.055); who.look = Math.atan2(o.x - who.x, o.z - who.z); return (now = { who, text: q.text, id: q.id, left: 2.2 + q.text.length * 0.058 });
      },
    };
  };
})();
