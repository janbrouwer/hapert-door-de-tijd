# Makes pipeline/area.geojson: the boundary within which we collect open data.
# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0"]
# ///
"""The outer boundary is the locality Hapert from the BAG with about 50 m around it. The municipal boundary is the part of
the boundary of Hapert that is also the boundary of the municipality Bladel. Only the outer boundary is simplified, the boundaries themselves not.
The parcels go to raw/: landscape.py clips them to the outer boundary.
"""

import json
import time
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

from shapely import get_parts, line_merge, unary_union
from shapely.geometry import MultiPolygon, mapping, shape

RD = "http://www.opengis.net/def/crs/EPSG/0/28992"
PARCELS = "https://api.pdok.nl/kadaster/brk-kadastrale-kaart/ogc/v1/collections/perceel/items"
LOCALITIES = "https://api.pdok.nl/kadaster/bag/ogc/v2/collections/woonplaats/items"
MUNICIPALITIES = "https://api.pdok.nl/kadaster/brk-bestuurlijke-gebieden/ogc/v1/collections/gemeentegebied/items"
MUNICIPALITY = "GM1728"  # Bladel
STRIP = 50  # meters around Hapert, so that what lies on the boundary (like the Groote Beerze) is visible
INLET = 1000  # inlets in the outer boundary narrower than twice this are closed
ANGLE = 10  # the outer boundary may deviate this many meters to manage with fewer corner points
TOLERANCE = 0.01  # this far the boundary from the BAG and that of the municipality may lie apart to count as the same
ROOT = Path(__file__).resolve().parent.parent


def fetch_all(url, **filter):
    """Follows all next pages. Every error stops the script, so that a half result is never saved."""
    following = f"{url}?{urllib.parse.urlencode({'f': 'json', 'limit': 1000, 'crs': RD, **filter})}"
    places = {}
    while following:
        with urllib.request.urlopen(following, timeout=60) as response:
            page = json.load(response)
        for f in page["features"]:
            if f["id"] in places:
                raise SystemExit(f"Object {f['id']} came twice: paging through {url} is wrong")
            places[f["id"]] = f
        following = next((l["href"] for l in page["links"] if l["rel"] == "next"), None)
        time.sleep(0.2)
    if not places:
        raise SystemExit(f"Nothing found: {url} {filter}")
    return list(places.values())


today = date.today().isoformat()
locality = fetch_all(LOCALITIES, woonplaats="Hapert")
if len(locality) != 1:
    raise SystemExit(f"Expected one locality Hapert, got {len(locality)}")
hapert = shape(locality[0]["geometry"])

boundary = hapert.buffer(STRIP + INLET).buffer(-INLET).simplify(ANGLE)
if boundary.geom_type != "Polygon" or boundary.interiors:
    raise SystemExit("The outer boundary is not one face without holes: look at what is wrong with the locality Hapert")
if not boundary.covers(hapert.buffer(STRIP - ANGLE - 1)):
    raise SystemExit("The simplified outer boundary comes too close to Hapert")

parcels = fetch_all(PARCELS, bbox=",".join(map(str, boundary.bounds)), **{"bbox-crs": RD})
shapes = [v for v in (shape(p["geometry"]) for p in parcels) if v.intersects(boundary)]
merged = unary_union(shapes)
if (bare := boundary.difference(merged).area) > 1:
    raise SystemExit(f"{bare:.0f} m2 of the area has no parcel: find out whether parcels are missing")
if abs(sum(v.area for v in shapes) - merged.area) > 1:
    raise SystemExit("Parcels overlap each other")

municipalities = fetch_all(MUNICIPALITIES, identificatie=MUNICIPALITY)
if len(municipalities) != 1:
    raise SystemExit(f"Expected one municipality {MUNICIPALITY}, got {len(municipalities)}")
municipality = shape(municipalities[0]["geometry"])
if (outside := hapert.difference(municipality.buffer(TOLERANCE)).area) > 1:
    raise SystemExit(f"Hapert does not lie within the municipality {MUNICIPALITY}: {outside:.0f} m2 outside it")
municipal_boundary = line_merge(hapert.boundary.intersection(municipality.boundary.buffer(TOLERANCE)))
if not municipal_boundary.length > 0:
    raise SystemExit("Hapert shares no boundary with the municipality")


raw = ROOT / "raw" / "brk-percelen" / today
raw.mkdir(parents=True, exist_ok=True)
(raw / "percelen.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": parcels}))


def outline(feature, name, shaped, source, url, **size):
    properties = {"name": name, "source": source, "url": url, "retrieved": today, **size}
    return {"type": "Feature", "id": feature, "properties": properties, "geometry": mapping(shaped)}


area = {
    "type": "FeatureCollection",
    "crs": {"type": "name", "properties": {"name": "urn:ogc:def:crs:EPSG::28992"}},
    "features": [
        # The outer boundary comes first: old-maps.mjs reads the first face
        outline(
            "outer-boundary",
            f"Woonplaats Hapert met ongeveer {STRIP} m eromheen, vereenvoudigd",
            MultiPolygon([boundary]),
            "bag",
            LOCALITIES,
            km2=round(boundary.area / 1e6, 3),
        ),  # TEXT
        outline(
            "locality-hapert", "Woonplaats Hapert", hapert, "bag", LOCALITIES, km2=round(hapert.area / 1e6, 3)
        ),  # TEXT
        outline(
            "municipal-boundary",
            "Grens van Hapert die ook de grens van de gemeente Bladel is",
            municipal_boundary,  # TEXT
            "brk-bestuurlijke-gebieden",
            MUNICIPALITIES,
            km=round(municipal_boundary.length / 1e3, 3),
            tolerance=TOLERANCE,
        ),
    ],
}
(ROOT / "pipeline" / "area.geojson").write_text(json.dumps(area, ensure_ascii=False) + "\n")
print(
    f"{len(parcels)} parcels fetched, outer boundary {boundary.area / 1e6:.2f} km2, "
    f"municipal boundary {municipal_boundary.length:.0f} m in {len(get_parts(municipal_boundary))} piece(s)"
)
