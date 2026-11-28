"""Split a card-art sheet and checkpoint its individual candidates."""
import argparse
from pathlib import Path
import re
import shutil

from PIL import Image
from importlib import import_module

art = import_module("card-art")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sheet", type=Path)
    parser.add_argument("brief", type=Path, help="JSON with batch, rows, columns, prompt and cells")
    args = parser.parse_args()
    brief = art.load(args.brief)
    batch, rows, columns = (brief[key] for key in ("batch", "rows", "columns"))
    if not re.fullmatch(r"[a-z0-9_-]+", batch) or rows < 1 or columns < 1:
        parser.error("Invalid batch name or grid")
    cells = art.indexed(brief["cells"], "card_id")
    if len(cells) != rows * columns:
        parser.error("Supply all grid cells in row-major order")
    path = art.ART / "card-art-profiles.json"
    profiles = art.indexed(art.load(path), "card_id")
    rules = art.load(art.ART / "art-direction.json")
    dimensions = brief.get("candidate_size", rules["assets"]["runtime_candidate_px"])
    if not art.valid_candidate_size(dimensions, rules["assets"]):
        parser.error("Candidate size must follow the official 3:4 asset range")
    size = tuple(dimensions)
    master = art.ART / "masters" / f"{batch}.png"
    directory = art.ART / "candidates" / batch
    if directory.exists() or master.exists():
        parser.error("Batch already exists. Use a new batch name for revisions.")
    for card_id in cells:
        if not re.fullmatch(r"[a-z0-9_-]+", card_id) or card_id not in profiles:
            parser.error(f"Invalid card ID: {card_id}")
        if profiles[card_id]["status"] in art.REVIEWED:
            parser.error(f"Reviewed artwork is already recorded for {card_id}")
    with Image.open(args.sheet) as sheet:
        width, height = sheet.size
        scale = min(width // (columns * 3), height // (rows * 4))
        cell_w, cell_h = scale * 3, scale * 4
        excess_x, excess_y = width - columns * cell_w, height - rows * cell_h
        if (sheet.format != "PNG" or excess_x > columns * 4 or excess_y > rows * 4
                or cell_w < size[0] or cell_h < size[1]):
            parser.error("PNG grid must have 3:4 cells at least as large as the candidate")
        sheet.load()
        directory.mkdir(parents=True)
        master.parent.mkdir(exist_ok=True)
        shutil.copyfile(args.sheet, master)
        for index, (card_id, cell) in enumerate(cells.items()):
            y, x = divmod(index, columns)
            candidate = directory / f"{card_id}.webp"
            left = round((x + .5) * width / columns - cell_w / 2)
            top = round((y + .5) * height / rows - cell_h / 2)
            bounds = (left, top, left + cell_w, top + cell_h)
            crop = sheet.crop(bounds)
            crop.convert("RGB").resize(size, Image.Resampling.LANCZOS).save(
                candidate, "WEBP", quality=86, method=6)
            profile = profiles[card_id]
            revision = {k: profile.get(k) for k in (
                "status", "asset_paths", "hashes", "concept", "prompt", "qa_scores", "qa_evidence")}
            profile["revision_history"].append(revision)
            profile.update({k: v for k, v in cell.items() if k in (
                "concept", "action_story", "focal_subject", "background_subject", "style_family",
                "target_axes", "unique_traits", "palette", "camera", "hierarchy")})
            profile.update(
                prompt=brief["prompt"],
                generation_tool_and_parameters={"tool": brief["tool"], "batch": batch,
                                                "grid": [rows, columns], "cell": [y, x],
                                                "pixel_crop": list(bounds)},
                asset_paths={"master_sheet": str(master.relative_to(art.ART)),
                             "native_cell_size": [cell_w, cell_h],
                             "candidate": str(candidate.relative_to(art.ART)),
                             "candidate_size": dimensions},
                hashes={"candidate_sha256": art.audit_image(
                    candidate.relative_to(art.ART), size)[0]},
                status="generated", qa_scores=None, qa_evidence=None, observed_axes={})
    art.save(path, list(profiles.values()))


if __name__ == "__main__":
    main()
