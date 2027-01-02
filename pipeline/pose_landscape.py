# The landscape of the viewer (terrain level, buildings, roof faces, addresses) and the corners command of photo_pose.py; also ROOT and stop.

import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
LANDSCAPE = ROOT / "public" / "landscape"

FLAT = np.tan(np.radians(5))  # a roof face that slopes less is flat


def stop(text):
    raise SystemExit(f"Error: {text}")


# ---------- landscape ----------


def read_json(name):
    return json.loads((LANDSCAPE / name).read_text())


class TerrainLevel(dict):
    """The height of the finest cells, read per cell when needed."""

    def __init__(self):
        super().__init__()
        meta = read_json("meta.json")
        self.origin = np.array(meta["origin"], float)
        self.level = meta.get("minLevel", 0)
        self.cell = 100 * 2**self.level

    def __missing__(self, key):
        path = LANDSCAPE / str(self.level) / str(key[0]) / f"{key[1]}.height"
        self[key] = np.fromfile(path, "<i2").reshape(203, 203) / 100 if path.exists() else None
        return self[key]

    def __call__(self, x, y):
        """Terrain level in m NAP at RD x y, or None outside the landscape."""
        rd = np.array([x, y]) - self.origin
        i, j = (rd // self.cell).astype(int)
        cell = self[int(i), int(j)]
        if cell is None:
            return None
        u, v = (rd - np.array([i, j]) * self.cell) / (self.cell / 200)
        a, b = min(int(u), 199), min(int(v), 199)
        du, dv = u - a, v - b
        h = cell[b + 1 : b + 3, a + 1 : a + 3]  # row 0 is the southernmost, with a row of the neighbouring cell around
        return float((h[0, 0] * (1 - du) + h[0, 1] * du) * (1 - dv) + (h[1, 0] * (1 - du) + h[1, 1] * du) * dv)


def buildings():
    """Every building with its faces in RD x, y and m NAP."""
    origin = read_json("meta.json")["origin"]
    for p in read_json("buildings.json"):
        add = np.array(
            [*origin, p["groundLevel"]], float
        )  # z in the file is the height above the terrain level of the building
        yield p, [(kind, [np.array(r, float) + add for r in rings]) for kind, *rings in p["faces"]]


def all_points(faces):
    return np.vstack([r for _, rings in faces for r in rings])


def midpoint(faces):
    every = all_points(faces)[:, :2]
    return (every.min(0) + every.max(0)) / 2


def group_heights(heights):
    """Heights less than 0.1 m above the lowest of a group belong to that group."""
    groups = []
    for h in sorted(heights):
        if groups and h - groups[-1][0] < 0.1:
            groups[-1].append(h)
        else:
            groups.append([h])
    return groups


def merge_heights(heights):
    """Every group becomes one height: the mean."""
    return [round(float(np.mean(g)), 3) for g in group_heights(heights)]


def in_face(point, rings):
    """Does point lie in the face, seen from above? A hole does not count."""
    x, y = point
    a = np.vstack([r[:, :2] for r in rings])
    b = np.vstack([np.roll(r[:, :2], -1, axis=0) for r in rings])
    crosses = (a[:, 1] > y) != (b[:, 1] > y)
    a, b = a[crosses], b[crosses]
    return np.sum(x < a[:, 0] + (y - a[:, 1]) / (b[:, 1] - a[:, 1]) * (b[:, 0] - a[:, 0])) % 2 == 1


def roof_labels(faces):
    """{(x, y, z): {what the point is on a roof face: numbers of those faces}}. The roof faces count from 1."""
    roofs = []
    for rings in (rings for kind, rings in faces if kind == "roof"):
        every = np.vstack(rings)
        center = every.mean(0)
        a, b, c = np.linalg.lstsq(np.c_[every[:, :2] - center[:2], np.ones(len(every))], every[:, 2], rcond=None)[0]
        pitch = np.array([a, b])  # points up
        roofs.append((rings, pitch, lambda xy, h=pitch, m=center[:2], c=c: float((xy - m) @ h + c)))

    result = {}
    for nr, (rings, pitch, _) in enumerate(roofs, 1):
        flat = np.hypot(*pitch) < FLAT
        lowest = np.vstack(rings)[:, 2].min()
        corner = {}
        for ring in rings:
            for p1, p2 in zip(ring, np.roll(ring, -1, axis=0)):
                for p in (p1, p2):
                    corner.setdefault(tuple(p.round(2).tolist()), set())
                length = np.hypot(*(p2 - p1)[:2])
                if flat or length < 0.5 or abs(p2[2] - p1[2]) > 0.05 * length:
                    continue
                center = (p1 + p2) / 2
                outside = np.array([p1[1] - p2[1], p2[0] - p1[0]]) / length
                left, right = (in_face(center[:2] + 0.05 * side * outside, rings) for side in (1, -1))
                if left == right:  # too narrow to see on which side the face lies
                    continue
                if left:
                    outside = -outside
                top = pitch @ outside > 0  # the face lies below this edge
                beside = center[:2] + 0.05 * outside
                neighbors = [
                    (height(beside) - center[2], h @ outside)
                    for j, (r, h, height) in enumerate(roofs, 1)
                    if j != nr and in_face(beside, r)
                ]
                difference, further = min(neighbors, key=lambda t: abs(t[0]), default=(None, None))
                equal = difference is not None and abs(difference) <= 0.3
                if top:
                    label = None if not equal or abs(further) < FLAT else "ridge" if further < 0 else "bend"
                elif equal and further < -FLAT:
                    label = "bend"
                elif equal:
                    # higher on the face a flat roof beside it is often a dormer, not a strip along the eaves
                    label = "eaves" if further <= FLAT and center[2] < lowest + 0.3 else None
                else:
                    label = "eaves" if difference is None or difference < 0 else None
                if label:
                    for p in (p1, p2):
                        corner[tuple(p.round(2).tolist())].add(label)
        for point, labels in corner.items():
            for label in {"edge of flat roof"} if flat else labels or {"unclear"}:
                result.setdefault(point, {}).setdefault(label, set()).add(nr)
    return result


def height_text(zs, labels, base, terrain_level):
    """One height from a group with what it is. base: the bottom of the model."""
    z = merge_heights(zs)[0]
    if labels:
        known = set().union(*(nrs for label, nrs in labels.items() if label != "unclear"))
        remaining = {label: nrs - known if label == "unclear" else nrs for label, nrs in labels.items()}
        what = ", ".join(
            f"{label} (roof {', '.join(map(str, sorted(nrs)))})"
            for label, nrs in sorted(remaining.items(), key=lambda t: (min(t[1], default=0), t[0]))
            if nrs
        )
    elif abs(z - base) >= 0.1:
        what = "wall"
    elif terrain_level is not None and abs(terrain_level - base) > 0.3:
        what = f"bottom of the model, terrain level here {terrain_level:.2f}"
    else:
        what = "ground"
    return f"{z:.2f} {what}"


def find_address(address, addresses):
    """The midpoint of the building with this address."""
    found = {
        building: a for building, row in addresses.items() for a in row if a["address"].casefold() == address.casefold()
    }
    if not found:
        stop(f'the address "{address}" is not in public/landscape/addresses.json')
    centers = {p["id"]: midpoint(v) for p, v in buildings() if p["id"] in found and v}
    if len(found) > 1:
        rows = [
            f"  {a['locality']}: building {building}"
            + (" (withdrawn)" if a.get("withdrawn") else "")
            + (f", rd {centers[building][0]:.1f} {centers[building][1]:.1f}" if building in centers else "")
            for building, a in found.items()
        ]
        stop(
            f'more buildings with the address "{address}", give the X and Y of the building you mean:\n'
            + "\n".join(rows)
        )
    if not centers:
        stop(f'the building of "{address}" has no model in public/landscape/buildings.json')
    return next(iter(centers.values()))


def corners(position, radius=60.0):
    """position: (x, y) in RD or an address."""
    addresses = read_json("addresses.json")
    center = find_address(position, addresses) if isinstance(position, str) else np.array(position, float)
    terrain_level = TerrainLevel()
    ground = terrain_level(*center)
    if ground is None:
        stop("that place lies outside the landscape in public/landscape/")
    print(f"rd [{center[0]:.1f}, {center[1]:.1f}]  terrain level: {ground:.2f} m NAP")
    print(
        "Points of a building with the same roof number lie on the same roof face. "
        "Unclear: from the 3D map it cannot be made out whether it is a ridge, bend or eaves."
    )
    near = []
    for p, faces in buildings():
        # coarse on the midpoint first, otherwise every face of thousands of buildings is converted
        if faces and np.hypot(*(all_points(faces)[:, :2] - center).T).min() <= radius:
            near.append((float(np.hypot(*(midpoint(faces) - center))), p, faces))
    for distance, p, faces in sorted(near, key=lambda t: t[0]):
        names = ", ".join(f"{a['address']} {a['locality']}" for a in addresses.get(p["id"], []))
        print(
            f"\nbuilding {p['id']}  from {p['from']}  to {p['to']}  at {distance:.0f} m"
            + (f"  {names}" if names else "")
        )
        roof = roof_labels(faces)
        heights = {}
        for x, y, z in all_points(faces).round(2).tolist():
            heights.setdefault((x, y), []).append(z)
        for (x, y), zs in sorted(heights.items()):
            texts = []
            for group in group_heights(zs):
                labels = {}
                for z in group:
                    for label, nrs in roof.get((x, y, z), {}).items():
                        labels.setdefault(label, set()).update(nrs)
                texts.append(height_text(group, labels, p["groundLevel"], terrain_level(x, y)))
            print(f"  rd [{x:.2f}, {y:.2f}]  nap " + "; ".join(texts))
