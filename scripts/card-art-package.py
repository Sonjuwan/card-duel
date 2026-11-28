"""Export a self-contained and auditable T1100 illustration bundle."""
import argparse
from hashlib import sha256
from importlib import import_module
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

art = import_module("card-art")


def json_bytes(data):
    return (json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--checkpoint", action="store_true",
                        help="Export partial results with a list of missing/unapproved IDs")
    parser.add_argument("--exclude-source-media", action="store_true",
                        help="Package delivery WebPs while leaving master sheets and revisions in the source repository")
    args = parser.parse_args()
    rules = art.load(art.ART / "art-direction.json")
    design = art.load(art.ART / "card-design.json")
    cards = art.indexed(design["cards"], "id")
    profiles = art.indexed(art.load(art.ART / "card-art-profiles.json"), "card_id")
    candidates = art.load(art.ART / "art-manifest.json")
    audit = art.load(art.ART / "reports/art-only-audit.json")
    if audit["design_version"] != design["version"] or audit["asset_errors"]:
        parser.error("Refresh a clean art-only audit before packaging")
    missing, unapproved, mapping = [], [], {}
    for card_id, card in cards.items():
        if not re.fullmatch(r"[a-z0-9_-]+", card_id):
            parser.error(f"Invalid image ID: {card_id}")
        profile = profiles.get(card_id, {})
        if profile.get("source_fingerprint") != art.fingerprint(card):
            parser.error(f"Stale profile for {card_id}")
        asset = candidates.get(card_id)
        if not asset:
            missing.append(card_id)
            continue
        if (profile.get("hashes") or {}).get("candidate_sha256") != asset["sha256"]:
            parser.error(f"Stale candidate manifest for {card_id}")
        qa = profile.get("qa_scores") or {}
        evidence = profile.get("qa_evidence") or {}
        approved = (
            profile.get("status") in art.REVIEWED
            and qa.keys() == rules["qa"]["weights"].keys()
            and all(type(qa[key]) in (int, float) and 0 <= qa[key] <= maximum
                    for key, maximum in rules["qa"]["weights"].items())
            and sum(qa.values()) >= rules["qa"]["provisional_pass_score"]
            and evidence.get("fatal_failures") == []
            and evidence.get("art_checks")
        )
        if not approved:
            unapproved.append(card_id)
        mapping[card_id] = {"path": f"images/{card_id}.webp", "size": asset["size"],
                            "sha256": asset["sha256"], "qa_approved": bool(approved)}
    if (missing or unapproved) and not args.checkpoint:
        parser.error(f"Final package requires full approval: {len(missing)} missing and "
                     f"{len(unapproved)} awaiting approval")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=args.output.parent, delete=False) as temporary:
        temporary_path = Path(temporary.name)
    try:
        with ZipFile(temporary_path, "w", ZIP_DEFLATED) as archive:
            production_report = art.ART / "reports" / "T1100-PRODUCTION.md"
            if production_report.is_file():
                archive.write(production_report, "README.md")
            for card_id, asset in mapping.items():
                path = (art.ART / candidates[card_id]["candidate"]).resolve()
                if not path.is_relative_to(art.ART):
                    raise ValueError(f"Image path escapes art directory for {card_id}")
                data = path.read_bytes()
                if sha256(data).hexdigest() != asset["sha256"]:
                    raise ValueError(f"Image bytes changed for {card_id}")
                archive.writestr(asset["path"], data, compress_type=ZIP_STORED)
            archive.writestr("art/image-mapping.json", json_bytes(mapping))
            archive.writestr("art/coverage.json", json_bytes({
                "scope": len(cards), "images": len(mapping), "missing": missing,
                "unapproved": unapproved, "mode": "checkpoint" if args.checkpoint else "final",
                "source_media_included": not args.exclude_source_media,
            }))
            for name in ["art-direction.json", "card-design.json", "card-art-profiles.json",
                         "art-manifest.json", "art-progress.json", "ART_DIRECTION.md"]:
                archive.write(art.ART / name, f"art/{name}")
            for report in sorted((art.ART / "reports").glob("*")):
                if report.is_file():
                    archive.write(report, f"art/reports/{report.name}")
            # Preserve the exact assets referenced in profiles, including replaced candidates.
            if not args.exclude_source_media:
                for directory in ("candidates", "masters"):
                    for asset in sorted((art.ART / directory).rglob("*")):
                        if asset.is_file():
                            archive.write(asset, (Path("art") / asset.relative_to(art.ART)).as_posix(),
                                          compress_type=ZIP_STORED)
            for name in ["card-art.py", "card-art-sheet.py", "card-art-contact.py",
                         "card-art-package.py", "card-art-technical.py", "card-art-plan.py",
                         "card-art-import.py", "card-art-structure.py"]:
                archive.write(art.ROOT / "scripts" / name, f"scripts/{name}")
        temporary_path.replace(args.output)
    finally:
        temporary_path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
