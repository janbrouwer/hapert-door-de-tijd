# What compute of photo_pose.py shows: the viewpoint block, the errors per reading and the drawing on the photo.

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from pose_camera import project
from pose_landscape import all_points, buildings, midpoint

TOO_LARGE = 0.05  # of the longest side of the photo: with a larger expected error no WARNING says nothing


# ---------- output ----------


def viewpoint_block(q, margin, size):
    return "\n".join(
        [
            "viewpoint:",
            f"  rd: [{q[0]:.1f}, {q[1]:.1f}]",
            f"  margin: {margin:.1f}",
            f"  eyeHeight: {q[2]:.2f}",
            f"  bearing: {round(float(q[3]), 2) % 360:.2f}",
            f"  pitch: {q[4]:.2f}",
            f"  roll: {q[5]:.2f}",
            f"  size: [{size[0]}, {size[1]}]",
            f"  focalLength: {q[6]:.1f}",
            f"  center: [{q[7]:.1f}, {q[8]:.1f}]",
        ]
    )


def camera_spread(obs, q, Q):
    """How much each reading in pixels shifts over the recomputed cameras Q: (points (n, 2), line pixels (m,))."""
    base = obs.errors(q)[:2]
    every = [obs.errors(k)[:2] for k in Q]
    # 68th percentile instead of the standard deviation: a single derailed repeat may not hide anything
    return tuple(np.percentile(np.abs(np.array([a[i] for a in every]) - base[i]), 68, axis=0) for i in (0, 1))


def assess(obs, q, Q=None):
    """Per reading (name, error, in front of the camera, expected error, WARNING, weak). Q: count the uncertainty of the camera too.

    Weak: the uncertainty of the camera is more than 2 times that of the reading itself, so no WARNING proves little."""
    points, lines, depth = obs.errors(q)
    n, m = len(points), len(lines)
    point_s, line_s = camera_spread(obs, q, Q) if Q is not None else (np.zeros((n, 2)), np.zeros(m))
    rows = []  # (name, error, in front of the camera, own uncertainty, that of the camera)
    for name, e, z, sigma, s in zip(obs.names, points, depth, obs.sigma(q), point_s):
        was_read = np.isfinite(e)
        rows.append(
            (name, np.sqrt(np.nansum(e**2)), z > 0, sigma * np.sqrt(was_read.sum()), np.linalg.norm(s[was_read]))
        )
    front = (depth[n : n + m] > 0) & (depth[n + m :] > 0)
    rows += zip(obs.line_names, np.abs(lines), front, obs.line_sigma(q), line_s)
    result = []
    for name, e, v, own, camera in rows:
        expected = float(np.hypot(own, camera))
        result.append((name, float(e), bool(v), expected, bool(not v or e > 3 * expected), bool(camera > 2 * own)))
    return result


def marks(expected, warn, weak, longest):
    """What comes after a reading. longest: the longest side of the photo in pixels."""
    too_large = expected > TOO_LARGE * longest and not warn
    return "  WARNING" * warn + "  weak check" * weak + "  expected error too large" * too_large


def show_errors(title, obs, q, longest, Q=None):
    rows = assess(obs, q, Q)
    if not rows:
        return
    print(f"\n{title}, error in pixels:")
    for name, e, front, expected, warn, weak in rows:
        mark = marks(expected, warn, weak, longest)
        print(
            f"  {e:7.1f}  (expected {expected:.1f})  {name}{mark}"
            if front
            else f"        -  {name}: lies behind the camera{mark}"
        )
    good = [e for _, e, front, *_ in rows if front]
    if good:
        print(f"  median {np.median(good):.1f}, largest {max(good):.1f}")


