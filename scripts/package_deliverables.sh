#!/usr/bin/env bash
set -euo pipefail

BRAND_ID="${BRAND_ID:-creative_engine}"
for arg in "$@"; do
  case "$arg" in
    --brand=*) BRAND_ID="${arg#--brand=}" ;;
    *) echo "❌ Unknown argument: $arg (supported: --brand=<brand_id>)"; exit 1 ;;
  esac
done

OUT_ROOT="out"
if [[ "$BRAND_ID" != "creative_engine" && -d "out/${BRAND_ID}" ]]; then
  OUT_ROOT="out/${BRAND_ID}"
fi

echo "📦 [PACKAGING] Bundling verified deliverables for ${BRAND_ID} from ${OUT_ROOT}..."
mkdir -p "${OUT_ROOT}/archive"

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
ARCHIVE_NAME="${BRAND_ID}_deliverables_${TIMESTAMP}.tar.gz"

tar -czf "${OUT_ROOT}/archive/${ARCHIVE_NAME}" -C "${OUT_ROOT}" videos graphics

echo "✅ Deliverables successfully packaged: ${OUT_ROOT}/archive/${ARCHIVE_NAME}"
