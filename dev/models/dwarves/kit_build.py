# Builds the kit: everything round the dwarf. Writes one file for each group to dev/mockups/dwarf-kit/models/.
# Development only; build.py says how to get Blender's Python module.
#
#   /tmp/blender/bin/python dev/models/dwarves/kit_build.py              everything, about half a minute
#   /tmp/blender/bin/python dev/models/dwarves/kit_build.py hut cart     only these; the rest of their files stays
import base64
import gzip
import json
import multiprocessing
import os
import re
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build  # noqa: E402
import kit_cave  # noqa: E402
import kit_hall  # noqa: E402
import kit_machines  # noqa: E402
import kit_tools  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'mockups', 'dwarf-kit', 'models')
GROUPS = [('tools', kit_tools), ('hall', kit_hall), ('machines', kit_machines), ('cave', kit_cave)]


def pieces(part):
    """Which piece of its tray each corner belongs to: every piece gets a line of its own."""
    if isinstance(part, build.Strips):
        return np.concatenate([np.full(len(p), i) for i, p in enumerate(part.P)])
    return None


def make(job):
    group, i = job
    t0 = time.time()
    t = dict(GROUPS)[group].ALL[i]()
    build.bind = lambda skin, P: (np.zeros((len(P), 4), np.uint8), np.zeros((len(P), 4), np.uint8))
    ms = []
    for p in t.parts:
        if isinstance(p, build.Strips) and not p.P:
            raise ValueError(f'{t.id}: nothing in {p.name}')
        m = build.finish(p)
        m['bone'] = t.bones.index(next(iter(p.skin(np.zeros((1, 3))))))
        m['piece'] = pieces(p) if isinstance(p, build.Strips) else np.zeros(len(m['P']), int)
        m['fine'], m['cell'] = bool(getattr(p, 'fine', False)), getattr(p, 'cell', None) if isinstance(p, build.Strips) else None
        ms.append(m)
    P = np.concatenate([m['P'] for m in ms])
    size = P.max(0) - P.min(0)
    up = t.info.get('stand') == 'aim' or t.info.get('hang')
    if not t.info.get('scene'):
        # a lid or a door that opens may not darken what it covers
        lids = [i for i, b in enumerate(t.bones) if t.move.get(b, {}).get('kind') in ('open', 'roll')]
        for lot in [[m for m in ms if m['bone'] not in lids]] + [[m for m in ms if m['bone'] == b] for b in lids]:
            build.shade(lot, 32, float(np.clip(size.max() * 0.3, 0.12, 0.9)), None if up or lot[0]['bone'] in lids else 0.0)
        for p, m in zip(t.parts, ms):
            m['ao'] = np.maximum(m['ao'], getattr(p, 'lit', 0))
    else:
        build.shade(ms, 40, 3.0, None)
    return group, t.id, pack(t, ms), time.time() - t0


