# Are two old maps really different? For old-maps.mjs.
# /// script
# requires-python = ">=3.12"
# dependencies = ["pillow"]
# ///
"""Reads two tile files per line on stdin, with a tab between them. Prints "different" or "same".

The service sometimes saves the same map again: other bytes, same image.
"""

import sys

from PIL import Image, ImageChops

GRAY_DIFFERENCE = 64  # a pixel differs at least this much when something else is drawn
PIXELS = 33  # 0.05% of a tile, well above what saving again does


def differs(a, b):
    difference = ImageChops.difference(Image.open(a).convert("RGB"), Image.open(b).convert("RGB")).convert("L")
    return sum(difference.histogram()[GRAY_DIFFERENCE:]) > PIXELS


print("different" if any(differs(*line.split("\t")) for line in sys.stdin.read().splitlines()) else "same")
