"""Build a blind contact sheet at 32, 48 and 64px heights."""
import argparse
from importlib import import_module
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

art = import_module("card-art")
# Machado et al., full-severity deuteranopia transform in linear sRGB.
DEUTERANOPIA = (
    (.367322, .860646, -.227968),
    (.280085, .672501, .047413),
    (-.011820, .042940, .968881),
)


def srgb(linear):
    linear = max(0, min(1, linear))
    return round(255 * (12.92 * linear if linear < .0031308
                        else 1.055 * linear ** (1 / 2.4) - .055))


def deuteranopia(image):
    linear = [x / 3294.6 if x <= 10 else ((x / 255 + .055) / 1.055) ** 2.4
              for x in range(256)]
    result = image.copy()
    result.putdata([tuple(srgb(sum(weight * linear[channel] for weight, channel
                                    in zip(row, rgb))) for row in DEUTERANOPIA)
                    for rgb in list(image.getdata())])
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("ids", nargs="*", help="Defaults to every audited candidate")
    args = parser.parse_args()
    manifest = art.load(art.ART / "art-manifest.json")
    ids = args.ids or sorted(manifest)
    columns = min(8, len(ids))
    if not columns:
        parser.error("No audited candidates")
    rows = (len(ids) + columns - 1) // columns
    sheet = Image.new("RGB", (columns * 66, rows * 520), "#20232c")
    draw = ImageDraw.Draw(sheet)
    for index, card_id in enumerate(ids):
        y, x = divmod(index, columns)
        offset = y * 520 + 2
        draw.text((x * 66 + 8, offset + 2), str(index + 1), fill="white")
        with Image.open(art.ART / manifest[card_id]["candidate"]) as source:
            rgb = source.convert("RGB")
        for transform in (lambda image: image, lambda image: ImageOps.grayscale(image).convert("RGB"),
                          deuteranopia):
            offset += 20
            for height in (64, 48, 32):
                width = round(height * 3 / 4)
                portrait = rgb.resize((width, height), Image.Resampling.LANCZOS)
                sheet.paste(transform(portrait), (x * 66 + (66 - width) // 2, offset))
                offset += height + 2
    sheet.save(args.output)
    art.save(args.output.with_suffix(".json"), ids)


if __name__ == "__main__":
    main()