def pack(t, ms):
    """Rows of bytes, a palette for the colours, and one table that says where each part starts."""
    N = sum(len(m['P']) for m in ms)
    P = np.concatenate([m['P'] for m in ms])
    grain = max(float(np.abs(P).max()) / 32000, 1e-5)
    C = np.round(np.concatenate([m['C'] for m in ms]) * 255).astype(np.uint8)
    pal, who = np.unique(C, axis=0, return_inverse=True)
    assert len(pal) < 256, t.id
    T, table, at, ti, ids = [], [], 0, 0, 0
    pid = []
    for m in ms:
        T.append(m['T'] + at)
        row = [m['name'], m['mat'], at, len(m['P']), ti, len(m['T']), m['bone'], int(m['fine'])]
        table.append(row + ([m['cell']] if m['cell'] else []))
        pid.append(m['piece'] + ids)
        ids += int(m['piece'].max()) + 1
        at += len(m['P'])
        ti += len(m['T'])
    flat = any('edge' in m for m in ms)
    E = np.concatenate([np.round(np.clip(m['edge'], 0, 0.5) * 500).astype(np.uint8) if 'edge' in m else np.zeros((len(m['P']), 3), np.uint8) for m in ms])
    corner = np.concatenate([np.arange(len(m['P'])) % 3 + 1 if 'edge' in m else np.zeros(len(m['P']), int) for m in ms])
    u8 = lambda a: np.asarray(a).astype(np.uint8).T.copy().tobytes()
    cat = lambda k: np.concatenate([m[k] for m in ms])
    T = np.concatenate(T)
    rows = [np.round(P / grain).astype('<i2').T.copy().tobytes(), np.round(np.clip(cat('N'), -1, 1) * 127).astype(np.int8).T.copy().tobytes(), u8(who.reshape(-1)), u8(np.round(cat('ao') * 255)), u8(np.round((cat('bend') * 0.5 + 0.5) * 255)),
            u8((np.concatenate(pid) * 37) % 251 + 2), u8(np.round(np.clip(cat('UV'), 0, 1) * 255))]
    if flat:
        rows += [u8(E), u8(corner)]
    blob = b''.join(rows)
    blob += b'\0' * (-len(blob) % 4) + T.astype('<u2' if N < 65536 else '<u4').reshape(-1).tobytes()
    solid = [m for m in ms if m['mat'] not in ('glass',)]
    S = np.concatenate([m['P'] for m in solid])
    head = dict(id=t.id, **t.info, n=N, tris=int(len(T)), grain=round(grain, 9), flat=flat, colours=['%02x%02x%02x' % tuple(c) for c in pal], bones=t.bones, move=t.move,
                box=[[round(float(v), 3) for v in S.min(0)], [round(float(v), 3) for v in S.max(0)]], parts=table)
    return dict(head=head, data=base64.b64encode(gzip.compress(blob, 9, mtime=0)).decode())


def write(group, things):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, group + '.js')
    with open(path, 'w') as f:
        f.write('// Written by dev/models/dwarves/kit_build.py; change that, not this.\n(window.DWARF_KIT ||= {}).%s = [\n' % group)
        for t in things:
            f.write(json.dumps({**t['head'], 'data': t['data']}, separators=(',', ':')) + ',\n')
        f.write('];\n')
    return os.path.getsize(path)


def read(group):
    try:
        text = open(os.path.join(OUT, group + '.js')).read()
    except FileNotFoundError:
        return {}
    out = {}
    for line in re.findall(r'^(\{.*\}),$', text, re.M):
        d = json.loads(line)
        data = d.pop('data')
        out[d['id']] = dict(head=d, data=data)
    return out


if __name__ == '__main__':
    t0 = time.time()
    want = [a for a in sys.argv[1:] if not a.startswith('-')]
    order = {g: [fn().id if want else None for fn in mod.ALL] for g, mod in GROUPS} if want else {}
    jobs = [(g, i) for g, mod in GROUPS for i in range(len(mod.ALL)) if not want or order[g][i] in want or g in want]
    old = {g: read(g) for g, _ in GROUPS} if want else {g: {} for g, _ in GROUPS}
    seq = {}
    for job in jobs:  # one after the other: the shadows already use every core
        g, id, packed, s = make(job)
        old[g][id] = packed
        seq[(g, job[1])] = id
        print(f"{g:9} {id:9} {packed['head']['tris']:6} triangles {len(packed['data']) / 1024:6.0f} KB {s:5.1f} s", flush=True)
    for g, mod in GROUPS:
        ids = order[g] if want else [seq[(g, i)] for i in range(len(mod.ALL))]
        if any(j[0] == g for j in jobs):
            things = [old[g][i] for i in ids if i in old[g]]
            print(g, len(things), 'things', sum(t['head']['tris'] for t in things), 'triangles', f'{write(g, things) / 1024:.0f} KB')
    print(f'{time.time() - t0:.0f} s')
