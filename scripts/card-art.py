"""Synchronize design profiles and audit card-art candidates. Requires Pillow."""
import argparse
from collections import Counter
from hashlib import sha256
from itertools import combinations
import json
from math import sqrt
from pathlib import Path
from statistics import mean, pstdev
import subprocess
import tempfile

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "art"
TRIBES = dict(zip(
    ("기계", "용족", "야수", "언데드", "정령", "악마", "멀록", "해적", "토템"),
    ("mech", "dragon", "beast", "undead", "elemental", "demon", "murloc", "pirate", "totem"),
))
CLASSES = dict(zip(
    ("공용", "전사", "주술사", "도적", "성기사", "사냥꾼", "드루이드", "흑마법사", "마법사", "사제"),
    ("neutral", "warrior", "shaman", "rogue", "paladin", "hunter", "druid", "warlock", "mage", "priest"),
))
RARITIES = dict(zip(("기본", "일반", "희귀", "영웅", "전설"),
                    ("basic", "common", "rare", "epic", "legendary")))
REVIEWED = {"qa_passed", "integrated", "verified"}


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, value):
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent,
                                     delete=False) as output:
        json.dump(value, output, ensure_ascii=False, indent=2, allow_nan=False)
        output.write("\n")
    Path(output.name).replace(path)


def indexed(cards, key):
    result = {}
    for card in cards:
        identifier = card[key]
        if not isinstance(identifier, str) or not identifier or identifier in result:
            raise ValueError(f"Invalid or repeated card ID: {identifier!r}")
        result[identifier] = card
    return result


