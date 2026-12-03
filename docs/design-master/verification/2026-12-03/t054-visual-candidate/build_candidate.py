"""Rebuild the isolated D280 review package from the v0.381.0 Pages ui-preview directory."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
from shutil import copyfile

def digest(data):
    return hashlib.sha256(data).hexdigest()

def compact_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

def build(source, output):
    worker = (source / "sw.js").read_text()
    match = re.search(r"^const release = (.+);$", worker, flags=re.MULTILINE)
    if match is None:
        raise ValueError("Missing release manifest in service worker")
    release = json.loads(match[1])
    expected_release = "ee2d1f26d68544911fa8f0504f96e51c1132be76be7f19c02c7c0b9d62fb163e"
    if release["id"] != expected_release:
        raise ValueError("Expected the verified v0.381.0 source package")
    for name, expected_hash in release["files"].items():
        if digest((source / name).read_bytes()) != expected_hash:
            raise ValueError(f"Base package integrity check failed for {name}")
    output.mkdir(parents=True, exist_ok=False)
    for name in release["files"]:
        copyfile(source / name, output / name)

    css_path = output / "game.css"
    with css_path.open("ab") as bundle:
        bundle.write(b"\n" + Path(__file__).with_name("candidate.css").read_bytes())
    css_digest = digest(css_path.read_bytes())
    release["files"]["game.css"] = css_digest

    integrity = base64.b64encode(bytes.fromhex(css_digest)).decode("ascii")
    html_path = output / "index.html"
    index, replaced = re.subn(
        r'(href="game\.css" integrity="sha256-)[^"]+',
        lambda found: found[1] + integrity,
        html_path.read_text(),
    )
    if replaced != 1:
        raise ValueError("Expected one game.css integrity declaration in index.html")
    html_path.write_text(index)
    release["files"]["index.html"] = digest(html_path.read_bytes())
    release["id"] = digest(("T054-QA\n" + css_digest).encode())
    (output / "sw.js").write_text(worker[:match.start(1)] + compact_json(release) + worker[match.end(1):])
    version = json.loads((source / "version.json").read_text())
    version["release"] = release["id"]
    (output / "version.json").write_text(compact_json(version) + "\n")
    print(release["id"])

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("new_output_directory", type=Path)
    args = parser.parse_args()
    build(args.source, args.new_output_directory)
