#!/usr/bin/env python3
"""Sync allowlisted published files from source repos into Jimmy-Prime.github.io and run verification.

Never commits or pushes. Always leaves git diff for explicit review.

Usage:
  uv run --no-project tools/sync-page.py melvor-idle-2
  uv run --no-project tools/sync-page.py local-llm
  uv run --no-project tools/sync-page.py melvor-idle-2 --dry-run
"""
from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
from pathlib import Path

SITE_ROOT = Path(__file__).resolve().parent.parent
HOME = Path.home()

TARGETS = {
    "melvor-idle-2": {
        "source_root": HOME / "source" / "melvor-idle-2",
        "files": [("dist/index.html", "melvor-idle-2/index.html")],
        "privacy_patterns": [
            (r"7656119\d{10}", "Steam64 ID"),
            (r"MelvorBase\.json", "raw MelvorBase.json reference"),
            (r"/Users/prime/", "local absolute path"),
        ],
    },
    "local-llm": {
        "source_root": HOME / "source" / "local-llm",
        "files": [
            ("index.html", "local-llm/index.html"),
            ("assets/style.css", "local-llm/assets/style.css"),
            ("assets/data.js", "local-llm/assets/data.js"),
            ("assets/app.js", "local-llm/assets/app.js"),
        ],
        "privacy_patterns": [
            (r"/Users/prime/", "local absolute path"),
            (r"Artificial Analysis", "banned Artificial Analysis reference"),
        ],
    },
}


def main() -> int:
    ap = argparse.ArgumentParser(description="Allowlist sync & verify for Jimmy-Prime.github.io")
    ap.add_argument("target", choices=sorted(TARGETS))
    ap.add_argument("--dry-run", action="store_true", help="Show planned copies without modifying files")
    ap.add_argument("--skip-usability", action="store_true", help="Skip Playwright check-usability.py")
    args = ap.parse_args()

    spec = TARGETS[args.target]
    src_root: Path = spec["source_root"]
    if not src_root.is_dir():
        raise SystemExit(f"Source repo not found: {src_root}")

    for src_rel, dst_rel in spec["files"]:
        src = src_root / src_rel
        dst = SITE_ROOT / dst_rel
        if not src.is_file():
            raise SystemExit(f"Missing source artifact: {src}")
        text = src.read_text(encoding="utf-8", errors="replace")
        for pat, label in spec["privacy_patterns"]:
            if re.search(pat, text):
                raise SystemExit(f"BLOCKED ({label}): matched {pat!r} in {src}")
        if src_rel.endswith(".html") and "../assets/prime/" not in text:
            raise SystemExit(f"BLOCKED: {src} does not reference ../assets/prime/")
        if args.dry_run:
            print(f"[dry-run] {src} -> {dst}")
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            print(f"[copied] {dst_rel}")

    if args.dry_run:
        return 0

    subprocess.run(["uv", "run", "--no-project", "tools/check-brand.py"], cwd=SITE_ROOT, check=True)
    if not args.skip_usability:
        subprocess.run(["uv", "run", "tools/check-usability.py", "--pages", f"index,{args.target}"], cwd=SITE_ROOT, check=True)
    subprocess.run(["git", "diff", "--stat", "--", args.target], cwd=SITE_ROOT, check=False)
    print("\nSync & verification passed. Review diff and ask before git push.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