def draw_faces(size, q, faces, scale):
    """From [(color, rings, number)] a transparent layer with the edges and an image with per pixel the visible number.

    Drawn from far to near, so that hidden faces drop out."""
    layer, ids = Image.new("RGBA", size), Image.new("I", size)
    d, dn = ImageDraw.Draw(layer), ImageDraw.Draw(ids)
    projected = [(color, [project(q, r) for r in rings], nr) for color, rings, nr in faces]
    visible = [v for v in projected if all((U[:, 2] > 0.3).all() for U in v[1])]
    # shortcut: order by mean depth; with large faces that cross each other a depth buffer is needed
    for color, rings, nr in sorted(visible, key=lambda v: -np.mean(v[1][0][:, 2])):
        edges = [[tuple(p) for p in U[:, :2] * scale] for U in rings]
        d.polygon(edges[0], fill=(0, 0, 0, 0))
        dn.polygon(edges[0], fill=nr)
        for edge in edges:
            d.line([*edge, edge[0]], fill=color, width=2)
    return layer, ids


def put_names(d, ids, names, free):
    """Puts names[number] at the top of the visible part of that building. free: boxes that nothing may cover."""
    font = ImageFont.load_default(16)
    face = np.array(ids)
    for nr in np.unique(face[face > 0]):
        ys, xs = np.nonzero(face == nr)
        if np.ptp(xs) < 25:  # that narrow no house can be recognised in it
            continue
        half = d.textlength(names[nr], font=font) / 2 + 2
        x = np.clip(np.median(xs[ys == ys.min()]), half, ids.width - half)  # fully readable at the edge too
        y = min(ys.min(), ids.height - 24)
        l, b, r, o = d.textbbox((x, y + 3), names[nr], font=font, anchor="ma", stroke_width=2)
        shift = next(
            (
                s
                for s in (0, 18, -20, 36, -38, 54)
                if not any(l < R and r > L and b + s < O and o + s > B for L, B, R, O in free)
            ),
            0,
        )
        d.text((x, y + 3 + shift), names[nr], font=font, anchor="ma", fill="white", stroke_width=2, stroke_fill="black")
        free.append((l, b + shift, r, o + shift))


def draw(out, image, measurement, q, measurement_lines, observations):
    scale = max(1.0, 1600 / max(image.size))
    large = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
    year = measurement.get("year")
    # in the year of demolition it is still there; without a year only what stands now counts
    standing = [(p, v) for p, v in buildings() if v and (p["to"] is None or (year is not None and p["to"] >= year))]
    # the building of the subject always counts: the year of construction in the BAG is often wrong for old buildings
    subject = min(standing, key=lambda t: np.hypot(*(midpoint(t[1]) - measurement["subject"])))[0]["id"]
    faces_in_view, names = [], {}
    for nr, (p, faces) in enumerate(standing, 1):
        if year is not None and p["from"] > year and p["id"] != subject:
            continue
        every = all_points(faces)
        if not ((np.hypot(*(every[:, :2] - q[:2]).T) <= 300) & (project(q, every)[:, 2] > 0.3)).any():
            continue
        names[nr] = p["id"][-4:]  # corners names the whole BAG number
        faces_in_view += [("yellow" if kind == "roof" else "orange", rings, nr) for kind, rings in faces]
    layer, ids = draw_faces(large.size, q, faces_in_view, scale)
    large.paste(layer, (0, 0), layer)
    d = ImageDraw.Draw(large)
    for l in measurement_lines:
        U = project(q, np.array([l["from"], l["to"]], float))
        if (U[:, 2] > 0.3).all():
            d.line([tuple(p) for p in U[:, :2] * scale], fill="cyan", width=2)
    read_off = []
    for obs, color in observations:
        for u, v in np.vstack([obs.uv, obs.w]) * scale:
            if np.isfinite(u) and np.isfinite(v):
                d.ellipse([u - 6, v - 6, u + 6, v + 6], outline=color, width=2)
                read_off.append((u - 6, v - 6, u + 6, v + 6))
    put_names(d, ids, names, read_off)
    large.save(out)