def fingerprint(data):
    return sha256(json.dumps(data, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def profile_for(card, previous, version, fields):
    signature = fingerprint(card)
    if previous.get("source_fingerprint") == signature:
        return {**previous, "source_design_version": version}
    profile = dict.fromkeys(fields)
    profile.update(card_id=card["id"], source_design_version=version,
                   source_fingerprint=signature, card_type=card["kind"],
                   tribe=card.get("tribe"), **{"class": card.get("class")},
                   set=card.get("set"), rarity=card.get("rarity"), name=card["name"],
                   effect_snapshot=card["effect"], status="pending",
                   target_axes={}, observed_axes={}, revision_history=[])
    if previous:
        last = {key: value for key, value in previous.items() if key != "revision_history"}
        profile["revision_history"] = [*previous.get("revision_history", []), last]
        profile["status"] = "rework"
    return profile


def compare(card, runtime):
    if runtime is None:
        return {"status": "missing", "differences": {}}
    effect = card["effect"]
    if effect == "효과 없음.":
        effect = ""
    tribe = TRIBES.get(card.get("tribe"), card.get("tribe"))
    if tribe == "없음":
        tribe = None
    expected = {
        "name": card["name"], "kind": card["kind"], "tribe": tribe,
        "class": CLASSES.get(card.get("class"), card.get("class") or None),
        "rarity": RARITIES.get(card.get("rarity"), card.get("rarity") or None),
        "collectible": card.get("collectible", True),
        "description": effect.rstrip(". "), **{k: card.get(k) for k in
                                                  ("cost", "attack", "health", "durability")},
    }
    actual = {k: runtime.get(k) for k in expected}
    actual["collectible"] = runtime.get("collectible", True)
    actual["description"] = (actual["description"] or "").rstrip(". ")
    if actual["tribe"] == "none":
        actual["tribe"] = None
    differences = {k: {"design": v, "runtime": actual[k]} for k, v in expected.items()
                   if v != actual[k]}
    return {"status": "review" if differences else "matched", "differences": differences}


def valid_candidate_size(size, assets):
    return (size in (assets["runtime_candidate_px"], assets["legacy_candidate_px"])
            or (isinstance(size, list) and len(size) == 2
                and all(type(d) is int and d > 0 for d in size)
                and size[0] * 4 == size[1] * 3
                and assets["legacy_candidate_px"][0] <= size[0] <= assets["runtime_candidate_px"][0]))


def audit_image(relative_path, size):
    path = (ART / relative_path).resolve()
    if not path.is_relative_to(ART):
        raise ValueError(f"Image path must be within art/: {relative_path}")
    with Image.open(path) as image:
        if image.format != "WEBP" or image.size != tuple(size):
            raise ValueError(f"Unexpected format or dimensions: {relative_path}")
        pixels = image.convert("RGB")
        gray = list(pixels.convert("L").resize((9, 8), Image.Resampling.LANCZOS).getdata())
        dhash = sum((gray[y * 9 + x] > gray[y * 9 + x + 1]) << (y * 8 + x)
                    for y in range(8) for x in range(8))
        bins = Counter((r // 64, g // 64, b // 64)
                       for r, g, b in pixels.resize((64, 64)).getdata())
        histogram = {key: count / 4096 for key, count in bins.items()}
    return sha256(path.read_bytes()).hexdigest(), dhash, histogram


def similarity(images):
    pairs = []
    for (a, (sha_a, hash_a, colors_a)), (b, (sha_b, hash_b, colors_b)) in combinations(
            images.items(), 2):
        distance = (hash_a ^ hash_b).bit_count()
        color = sum(sqrt(colors_a[key] * colors_b.get(key, 0)) for key in colors_a)
        if sha_a == sha_b or distance <= 8 or color >= .95:
            pairs.append({"ids": [a, b], "identical": sha_a == sha_b,
                          "dhash_distance": distance, "color_similarity": round(color, 4)})
    return pairs


def distribution(profiles, field, axes, scale):
    values = {key: [] for key in axes}
    for profile in profiles:
        for key, value in profile.get(field, {}).items():
            if value is None:
                continue
            if (key not in values or type(value) not in (int, float)
                    or not scale[0] <= value <= scale[1]):
                raise ValueError(f"Invalid {field}: {profile['card_id']}, {key}={value}")
            values[key].append(value)
    return {key: {"count": len(group), "mean": mean(group) if group else None,
                  "stddev": pstdev(group) if group else None}
            for key, group in values.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--design", type=Path, default=ART / "card-design.json")
    parser.add_argument("--art-only", action="store_true",
                        help="Audit against the design snapshot without loading the game catalog")
    options = parser.parse_args()
    rules = load(ART / "art-direction.json")
    design = load(options.design)
    active = json.loads(subprocess.check_output(
        ["node", str(ROOT / "scripts/card-art-catalog.mjs")], text=True)) if not options.art_only else None
    cards = indexed(design["cards"], "id")
    engine = indexed(active["cards"], "id") if active else {}
    profile_path = ART / "card-art-profiles.json"
    previous = indexed(load(profile_path), "card_id") if profile_path.exists() else {}
    profiles = {}
    comparison = {}
    manifest = {}
    errors = {}
    features = {}
    for card_id, card in cards.items():
        profile = profile_for(card, previous.get(card_id, {}), design["version"],
                              rules["profile_fields"])
        profiles[card_id] = profile
        if active:
            comparison[card_id] = compare(card, engine.get(card_id))
        path = (profile.get("asset_paths") or {}).get("candidate")
        if not path:
            continue
        try:
            size = (profile.get("asset_paths") or {}).get("candidate_size",
                                                         rules["assets"]["runtime_candidate_px"])
            if not valid_candidate_size(size, rules["assets"]):
                raise ValueError("Candidate size is outside the configured sizes")
            features[card_id] = audit_image(path, size)
            digest = features[card_id][0]
            if digest != (profile.get("hashes") or {}).get("candidate_sha256"):
                del features[card_id]
                raise ValueError("Candidate hash mismatch")
            manifest[card_id] = {"candidate": path, "sha256": digest, "size": size,
                                 "status": profile["status"]}
        except (OSError, ValueError) as error:
            errors[card_id] = str(error)
    stats = rules["diversity"]
    axes = [axis for group in stats["axes_anchors_0_50_100"].values() for axis in group]
    scale = stats["scale"]
    report = {
        "design_version": design["version"], "runtime_catalog": active["file"] if active else None,
        "counts": dict(Counter(row["status"] for row in comparison.values())),
        "runtime_only_ids": sorted(engine.keys() - cards.keys()),
        "removed_design_ids": sorted(previous.keys() - cards.keys()),
        "runtime_fingerprint": fingerprint(active),
        "cards": comparison, "asset_errors": errors, "similarity_flags": similarity(features),
        "target_axes": distribution(profiles.values(), "target_axes", axes, scale),
        "observed_axes": distribution(profiles.values(), "observed_axes", axes, scale),
        "styles": dict(Counter(p["style_family"] for p in profiles.values() if p["style_family"])),
    }
    save(profile_path, [*profiles.values(), *(previous[k] for k in sorted(previous.keys() - cards.keys()))])
    save(ART / "art-manifest.json", manifest)
    report_name = "art-only-audit.json" if options.art_only else "catalog-and-assets.json"
    save(ART / "reports" / report_name, report)
    save(ART / "art-progress.json", {
        "design_version": design["version"], "total": len(cards),
        "status_counts": dict(Counter(p["status"] for p in profiles.values())),
        "audited_candidates": len(manifest),
        "qa_passed": sum(p["status"] in REVIEWED for k, p in profiles.items() if k in manifest),
        "integrated": sum(p["status"] in {"integrated", "verified"}
                          for k, p in profiles.items() if k in manifest),
        "verified": sum(p["status"] == "verified" for k, p in profiles.items() if k in manifest),
    })
    if errors:
        raise SystemExit(f"{len(errors)} candidate asset error(s); see art/reports/catalog-and-assets.json")


if __name__ == "__main__":
    main()
