#!/bin/zsh
# One-shot verification wrapper for Jimmy-Prime.github.io
# Usage: tools/verify.sh [--pages index,thsr]
set -euo pipefail
ROOT=${0:A:h:h}
cd "$ROOT"
echo "=== check-brand.py ==="
uv run --no-project tools/check-brand.py
echo "=== check-usability.py ==="
uv run tools/check-usability.py "$@"
