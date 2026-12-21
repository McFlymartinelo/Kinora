#!/usr/bin/env bash
# Kinora — régénère tout le kit. Requiert Python (fonttools, uharfbuzz, pillow, pypdf), Node + Playwright,
# et le profil ICC FOGRA39L (paquet Debian/Ubuntu « colord-data », ou variable KINORA_CMYK_ICC).
set -euo pipefail; cd "$(dirname "$0")"
python3 color.py >/dev/null; python3 build_assets.py; python3 build_tokens.py
node render_icons.cjs; python3 finish_icons.py; node guide.cjs; python3 package.py
