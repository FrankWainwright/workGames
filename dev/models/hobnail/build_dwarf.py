# Builds the dwarves: python build_dwarf.py [visor|snow|plated|driller|suitA ... suitL] [--dry] [--rough] [--look out.png] [--only names]
# (the Python of Blender's module bpy; ../dwarves/build.py does the work). Writes games/hobnail/models/<name>.js, about
# 20 seconds each. OUT=folder writes somewhere else.
import os
import sys
import types

import rigged  # noqa: F401
import build
import suits
import suits2
import suits3
import suits4
from engine import Strips

build.OUT = os.environ.get('OUT') or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'games', 'hobnail', 'models'))
GAME = dict(visor=suits4.suitJ, snow=suits4.suitJ2, plated=suits4.suitK, driller=suits4.suitL)
ALL = {**GAME, **{f'suit{c}': getattr(m, f'suit{c}') for m, cs in ((suits, 'ABC'), (suits2, 'DEF'), (suits3, 'GHI'), (suits4, 'JKL')) for c in cs}}
# sculpted parts keep this share of their triangles in the game; the thin shells tear when they get fewer
SHARE = 0.55


def make(name):
    J, parts, info = suits.make_(ALL[name])
    if name in GAME:
        for p in parts:
            if not isinstance(p, Strips):
                p.tris = int(p.tris * SHARE)
    return J, parts, info


if __name__ == '__main__':
    for n in [a for a in sys.argv[1:] if a in ALL] or list(GAME):
        sys.modules[n] = types.SimpleNamespace(make=lambda n=n: make(n))
        build.PARTS.clear()
        build.main(n, [a for a in sys.argv[1:] if a not in ALL])
