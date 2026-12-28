// Rally: what is painted inside the car: the dials, the switch plate, figures for the displays. One sheet of 1024 by 1024;
// dev/art/rally/cabin.py says which part of the car shows which piece of it, and CABIN_F in shaders.js adds the needles,
// the figures and the light. Every name on it is made up.
//
//   Rally.dials(g, 'km/h')          g: a 2D canvas context
//   Rally.DIAL                      what the needles and figures need to know
(() => {
  const Rally = (globalThis.Rally = globalThis.Rally || {});
  // The dials run from 225 degrees round to -45, clockwise. revs: thousands at the end of the dial.
  const DIAL = { revs: 9, red: 7, from: 225, sweep: 270 };
  const FONT = '"Archivo Narrow", "Arial Narrow", Arial, sans-serif';
  const SWITCHES = [['MAIN', 'PUMP 1', 'PUMP 2', 'FAN', 'WIPE', 'IGN'], ['POD', 'BEAM', 'HEAT', 'HORN', 'RADIO', 'TRIP']];

  Rally.DIAL = DIAL;
  Rally.dials = (g, unit) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 1024);
    const text = (t, x, y, size, colour, { align = 'center', weight = 700, turn = 0 } = {}) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.font = `${weight} ${size}px ${FONT}`;
      g.textAlign = align;
      g.textBaseline = 'middle';
      g.fillStyle = colour;
      g.fillText(t, 0, size * 0.04);
      g.restore();
    };
    const CREAM = '#f0ead6';
    const RED = '#e2391f';

    /** A round dial. marks: [text, 0 to 1]; red: from where to where the arc is red. */
    function face(x, y, r, marks, { fine, red, name, size, word }) {
      const at = (f, k) => {
        const a = ((DIAL.from - DIAL.sweep * f) * Math.PI) / 180;
        return [x + Math.cos(a) * r * k, y - Math.sin(a) * r * k];
      };
      g.fillStyle = '#0b0b0c';
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
      if (red) {
        g.strokeStyle = RED;
        g.lineWidth = r * 0.07;
        g.beginPath();
        g.arc(x, y, r * 0.915, ((-DIAL.from + DIAL.sweep * red[0]) * Math.PI) / 180, ((-DIAL.from + DIAL.sweep * red[1]) * Math.PI) / 180);
        g.stroke();
      }
      const steps = (marks.length - 1) * fine;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const long = i % fine === 0;
        g.strokeStyle = red && f >= red[0] - 1e-6 && f <= red[1] ? '#fff' : CREAM;
        g.lineWidth = r * (long ? 0.034 : 0.014);
        g.beginPath();
        g.moveTo(...at(f, 0.95));
        g.lineTo(...at(f, long ? 0.8 : 0.87));
        g.stroke();
      }
      marks.forEach((m, i) => m !== '' && text(m, ...at(i / (marks.length - 1), 0.62), size * r, CREAM));
      text(name, x, y + r * 0.42, r * 0.115, '#b9b3a2');
      text(word, x, y + r * 0.7, r * 0.14, CREAM);
    }
    face(192, 192, 192, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], { fine: 5, red: [DIAL.red / DIAL.revs, 1], name: 'OSSEL', size: 0.235, word: 'RPM × 1000' });
    face(512, 128, 128, ['0', '', '1', '', '2'], { fine: 2, name: 'OSSEL', size: 0.3, word: 'BOOST BAR' });
    face(768, 128, 128, ['40', '', '100', '', '160'], { fine: 2, red: [0.83, 1], name: 'OSSEL', size: 0.26, word: 'OIL °C' });

    // the button in the middle of the wheel, and the pattern on the gear lever
    g.fillStyle = '#c9971a';
    g.beginPath();
    g.arc(960, 64, 63, 0, 7);
    g.fill();
    text('OSSEL', 960, 58, 40, '#16140f');
    g.fillStyle = '#16140f';
    g.fillRect(920, 82, 80, 6);
    g.fillStyle = '#101011';
    g.fillRect(896, 128, 128, 128);
    text('–', 960, 164, 60, CREAM);
    text('+', 960, 220, 60, CREAM);

    // the switch plate
    g.fillStyle = '#121314';
    g.fillRect(0, 400, 480, 364);
    g.strokeStyle = '#5c594f';
    g.lineWidth = 2;
    for (const [a, b] of [[8, 86], [98, 190]]) g.strokeRect(8, 400 + a + (a === 8 ? 0 : 14), 464, b - a - (a === 8 ? 0 : 0));
    SWITCHES.forEach((row, j) => row.forEach((name, i) => text(name, 48 + i * 77, 400 + 23 + j * 104, 19, name === 'MAIN' || name === 'IGN' ? '#ff8a6a' : CREAM)));
    for (const [x, name] of [[60, 'BIAS'], [160, 'DELAY'], [270, 'START'], [348, 'FIRE'], [426, 'MARK']]) text(name, x, 400 + 238, 20, name === 'FIRE' ? '#ff8a6a' : CREAM);
    for (const x of [60, 160]) {
      for (let i = 0; i <= 8; i++) {
        const a = ((225 - i * 33.75) * Math.PI) / 180;
        g.strokeStyle = CREAM;
        g.beginPath();
        g.moveTo(x + Math.cos(a) * 36, 690 - Math.sin(a) * 36);
        g.lineTo(x + Math.cos(a) * 43, 690 - Math.sin(a) * 43);
        g.stroke();
      }
    }
    text('MOORLAMP  ELECTRICS', 240, 750, 17, '#8f8a7b');

    // figures for the displays: four by three, each 132 by 121
    ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'N', 'R'].forEach((c, i) => text(c, 496 + 66 + (i % 4) * 132, 400 + 60 + Math.floor(i / 4) * 121, 138, '#fff'));

    // what never changes on the displays: the driver's, and the co-driver's
    text('GEAR', 62, 768 + 20, 21, '#9aa09a');
    text(unit.toUpperCase(), 464, 768 + 20, 21, '#9aa09a');
    g.fillStyle = '#4c504c';
    g.fillRect(128, 768 + 10, 3, 150);
    text('TRIP', 548, 768 + 24, 26, '#9aa09a');
    text('KM', 990, 768 + 24, 26, '#9aa09a');
    text('MOORLAMP', 768, 768 + 186, 22, '#5d625d');
  };
})();
