"""Record visual review signals without assigning subjective quality scores."""
from importlib import import_module

from PIL import Image, ImageFilter, ImageOps, ImageStat

art = import_module("card-art")


def contrast(image):
    return round(ImageStat.Stat(image).stddev[0], 2)


def review_signals(image):
    gray = ImageOps.grayscale(image)
    thumbnails = {str(height): contrast(gray.resize((height * 3 // 4, height)))
                  for height in (32, 48, 64)}
    width, height = gray.size
    center = gray.crop((width // 8, height // 8, 7 * width // 8, 7 * height // 8))
    edges = center.filter(ImageFilter.FIND_EDGES).crop((2, 2, center.width - 2, center.height - 2))
    return {"grayscale_stddev": thumbnails,
            "central_edge_intensity": round(ImageStat.Stat(edges).mean[0], 2),
            "square_crop_stddev": contrast(ImageOps.fit(gray, (64, 64)))}


def main():
    manifest = art.load(art.ART / "art-manifest.json")
    data = {}
    for card_id, asset in manifest.items():
        with Image.open(art.ART / asset["candidate"]) as image:
            data[card_id] = review_signals(image)
    art.save(art.ART / "reports" / "production-technical.json", data)


if __name__ == "__main__":
    main()
