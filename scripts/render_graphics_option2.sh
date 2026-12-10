#!/usr/bin/env bash
set -e

echo "🚀 [GRAPHIC ENGINE — OPTION 2] Starting Isolated Option 2 Graphic Stills Rendering..."
mkdir -p out/graphics_option2

echo "▶ Rendering Option 2 ASO Store Header (3840x1646)..."
npx remotion still src/index.ts AsoStoreHeader-Option2 out/graphics_option2/aso_product_page_header_3840x1646.png

echo "▶ Rendering 6 Option 2 Instagram Carousel Slides (1080x1350)..."
for i in {1..6}
do
  echo "  -> Option 2 Slide $i..."
  npx remotion still src/index.ts InstagramCarousel-Option2-Slide$i out/graphics_option2/ig_carousel_slide_0$i.png
done

echo "▶ Building Option 2 Deliverables Contact Sheet..."
PYTHON_BIN="${PYTHON_BIN:-python3}"
"$PYTHON_BIN" scripts/gen_graphic_option2.py --only deliverables_contact_sheet

echo "✅ [GRAPHIC ENGINE — OPTION 2] 7 deliverables + contact sheet rendered into out/graphics_option2/"
