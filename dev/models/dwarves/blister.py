# Blister pack: the same suit as a toy from about 1983. Hard glossy plastic, fat edges, a sticker for every dial.
import dw7

COLOURS = {
    'white': '#f4f1e6', 'light grey': '#c4c6cb', 'grey': '#9aa0a8', 'dark grey': '#5d646d', 'boot grey': '#707884', 'dark': '#2b2d33', 'steel': '#dfe3e8',
    'red': '#e3201b', 'wine': '#a3162a', 'orange': '#ff6a13', 'tan': '#e0b74e', 'light tan': '#edc967', 'dark tan': '#b98f38',
    'navy': '#1f3fb0', 'brown': '#6e4128', 'yellow': '#ffdd1f', 'lining': '#24303f',
}


def make():
    return dw7.make('toy', COLOURS, dict(skin='#eaa77f', beard='#c9542a', tache='#dd6a34', band='#6e4128', rivet='#ffdd1f'))
