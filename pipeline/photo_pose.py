# Computes where a photographer stood, from points and lines read off a photo.
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow", "pyyaml"]
# ///
"""Computes where a photographer stood, from points and lines read off a photo.

uv run pipeline/photo_pose.py corners X Y [RADIUS]            terrain level and corners of buildings around a place in RD
uv run pipeline/photo_pose.py corners "STREET NR" [RADIUS]    the same around an address
uv run pipeline/photo_pose.py crop PHOTO X Y WIDTH HEIGHT OUT.png   enlarged piece of a photo to read pixels from
uv run pipeline/photo_pose.py compute MEASUREMENT.yaml [--draw OUT.png]
uv run pipeline/photo_pose.py test                            checks the calculations themselves

The camera works as in src/photos/photo-pose.js. Only numpy for the calculations: scipy does not load on every Mac.
"""

import os
import sys

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")  # many small matrices: more threads make it slower

import numpy as np

from pose_camera import NEEDED, ROLL, Observations, axes, margin_of, project, search, spread
from pose_landscape import TerrainLevel, corners, height_text, merge_heights, roof_labels, stop
from pose_measurement import check_measurement, crop, read_measurement
from pose_output import assess, draw, draw_faces, marks, show_errors, viewpoint_block


def split(points, lines):
    """The readings that take part and the checks."""
    return tuple(
        Observations(
            [p for p in points if p.get("check", False) is c], [l for l in lines if l.get("check", False) is c]
        )
        for c in (False, True)
    )


def compute(path, out=None):
    measurement, points, lines, image = read_measurement(path)
    fitting, checking = split(points, lines)
    if fitting.count() < NEEDED:
        stop(
            f"too few readings to compute: {fitting.count()}, at least {NEEDED} are needed "
            "(a point counts for 2, a line pixel for 1 with at most 2 per line, checks do not count)"
        )
    ground = TerrainLevel()
    if ground(*measurement["subject"]) is None:
        stop("the subject lies outside the landscape in public/landscape/")

    outcomes = search(fitting, measurement, ground)
    q, cost = outcomes[0]
    Q = spread(fitting, q, measurement, ground)

    print(viewpoint_block(q, margin_of(Q, q, measurement["subjectMargin"]), image.size))
    print("Write certainty, text and provenance yourself: that is a judgement.")
    below = ground(q[0], q[1])
    if below is not None:
        print(f"\neye {q[2] - below:.2f} m above the terrain level, best outcome with cost {cost:.1f}")
    show_errors("Readings that take part", fitting, q, max(image.size))
    show_errors("Checks", checking, q, max(image.size), Q)
    if not checking.count():
        print("\nWARNING: no check")

    print("\nOther outcomes (lower cost fits better):" if outcomes[1:] else "\nNo other outcomes.")
    for p, c in outcomes[1:]:
        print(
            f"  cost {c:8.1f}  rd [{p[0]:.1f}, {p[1]:.1f}]  bearing {p[3]:.0f}  "
            f"{np.hypot(*(p[:2] - q[:2])):.1f} m from the best"
        )

    grounds = np.array([ground(x, y) or below or 0 for x, y in Q[:, :2]])
    for name, values, sigma in (
        ("eye height", Q[:, 2] - grounds, measurement["prior"]["eyeAboveGround"][1]),
        ("focal length", Q[:, 6], measurement["prior"]["focalLength"][1]),
        ("center x", Q[:, 7], measurement["prior"]["cx"][1]),
        ("center y", Q[:, 8], measurement["prior"]["cy"][1]),
    ):
        if np.std(values) > 0.7 * sigma:
            print(f"Note: {name} comes mostly from the prior knowledge and not from the photo.")
    if out:
        draw(out, image, measurement, q, lines, [(fitting, "lime"), (checking, "red")])
        print(f"\nDrawn in {out}")


# ---------- self check ----------


