# The crop command of photo_pose.py, and reading MEASUREMENT.yaml with its photo.

import re
from pathlib import Path

import numpy as np
import yaml
from PIL import Image, ImageDraw, ImageFont, ImageOps

from pose_camera import ROLL
from pose_landscape import ROOT, stop

FIELDS = {
    "photo",
    "year",
    "subject",
    "distances",
    "subjectMargin",
    "eyeAboveGround",
    "focalLength",
    "center",
    "points",
    "lines",
}
POINT_FIELDS = {"name", "rd", "nap", "pixel", "error", "margin", "check"}
LINE_FIELDS = {"name", "from", "to", "pixels", "error", "margin", "check"}


def open_photo(name):
    photo = ROOT / str(name)  # an absolute path stays itself
    try:
        return ImageOps.exif_transpose(Image.open(photo)).convert("RGB")
    except OSError:
        stop(f"cannot open the photo {photo}")


def crop(photo, x, y, wide, high, out):
    """An enlarged piece of a photo with a grid in pixels of the whole file."""
    image = open_photo(photo)
    left, top = max(x, 0), max(y, 0)
    right, bottom = min(x + wide, image.width), min(y + high, image.height)
    if right <= left or bottom <= top:
        stop(f"that area lies outside the photo of {image.width} x {image.height} pixels")
    scale = 1600 / max(right - left, bottom - top)
    large = image.crop((left, top, right, bottom)).resize(
        (round((right - left) * scale), round((bottom - top) * scale)), Image.LANCZOS
    )
    layer = Image.new("RGBA", large.size)
    d = ImageDraw.Draw(layer)
    font = ImageFont.load_default(16)
    step = next(s * 10**m for m in range(6) for s in (1, 2, 5) if s * 10**m * scale >= 100)
    text = {"font": font, "fill": "white", "stroke_width": 2, "stroke_fill": "black"}
    for u in range(-(-left // step) * step, right, step):
        px = (u - left) * scale
        d.line([(px, 0), (px, large.height)], fill=(255, 255, 0, 110))
        if px >= 40:  # the figures of y are already on the left
            d.text((px + 3, 2), str(u), **text)
    for v in range(-(-top // step) * step, bottom, step):
        py = (v - top) * scale
        d.line([(0, py), (large.width, py)], fill=(255, 255, 0, 110))
        d.text((3, py + 2), str(v), **text)
    large.paste(layer, (0, 0), layer)
    large.save(out)
    print(f"Drawn in {out}")


# ---------- MEASUREMENT.yaml ----------


def numbers(value, count, where, empty=False):
    if not (
        isinstance(value, list)
        and len(value) == count
        and all((empty and v is None) or (type(v) in (int, float) and np.isfinite(v)) for v in value)
    ):
        stop(f"{where} must be a list of {count} numbers")
    return value


def number(value, where, at_least=None):
    numbers([value], 1, where)
    if at_least is not None and value < at_least:
        stop(f"{where} must be at least {at_least}")
    return value


def pair_with_sigma(value, where):
    numbers(value, 2, f"{where} (value and sigma)")
    if value[1] <= 0:
        stop(f"the sigma of {where} must be above 0")
    return tuple(value)


def check_fields(block, allowed, required, where):
    if not isinstance(block, dict):
        stop(f"{where} must be a block with fields")
    for field in block:
        if field not in allowed:
            stop(f'{where}: unknown field "{field}"')
    for field in required:
        if block.get(field) is None:
            stop(f'{where}: "{field}" is missing')


def year_number(value):
    """1970, "1970-06" and 1967-04-01: only the year counts."""
    if hasattr(value, "year"):  # YAML itself makes a date of 1967-04-01
        return value.year
    if isinstance(value, str):
        if not re.fullmatch(r"\d{4}(-\d\d){0,2}", value):
            stop("year must be a year or a date, such as 1970 or 1970-06")
        return int(value[:4])
    return number(value, "year")


def check_measurement(m):
    check_fields(m, FIELDS, ["photo", "subject", "distances"], "the measurement")
    if m.get("year") is not None:
        m["year"] = year_number(m["year"])
    numbers(m["subject"], 2, "subject")
    distances = m["distances"]
    if not isinstance(distances, list) or not distances:
        stop("distances must be a list of start distances in meters")
    for a in distances:
        number(a, "distances", 1)
    points, lines = m.get("points") or [], m.get("lines") or []
    if not isinstance(points, list) or not isinstance(lines, list):
        stop("points and lines must be lists")
    for kind, row, fields in (("point", points, POINT_FIELDS), ("line", lines, LINE_FIELDS)):
        for nr, w in enumerate(row, 1):
            where = f"{kind} {nr}"
            check_fields(w, fields, fields - {"margin", "check"}, where)
            where = f'{kind} "{w["name"]}"'
            if number(w["error"], f"{where}: error") <= 0:
                stop(f"{where}: error must be above 0")
            if not isinstance(w.get("check", False), bool):
                stop(f"{where}: check is true or false")
            number(w.get("margin", 0.1), f"{where}: margin", 0)
            if kind == "point":
                numbers(w["rd"], 2, f"{where}: rd")
                number(w["nap"], f"{where}: nap")
                if numbers(w["pixel"], 2, f"{where}: pixel", empty=True) == [None, None]:
                    stop(f"{where}: nothing is read off in pixel")
            else:
                numbers(w["from"], 3, f"{where}: from")
                numbers(w["to"], 3, f"{where}: to")
                if not isinstance(w["pixels"], list) or not w["pixels"]:
                    stop(f"{where}: pixels must be a list of pixels")
                for uv in w["pixels"]:
                    numbers(uv, 2, f"{where}: every pixel in pixels")
    return points, lines


def read_measurement(path):
    try:
        m = yaml.safe_load(Path(path).read_text())
    except OSError:
        stop(f"cannot read {path}")
    except yaml.YAMLError as e:
        stop(f"{path} is not valid YAML: {e}")
    points, lines = check_measurement(m)
    image = open_photo(m["photo"])
    wide, high = image.size
    longest = max(wide, high)
    cx, cy, sigma = numbers(m.get("center", [wide / 2, high / 2, 0.03 * wide]), 3, "center (x, y and sigma)")
    if sigma <= 0:
        stop("the sigma of center must be above 0")
    m["prior"] = {
        "eyeAboveGround": pair_with_sigma(m.get("eyeAboveGround", [1.6, 0.25]), "eyeAboveGround"),
        "focalLength": pair_with_sigma(m.get("focalLength", [1.2 * longest, 0.6 * longest]), "focalLength"),
        "cx": (cx, sigma),
        "cy": (cy, sigma),
        "roll": ROLL,
    }
    if m["prior"]["focalLength"][0] <= 0:
        stop("the focal length must be above 0")
    m["subjectMargin"] = number(m.get("subjectMargin", 0), "subjectMargin", 0)
    return m, points, lines, image
