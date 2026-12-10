#!/usr/bin/env bash
set -euo pipefail

APPROVE_MASTER=false
for arg in "$@"; do
  case "$arg" in
    --approve-master)
      APPROVE_MASTER=true
      ;;
    *)
      echo "❌ Unknown argument: $arg (supported: --approve-master)"
      exit 1
      ;;
  esac
done

verify_mp4() {
  local mp4_path="$1"
  if [[ ! -s "$mp4_path" ]]; then
    echo "❌ Render verification failed: missing or empty file $mp4_path"
    exit 1
  fi
  local v_codec a_codec duration
  v_codec="$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of default=nw=1:nk=1 "$mp4_path" | head -n 1)"
  a_codec="$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of default=nw=1:nk=1 "$mp4_path" | head -n 1)"
  duration="$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$mp4_path" | head -n 1)"
  if [[ -z "$v_codec" || -z "$a_codec" || -z "$duration" ]]; then
    echo "❌ ffprobe verification failed for $mp4_path (video=$v_codec audio=$a_codec duration=$duration)"
    exit 1
  fi
  echo "✅ [FFPROBE PASS] $mp4_path | video=$v_codec audio=$a_codec duration=${duration}s"
}

mkdir -p out

echo "🛡️ [GATE 1] Running Config & Asset Contracts..."
npm run validate
python3 scripts/qa_asset_auditor.py
python3 scripts/qa_garment_alpha.py --audit-only

echo "🛡️ [GATE 2 · 9:16] Running Live DOM Audit for Master 9:16..."
node scripts/layout_qa_probe.mjs --ratio=9:16

echo "🎬 [GATE 3 · MASTER 9:16] Rendering MasterCommercial-9x16 -> out/MasterCommercial_9x16.mp4"
npx remotion render src/index.ts MasterCommercial-9x16 out/MasterCommercial_9x16.mp4
verify_mp4 "out/MasterCommercial_9x16.mp4"

echo "🖼️ [GATE 3 · QA SHEET] Extracting out/qa_master_9x16.png (width <= 1024px)..."
ffmpeg -y -v error -i out/MasterCommercial_9x16.mp4 \
  -vf "select='eq(n\,35)+eq(n\,105)+eq(n\,180)+eq(n\,285)+eq(n\,350)+eq(n\,405)+eq(n\,465)+eq(n\,525)+eq(n\,585)+eq(n\,665)',scale=204:-1,tile=5x2" \
  -frames:v 1 out/qa_master_9x16.png

QA_WIDTH="$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of default=nw=1:nk=1 out/qa_master_9x16.png | head -n 1)"
if [[ -z "$QA_WIDTH" || "$QA_WIDTH" -gt 1024 ]]; then
  echo "❌ QA sheet width check failed: out/qa_master_9x16.png width=${QA_WIDTH}px (> 1024px)"
  exit 1
fi
echo "✅ [QA SHEET PASS] out/qa_master_9x16.png (${QA_WIDTH}px wide)"

if [[ "$APPROVE_MASTER" != "true" ]]; then
  echo "🛑 Master 9:16 rendered & QA passed. Inspect out/MasterCommercial_9x16.mp4, then re-run with --approve-master to render 4:5 and 1:1."
  exit 0
fi

echo "🛡️ [GATE 4 · 4:5 & 1:1] Master approved — running secondary ratio DOM audits..."
node scripts/layout_qa_probe.mjs --ratio=4:5
node scripts/layout_qa_probe.mjs --ratio=1:1

echo "🎬 [GATE 4 · 4:5] Rendering MasterCommercial-4x5 -> out/MasterCommercial_4x5.mp4"
npx remotion render src/index.ts MasterCommercial-4x5 out/MasterCommercial_4x5.mp4
verify_mp4 "out/MasterCommercial_4x5.mp4"

echo "🎬 [GATE 4 · 1:1] Rendering MasterCommercial-1x1 -> out/MasterCommercial_1x1.mp4"
npx remotion render src/index.ts MasterCommercial-1x1 out/MasterCommercial_1x1.mp4
verify_mp4 "out/MasterCommercial_1x1.mp4"

echo "🛡️ [RENDER GATED PASS] All 3 MasterCommercial aspect ratios rendered & verified in out/"
