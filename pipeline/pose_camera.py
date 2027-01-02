# The camera and the computing for photo_pose.py: from readings on a photo to the place of the photographer. Only numpy: scipy does not load on every Mac.

import copy

import numpy as np

# The camera q: x and y in RD, eye in m NAP, bearing, pitch and roll in degrees, focal length and center in pixels
SCALE = np.array([10, 10, 1, 5, 2, 1, 0.2, 20, 20.0])  # about how large a step in each unknown is
NEEDED = 6  # readings: that much freedom the position and the viewing direction have together
ROLL = (0.0, 2.0)  # degrees: a photographer holds the camera about level

REPEATS = 4000  # times computing again with redrawn readings: with fewer the margin depends on chance
SEED = 0
SIGMA_ROUNDS = 10  # at most this often adjusting the sigma to the new position of the camera


# ---------- camera ----------


def axes(bearing, pitch, roll):
    """right, down and forward, each [east, north, up]. Equal to axes() in src/photos/photo-pose.js."""
    b, h, q = np.radians([bearing, pitch, roll])
    forward = np.array([np.sin(b) * np.cos(h), np.cos(b) * np.cos(h), np.sin(h)])
    r0 = np.array([np.cos(b), -np.sin(b), 0])
    d0 = np.cross(forward, r0)
    return np.cos(q) * r0 + np.sin(q) * d0, np.cos(q) * d0 - np.sin(q) * r0, forward


def project(q, points):
    """RD and NAP (n, 3) to pixels and depth (n, 3)."""
    right, down, forward = axes(*q[3:6])
    d = np.atleast_2d(points) - q[:3]
    z = d @ forward
    safe = np.where(np.abs(z) < 1e-6, 1e-6, z)
    return np.c_[q[7] + q[6] * (d @ right) / safe, q[8] + q[6] * (d @ down) / safe, z]


# ---------- computing ----------


def least_squares(f, z, k=1.5, rounds=200, small=1e-7):
    """Damped Gauss-Newton that lets outliers count less (soft L1). Gives (z, cost)."""

    def residuals(z):
        return np.nan_to_num(f(z), nan=1e6, posinf=1e6, neginf=-1e6)

    def cost(r):
        return float(2 * k * k * np.sum(np.sqrt(1 + (r / k) ** 2) - 1))

    r = residuals(z)
    c = cost(r)
    damping = 1e-2
    steps = np.eye(len(z)) * 1e-6
    for _ in range(rounds):
        jacobian = np.array([(residuals(z + h) - r) / 1e-6 for h in steps]).T
        w = 1 / np.sqrt(1 + (r / k) ** 2)
        a = jacobian.T @ (w[:, None] * jacobian)
        b = jacobian.T @ (w * r)
        for _ in range(12):
            y = z - np.linalg.solve(a + damping * np.diag(np.diag(a) + 1e-9), b)
            ry = residuals(y)
            cy = cost(ry)
            if cy <= c:
                break
            damping *= 4
        else:
            break
        ready = c - cy < small * (1 + c)
        z, r, c = y, ry, cy
        damping = max(damping / 5, 1e-10)
        if ready:
            break
    return z, c


class Observations:
    """The points and line pixels of a measurement as matrices, so that everything is projected at once."""

    def __init__(self, points, lines):
        self.names = [p["name"] for p in points]
        self.X = np.array([[*p["rd"], p["nap"]] for p in points], float).reshape(-1, 3)
        self.uv = np.array([[np.nan if t is None else t for t in p["pixel"]] for p in points], float).reshape(-1, 2)
        self.error = np.array([p["error"] for p in points], float)
        self.margin = np.array([p.get("margin", 0.1) for p in points], float)
        pixels = [(l, uv) for l in lines for uv in l["pixels"]]
        self.line_names = [l["name"] for l, _ in pixels]
        self.start = np.array([l["from"] for l, _ in pixels], float).reshape(-1, 3)
        self.end = np.array([l["to"] for l, _ in pixels], float).reshape(-1, 3)
        self.w = np.array([uv for _, uv in pixels], float).reshape(-1, 2)
        self.line_error = np.array([l["error"] for l, _ in pixels], float)
        self.line_margin = np.array([l.get("margin", 0.1) for l, _ in pixels], float)
        self.line_nr = np.array([nr for nr, l in enumerate(lines) for _ in l["pixels"]], int)

    def count(self):
        # a line fixes at most two things, however many pixels you read off it
        _, per_line = np.unique(np.c_[self.start, self.end], axis=0, return_counts=True)
        return int(np.isfinite(self.uv).sum() + np.minimum(per_line, 2).sum())

    def errors(self, q):
        """In pixels: (points (n, 2) with nan where not read off, line pixels (m,), depth of every point used)."""
        n, m = len(self.X), len(self.w)
        U = project(q, np.vstack([self.X, self.start, self.end]))
        a, b = U[n : n + m, :2], U[n + m :, :2]
        d = b - a
        d = d / (np.hypot(*d.T)[:, None] + 1e-12)
        w = self.w - a
        return U[:n, :2] - self.uv, d[:, 0] * w[:, 1] - d[:, 1] * w[:, 0], U[:, 2]

    def sigma(self, q):
        """How far off a point may be: the reading error together with the margin of the point itself, at that distance in pixels."""
        distance = np.maximum(np.linalg.norm(self.X - q[:3], axis=1), 1)
        return np.hypot(self.error, self.margin * q[6] / distance)

    def line_sigma(self, q):
        """Like sigma, per line pixel, at the distance of the nearest end of the line."""
        end = np.minimum(np.linalg.norm(self.start - q[:3], axis=1), np.linalg.norm(self.end - q[:3], axis=1))
        return np.hypot(self.line_error, self.line_margin * q[6] / np.maximum(end, 1))

    def shaken(self, rng):
        """Redrawn readings and points, for the spread."""
        new = copy.copy(self)
        new.uv = self.uv + rng.normal(0, 1, self.uv.shape) * self.error[:, None]
        new.X = self.X + rng.normal(0, 1, self.X.shape) * self.margin[:, None]
        new.w = self.w + rng.normal(0, 1, self.w.shape) * self.line_error[:, None]
        # one shift per line, not per pixel
        shift = (rng.normal(0, 1, (self.line_nr.max(initial=-1) + 1, 3))[self.line_nr]) * self.line_margin[:, None]
        new.start, new.end = self.start + shift, self.end + shift
        return new


