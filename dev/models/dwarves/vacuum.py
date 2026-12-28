# Hard vacuum: the same suit as if somebody had to build it, wear it for thirty years and trust it with his life.
import dw7

COLOURS = {
    'white': '#d8d5cc', 'light grey': '#a5a49f', 'grey': '#86878a', 'dark grey': '#4d4f53', 'boot grey': '#5c5d60', 'dark': '#232426', 'steel': '#b9b8b3',
    'red': '#b3261b', 'wine': '#6b1518', 'orange': '#c9541f', 'tan': '#a8925c', 'light tan': '#b8a578', 'dark tan': '#7b6b47',
    'navy': '#1c2c5c', 'brown': '#4b3324', 'yellow': '#f2c037', 'lining': '#2a2c31',
}


def make():
    return dw7.make('real', COLOURS, dict(grey='#c2b7a6'))
