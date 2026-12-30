# Builds the machines: python build_machines.py [id ...] [--look]   (the Python of Blender's module bpy)
# Writes games/hobnail/models/<id>.js, one file each; lods.cjs (Node) then adds the simple versions for far away and packs the file. machines_*.py has the machines; each is a function in ALL.
import base64
import gzip
import json
import os
import re
import subprocess
import sys
import time

import numpy as np

import rigged  # noqa: F401  (puts ../dwarves on the path)
import build
import kit_build
import loose
from engine import F

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('OUT') or os.path.join(HERE, '..', '..', '..', 'games', 'hobnail', 'models')
# What the paint on every machine really looks like after a few hundred winters: dusty, and dark on the big ones. Only lamps are
# bright, and the dwarves, so that the eye finds the smallest thing in the picture first.
WORN = {
    'coal': '#2b2e36', 'dark iron': '#35373e', 'iron': '#5d6068', 'pale steel': '#a3a9ad', 'slate blue': '#454f5c', 'cream': '#cfc6b0', 'dark cream': '#a99d82', 'sand': '#b8a27c', 'bone': '#c4bba6',
    'cobalt': '#3c5170', 'deep cobalt': '#22304a', 'azure deep': '#3b6480', 'teal': '#46706e', 'dark teal': '#2c4a4b', 'bottle': '#41594b', 'dark bottle': '#2b3d35', 'mint': '#93a898', 'moss': '#66704a',
    'hull red': '#873f35', 'dark red': '#5a2a29', 'coral': '#a45b48', 'rust': '#7d4a33', 'signal': '#c4622f', 'copper': '#94603d', 'dark copper': '#69452f', 'mustard': '#b48b3c', 'dark mustard': '#8c6930', 'brass': '#a98a4c',
    'lilac': '#8f8a9e', 'plum': '#4c3a55', 'ice': '#b9cad1', 'timber': '#8f6c48', 'bark': '#54422f', 'white': '#dedbd2', 'orange': '#c4622f',
}
FLAT = ('decal', 'lit', 'glass')  # pictures and glass are never cut up


def catalogue():
    out = {}
    for f in sorted(os.listdir(HERE)):
        if re.fullmatch(r'machines_\w+\.py', f):
            for fn in __import__(f[:-3]).ALL:
                out[getattr(fn, 'id', fn.__name__.strip('_'))] = fn
    return out


def cut(m, far):
    """Halves every edge longer than `far`, on both sides of it alike, so that light and shade have corners to live on."""
    P, N, UV, C, T, S = m['P'], m['N'], m['UV'], m['C'], m['T'], m['piece']
    for _ in range(9):
        E = np.stack([T, np.roll(T, -1, 1)], -1)  # the edges 0-1, 1-2, 2-0
        L = np.linalg.norm(P[E[..., 0]] - P[E[..., 1]], axis=2)
        k = L.argmax(1)
        long = L.max(1) > far
        if not long.any():
            break
        r = np.nonzero(long)[0]
        a, b, c = T[r, k[r]], T[r, (k[r] + 1) % 3], T[r, (k[r] + 2) % 3]
        pair = np.sort(np.stack([a, b], 1), 1)
        u, who = np.unique(pair, axis=0, return_inverse=True)
        who = who.reshape(-1)
        n = len(P)
        mid = lambda A: np.concatenate([A, (A[u[:, 0]] + A[u[:, 1]]) / 2]).astype(A.dtype)
        P, UV, C, S = mid(P), mid(UV), mid(C), np.concatenate([S, S[u[:, 0]]])
        N = mid(N)
        N[n:] /= np.maximum(np.linalg.norm(N[n:], axis=1), 1e-6)[:, None]
        T = np.concatenate([T[~long], np.stack([a, n + who, c], 1), np.stack([n + who, b, c], 1)])
    m.update(P=P, N=N, UV=UV, C=C, T=T, piece=S)


