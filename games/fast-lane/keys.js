// Fast Lane: which key does what. No page code, so it also runs in Node.
//
//   const K = WorkGames.fastLaneKeys;
//   const keys = K.read(saved);           // { boost: ['ArrowUp', 'KeyW'], … }: event.code, or null for an empty slot
//   K.set(keys, 'boost', 0, 'KeyX')       // changes `keys`; → [{ action, code }]: what that did to other actions
//   K.refuse(code)                        // why a key cannot be used, or ''
//   K.name(code, names)                   // 'X', '←', 'Left Shift'; names: what is printed on the player's own keys
//   K.short(code, names)                  // the same, short enough for the corner of a button
//
// A key does one thing. Escape always pauses and is not in here, and neither is a controller: its buttons stay as they
// are whatever is done to the keys (see `pad` in game.js).
(function (G) {
  'use strict';

  // One entry in `keys` is one slot in the menu.
  const ACTIONS = {
    left: { name: 'Steer left', keys: ['ArrowLeft', 'KeyA'] },
    right: { name: 'Steer right', keys: ['ArrowRight', 'KeyD'] },
    brake: { name: 'Brake', keys: ['ArrowDown', 'KeyS', 'Space'] },
    boost: { name: 'Nitro', keys: ['ArrowUp', 'KeyW'] },
    flash: { name: 'Flash the headlights', keys: ['KeyF', null] },
    horn: { name: 'Horn', keys: ['KeyH', null] },
    smoke: { name: 'Smoke', keys: ['KeyQ', null] },
    drink: { name: 'Drink', keys: ['KeyE', null] },
    camera: { name: 'Camera', keys: ['KeyC', null] },
    radio: { name: 'Next radio station', keys: ['KeyR', null] },
    sound: { name: 'Sound', keys: ['KeyM', null] },
    pause: { name: 'Pause', keys: ['KeyP'], fixed: 'Esc' },
  };

  const GOOD = /^(Key[A-Z]|Digit\d|Numpad\w+|Arrow(Up|Down|Left|Right)|Space|Enter|Tab|Shift(Left|Right)|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backslash|IntlBackslash|IntlRo|IntlYen|Minus|Equal|Backquote|Insert|Home|End|PageUp|PageDown)$/;
  function refuse(code) {
    if (GOOD.test(code)) return '';
    return /^(Control|Alt|Meta|OS)/.test(code)
      ? 'Ctrl, Alt and the Windows key belong to Windows and the browser. Press another one.'
      : 'That key cannot be used. Press another one.';
  }

  const SIGNS = {
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', PageUp: 'Page Up', PageDown: 'Page Down',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '<', IntlRo: '\\', IntlYen: '¥',
    Minus: '-', Equal: '=', Backquote: '`', NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×', NumpadDivide: 'Num ÷', NumpadDecimal: 'Num .',
  };
  const SHORT = { ShiftLeft: '⇧', ShiftRight: '⇧', PageUp: 'PgUp', PageDown: 'PgDn', Insert: 'Ins', Enter: '⏎', NumpadEnter: '⏎', Tab: '⇥' };
  const name = (code, names = {}) => names[code] || SIGNS[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
  const short = (code, names) => SHORT[code] || name(code, names).replace(/^Num /, 'N');

  /** Everywhere a key is used: [action, slot]. */
  const uses = (keys, code) => Object.keys(ACTIONS).flatMap((a) => keys[a].flatMap((c, i) => (c === code ? [[a, i]] : [])));

  function read(saved) {
    const keys = {};
    for (const [action, { keys: usual }] of Object.entries(ACTIONS)) keys[action] = usual.map(() => null);
    // First what was saved, then the usual keys of actions that were not (a new one, or a broken save).
    const has = (action) => !!saved && Array.isArray(saved[action]);
    for (const ours of [true, false]) {
      for (const [action, { keys: usual }] of Object.entries(ACTIONS)) {
        if (has(action) !== ours) continue;
        (ours ? saved[action] : usual).slice(0, usual.length).forEach((code, i) => {
          if (typeof code === 'string' && !refuse(code) && !uses(keys, code).length) keys[action][i] = code;
        });
      }
    }
    return keys;
  }

  /** Whoever had the key gets the old one for it, so that nobody is left without; if there was none, that slot is empty. */
  function set(keys, action, slot, code) {
    const old = keys[action][slot];
    if (old === code) return [];
    const [had] = code ? uses(keys, code) : [];
    keys[action][slot] = code;
    if (!had) return [];
    keys[had[0]][had[1]] = old;
    return had[0] === action ? [] : [{ action: had[0], code: old }];
  }

  G.fastLaneKeys = { ACTIONS, read, set, refuse, name, short };
})((globalThis.WorkGames = globalThis.WorkGames || {}));
