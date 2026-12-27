"""Berechnet assets/spiegelung.webp: kleines, weiches Glanzlicht auf leicht gewölbtem Glas.

Aufruf: python3 tools/build-spiegelung.py (braucht numpy und Pillow).
Absichtlich ohne Kante und ohne Linien, damit kein Streifen auf der Kachel liegt.
"""
import os
import numpy as np
from PIL import Image

BREITE, HOEHE = 240, 150  # in CSS-Pixeln; weich genug für einfache Auflösung
KERN, HOF = .26, .09  # Deckkraft: kleiner heller Kern, schwacher Hof
y, x = np.mgrid[0:HOEHE, 0:BREITE].astype(float)
u, v = (x / BREITE - .5) * 2, (y / HOEHE - .5) * 2

b = v + .12 * u * u - .04  # Wölbung: der Fleck biegt sich leicht
deckung = KERN * np.exp(-(u / .46) ** 2 - (b / .15) ** 2) + HOF * np.exp(-(u / .55) ** 2 - (v / .50) ** 2)
rand = np.clip((1 - np.maximum(abs(u), abs(v))) / .25, 0, 1)
deckung *= rand * rand * (3 - 2 * rand) * 255
deckung += np.random.default_rng(1).uniform(-.5, .5, deckung.shape) * (deckung > .5)  # gegen sichtbare Stufen
bild = np.dstack([np.full_like(deckung, f) for f in (232, 243, 255)] + [deckung]).round().clip(0, 255).astype("uint8")
ziel = os.path.join(os.path.dirname(__file__), "..", "assets", "spiegelung.webp")
Image.fromarray(bild).save(ziel, lossless=True, method=6)
print(os.path.getsize(ziel), "Byte")
