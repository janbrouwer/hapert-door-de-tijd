# Makes the thumbnails in public/images/thumbnails/ for the cards in the story row.
# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow==12.3.0"]  # pinned: another version changes every thumbnail
# ///
from hashlib import sha1
from pathlib import Path

from PIL import Image, ImageOps, PngImagePlugin

SOURCE = Path(__file__).resolve().parent.parent / "public" / "images"
TARGET = SOURCE / "thumbnails"
SHORTEST = 260  # the shortest side: the panel in the row is 52 x 86 points, three times as many on a sharp screen

TARGET.mkdir(exist_ok=True)
images = [f for f in sorted(SOURCE.iterdir()) if f.is_file() and not f.name.startswith(".")]
for f in images:
    with Image.open(f) as source:
        image = ImageOps.exif_transpose(source)
        scale = min(1, SHORTEST / min(image.size))
        small = image.resize([round(z * scale) for z in image.size], Image.Resampling.LANCZOS)
        # The hash of the image: that is how the check sees that a cropped or blurred image needs a new thumbnail
        mark = sha1(f.read_bytes()).hexdigest()
        # The name decides: some scans are called .jpg but are a PNG, and those would stay ten times as large
        if f.suffix.lower() in (".jpg", ".jpeg"):
            small.convert("RGB").save(
                TARGET / f.name,
                "JPEG",
                quality=75,
                optimize=True,
                progressive=True,
                icc_profile=source.info.get("icc_profile"),
                comment=mark,
            )
        else:
            text = PngImagePlugin.PngInfo()
            text.add_text("bron", mark)  # the key in the committed thumbnails
            small.save(TARGET / f.name, optimize=True, pnginfo=text)
for f in TARGET.iterdir():
    if not (SOURCE / f.name).is_file():
        f.unlink()
print(f"{len(images)} thumbnails in {TARGET.relative_to(SOURCE.parent.parent)}")
