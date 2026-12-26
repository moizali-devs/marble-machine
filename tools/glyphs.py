"""Rebuilds src/glyphs.json: the outlines of the letters in "Moiz Ali", at Anybody's narrowest and widest width.

Run from the project root: pip install fonttools brotli && python tools/glyphs.py
"""

import json

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

out = {}
for key, width in (("n", 50), ("w", 150)):
    font = instantiateVariableFont(TTFont("public/fonts/anybody.woff2"), {"wdth": width, "wght": 900}, overlap=0)
    glyf, cmap, upm = font["glyf"], font.getBestCmap(), font["head"].unitsPerEm
    for ch in "MoizAl":
        name = cmap[ord(ch)]
        coords, ends, flags = glyf[name].getCoordinates(glyf)
        contours, start = [], 0
        for end in ends:
            contours.append([[coords[i][0] / upm, coords[i][1] / upm, flags[i] & 1] for i in range(start, end + 1)])
            start = end + 1
        out.setdefault(ch, {})[key] = {"adv": font["hmtx"][name][0] / upm, "c": contours}

with open("src/glyphs.json", "w") as f:
    json.dump(out, f)
