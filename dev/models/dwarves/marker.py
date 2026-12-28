# Marker: the drawing itself, stood up in three dimensions. Flat colours, a fat brush line round every piece.
import dw7

COLOURS = {
    'white': '#fbfbf8', 'light grey': '#c9c9c9', 'grey': '#a9a9a9', 'dark grey': '#757575', 'boot grey': '#7d7d7d', 'dark': '#3a3a3c', 'steel': '#f4f4f0',
    'red': '#fd1702', 'wine': '#a01018', 'orange': '#fc5a08', 'tan': '#ceb768', 'light tan': '#d9c684', 'dark tan': '#968552',
    'navy': '#021a8a', 'brown': '#5a3520', 'yellow': '#fcee03', 'lining': '#2b3f9e',
}
FACE = dict(skin='#354bc4', beard='#354bc4', tache='#3d55cf', band='#3046bb', rivet='#4a62dd', eye='#0c1026')


def make():
    return dw7.make('ink', COLOURS, FACE)
