"""Berechnet assets/spiegelung.webp: Spiegelbild einer Leuchte in leicht gewölbtem Glas.

Aufruf: python3 tools/build-spiegelung.py (braucht numpy und Pillow).
Das Band ist aufrecht und eng beschnitten; die Schräge kommt in index.html per skewX dazu.
So bewegt das Handy beim Scrollen keine leeren Bildflächen.
"""
import os
import numpy as np
from PIL import Image, ImageFilter

BREITE, HOEHE = 360, 640  # Anzeige: 180 x 360 CSS-Pixel
y, x = np.mgrid[0:HOEHE, 0:BREITE].astype(float)
u, v = x / BREITE - .5, (y / HOEHE - .5) * 2


def kante(abstand, weich):
    t = np.clip(abstand / weich + .5, 0, 1)
    return t * t * (3 - 2 * t)


def leuchte(u, v, weich):
    a = u + .075 * (v * v - .45)  # Wölbung: Kanten biegen sich
    enden = np.clip((.99 - abs(v)) / .42, 0, 1) ** 1.3
    verlauf = np.clip((a + .40) / .54, 0, 1)
    flaeche = kante(a + .40, weich) * (1 - verlauf) ** 1.25 * (.86 + .14 * np.clip(-v, 0, 1))
    streifen = kante(.030 - abs(a - .315), weich) * .62 * np.clip(.9 - .4 * v, 0, 1)
    haarlinie = kante(.007 - abs(a - .385), weich) * .55
    return np.maximum(np.maximum(flaeche, streifen), haarlinie) * enden


vorn = leuchte(u, v, .014)
hinten = leuchte(u - .045, v + .03, .045) * .26  # Rückseite des Glases: schwaches, versetztes Bild
schein = np.asarray(Image.fromarray((vorn * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(22)), float) / 255 * .22
deckung = 1 - (1 - vorn * .33) * (1 - hinten * .4) * (1 - schein * .4)
deckung *= np.clip((.5 - abs(u)) / .06, 0, 1)
bild = np.dstack([np.full_like(deckung, f) for f in (232, 243, 255)] + [deckung * 255]).round().astype("uint8")
ziel = os.path.join(os.path.dirname(__file__), "..", "assets", "spiegelung.webp")
Image.fromarray(bild).save(ziel, quality=80, alpha_quality=90, method=6)
print(os.path.getsize(ziel), "Byte")
