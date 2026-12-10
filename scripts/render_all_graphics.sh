#!/usr/bin/env bash
set -euo pipefail

BRAND_ID=""
for arg in "$@"; do
  case "$arg" in
    --brand=*) BRAND_ID="${arg#--brand=}" ;;
    *) echo "❌ Unknown argument: $arg (supported: --brand=<brand_id>)"; exit 1 ;;
  esac
done

ASO_PROPS=()
OUT_DIR="out/graphics"
if [[ -n "$BRAND_ID" ]]; then
  ASO_PROPS=(--props="./brands/${BRAND_ID}/configs/aso_header.json")
  OUT_DIR="out/${BRAND_ID}/graphics"
fi

echo "🚀 [GRAPHIC ENGINE] Starting Batch Graphic Stills Rendering..."
mkdir -p "$OUT_DIR"

echo "▶ Rendering ASO Store Header (3840x1646)..."
npx remotion still src/index.ts AsoStoreHeader "${OUT_DIR}/aso_product_page_header_3840x1646.png" "${ASO_PROPS[@]}"

echo "▶ Rendering 6 Instagram Carousel Slides (1080x1350)..."
for i in {1..6}
do
  echo "  -> Slide $i..."
  npx remotion still src/index.ts InstagramCarousel-Slide$i "${OUT_DIR}/ig_carousel_slide_0$i.png"
done

echo "✅ [GRAPHIC ENGINE] ASO Header and 6 Instagram Carousel slides rendered into ${OUT_DIR}/"
