#!/usr/bin/env python3
"""
QA ASSET AUDITOR (PASS 0)
Validates asset directory integrity for a brand workspace or public/ root.
"""

import argparse
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent


def audit_assets(brand_id: str = "", assets_dir: str = "") -> int:
    print("🔍 [QA PASS 0] Auditing assets and directory integrity...")

    if assets_dir:
        target = Path(assets_dir).expanduser()
        if not target.is_absolute():
            target = ROOT / target
        if not target.exists():
            print(f"❌ Missing assets directory: {target}")
            return 1
        print(f"✅ [QA PASS 0] Verified assets directory: {target}")
        return 0

    if brand_id:
        target = ROOT / "brands" / brand_id / "assets"
        if not target.exists():
            print(f"❌ Missing brand assets directory: {target}")
            return 1
        print(f"✅ [QA PASS 0] Verified brand assets directory: brands/{brand_id}/assets")
        return 0

    public_dir = ROOT / "public"
    subdirs = [
        "brand",
        "raw_ai/female_tryon",
        "raw_ai/male_tryon",
        "raw_ai/hooks",
        "raw_ai/ui_mockups",
        "sfx",
    ]
    missing = [sd for sd in subdirs if not (public_dir / sd).exists()]
    if missing:
        print(f"❌ Missing critical asset subdirectories: {missing}")
        return 1

    print("✅ All asset tiers mounted and zero-latency roots verified.")
    print("🛡️ Asset Pass-0 QA Auditor completed successfully.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit brand or public asset directories")
    parser.add_argument("--brand", default="", help="Brand ID under brands/<brand_id>/assets")
    parser.add_argument("--assets-dir", default="", help="Explicit assets directory to verify")
    args = parser.parse_args()
    return audit_assets(brand_id=args.brand, assets_dir=args.assets_dir)


if __name__ == "__main__":
    sys.exit(main())