def test():
    flat = lambda x, y: 30.0
    # the same case as with axes() from src/photos/photo-pose.js, computed with node
    q = np.array([10, 20, 30.5, 225.64, 4, -3, 1578.5, 1004.1, 745.4])
    u, v, z = project(q, [[-5, 3, 33]])[0]
    assert np.allclose([u, v, z], [891.8310897899754, 675.7665722587403, 22.729522650083066]), (u, v, z)

    truth = np.array([146000, 375600, 31.6, 40, 3, -0.5, 1400, 1010, 760])
    right, _down, forward = axes(*truth[3:6])
    rng = np.random.default_rng(1)
    X = truth[:3] + 25 * forward + rng.uniform(-8, 8, (10, 3))
    points = [
        {"name": str(i), "rd": list(x[:2]), "nap": x[2], "pixel": list(uv), "error": 2}
        for i, (x, uv) in enumerate(zip(X, project(truth, X)[:, :2]))
    ]
    measurement = {
        "subject": list(X[:, :2].mean(0)),
        "distances": [15, 40],
        "prior": {
            "eyeAboveGround": (1.6, 0.25),
            "focalLength": (1500, 700),
            "cx": (1000, 60),
            "cy": (750, 60),
            "roll": ROLL,
        },
    }
    obs = Observations(points, [])
    q, _ = search(obs, measurement, flat)[0]
    # the prior knowledge pulls a little bit, with exact readings too
    assert np.all(np.abs(q - truth) < [0.3, 0.3, 0.1, 0.5, 0.5, 0.5, 15, 15, 15]), q - truth

    wrong = {**points[0], "name": "wrong", "pixel": [0, 0], "check": True}
    fitting, checking = split([*points, wrong], [])
    assert checking.count() == 2 and np.array_equal(search(fitting, measurement, flat)[0][0], q), "a check takes part"

    # with reading errors a good check gets no WARNING, one that lies 1.5 m wrong does
    noisy = [{**p, "pixel": list(np.array(p["pixel"]) + rng.normal(0, 2, 2))} for p in points]
    good, off = truth[:3] + 25 * forward + 6 * right, truth[:3] + 25 * forward - 6 * right
    checks = [
        {
            "name": name,
            "rd": list(x[:2]),
            "nap": x[2],
            "pixel": list(project(truth, x)[0, :2]),
            "error": 2,
            "check": True,
        }
        for name, x in (("good", good), ("off", off))
    ]
    checks[1]["rd"] = list(off[:2] + 1.5 * right[:2])
    fitting, checking = split([*noisy, *checks], [])
    outcomes = search(fitting, measurement, flat)
    Q = spread(fitting, outcomes[0][0], measurement, flat, 100)
    assert [row[4] for row in assess(checking, outcomes[0][0], Q)] == [False, True]
    assert all(p[6] > 0 for p, _ in outcomes) and (Q[:, 6] > 0).all(), "a negative focal length is no outcome"

    # a camera that is uncertain about the bearing makes a check weak
    bearings = [outcomes[0][0] + np.eye(9)[3] * d for d in (-2, -1, 0, 1, 2)]
    assert all(row[5] for row in assess(checking, outcomes[0][0], bearings))
    assert not any(row[5] for row in assess(checking, outcomes[0][0], [outcomes[0][0]] * 5))

    # the mill with a far house behind it: with a sigma from an earlier camera position the house dropped out unnoticed
    rows = [
        (10.951, 76.527, 39.74, 189.6, 129, 1.5, 0.15),
        (11.592, 76.596, 39.74, 206.2, 124, 1.5, 0.15),
        (13.146, 77.68, 39.74, 268.8, 123, 1.5, 0.15),
        (13.432, 78.258, 39.74, 288.4, 127, 1.5, 0.15),
        (13.565, 78.889, 39.74, 304, 132, 1.5, 0.15),
        (12.99, 76.424, 34.39, 239.8, 293.6, 2, 0.15),
        (13.137, 76.119, 32.35, 236.8, 373.8, 2.5, 0.15),
        (14.054, 77.068, 32.35, 288, 376.5, 2.5, 0.15),
        (14.262, 76.867, 30.34, 289.5, 455, 3, 0.3),
        (-33.61, 175.17, 34.71, 394.3, 429.5, 2, 0.4),
    ]
    mill = [
        {"name": str(i), "rd": [145600 + x, 375000 + y], "nap": z, "pixel": [u, v], "error": f, "margin": m}
        for i, (x, y, z, u, v, f, m) in enumerate(rows)
    ]
    measurement_mill = {
        "subject": [145611, 375079.1],
        "distances": [15, 25, 40],
        "prior": {
            "eyeAboveGround": (1.6, 0.25),
            "focalLength": (580.8, 290.4),
            "cx": (242, 14.52),
            "cy": (240, 14.52),
            "roll": ROLL,
        },
    }
    obs = Observations(mill, [])
    q_mill, _ = search(obs, measurement_mill, lambda x, y: 29.7)[0]
    assert np.hypot(*obs.errors(q_mill)[0][-1]) < 4, "the far house does not take part"

    # the margin of a line counts in the sigma and shifts the whole line at once
    line = {"name": "l", "from": list(X[0]), "to": list(X[1]), "pixels": [[0, 0], [1, 1]], "error": 2}
    obs = Observations([], [line, {**line, "margin": 1}])
    assert np.all(obs.line_sigma(truth) > 2) and obs.line_sigma(truth)[2] > 4 * obs.line_sigma(truth)[0]
    new = obs.shaken(rng)
    shift = new.start - obs.start
    assert np.allclose(shift, new.end - obs.end) and np.allclose(shift[0], shift[1])
    assert not np.allclose(shift[0], shift[2]) and not np.allclose(shift[0], 0)

    assert merge_heights([32.4, 29.0, 29.04, 32.45, 29.2]) == [29.02, 29.2, 32.425]

    # a gable roof with a bend on the south side, a strip of flat roof beside it, and apart a triangular roof face
    quad = lambda y1, z1, y2, z2: ("roof", [np.array([[0, y1, z1], [6, y1, z1], [6, y2, z2], [0, y2, z2]], float)])
    point3 = np.array([[20, 0, 3], [24, 0, 3], [22, 2, 5]], float)
    roof = roof_labels([quad(0, 3, 2, 4), quad(2, 4, 4, 6), quad(4, 6, 8, 3), quad(8, 3, 9, 3), ("roof", [point3])])
    assert roof[6, 0, 3] == {"eaves": {1}} and roof[6, 2, 4] == {"bend": {1, 2}} and roof[6, 4, 6] == {"ridge": {2, 3}}
    assert roof[6, 8, 3] == {"eaves": {3}, "edge of flat roof": {4}} and roof[22, 2, 5] == {"unclear": {5}}
    # a flat roof halfway up a sloped roof is a dormer, and in a very narrow roof face an edge says nothing
    hole = np.array([[2, 2, 5], [4, 2, 5], [4, 4, 7], [2, 4, 7]], float)
    roof = roof_labels([("roof", [quad(0, 3, 9, 12)[1][0], hole]), ("roof", [hole * [1, 1, 0] + [0, 0, 7]])])
    assert "eaves" not in roof[4, 4, 7] and roof[6, 0, 3] == {"eaves": {1}}
    assert roof_labels([quad(0, 3, 0.04, 3.04)])[6, 0, 3] == {"unclear": {1}}
    assert height_text([3.0], {"eaves": {3}, "unclear": {3, 5}}, 0, None) == "3.00 eaves (roof 3), unclear (roof 5)"
    assert height_text([0.0], {}, 0, 0.2) == "0.00 ground" and height_text([2.0], {}, 0, 0.2) == "2.00 wall"
    assert height_text([0.0], {}, 0, 0.73) == "0.00 bottom of the model, terrain level here 0.73"

    assert marks(101, False, False, 2000) == "  expected error too large"
    assert marks(100, False, False, 2000) == ""
    assert marks(101, True, False, 2000) == "  WARNING"
    assert marks(101, False, True, 2000) == "  weak check  expected error too large"

    # looking straight north: the edge of a far face disappears behind a face in front of it
    view = np.array([0, 0, 0, 0, 0, 0, 100, 100, 100.0])
    far = np.array([[-5, 20, -5], [5, 20, -5], [5, 20, 5], [-5, 20, 5]], float)
    near = far * [1, 0.5, 1]
    for order in ([far, near], [near, far]):
        layer, ids = draw_faces((200, 200), view, [("yellow", [r], 1 + (r is near)) for r in order], 1)
        assert ids.getpixel((100, 100)) == 2, "the number of the far face lies on top"
        assert layer.getpixel((75, 100))[3] == 0, "the far face shines through"
        assert layer.getpixel((50, 100))[3] == 255, "the edge of the near face is missing"

    assert margin_of(np.tile(q, (5, 1)), q, 20) >= 20
    try:
        check_measurement({"photo": "x", "year": 1, "subject": [0, 0], "distances": [5], "strange": 1})
    except SystemExit as e:
        assert "strange" in str(e)
    else:
        raise AssertionError("an unknown field is not refused")
    line = {"name": "eaves", "from": [0, 0, 3], "to": [9, 0, 3], "pixels": [[u, 5] for u in range(6)], "error": 2}
    assert Observations([], [line]).count() == 2, "six pixels on one line count as six readings"
    print("ok")


def number_from(text):
    try:
        value = float(text)
    except ValueError:
        stop(f'"{text}" is not a number')
    if not np.isfinite(value):
        stop(f'"{text}" is not a number')
    return value


def main(args):
    command, rest = (args[0], args[1:]) if args else (None, [])
    if command == "test" and not rest:
        test()
    elif command == "corners" and len(rest) in (1, 2) and not rest[0].replace(".", "").isdigit():
        corners(rest[0], *map(number_from, rest[1:]))
    elif command == "crop" and len(rest) == 6:
        x, y, wide, high = (round(number_from(a)) for a in rest[1:5])
        crop(rest[0], x, y, wide, high, rest[5])
    elif command == "corners" and len(rest) in (2, 3):
        corners((number_from(rest[0]), number_from(rest[1])), *map(number_from, rest[2:]))
    elif command == "compute" and (len(rest) == 1 or (len(rest) == 3 and rest[1] == "--draw")):
        compute(rest[0], rest[2] if len(rest) == 3 else None)
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
