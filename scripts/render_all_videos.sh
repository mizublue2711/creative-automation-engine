#!/usr/bin/env bash
set -euo pipefail

BRAND_ID=""
for arg in "$@"; do
  case "$arg" in
    --brand=*) BRAND_ID="${arg#--brand=}" ;;
    *) echo "❌ Unknown argument: $arg (supported: --brand=<brand_id>)"; exit 1 ;;
  esac
done

PROPS_ARGS=()
OUT_DIR="out/videos"
if [[ -n "$BRAND_ID" ]]; then
  PROPS_ARGS=(--props="./brands/${BRAND_ID}/configs/video_master.json")
  OUT_DIR="out/${BRAND_ID}/videos"
fi

echo "🚀 [RENDER ENGINE] Starting Batch Video Rendering..."
mkdir -p "$OUT_DIR"

echo "▶ Rendering Master 9:16..."
npx remotion render src/index.ts MasterCommercial-9x16 "${OUT_DIR}/master_commercial_9x16.mp4" "${PROPS_ARGS[@]}"

echo "▶ Rendering Master 4:5..."
npx remotion render src/index.ts MasterCommercial-4x5 "${OUT_DIR}/master_commercial_4x5.mp4" "${PROPS_ARGS[@]}"

echo "▶ Rendering Master 1:1..."
npx remotion render src/index.ts MasterCommercial-1x1 "${OUT_DIR}/master_commercial_1x1.mp4" "${PROPS_ARGS[@]}"

echo "✅ [RENDER ENGINE] All 3 video deliverables rendered into ${OUT_DIR}/"