def to_q(z):
    """The focal length is solved as a logarithm: that keeps it above 0, otherwise the mirror image fits too."""
    q = z * SCALE
    q[6] = np.exp(np.clip(q[6], 0, 20))
    return q


def solve(obs, start, prior, ground, small=1e-7):
    """prior: {name: (value, sigma)} for eyeAboveGround (above the terrain level), focalLength, cx, cy and roll. Gives (q, cost)."""
    elsewhere = ground(*start[:2])
    elsewhere = start[2] - prior["eyeAboveGround"][0] if elsewhere is None else elsewhere

    def residuals(z, sigma, line_sigma):
        q = to_q(z)
        points, lines, depth = obs.errors(q)
        below = ground(q[0], q[1])
        values = {
            "eyeAboveGround": q[2] - (elsewhere if below is None else below),
            "focalLength": q[6],
            "cx": q[7],
            "cy": q[8],
            "roll": q[5],
        }
        return np.r_[
            np.nan_to_num((points / sigma[:, None]).ravel(), nan=0.0),
            lines / line_sigma,
            np.maximum(0.5 - depth, 0) * 50,  # everything that was read off lies in front of the camera
            [(values[name] - m) / s for name, (m, s) in prior.items()],
        ]

    def sigmas(z):
        q = to_q(z)
        return obs.sigma(q), obs.line_sigma(q)

    z = np.array(start, float)
    z[6] = np.log(z[6])
    z /= SCALE
    sigma = sigmas(z)
    for _ in range(SIGMA_ROUNDS):  # fixed per round, otherwise stretching the focal length pays off
        z = least_squares(lambda z, sigma=sigma: residuals(z, *sigma), z, small=small)[0]
        previous, sigma = sigma, sigmas(z)
        if all(np.allclose(now, was, rtol=0.05, atol=0) for now, was in zip(sigma, previous)):
            break
    # the cost with the sigma of where the camera is now: otherwise a point that no longer fits does not count
    c = least_squares(lambda z: residuals(z, *sigma), z, rounds=0)[1]
    q = to_q(z)
    q[3] %= 360
    return q, c


def turn(a, b):
    return abs((a - b + 180) % 360 - 180)


def search(obs, measurement, ground):
    """Starts everywhere around the subject and gives all different outcomes, the best first."""
    prior = measurement["prior"]
    outcomes = []
    for bearing in range(0, 360, 30):
        b = np.radians(bearing)
        for distance in measurement["distances"]:
            x, y = np.array(measurement["subject"]) - distance * np.array([np.sin(b), np.cos(b)])
            below = ground(x, y)
            below = ground(*measurement["subject"]) if below is None else below
            start = np.array(
                [
                    x,
                    y,
                    below + prior["eyeAboveGround"][0],
                    bearing,
                    0,
                    0,
                    prior["focalLength"][0],
                    prior["cx"][0],
                    prior["cy"][0],
                ],
                float,
            )
            outcomes.append(solve(obs, start, prior, ground))
    different = []
    for q, c in sorted(outcomes, key=lambda t: t[1]):
        if all(np.hypot(*(q[:2] - p[:2])) > 2 or turn(q[3], p[3]) > 5 for p, _ in different):
            different.append((q, c))
    return different


def spread(obs, q, measurement, ground, times=REPEATS):
    rng = np.random.default_rng(SEED)
    Q = []
    for _ in range(times):
        prior = {name: (m + rng.normal(0, s), s) for name, (m, s) in measurement["prior"].items()}
        # starts at the best outcome already, so computing coarser is possible: the same margin in much less time
        Q.append(solve(obs.shaken(rng), q, prior, ground, small=1e-4)[0])
    return np.array(Q)


def margin_of(Q, q, subject_margin):
    """95 percent distance. The subjectMargin shifts all points and so the camera too: apart from the rest, so add squared."""
    return float(np.hypot(np.percentile(np.hypot(*(Q[:, :2] - q[:2]).T), 95), subject_margin))
