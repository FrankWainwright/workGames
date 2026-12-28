# Puts the pictures and the car into plain scripts, because a page opened by double-click may not read other files.
#   python pack.py OUT [car|cabin|ground|plants ...]      writes art-car.js, art-cabin.js, art-ground.js and art-plants.js into games/rally/real/
import base64, os, sys
out, here = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/rally/real')
uri = lambda f: 'data:image/webp;base64,' + base64.b64encode(open(os.path.join(out, f), 'rb').read()).decode()
def put(name, body):
    p = os.path.join(here, name); open(p, 'w').write(f'// Written by dev/art/rally/pack.py.\nwindow.ART2 = window.ART2 || {{}};\n{body}\n'); print(name, os.path.getsize(p) // 1024, 'KB')
ONLY = sys.argv[2:]; want = lambda k: not ONLY or k in ONLY
if want('car'): put('art-car.js', 'ART2.car = ' + open(os.path.join(out, 'car.json')).read() + ';')
if want('cabin'): put('art-cabin.js', 'ART2.cabin = ' + open(os.path.join(out, 'cabin.json')).read() + ';')
G = ['tarmac', 'hardpack', 'gravel', 'mud', 'snow', 'ice', 'grass', 'floor']
if want('ground'): put('art-ground.js', 'ART2.ground = [\n' + ',\n'.join(f"  {{ id: '{g}', colour: '{uri(f'ground-{g}-colour.webp')}', shape: '{uri(f'ground-{g}-shape.webp')}' }}" for g in G) + ',\n];')
if want('plants'): put('art-plants.js', '\n'.join(f"ART2.{k} = {{ colour: '{uri(f'{k}-colour.webp')}', shape: '{uri(f'{k}-shape.webp')}' }};" for k in ('trees', 'brush')))
