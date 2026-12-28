// Fast Lane: small drawings both looks share. Icons for the buttons at the bottom left, the rides on the
// start screen, and the driver's free hand with a cigarette or a can. Pictures only, as SVG.
//
//   pics.icon('nitro')          markup for a 24 × 24 icon; lines take the colour of the text around it
//   pics.ride('bike')           markup for a side view
//   const hand = pics.hand();   hand.el goes over the car's interior
//   hand.set(pics.pose(run, clock))   every frame: lifts, tips and lowers it
//   sight = pics.senses()    the blur of a drink and the smoke of a cigarette, over the picture
(function (WG) {
  'use strict';
  const LINE = 'stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"';
  const svg = (box, cls, body) => `<svg class="${cls}" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;

  const ICONS = {
    nitro: `<path d="M8 9.5C8 7 9.6 6 12 6s4 1 4 3.5V20c0 1.2-.8 2-2 2h-4c-1.2 0-2-.8-2-2z" fill="#2aa7f0" ${LINE}/><path d="M8.2 13h7.6v4.5H8.2z" fill="#fff"/><path d="M12.6 13.3l-2 2.2h1.5l-.7 1.9 2.2-2.4h-1.5z" fill="#ff5a1f"/><path d="M10.5 6V3.5h3V6M9 3.2h6" fill="none" ${LINE}/>`,
    flash: `<path d="M12 5.5c4 0 6.5 3 6.5 6.5s-2.5 6.5-6.5 6.5z" fill="#ffd83a" ${LINE}/><path d="M9 7L3 5.5M8.5 10.3L2 9.8M8.5 13.7l-6.5.5M9 17l-6 1.5" fill="none" ${LINE}/>`,
    horn: `<path d="M3 10h4l7-4.5v13L7 14H3z" fill="#ffb01f" ${LINE}/><path d="M17 9c1.2 1.8 1.2 4.2 0 6M19.8 6.5c2.3 3.3 2.3 7.7 0 11" fill="none" ${LINE}/>`,
    smoke: `<path d="M2.5 16h14v3.5h-14z" fill="#fff" ${LINE}/><path d="M2.5 16H7v3.5H2.5z" fill="#e39a4a" ${LINE}/><path d="M16.5 16H19v3.5h-2.5z" fill="#ff5a1f" ${LINE}/><path d="M18 13c0-2.5-3-2.2-3-4.6S18 5.8 18 3.5M21.5 13c0-2-1.7-2.4-1.7-4.2" fill="none" ${LINE}/>`,
    drink: `<path d="M7.5 5h9l1 2.5v11l-1 2.5h-9l-1-2.5v-11z" fill="#35c26a" ${LINE}/><path d="M6.6 10.5l10.8-2v5l-10.8 2z" fill="#fff"/><path d="M7.5 5h9M10.5 3.2h3" fill="none" ${LINE}/>`,
    armour: `<path d="M12 2.8l7.5 2.7v6c0 4.5-3 7.9-7.5 9.7-4.5-1.8-7.5-5.2-7.5-9.7v-6z" fill="#7fa4c8" ${LINE}/><path d="M12 5.5l5 1.8v4.3c0 3.2-1.9 5.5-5 7z" fill="#fff" opacity=".55"/>`,
    double: `<circle cx="12" cy="12" r="9.5" fill="#ffc821" ${LINE}/><path d="M6.3 9l4 6M10.3 9l-4 6" fill="none" ${LINE}/><path d="M13.2 10.2c.3-1.2 1.2-1.8 2.3-1.8 1.3 0 2.2.8 2.2 1.9 0 2-3.6 2.5-4.5 5.2h4.7" fill="none" ${LINE}/>`,
  };

  // Side views, nose to the right, on a 120 × 48 sheet with the ground at 43.
  const INK = 'stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
  const wheel = (x, r) => `<circle cx="${x}" cy="${43 - r}" r="${r}" fill="#1b1a22" ${INK}/><circle cx="${x}" cy="${43 - r}" r="${(r * 0.48).toFixed(1)}" fill="#e9e6f0"/>`;
  const RIDES = {
    street: `<path d="M12 35C10 28 11 22 17 20L30 9.5C33 7.5 36 7 41 7H60C66 7 70 9 75 13L85 20C98 21 107 23 110 28L110 35Z" fill="#ff6a14" ${INK}/><path d="M25 19L34 11.5C36 10 38 10 41 10H46V19.5ZM50 10H60C64 10 67 11.5 70 14L77 20H50Z" fill="#24304f" ${INK}/><path d="M12 30H110V32.5H12Z" fill="#1a1822"/><path d="M10 14L22 13.5 24 17 13 18Z" fill="#1a1822" ${INK}/><path d="M103 24L109 27V29L102 28Z" fill="#fff6d0"/>${wheel(31, 9)}${wheel(90, 9)}`,
    muscle: `<path d="M4 34C3 26 5 21 11 20L28 19L40 10C43 8 46 7.5 50 7.5H58C63 7.5 66 9 69 12L76 19C96 19 110 20 115 24L116 34Z" fill="#2b46c8" ${INK}/><path d="M34 18.5L43 12C45 10.5 47 10.5 50 10.5H57C60 10.5 63 12 65 14L69 19Z" fill="#24304f" ${INK}/><path d="M80 19V12H95L97 19Z" fill="#b9bcc8" ${INK}/><path d="M78 12H94V8.5H81Z" fill="#ff4a3d" ${INK}/><path d="M5 28H116V31H5Z" fill="#f6f2e6"/><path d="M110 23L115 25V28H109Z" fill="#fff6d0"/>${wheel(27, 10.5)}${wheel(95, 9.5)}`,
    micro: `<path d="M27 35C25 24 28 9 42 6.5C52 5 64 5 70 8C76 11 79 17 82 21C90 22 94 25 94 35Z" fill="#2ec4a0" ${INK}/><path d="M34 20C35 13 39 10 45 9.5H52V20.5ZM56 9.5C62 9 66 10 69 12.5L75 20.5H56Z" fill="#24304f" ${INK}/><path d="M27.5 27H93.5V29.5H27.5Z" fill="#fbf4e0"/><circle cx="88" cy="22" r="4" fill="#fff6d0" ${INK}/><path d="M22 17H28M25 13V21" fill="none" ${INK}/>${wheel(41, 8)}${wheel(80, 8)}`,
    bike: `<path d="M40 24L30 18L46 19L58 22L70 17L80 19L84 26L76 34H52Z" fill="#ffcc12" ${INK}/><path d="M50 30H72V35H50Z" fill="#33313d" ${INK}/><path d="M79 20L88 33M44 27L34 33" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M78 19L83 12" fill="none" ${INK}/><path d="M42 20C41 12 47 8 56 9L68 12L77 16L75 20L64 17L58 22L62 30L56 36L51 34L54 28L45 23Z" fill="#1a1822" ${INK}/><circle cx="68" cy="7" r="5.5" fill="#fff" ${INK}/><path d="M69.5 5H73.5V8.5H70Z" fill="#24304f"/><path d="M84 21L90 23V26L84 26Z" fill="#fff6d0"/>${wheel(33, 9)}${wheel(89, 9)}`,
  };

  /**
   * The free hand. Each comes up from below in front of the dash, so it only covers road for as long as
   * it takes to drink; the cigarette stays low by the door.
   */
  function hand() {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
    const ink = 'stroke="var(--ink-ink,#15131c)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';
    const skin = '#e8b48c';
    const dark = '#c98f68';
    const sleeve = 'var(--ck-a,#d5432f)';
    const smoke = document.createElement('div');
    smoke.innerHTML = `<svg viewBox="0 0 240 300" width="100%" height="100%" style="overflow:visible">
      <g data-curl fill="none" stroke="#fff" stroke-linecap="round" stroke-width="9" opacity=".6"><path d="M62 40C40 8 84 -14 60 -50C44 -76 74 -92 66 -120"/><path d="M70 30C92 4 58 -22 84 -56" stroke-width="6"/></g>
      <path d="M96 232L190 216L236 340H112Z" fill="${sleeve}" ${ink}/>
      <path d="M92 236C84 196 92 160 116 142L176 130C200 140 206 178 194 222Z" fill="${skin}" ${ink}/>
      <path d="M58 46L70 42L134 146L118 154Z" fill="#fff" ${ink}/><path d="M106 118L122 110L136 146L118 154Z" fill="#e39a4a" ${ink}/><path d="M56 48L70 40L76 52L64 58Z" fill="#ff5a1f" ${ink}/>
      <path d="M112 150C98 128 92 106 98 94C106 84 116 92 120 106L134 142ZM134 144C124 116 122 92 130 82C140 74 148 84 150 100L156 138Z" fill="${skin}" ${ink}/>
      <path d="M150 140C148 126 156 118 166 122C178 126 180 140 176 152M174 146C178 136 190 136 194 148C198 162 194 172 186 176" fill="${dark}" ${ink}/>
      <path d="M96 196C112 188 122 176 124 160" fill="none" ${ink}/></svg>`;
    const can = document.createElement('div');
    can.innerHTML = `<svg viewBox="0 0 240 340" width="100%" height="100%" style="overflow:visible">
      <path d="M150 236L226 214L300 360H190Z" fill="${sleeve}" ${ink}/>
      <path d="M58 40L70 24H154L166 40V240L152 256H72L58 240Z" fill="#35c26a" ${ink}/><path d="M58 108L166 84V168L58 192Z" fill="#fff"/><path d="M74 130L98 125L92 146L118 139L84 176L90 154L70 158Z" fill="#ff5a1f"/>
      <path d="M70 24H154L148 36H76Z" fill="#d5dbe4" ${ink}/><path d="M78 52V230" stroke="#fff" stroke-width="9" opacity=".5" fill="none" stroke-linecap="round"/>
      <path d="M226 226C232 190 214 150 186 128C170 118 160 130 166 146L172 236Z" fill="${skin}" ${ink}/>
      <path d="M172 128C140 122 96 130 92 144C90 158 104 160 118 158L170 158ZM176 160C140 154 90 160 86 176C86 190 100 192 116 190L174 190ZM176 192C142 188 96 194 94 208C94 222 108 222 122 220L172 220Z" fill="${skin}" ${ink}/></svg>`;
    el.append(smoke, can);
    const curl = smoke.querySelector('[data-curl]');
    let shown = null;
    return {
      el,
      set({ smoke: s = 0, sip = 0, tip = 0, clock = 0 }) {
        const now = s <= 0 && sip <= 0 ? '' : [s.toFixed(3), sip.toFixed(3), tip.toFixed(3), clock.toFixed(1)].join();
        if (now === shown) return;
        shown = now;
        // Sizes hang on the smaller side of the window, so a phone gets a small hand.
        smoke.style.cssText = `position:absolute;right:calc(50% - min(4vw,60px));bottom:0;width:min(25vmin,220px);height:min(31vmin,275px);visibility:${s > 0 ? 'visible' : 'hidden'};transform:translateY(${((1 - s) * 105).toFixed(1)}%)`;
        can.style.cssText = `position:absolute;left:calc(50% + min(3vw,40px));bottom:0;width:min(34vmin,300px);height:min(48vmin,425px);visibility:${sip > 0 ? 'visible' : 'hidden'};transform-origin:70% 90%;transform:translateY(${((1 - sip) * 110 + 8).toFixed(1)}%) rotate(${(tip * 38).toFixed(1)}deg)`;
        curl.setAttribute('transform', `translate(${(Math.sin(clock * 1.7) * 5).toFixed(1)} ${(Math.sin(clock * 1.1) * 4).toFixed(1)}) scale(${(1 + Math.sin(clock * 1.3) * 0.08).toFixed(3)} 1)`);
      },
    };
  }

  /** What to hand to `set`, worked out from the run. Without one the hand is out of sight. */
  function pose(run, clock) {
    const H = WG.fastLaneRides.HABITS;
    const ease = (t) => t * t * (3 - 2 * t);
    const lift = (left, whole, by) => (left <= 0 ? 0 : ease(Math.min(1, left / by, (whole - left) / by)));
    if (!run) return {};
    const done = 1 - run.sipT / H.drink.sip;
    return {
      smoke: run.sipT > 0 ? 0 : lift(run.smokeT, H.smoke.time, 0.35),
      sip: lift(run.sipT, H.drink.sip, 0.3),
      tip: run.sipT > 0 ? ease(Math.max(0, Math.min(1, (done - 0.18) / 0.2, (0.9 - done) / 0.15))) : 0,
      clock,
    };
  }

  /**
   * What a drink and a cigarette do to your sight, the same over every look and camera.
   *   back   goes over the picture of the road: a small copy of it, out of focus and seen double
   *   front  goes over the dash as well: the car filling with smoke
   *   frame({ run, picture, interior, dt, calm, low, inside })   every frame, once the road is drawn
   * It is only a picture: nothing here changes the run. With nothing in your blood or in the air both
   * are hidden and cost nothing. `calm` is for players who asked their PC for less movement: they get
   * a steady blur instead of one that swims.
   */
  function senses() {
    const sheet = (h) => {
      const el = document.createElement('canvas');
      el.height = h;
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;visibility:hidden';
      return { el, g: el.getContext('2d') };
    };
    const back = sheet(300);
    const front = sheet(150);
    const puff = sheet(64);
    puff.el.width = 64;
    const round = puff.g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, a] of [[0, 0.85], [0.4, 0.5], [0.75, 0.13], [1, 0]]) round.addColorStop(at, `rgba(222,224,228,${a})`);
    puff.g.fillStyle = round;
    puff.g.fillRect(0, 0, 64, 64);
    // Every puff drifts on its own slow path, so the smoke never repeats.
    const puffs = Array.from({ length: 16 }, (_, i) => ({ x: (i * 0.377) % 1, y: 0.25 + ((i * 0.619) % 1) * 0.8, r: 0.3 + ((i * 0.271) % 1) * 0.35, w: 0.12 + ((i * 0.433) % 1) * 0.2, p: i * 2.4 }));
    const now = { drunk: 0, haze: 0, blur: 0, double: 0 };
    let owner = null;
    let t = 0;
    const show = (el, on) => (el.style.visibility = on ? 'visible' : 'hidden');

    function frame({ run, picture, interior, dt, calm, low, inside }) {
      if (run !== owner) {
        owner = run;
        now.drunk = now.haze = 0;
      }
      t += dt;
      const ease = (from, to, by) => from + (to - from) * (1 - Math.exp(-dt / by));
      now.drunk = ease(now.drunk, run ? run.drunk : 0, 0.8);
      // One cigarette hazes the car; the next one lit before it has cleared makes it a proper fug.
      const thick = run && run.smokeT > 0 ? Math.min(1, 0.6 + 0.2 * run.chain) : 0;
      now.haze = ease(now.haze, thick, thick > now.haze ? 1.6 : 2.2);

      const d = Math.pow(now.drunk / WG.fastLaneRides.HABITS.drink.most, 0.75);
      // The focus comes and goes, so there is always a moment to look where you are going.
      const swim = calm ? 0.6 : 0.6 + 0.4 * Math.sin(t * 1.5) * Math.cos(t * 0.37);
      now.blur = d * swim * 13 + now.haze * 4; // pixels on a picture 900 high
      now.double = d * (calm ? 0.016 : 0.022 + 0.022 * Math.sin(t * 0.9));
      const seen = now.blur > 0.15;
      show(back.el, seen);
      if (seen) {
        const { el, g } = back;
        const w = Math.max(1, Math.round((el.height * picture.width) / picture.height));
        if (el.width !== w) el.width = w;
        const k = el.height / 900;
        const over = w * 0.03; // drawn past the edges, which a blur would otherwise fade out
        const paint = (x, y) => g.drawImage(picture, x - over, y - over * 0.6, w + over * 2, el.height + over * 1.2);
        g.globalAlpha = 1;
        g.filter = `blur(${(now.blur * k).toFixed(2)}px) saturate(${(1 + d * 0.45 - now.haze * 0.3).toFixed(2)})`;
        paint(0, 0);
        if (d > 0.02) {
          g.globalAlpha = Math.min(0.5, d * 0.75);
          paint(now.double * w, now.double * w * 0.22);
        }
        g.filter = 'none';
        el.style.opacity = Math.min(1, now.blur / 3).toFixed(2);
      }
      // The dash blurs less: it is nearer, and it is a drawing that costs more to blur.
      const dash = !low && inside ? Math.round(Math.min(3, now.blur * 0.4) * 2) / 2 : 0;
      const want = dash ? `blur(${dash}px)` : '';
      if (interior.style.filter !== want) {
        interior.style.filter = want;
        // A blur fades out at the edge of the screen and lets the road through, so push the edge out.
        // Not `transform`: the dash shakes with that.
        interior.style.scale = dash ? String(1 + dash * 0.005) : '';
      }

      const smoky = now.haze > 0.02;
      show(front.el, smoky);
      if (smoky) {
        const { el, g } = front;
        const w = Math.max(1, Math.round((el.height * picture.width) / picture.height));
        if (el.width !== w) el.width = w;
        const h = el.height;
        g.clearRect(0, 0, w, h);
        g.globalAlpha = now.haze * 0.2;
        g.fillStyle = '#d6d8dc';
        g.fillRect(0, 0, w, h);
        const s = calm ? 0 : t;
        for (const q of puffs) {
          const x = (((q.x + s * 0.022 * (0.5 + q.w * 4)) % 1.4) - 0.2) * w + Math.sin(s * q.w + q.p) * w * 0.05;
          const y = (q.y + Math.sin(s * q.w * 1.3 + q.p) * 0.1) * h;
          const r = q.r * h * (1 + 0.15 * Math.sin(s * q.w * 2 + q.p));
          g.globalAlpha = now.haze * (0.5 + 0.22 * Math.sin(s * q.w * 1.7 + q.p * 2));
          g.drawImage(puff.el, x - r * 1.5, y - r, r * 3, r * 2);
        }
        el.style.opacity = inside ? '1' : '0.6';
      }
    }
    return { back: back.el, front: front.el, frame, now };
  }

  WG.fastLaneExtras = {
    senses,
    icon: (id) => svg('0 0 24 24', 'fl-icon', ICONS[id]),
    ride: (id) => svg('0 0 120 48', 'fl-ride__pic', RIDES[id]),
    hand,
    pose,
  };
})(window.WorkGames);
