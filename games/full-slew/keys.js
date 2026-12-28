// Full Slew: which key does what. No page code, so it also runs in Node.
//
//   const keys = FullSlew.readKeys(saved);                  // { boost: ['KeyX', 'KeyJ'], … }: event.code, or null for an empty slot
//   FullSlew.setKey(keys, 'boost', 0, 'ShiftLeft')          // changes `keys`; → [{ action, code }]: what that did to other actions
//   FullSlew.refuseKey(code)                                // why a key cannot be used, or ''
//   FullSlew.keyName(code, names)                           // 'X', '←', 'Left Shift'; names: what is printed on the player's own keys
//   FullSlew.asked(keys, held, fresh)                       // { left, right, boost, brake, gas, spin }: true or false
//
// A key does one thing, with one exception (MATES): boost and spin may share one, because one is for the road and the other
// for the air. Then it takes a new press in the air to spin, or everybody who boosts over a jump would.
// Escape always pauses and is not in here.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  // One entry in `keys` is one slot in the menu.
  const ACTIONS = {
    left: { name: 'Steer left', keys: ['ArrowLeft', 'KeyA'] },
    right: { name: 'Steer right', keys: ['ArrowRight', 'KeyD'] },
    boost: { name: 'Boost', keys: ['KeyX', 'KeyJ'] },
    brake: { name: 'Brake', keys: ['ArrowDown', 'KeyS'] },
    gas: { name: 'Throttle', keys: ['ArrowUp', 'KeyW'] },
    spin: { name: 'Spin in the air', keys: ['Space', null] },
    camera: { name: 'Camera', keys: ['KeyC', null] },
    sound: { name: 'Sound', keys: ['KeyM', null] },
    again: { name: 'Start again', keys: ['KeyR', null] },
    pause: { name: 'Pause', keys: ['KeyP'], fixed: 'Esc' },
  };
  const MATES = { boost: 'spin', spin: 'boost' };

  const GOOD = /^(Key[A-Z]|Digit\d|Numpad\w+|Arrow(Up|Down|Left|Right)|Space|Enter|Tab|Shift(Left|Right)|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backslash|IntlBackslash|IntlRo|IntlYen|Minus|Equal|Backquote|Insert|Home|End|PageUp|PageDown)$/;
  function refuseKey(code) {
    if (GOOD.test(code) && code !== 'NumpadLock') return '';
    return /^(Control|Alt|Meta|OS)/.test(code) ? 'Ctrl, Alt and the Windows key belong to Windows and the browser. Press another one.' : 'That key cannot be used. Press another one.';
  }

  const SIGNS = {
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', PageUp: 'Page Up', PageDown: 'Page Down',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '<', IntlRo: '\\', IntlYen: '¥',
    Minus: '-', Equal: '=', Backquote: '`', NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×', NumpadDivide: 'Num ÷', NumpadDecimal: 'Num .',
  };
  const keyName = (code, names = {}) => names[code] || SIGNS[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');

  /** Everywhere a key is used: [action, slot]. */
  const uses = (keys, code) => Object.keys(ACTIONS).flatMap((a) => keys[a].flatMap((c, i) => (c === code ? [[a, i]] : [])));

  function readKeys(saved) {
    const keys = {};
    for (const [action, { keys: usual }] of Object.entries(ACTIONS)) keys[action] = usual.map(() => null);
    // First what was saved, then the usual keys of actions that were not (a new one, or a broken save).
    const has = (action) => !!saved && Array.isArray(saved[action]);
    for (const ours of [true, false]) {
      for (const [action, { keys: usual }] of Object.entries(ACTIONS)) {
        if (has(action) !== ours) continue;
        (ours ? saved[action] : usual).slice(0, usual.length).forEach((code, i) => {
          if (typeof code !== 'string' || refuseKey(code)) return;
          if (uses(keys, code).every(([a]) => a === MATES[action])) keys[action][i] = code;
        });
      }
    }
    return keys;
  }

  /** Whoever had the key gets the old one for it, so that nobody is left without; if there was none, that slot is empty. */
  function setKey(keys, action, slot, code) {
    const old = keys[action][slot];
    if (old === code) return [];
    const had = code ? uses(keys, code).filter(([a]) => a !== MATES[action]) : [];
    keys[action][slot] = code;
    return had.map(([a, i]) => {
      const free = old && uses(keys, old).every(([b]) => b === MATES[a]);
      keys[a][i] = free ? old : null;
      return { action: a, code: keys[a][i] };
    }).filter((change) => change.action !== action);
  }

  /** held: the keys that are down now. fresh: those that went down since the car left the road; none on the road. */
  function asked(keys, held, fresh) {
    const shared = (action, code) => !!MATES[action] && keys[MATES[action]].includes(code);
    const down = (action) => keys[action].some((code) => code && held.has(code) && (!shared(action, code) || fresh.has(code) === (action === 'spin')));
    return { left: down('left'), right: down('right'), boost: down('boost'), brake: down('brake'), gas: down('gas'), spin: down('spin') };
  }

  Object.assign(FS, { ACTIONS, readKeys, setKey, refuseKey, keyName, asked });
})();
