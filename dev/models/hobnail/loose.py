# Nothing hangs in the air: finds the pieces of a machine that touch nothing, and ties each of them to what is nearest on
# the same bone with a bracket. build_machines.py runs it on every machine, so a lamp may be put a hand's breadth off a wall.
#   rows = tie(t, ms)      ms: the finished parts, before they are cut and shaded. Adds one part, 'brackets', to t for every bone;
#                          rows says what was tied: (name, how many brackets, how far off it was). What stands on the ground, a
#                          bone whose things all hang together, and whatever is further off than REACH of its height are left alone
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

REACH = 0.06  # how far a bracket goes at most, as a share of the height of the machine; never less than 1.7 m
SKIP = ('decal', 'glass')


def one(A):
    """Three whole numbers in one, so that sorting them is quick."""
    A = np.asarray(A, np.int64)
    A = A - A.min(0)
    return (A[:, 0] << 42) | (A[:, 1] << 21) | A[:, 2]


def surface(P, T, step):
    """Points on the triangles, step apart at most, and which triangle each is on."""
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    L = np.max([np.linalg.norm(A - B, axis=1), np.linalg.norm(B - C, axis=1), np.linalg.norm(C - A, axis=1)], 0)
    # a long thin triangle takes as many points along it as a wide one, but few across
    n = np.clip(np.ceil(L / step), 1, 120).astype(int)
    out, who = [], []
    for k in np.unique(n):
        r = np.nonzero(n == k)[0]
        i, j = np.nonzero(np.add.outer(np.arange(k + 1), np.arange(k + 1)) <= k)
        if len(i) * len(r) > 4e6:  # a lot of big ones: the edges and every fourth line are enough
            keep = (i % 4 == 0) | (j == 0) | (i + j == k)
            i, j = i[keep], j[keep]
        u, v = i / k, j / k
        w = 1 - u - v
        out.append((A[r][:, None] * w[None, :, None] + B[r][:, None] * u[None, :, None] + C[r][:, None] * v[None, :, None]).reshape(-1, 3))
        who.append(np.repeat(r, len(u)))
    return np.concatenate(out), np.concatenate(who)


def groups(t, ms, bones=None):
    """(points, which group, which bone, which part): two pieces are in one group when they touch, or nearly."""
    tall = t.info['tall']
    gap = float(np.clip(tall / 260, 0.035, 0.7))
    pts, pid, prt, at = [], [], [], 0
    for i, m in enumerate(ms):
        if m['mat'] in SKIP or not len(m['T']):
            continue
        P, T = m['P'].astype(float), m['T']
        # corners in the same place are one corner; what they join is one piece
        _, u = np.unique(one(np.round(P / (gap * 0.05))), return_inverse=True)
        u = u.reshape(-1)
        q = u[T]
        k, lab = connected_components(coo_matrix((np.ones(len(q) * 2), (np.r_[q[:, 0], q[:, 1]], np.r_[q[:, 1], q[:, 2]])), shape=(u.max() + 1,) * 2), directed=False)
        S, w = surface(P, T, gap)
        where = np.unique(one(np.floor(S / (gap * 0.5))), return_inverse=True)[1].reshape(-1)
        c = np.unique(where.astype(np.int64) * (k + 1) + lab[q[w, 0]], return_index=True)[1]  # one point in a cell is enough
        pts.append(S[c])
        pid.append(lab[q[w[c], 0]] + at)
        prt.append(np.full(len(c), i))
        at += k
    X, pid, prt = np.concatenate(pts), np.concatenate(pid), np.concatenate(prt)
    pairs = cKDTree(X).query_pairs(gap, output_type='ndarray') if len(X) < 4e5 else None
    if pairs is None:  # too many pairs to list: by cells
        cell = np.floor(X / gap).astype(np.int64)
        rows = []
        for d in np.array(np.meshgrid([0, 1], [0, 1], [0, 1])).T.reshape(-1, 3):
            inv = one((cell + d) // 2)
            o = np.argsort(inv, kind='stable')
            same = inv[o][1:] == inv[o][:-1]
            rows.append(np.stack([o[1:][same], o[:-1][same]], 1))
        pairs = np.concatenate(rows)
    a, b = pid[pairs[:, 0]].astype(np.int64), pid[pairs[:, 1]].astype(np.int64)
    e = np.unique(np.minimum(a, b) * at + np.maximum(a, b))
    e = np.stack([e // at, e % at], 1)
    n, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(at, at)), directed=False)
    return X, lab[pid], np.array([m['bone'] for m in ms])[prt], prt, gap


def tie(t, ms, say=False):
    X, g, bone, prt, gap = groups(t, ms)
    tall, rows = t.info['tall'], []
    main = np.bincount(g).argmax()
    ground = None if t.info.get('floats') or t.info.get('hangs') else X[:, 1].min() + max(0.35, gap * 1.5)
    order = [k for k in np.argsort(-np.bincount(g)) if k != main]
    loads = {i for i, b in enumerate(t.bones) if t.move.get(b, {}).get('kind') == 'load'}
    size = np.bincount(g)
    for k in order:
        me = g == k
        bs = np.unique(bone[me])
        b = int(np.bincount(bone[me]).argmax())
        if len(bs) > 1 or b in loads or (ground is not None and X[me][:, 1].min() < 0.35):
            continue
        rest = (bone == b) & ~me & (size[g] > size[k])  # on the same bone, and part of something bigger
        if not rest.any():
            continue
        mine, body = X[me], X[rest]
        d, j = cKDTree(body).query(mine)
        name = ms[prt[me][0]]['name']
        near, big = float(d.min()), float(np.linalg.norm(np.ptp(mine, axis=0)))
        if near > max(1.7, REACH * tall):
            rows.append((name, 0, round(near, 2), mine.mean(0).round(1).tolist()))
            continue
        r = float(np.clip(big * 0.05, 0.018, tall / 160 + 0.03))
        many = 1 if big < near * 5 or big < tall / 60 else 2 if big < tall / 18 else 4
        ok = np.nonzero(d <= max(near * 1.7, near + gap))[0]
        pick = [ok[d[ok].argmin()]]
        while len(pick) < many and len(ok) > len(pick):  # the next one as far from the others as it can be
            far = np.min([np.linalg.norm(mine[ok] - mine[p], axis=1) for p in pick], 0)
            if far.max() < big * 0.2:
                break
            pick.append(ok[far.argmax()])
        for p in pick:
            a, c = mine[p], body[j[p]]
            w = (c - a) / max(np.linalg.norm(c - a), 1e-6)
            t.metal('brackets', 'dark iron', t.bones[b], True).bar(a - w * r * 1.2, c + w * r * 1.2, r, 0, 6)
        g[me] = g[rest][j[pick[0]]]
        rows.append((name, len(pick), round(near, 2), mine.mean(0).round(1).tolist()))
    return rows