def make(fn):
    rigged.solid.INK.update(WORN)
    t = fn()
    gaps = t.fence()
    print(f'   {len(t.fences)} railings, gaps in {gaps}, {len(t.ramps)} flights of stairs')
    build.bind = lambda skin, P: (np.zeros((len(P), 4), np.uint8), np.zeros((len(P), 4), np.uint8))
    by = {}
    for row in [] if t.info.get('kind') == 'inside' else loose.tie(t, [dict(build.finish(p), bone=t.bones.index(next(iter(p.skin(np.zeros((1, 3))))))) for p in t.parts]):
        print('   tied' if row[1] else '   LOOSE', *row)
    for p in sorted(t.parts, key=lambda p: bool(getattr(p, 'fine', False)) or p.mat in ('decal',)):  # what may be left out from afar comes last
        if isinstance(p, build.Strips) and not p.P:
            raise ValueError(f'{t.id}: nothing in {p.name}')
        m = build.finish(p)
        m['bone'] = t.bones.index(next(iter(p.skin(np.zeros((1, 3))))))
        m['piece'] = kit_build.pieces(p) if isinstance(p, build.Strips) else np.zeros(len(m['P']), int)
        m['fine'], m['cell'] = bool(getattr(p, 'fine', False)) or p.mat == 'decal', getattr(p, 'cell', None) if isinstance(p, build.Strips) else None
        # trays of the same kind on the same bone become one
        key = (m['fine'], m['name'], m['mat'], m['bone'], m['cell'])
        if key in by and isinstance(p, build.Strips):
            o = by[key]
            m['T'] = m['T'] + len(o['P'])
            m['piece'] = m['piece'] + o['piece'].max() + 1
            for k in ('P', 'N', 'UV', 'C', 'T', 'bend', 'piece'):
                o[k] = np.concatenate([o[k], m[k]])
        else:
            by[key] = m
    ms = sorted(by.values(), key=lambda m: (m['mat'] == 'glass', m['fine'] and m['mat'] != 'lit'))  # lit windows stay: they are what a giant is measured by
    tall = t.info['tall']
    for m in ms:
        if m['mat'] not in FLAT and not m['fine'] and m['mat'] != 'link':
            cut(m, t.info.get('cut') or max(0.5, tall / 14))  # cut: metres, for something low that is made of big flat walls
    flying = t.info.get('floats')
    shut = [i for i, b in enumerate(t.bones) if t.move.get(b, {}).get('lid')]
    # a door that opens may not darken what it covers, so it gets its own shade
    dark = [m for m in ms if m['mat'] not in ('decal', 'glass', 'lit')]
    for lot in [[m for m in dark if m['bone'] not in shut]] + [[m for m in dark if m['bone'] == b] for b in shut]:
        if lot:
            build.shade(lot, 28, float(np.clip(tall * 0.22, 0.4, 14)), None if flying else 0.0)
    for m in ms:
        m.setdefault('ao', np.ones(len(m['P']), F))
    return t, ms


def pack(t, ms):
    """Rows of bytes, a palette, and a table of parts: [name, material, first corner, corners, first triangle, triangles,
    bone, fine, picture, x0, y0, z0, grain]. Every part has a grain of its own, so a bolt on a ship is as sharp as one on a cart."""
    C = np.round(np.concatenate([m['C'] for m in ms]) * 255).astype(np.uint8)
    pal, who = np.unique(C, axis=0, return_inverse=True)
    assert len(pal) < 256, t.id
    table, T, Q, pid, at, ti, ids = [], [], [], [], 0, 0, 0
    for m in ms:
        lo, hi = m['P'].min(0), m['P'].max(0)
        mid = (lo + hi) / 2
        grain = max(float((hi - lo).max()) / 2 / 32000, 1e-5)
        Q.append(np.round((m['P'] - mid) / grain).astype('<i2'))
        table.append([m['name'], m['mat'], at, len(m['P']), ti, len(m['T']), m['bone'], int(m['fine']), m['cell'] or '', *[round(float(v), 5) for v in mid], float(f'{grain:.7g}')])
        T.append(m['T'] + at)
        pid.append(m['piece'] + ids)
        ids += int(m['piece'].max()) + 1
        at += len(m['P'])
        ti += len(m['T'])
    cat = lambda k: np.concatenate([m[k] for m in ms])
    u8 = lambda a: np.asarray(a).astype(np.uint8).T.copy().tobytes()
    T = np.concatenate(T)
    blob = b''.join([np.concatenate(Q).T.copy().tobytes(), np.round(np.clip(cat('N'), -1, 1) * 127).astype(np.int8).T.copy().tobytes(), u8(who.reshape(-1)), u8(np.round(cat('ao') * 255)),
                     u8((np.concatenate(pid) * 37) % 251 + 2), u8(np.round(np.clip(cat('UV'), 0, 1) * 255))])
    blob += b'\0' * (-len(blob) % 4) + T.astype('<u2' if at < 65536 else '<u4').reshape(-1).tobytes()
    S = np.concatenate([m['P'] for m in ms if m['mat'] != 'glass'])
    head = dict(id=t.id, **t.info, n=at, tris=int(len(T)), colours=['%02x%02x%02x' % tuple(c) for c in pal], bones=t.bones, move=t.move, **t.data(),
                box=[[round(float(v), 3) for v in S.min(0)], [round(float(v), 3) for v in S.max(0)]], parts=table)
    return head, base64.b64encode(gzip.compress(blob, 9, mtime=0)).decode()


if __name__ == '__main__':
    cat = catalogue()
    want = [a for a in sys.argv[1:] if not a.startswith('-')] or list(cat)
    os.makedirs(OUT, exist_ok=True)
    for id in want:
        t0 = time.time()
        t, ms = make(cat[id])
        head, data = pack(t, ms)
        with open(os.path.join(OUT, t.id + '.js'), 'w') as f:
            f.write('// Written by dev/models/hobnail/build_machines.py; change that, not this.\n(globalThis.HobnailModels ||= {}).%s = %s;\n' % (t.id, json.dumps({**head, 'data': data}, separators=(',', ':'))))
        b = head['box']
        print(f"{t.id:10} {head['tris']:7} triangles {len(data) / 1024:6.0f} KB {len(t.bones):3} bones {len(t.rams):2} rams  {b[1][0] - b[0][0]:.1f} x {b[1][1] - b[0][1]:.1f} x {b[1][2] - b[0][2]:.1f} m {time.time() - t0:5.1f} s", flush=True)
        subprocess.run(['node', os.path.join(HERE, 'lods.cjs'), t.id], check=True, env={**os.environ, 'OUT': OUT})
