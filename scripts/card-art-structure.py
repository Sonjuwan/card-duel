"""Rank whole-pool pairs by their spatial gradient and thumbnail structure."""
from importlib import import_module
import numpy as np
from PIL import Image, ImageOps

art = import_module("card-art")


def structure(image):
    gray = np.asarray(ImageOps.fit(image.convert("L"), (48, 48)),
                      dtype=np.float64) / 255
    dy, dx = np.gradient(gray)
    angles = np.minimum(7, ((np.arctan2(dy, dx) % np.pi) * (8 / np.pi)).astype(int))
    strengths = np.hypot(dx, dy)
    blocks = []
    for y in range(0, 48, 12):
        for x in range(0, 48, 12):
            area = np.s_[y:y+12, x:x+12]
            blocks.extend(np.bincount(angles[area].ravel(),
                                      weights=strengths[area].ravel(), minlength=8))
    shape = gray.reshape(8, 6, 8, 6).mean(axis=(1, 3)).ravel()
    shape -= shape.mean()
    blocks = np.asarray(blocks)
    features = np.r_[blocks / max(np.linalg.norm(blocks), 1e-10),
                     shape / max(np.linalg.norm(shape), 1e-10)]
    return features / max(np.linalg.norm(features), 1e-10)


def main():
    assets = art.load(art.ART / "art-manifest.json")
    ids = list(assets)
    rows = []
    for key in ids:
        with Image.open(art.ART / assets[key]["candidate"]) as candidate:
            rows.append(structure(candidate))
    if rows:
        vectors = np.stack(rows)
        scores = vectors @ vectors.T
        left, right = np.triu_indices(len(ids), 1)
        similarities = scores[left, right]
        ranks = np.argsort(similarities)[::-1][:60]
        pairs = [{"ids": [ids[left[i]], ids[right[i]]],
                  "structure_similarity": round(float(similarities[i]), 5)} for i in ranks]
    else:
        pairs = []
    art.save(art.ART / "reports" / "production-structure.json", {
        "method": "Cosine between spatial gradient histogram features and normalized square luminance thumbnails",
        "images": len(ids), "pairs": pairs,
    })


if __name__ == "__main__":
    main()
