// Hock and Hoof: the Halfway Paddock on screen. A list of horses that need a home, one of them seen close by, and bringing
// it back. The rules are in adopt.js. Adds its parts to the yard's page (yard-page.js), as family-page.js does.
//
//   HockAndHoof.AdoptPage(G, page)
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.AdoptPage = (G, page) => {
    const { h, overlay } = G;
    const { Yard, Family, Adopt } = H;
    const Coats = window.HorseCoats;
    const TALENT = { jump: 'Jump', pace: 'Speed', bold: 'Courage' };
    const about = (x) => `${Coats.name(x.genes, Yard.ageOf(x, page.yard.day))} ${Yard.sexOf(x, page.yard.day)}, ${Yard.ageText(x, page.yard.day)}`;
    const days = (n) => (n === 1 ? 'Last day' : `${n} more days`);
    let top = 0; // how far down the list she was

    function list() {
      const { yard } = page;
      const all = Adopt.listed(yard);
      const c = Adopt.count(yard);
      const room = Family.free(yard);
      overlay.show({
        content: h(
          'div',
          { class: 'hh-yard hh-paddock' },
          h('h2', { class: 'kit-title' }, 'Adopt a horse'),
          h('p', { class: 'hh-about' }, `The Halfway Paddock finds homes for horses. ${room ? `You have ${room === 1 ? 'a stall' : `${room} stalls`} free.` : 'Your stalls are full, so a new horse would live in the field.'}${c.all ? ` Adopted so far: ${c.all}${c.settled ? `, and ${c.settled} ${c.settled === 1 ? 'feels' : 'feel'} at home` : ''}.` : ''}`),
          h('div', { class: 'hh-waiting', tabindex: '-1' }, all.map((x) =>
            h('button', { type: 'button', class: 'hh-offer', 'data-id': x.id, onclick: () => meet(x) },
              H.coatPicture(x.genes, { age: Yard.ageOf(x, yard.day), wide: 74 }),
              h('strong', {}, x.name, x.offer.fresh && h('i', {}, 'New')),
              h('em', {}, days(x.offer.left)),
              h('span', {}, `${about(x)}. ${x.offer.tag}`)),
          )),
        ),
        buttons: [{ label: 'Back to the yard', primary: true, onClick: () => page.open() }],
      });
      const box = overlay.el.querySelector('.hh-waiting');
      box.scrollTop = top;
      box.addEventListener('scroll', () => (top = box.scrollTop), { passive: true });
    }

    /** One horse, standing in the field to be looked at. */
    function meet(x) {
      const { yard } = page;
      const why = Adopt.whyNot(yard, x);
      const where = Adopt.home(yard, x);
      const all = Adopt.listed(yard);
      const i = all.findIndex((o) => o.id === x.id);
      page.who = x;
      page.stage();
      const live = Yard.stageOf(x, yard.day) !== 'working' ? 'It would live in the field.' : where === 'stall' ? 'It would have a stall, and could be ridden today.' : 'Your stalls are full, so it would live in the field until one is free.';
      overlay.show({
        title: x.name,
        text: `${about(x)}. ${x.offer.line}`,
        content: h(
          'div',
          { class: 'hh-sheet' },
          h('div', { class: 'hh-stats' }, [['Trust', x.trust], ['Schooling', x.schooling], ['Fitness', x.fitness], ['Shine', x.shine], ['Feet', x.feet]].map(([n, v]) => page.stat(n, v))),
          h('p', { class: 'hh-label' }, 'Born with ', h('span', {}, 'This never changes. The rest is up to you')),
          h('div', { class: 'hh-stats' }, Family.TALENTS.map((k) => page.stat(TALENT[k], x.talent[k]))),
          h('p', { class: why ? 'hh-news' : 'hh-soft' }, why ? `${why}.` : live),
        ),
        buttons: [
          ...(why ? [] : [{ label: `Adopt ${x.name}`, primary: true, onClick: () => name(x) }]),
          { label: 'Next horse', primary: !!why, onClick: () => meet(all[(i + 1) % all.length]) },
          { label: 'See them all', onClick: list },
        ],
      });
    }

    function name(x) {
      const input = h('input', { class: 'hh-name', type: 'text', maxlength: '12', value: x.name, 'aria-label': 'Name', autocomplete: 'off', spellcheck: 'false' });
      const keep = () => {
        const mine = Adopt.adopt(page.yard, x, input.value);
        if (!mine) return list();
        page.save();
        G.sound.mark(9);
        return welcome(mine);
      };
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault(); // or the same press works the next panel's button too
        keep();
      });
      overlay.show({
        title: `${x.name} is coming home`,
        text: 'It answers to its name, more or less. You can give it another.',
        content: h('div', { class: 'hh-sheet' }, h('label', { class: 'hh-naming' }, h('span', {}, 'Name'), input)),
        buttons: [
          { label: 'Bring it home', primary: true, onClick: keep },
          { label: 'Not yet', onClick: () => meet(x) },
        ],
      });
    }
    /** What it needs first. */
    function welcome(x) {
      const { yard } = page;
      const young = Yard.ageOf(x, yard.day) < Yard.GROWN;
      const wants = [x.mud > 0.6 && 'a brush', x.tangle > 0.7 && !young && 'a comb', x.feet < 0.2 && !young && 'the farrier', x.trust < 0.15 && 'time'].filter(Boolean);
      const words = wants.length > 1 ? `${wants.slice(0, -1).join(', ')} and ${wants[wants.length - 1]}` : wants[0];
      overlay.show({
        title: `Welcome, ${x.name}`,
        text: `${x.name} ${Yard.stageOf(x, yard.day) === 'working' ? 'has a stall of its own' : 'is out in the field with the others'}. ${words ? `What it needs first is ${words}. ` : ''}Once it trusts you it will feel at home, and they would love to hear about it.`,
        buttons: [{ label: 'Back to the yard', primary: true, onClick: () => page.open(x.id) }],
      });
    }

    page.NEWS.settled = (x) => `${x.name} feels at home here. The Halfway Paddock has put its picture up on the wall.`;
    page.PANELS.push((x) => x.adopted && h('p', { class: 'hh-soft' }, `Adopted on day ${x.adopted.day}. ${x.adopted.line}`));
    page.MORE.unshift(['Adopt a horse', 'Eight horses are waiting for a home, and somebody new comes every day', () => list()]);
    Object.assign(page, { adoption: list, meetOffer: meet });
  };
})();
