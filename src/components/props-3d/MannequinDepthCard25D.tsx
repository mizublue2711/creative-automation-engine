import React, { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { continueRender, delayRender } from 'remotion';
import * as THREE from 'three';

// ============================================================================
// 1. INTERFACES & DATA CONTRACTS (CAPITAL SSOT)
// ============================================================================

export interface ParallaxLayerInput {
  textureUrl: string;
  zOffset: number;
}

export interface Pbr6Slot {
  albedo?: string;
  normal?: string;
  roughness?: string;
  metallic?: string;
  emissive?: string;
  ao?: string;
}

export interface MannequinDepthCard25DProps {
  progress?: number; // 0.0 -> 1.0 (nghiêng ±maxTiltDeg + xoay đế 360°)
  maxTiltDeg?: number; // Mặc định: 25
  tiltXDeg?: number; // Mặc định: 11 (Pitch cơ sở tránh dẹt 2D)
  mode?: 'parallax-layers' | 'displacement'; // Mặc định: 'displacement'
  layers?: ParallaxLayerInput[]; // Cho chế độ Vanikya
  garmentTextureUrl?: string; // Cho chế độ Depth Anything V2
  depthMapUrl?: string; // Depth Map thang xám
  displacementScale?: number; // Mặc định: 0.35
  bodyType?: 'curvy' | 'standard' | 'male'; // Mặc định: 'standard'
  accentColor?: string; // Mặc định: 'var(--cap-accent-indigo, #5322FF)'
  showMannequin?: boolean; // Mặc định: true
  showTurntableRing?: boolean; // Mặc định: true
  pbr?: Pbr6Slot; // Chuẩn SSOT PBR 6-File Slot
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  visible?: boolean;
}

// ============================================================================
// 2. HELPER UTILITIES (CSS VARIABLE RESOLVER & SAFE TEXTURE HOOKS)
// ============================================================================

/**
 * Chuyển đổi an toàn biến CSS dạng `var(--token, #HEX)` sang màu hợp lệ cho Three.js
 */
function resolveThreeColor(rawColor: string | undefined, fallbackHex = '#5322FF'): string {
  if (!rawColor || typeof rawColor !== 'string') return fallbackHex;
  const trimmed = rawColor.trim();

  if (trimmed.startsWith('var(')) {
    const varMatch = trimmed.match(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/);
    if (varMatch) {
      const varName = varMatch[1];
      const inlineFallback = varMatch[2] ? varMatch[2].trim() : fallbackHex;

      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const computed = getComputedStyle(document.documentElement)
          .getPropertyValue(varName)
          .trim();
        if (computed && (computed.startsWith('#') || computed.startsWith('rgb') || computed.startsWith('hsl'))) {
          return computed;
        }
      }
      return inlineFallback || fallbackHex;
    }
    return fallbackHex;
  }

  return trimmed;
}

/**
 * Hook nạp đơn lẻ 1 Texture kèm vòng đời tự động giải phóng GPU (dispose)
 */
function useSafeTexture(url?: string, isColorMap = true): THREE.Texture | null {
  const { gl, scene, camera } = useThree();
  const [state, setState] = useState<{
    url?: string;
    texture: THREE.Texture | null;
    settled: boolean;
  }>({ url: undefined, texture: null, settled: true });
  const handleRef = useRef<number | null>(null);

  useEffect(() => {
    if (!url) {
      if (handleRef.current !== null) {
        continueRender(handleRef.current);
        handleRef.current = null;
      }
      setState({ url: undefined, texture: null, settled: true });
      return;
    }

    let isCancelled = false;
    let loadedTex: THREE.Texture | null = null;
    if (handleRef.current !== null) {
      continueRender(handleRef.current);
    }
    const handle = delayRender(`Loading 3D texture: ${url}`);
    handleRef.current = handle;

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      url,
      (tex) => {
        if (isCancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = isColorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        loadedTex = tex;
        setState({ url, texture: tex, settled: true });
      },
      undefined,
      () => {
        if (!isCancelled) {
          setState({ url, texture: null, settled: true });
        }
      }
    );

    return () => {
      isCancelled = true;
      if (handleRef.current === handle) {
        continueRender(handle);
        handleRef.current = null;
      }
      if (loadedTex) {
        loadedTex.dispose();
      }
    };
  }, [url, isColorMap]);

  // Release delayRender only after React commits the loaded texture and WebGL draws it
  useEffect(() => {
    if (state.settled && state.url === url && handleRef.current !== null) {
      gl.render(scene, camera);
      const h = handleRef.current;
      handleRef.current = null;
      continueRender(h);
    }
  }, [state, url, gl, scene, camera]);

  return state.url === url ? state.texture : null;
}

/**
 * Hook nạp bộ PBR 6-Slot an toàn với đầy đủ cleanup GPU
 */
function useSafePbrSlots(pbr?: Pbr6Slot) {
  const albedo = useSafeTexture(pbr?.albedo, true);
  const normal = useSafeTexture(pbr?.normal, false);
  const roughness = useSafeTexture(pbr?.roughness, false);
  const metallic = useSafeTexture(pbr?.metallic, false);
  const emissive = useSafeTexture(pbr?.emissive, true);
  const ao = useSafeTexture(pbr?.ao, false);

  return useMemo(
    () => ({ albedo, normal, roughness, metallic, emissive, ao }),
    [albedo, normal, roughness, metallic, emissive, ao]
  );
}

// ============================================================================
// 3. PROCEDURAL GEOMETRY BUILDERS (MANNEQUIN & CAD TURNTABLE)
// ============================================================================

interface BodyMetrics {
  shoulderHalf: number;
  waistHalf: number;
  hipHalf: number;
  neckHalf: number;
  headRadius: number;
  ankleHalf: number;
}

const BODY_TYPE_METRICS: Record<'curvy' | 'standard' | 'male', BodyMetrics> = {
  curvy: {
    shoulderHalf: 0.21, // Tổng vai = 0.42
    waistHalf: 0.12,    // Tổng eo = 0.24
    hipHalf: 0.24,      // Tổng hông = 0.48
    neckHalf: 0.055,
    headRadius: 0.115,
    ankleHalf: 0.085,
  },
  standard: {
    shoulderHalf: 0.22, // Tổng vai = 0.44
    waistHalf: 0.14,    // Tổng eo = 0.28
    hipHalf: 0.21,      // Tổng hông = 0.42
    neckHalf: 0.06,
    headRadius: 0.118,
    ankleHalf: 0.09,
  },
  male: {
    shoulderHalf: 0.27, // Tổng vai = 0.54
    waistHalf: 0.18,    // Tổng eo = 0.36
    hipHalf: 0.19,      // Tổng hông = 0.38
    neckHalf: 0.072,
    headRadius: 0.125,
    ankleHalf: 0.105,
  },
};

/**
 * Dựng hình học Mannequin chính diện (y: 0.05 -> 2.32) và lưới CAD nội bộ
 */
function buildMannequinGeometries(bodyType: 'curvy' | 'standard' | 'male') {
  const m = BODY_TYPE_METRICS[bodyType];

  // 1. Thân chính Mannequin (từ cổ chân y=0.12 lên cổ y=1.98)
  const torsoShape = new THREE.Shape();

  // Bắt đầu từ giữa đáy chân đế trục đứng (y = 0.12)
  torsoShape.moveTo(0, 0.12);
  torsoShape.lineTo(m.ankleHalf, 0.12);

  // Bắp chân lên đầu gối (y = 0.58) -> đùi & hông (y = 1.08)
  torsoShape.bezierCurveTo(
    m.ankleHalf + 0.03,
    0.42,
    m.hipHalf - 0.02,
    0.76,
    m.hipHalf,
    1.08
  );

  // Hông (y = 1.08) thắt lên eo (y = 1.38)
  torsoShape.bezierCurveTo(
    m.hipHalf + 0.01,
    1.20,
    m.waistHalf + 0.01,
    1.28,
    m.waistHalf,
    1.38
  );

  // Eo (y = 1.38) mở lên nách / vai ngoài (y = 1.78)
  torsoShape.bezierCurveTo(
    m.waistHalf,
    1.50,
    m.shoulderHalf - 0.02,
    1.64,
    m.shoulderHalf,
    1.78
  );

  // Cầu vai (y = 1.78 -> y = 1.88) nối vào chân cổ
  torsoShape.quadraticCurveTo(
    m.shoulderHalf - 0.03,
    1.86,
    m.neckHalf,
    1.90
  );

  // Cột cổ lên đỉnh cổ (y = 2.00)
  torsoShape.lineTo(m.neckHalf * 0.92, 2.00);
  torsoShape.lineTo(-m.neckHalf * 0.92, 2.00);
  torsoShape.lineTo(-m.neckHalf, 1.90);

  // Đối xứng gương sang bên trái
  torsoShape.quadraticCurveTo(
    -m.shoulderHalf + 0.03,
    1.86,
    -m.shoulderHalf,
    1.78
  );

  torsoShape.bezierCurveTo(
    -m.shoulderHalf + 0.02,
    1.64,
    -m.waistHalf,
    1.50,
    -m.waistHalf,
    1.38
  );

  torsoShape.bezierCurveTo(
    -m.waistHalf - 0.01,
    1.28,
    -m.hipHalf - 0.01,
    1.20,
    -m.hipHalf,
    1.08
  );

  torsoShape.bezierCurveTo(
    -m.hipHalf + 0.02,
    0.76,
    -m.ankleHalf - 0.03,
    0.42,
    -m.ankleHalf,
    0.12
  );

  torsoShape.lineTo(0, 0.12);

  // 2. Đầu Mannequin Oval cách điệu đặt tại y = 2.18
  const headShape = new THREE.Shape();
  headShape.absellipse(0, 2.18, m.headRadius * 0.82, m.headRadius * 1.12, 0, Math.PI * 2, false, 0);

  const torsoFillGeo = new THREE.ShapeGeometry(torsoShape, 32);
  const headFillGeo = new THREE.ShapeGeometry(headShape, 28);

  // 3. Tạo LineSegments đường bao sắc nét + đường trục đo giải phẫu CAD (Vai - Eo - Hông - Trục giữa)
  const linePositions: number[] = [];

  const pushClosedLoop = (pts: THREE.Vector2[]) => {
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      linePositions.push(curr.x, curr.y, 0, next.x, next.y, 0);
    }
  };

  pushClosedLoop(torsoShape.getPoints(40));
  pushClosedLoop(headShape.getPoints(32));

  // Trục đối xứng dọc chính tâm (từ sàn y=0.02 lên đỉnh đầu y=2.35)
  linePositions.push(0, 0.02, 0, 0, 2.35, 0);
  // Chân trụ kim loại nối sàn (y=0.02 -> 0.12)
  linePositions.push(-0.04, 0.02, 0, 0.04, 0.02, 0);

  // Đường gióng tỷ lệ Vai (y = 1.78)
  linePositions.push(-m.shoulderHalf - 0.04, 1.78, 0, m.shoulderHalf + 0.04, 1.78, 0);
  // Đường gióng tỷ lệ Eo (y = 1.38)
  linePositions.push(-m.waistHalf - 0.05, 1.38, 0, m.waistHalf + 0.05, 1.38, 0);
  // Đường gióng tỷ lệ Hông (y = 1.08)
  linePositions.push(-m.hipHalf - 0.04, 1.08, 0, m.hipHalf + 0.04, 1.08, 0);
  // Đường gióng Gối (y = 0.58)
  linePositions.push(-0.15, 0.58, 0, 0.15, 0.58, 0);

  const outlineGeo = new THREE.BufferGeometry();
  outlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));

  return { torsoFillGeo, headFillGeo, outlineGeo, metrics: m };
}

/**
 * Dựng hình học lưới CAD Fallback cho Garment Card (1.4 x 2.2) khi chưa truyền Texture
 */
function buildPreviewCadCardLineGeometry(bodyType: 'curvy' | 'standard' | 'male'): THREE.BufferGeometry {
  const m = BODY_TYPE_METRICS[bodyType];
  const halfW = 0.7;  // 1.4 / 2
  const halfH = 1.1;  // 2.2 / 2
  const pts: number[] = [];

  const addSeg = (x1: number, y1: number, x2: number, y2: number) => {
    pts.push(x1, y1, 0, x2, y2, 0);
  };

  // Khung viền ngoài thẻ 1.4 x 2.2
  addSeg(-halfW, -halfH, halfW, -halfH);
  addSeg(halfW, -halfH, halfW, halfH);
  addSeg(halfW, halfH, -halfW, halfH);
  addSeg(-halfW, halfH, -halfW, -halfH);

  // 4 Dấu góc ngắm CAD (Corner Brackets)
  const bIn = 0.06;
  const bLen = 0.14;
  // Top-Left
  addSeg(-halfW + bIn, halfH - bIn, -halfW + bIn + bLen, halfH - bIn);
  addSeg(-halfW + bIn, halfH - bIn, -halfW + bIn, halfH - bIn - bLen);
  // Top-Right
  addSeg(halfW - bIn, halfH - bIn, halfW - bIn - bLen, halfH - bIn);
  addSeg(halfW - bIn, halfH - bIn, halfW - bIn, halfH - bIn - bLen);
  // Bottom-Left
  addSeg(-halfW + bIn, -halfH + bIn, -halfW + bIn + bLen, -halfH + bIn);
  addSeg(-halfW + bIn, -halfH + bIn, -halfW + bIn, -halfH + bIn + bLen);
  // Bottom-Right
  addSeg(halfW - bIn, -halfH + bIn, halfW - bIn - bLen, -halfH + bIn);
  addSeg(halfW - bIn, -halfH + bIn, halfW - bIn, -halfH + bIn + bLen);

  // Hệ tọa độ cục bộ của Card có tâm tại y_world = 1.15 => y_local = y_world - 1.15
  const yShoulder = 1.78 - 1.15; // +0.63
  const yWaist = 1.38 - 1.15;    // +0.23
  const yHip = 1.08 - 1.15;      // -0.07

  // Thước đo ngang Vai - Eo - Hông kèm ngạnh đánh dấu biên độ
  const addCaliper = (yLoc: number, halfSpan: number) => {
    addSeg(-halfW + 0.08, yLoc, halfW - 0.08, yLoc);
    addSeg(-halfSpan, yLoc - 0.035, -halfSpan, yLoc + 0.035);
    addSeg(halfSpan, yLoc - 0.035, halfSpan, yLoc + 0.035);
  };

  addCaliper(yShoulder, m.shoulderHalf);
  addCaliper(yWaist, m.waistHalf);
  addCaliper(yHip, m.hipHalf);

  // Lưới chia ô mờ nhẹ tinh tế
  const gridCols = [-0.45, -0.225, 0, 0.225, 0.45];
  for (const gx of gridCols) {
    addSeg(gx, -halfH + 0.12, gx, halfH - 0.12);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

/**
 * Dựng vạch chia độ CAD cho vòng đế TurntableRing (mỗi 15° và vạch chính mỗi 45°)
 */
function buildTurntableTicksGeometry(outerRadius = 0.74): THREE.BufferGeometry {
  const pts: number[] = [];

  for (let deg = 0; deg < 360; deg += 15) {
    const rad = THREE.MathUtils.degToRad(deg);
    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 45 === 0;

    const rStart = isCardinal
      ? outerRadius - 0.14
      : isMajor
      ? outerRadius - 0.095
      : outerRadius - 0.05;
    const rEnd = isCardinal ? outerRadius + 0.045 : outerRadius;

    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    pts.push(cos * rStart, 0, sin * rStart, cos * rEnd, 0, sin * rEnd);
  }

  // Tâm chữ thập nhỏ tại gốc tọa độ đế xoay
  pts.push(-0.08, 0, 0, 0.08, 0, 0);
  pts.push(0, 0, -0.08, 0, 0, 0.08);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

// ============================================================================
// 4. SUB-COMPONENTS (3-LAYER DEPTH ARCHITECTURE)
// ============================================================================

/**
 * LỚP 1: MannequinSilhouettePlane (Z sau: z = -0.04)
 */
const MannequinSilhouettePlane: React.FC<{
  bodyType: 'curvy' | 'standard' | 'male';
  resolvedAccent: string;
}> = ({ bodyType, resolvedAccent }) => {
  const { torsoFillGeo, headFillGeo, outlineGeo } = useMemo(
    () => buildMannequinGeometries(bodyType),
    [bodyType]
  );

  useEffect(() => {
    return () => {
      torsoFillGeo.dispose();
      headFillGeo.dispose();
      outlineGeo.dispose();
    };
  }, [torsoFillGeo, headFillGeo, outlineGeo]);

  return (
    <group name="MannequinSilhouettePlane" position={[0, 0, -0.04]}>
      {/* Mặt nền Silhouette bán trong suốt */}
      <mesh geometry={torsoFillGeo}>
        <meshBasicMaterial
          color={resolvedAccent}
          transparent
          opacity={0.12}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={headFillGeo}>
        <meshBasicMaterial
          color={resolvedAccent}
          transparent
          opacity={0.12}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Đường bao Vector phát sáng mảnh (tách Z +0.002 nội bộ + depthWrite: false chống Z-fighting) */}
      <lineSegments geometry={outlineGeo} position={[0, 0, 0.002]}>
        <lineBasicMaterial
          color={resolvedAccent}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </lineSegments>
    </group>
  );
};

/**
 * Phần tử con render từng mặt phẳng ảnh PNG cho chế độ Vanikya Parallax
 */
const SingleParallaxPlane: React.FC<{
  textureUrl: string;
  zPos: number;
  geometry: THREE.PlaneGeometry;
}> = ({ textureUrl, zPos, geometry }) => {
  const tex = useSafeTexture(textureUrl, true);

  if (!tex) return null;

  return (
    <mesh position={[0, 1.15, zPos]} geometry={geometry}>
      <meshBasicMaterial
        map={tex}
        transparent
        alphaTest={0.04}
        side={THREE.DoubleSide}
        depthWrite={true}
      />
    </mesh>
  );
};

/**
 * Khung thẻ kính mờ Wireframe CAD hiển thị khi chưa truyền URL ảnh (Preview Fallback)
 */
const PreviewCadGlassCard: React.FC<{
  bodyType: 'curvy' | 'standard' | 'male';
  resolvedAccent: string;
  planeGeo: THREE.PlaneGeometry;
}> = ({ bodyType, resolvedAccent, planeGeo }) => {
  const cadLineGeo = useMemo(() => buildPreviewCadCardLineGeometry(bodyType), [bodyType]);

  useEffect(() => {
    return () => {
      cadLineGeo.dispose();
    };
  }, [cadLineGeo]);

  return (
    <group name="GarmentPreviewCadFallback" position={[0, 1.15, 0.02]}>
      {/* Lớp kính mờ tinh tế */}
      <mesh geometry={planeGeo}>
        <meshPhysicalMaterial
          color={resolvedAccent}
          transparent
          opacity={0.08}
          roughness={0.25}
          metalness={0.1}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Khung lưới đo CAD cách +0.016 đơn vị Z để tuyệt đối không Z-fighting với tấm kính */}
      <lineSegments geometry={cadLineGeo} position={[0, 0, 0.016]}>
        <lineBasicMaterial
          color={resolvedAccent}
          transparent
          opacity={0.62}
          depthWrite={false}
        />
      </lineSegments>
    </group>
  );
};

/**
 * LỚP 2: GarmentDepthLayer (Z trước: z >= +0.02)
 */
const GarmentDepthLayer: React.FC<{
  mode: 'parallax-layers' | 'displacement';
  layers?: ParallaxLayerInput[];
  garmentTextureUrl?: string;
  depthMapUrl?: string;
  displacementScale: number;
  bodyType: 'curvy' | 'standard' | 'male';
  resolvedAccent: string;
  pbr?: Pbr6Slot;
}> = ({
  mode,
  layers,
  garmentTextureUrl,
  depthMapUrl,
  displacementScale,
  bodyType,
  resolvedAccent,
  pbr,
}) => {
  // Hình học cơ sở cho Parallax & Fallback Card
  const flatPlaneGeo = useMemo(() => new THREE.PlaneGeometry(1.4, 2.2, 1, 1), []);
  // Hình học lưới mịn 128x128 cho Depth Anything V2 Displacement
  const highResPlaneGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1.4, 2.2, 128, 128);
    // Nhân bản uv sang uv1/uv2 để tương thích aoMap của Three.js PBR
    if (geo.attributes.uv) {
      geo.setAttribute('uv1', geo.attributes.uv);
      geo.setAttribute('uv2', geo.attributes.uv);
    }
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      flatPlaneGeo.dispose();
      highResPlaneGeo.dispose();
    };
  }, [flatPlaneGeo, highResPlaneGeo]);

  // Nạp Texture cho chế độ Displacement + PBR 6-Slot
  const primaryAlbedoUrl = garmentTextureUrl || pbr?.albedo;
  const garmentMap = useSafeTexture(primaryAlbedoUrl, true);
  const depthMap = useSafeTexture(depthMapUrl, false);
  const pbrMaps = useSafePbrSlots(pbr);

  // Chế độ A: Vanikya Multi-layer Parallax
  if (mode === 'parallax-layers') {
    const validLayers = (layers || []).filter((item) => Boolean(item.textureUrl));
    if (validLayers.length === 0) {
      return (
        <PreviewCadGlassCard
          bodyType={bodyType}
          resolvedAccent={resolvedAccent}
          planeGeo={flatPlaneGeo}
        />
      );
    }

    // Sắp xếp và đảm bảo mỗi lớp cách nhau tối thiểu >= 0.016 đơn vị Z chống Z-fighting trên Chromium Headless
    const sortedLayers = [...validLayers].sort((a, b) => a.zOffset - b.zOffset);
    const safeZPositions: number[] = [];
    for (let i = 0; i < sortedLayers.length; i++) {
      const desiredZ = 0.02 + sortedLayers[i].zOffset;
      if (i === 0) {
        safeZPositions.push(Math.max(0.02, desiredZ));
      } else {
        const minAllowedZ = safeZPositions[i - 1] + 0.016;
        safeZPositions.push(Math.max(minAllowedZ, desiredZ));
      }
    }

    return (
      <group name="GarmentParallaxLayers">
        {sortedLayers.map((layer, idx) => (
          <SingleParallaxPlane
            key={`${layer.textureUrl}-${idx}`}
            textureUrl={layer.textureUrl}
            zPos={safeZPositions[idx]}
            geometry={flatPlaneGeo}
          />
        ))}
      </group>
    );
  }

  // Chế độ B: Depth Anything V2 Displacement Mesh
  if (!garmentMap) {
    return (
      <PreviewCadGlassCard
        bodyType={bodyType}
        resolvedAccent={resolvedAccent}
        planeGeo={flatPlaneGeo}
      />
    );
  }

  return (
    <group name="GarmentDisplacementMesh">
      <mesh position={[0, 1.15, 0.02]} geometry={highResPlaneGeo}>
        <meshStandardMaterial
          map={garmentMap}
          displacementMap={depthMap || null}
          displacementScale={depthMap ? displacementScale : 0}
          displacementBias={0}
          normalMap={pbrMaps.normal || null}
          roughnessMap={pbrMaps.roughness || null}
          metalnessMap={pbrMaps.metallic || null}
          emissiveMap={pbrMaps.emissive || null}
          emissive={pbrMaps.emissive ? new THREE.Color('#ffffff') : new THREE.Color('#000000')}
          aoMap={pbrMaps.ao || null}
          roughness={0.65}
          metalness={0.08}
          transparent
          alphaTest={0.05}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

/**
 * LỚP 3: TurntableRing (Vòng đế tọa độ CAD xoay 360° tại y = 0.01)
 */
const TurntableRing: React.FC<{
  rotationY: number;
  resolvedAccent: string;
}> = ({ rotationY, resolvedAccent }) => {
  const outerRingGeo = useMemo(() => new THREE.RingGeometry(0.71, 0.74, 96), []);
  const innerRingGeo = useMemo(() => new THREE.RingGeometry(0.46, 0.472, 72), []);
  const ticksGeo = useMemo(() => buildTurntableTicksGeometry(0.74), []);

  useEffect(() => {
    return () => {
      outerRingGeo.dispose();
      innerRingGeo.dispose();
      ticksGeo.dispose();
    };
  }, [outerRingGeo, innerRingGeo, ticksGeo]);

  return (
    <group name="TurntableRing" position={[0, 0.01, 0]} rotation={[0, rotationY, 0]}>
      {/* Vòng Ring ngoài */}
      <mesh geometry={outerRingGeo} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial
          color={resolvedAccent}
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Vòng Ring định tâm trong */}
      <mesh geometry={innerRingGeo} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial
          color={resolvedAccent}
          transparent
          opacity={0.28}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Các vạch chia độ CAD mỗi 15° và 45° (nhấc nhẹ +0.003 trên trục Y để chống trùng mặt phẳng) */}
      <lineSegments geometry={ticksGeo} position={[0, 0.003, 0]}>
        <lineBasicMaterial
          color={resolvedAccent}
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </lineSegments>
    </group>
  );
};

// ============================================================================
// 5. MAIN EXPORTED COMPONENT (ZERO CANVAS, DETERMINISTIC KINEMATICS)
// ============================================================================

export const MannequinDepthCard25D = forwardRef<THREE.Group, MannequinDepthCard25DProps>(
  (
    {
      progress = 0,
      maxTiltDeg = 25,
      tiltXDeg = 11,
      mode = 'displacement',
      layers,
      garmentTextureUrl,
      depthMapUrl,
      displacementScale = 0.35,
      bodyType = 'standard',
      accentColor = 'var(--cap-accent-indigo, #5322FF)',
      showMannequin = true,
      showTurntableRing = true,
      pbr,
      position,
      rotation,
      scale,
      visible = true,
      ...restProps
    },
    ref
  ) => {
    // 1. Giải mã màu CSS Token an toàn cho Three.js
    const resolvedAccent = useMemo(
      () => resolveThreeColor(accentColor, '#5322FF'),
      [accentColor]
    );

    // 2. Toán học Động học 100% Deterministic theo `progress` (0.0 -> 1.0)
    const safeProgress = Number.isFinite(progress) ? progress : 0;
    const clampedProgress = THREE.MathUtils.clamp(safeProgress, 0, 1);

    // Góc nghiêng Pitch cơ sở (giữ chiều sâu thẻ không bị dẹt 2D)
    const rigRotX = THREE.MathUtils.degToRad(tiltXDeg);

    // Góc lắc Yaw 2.5D giới hạn ±maxTiltDeg
    const yawDeg = Math.sin(clampedProgress * Math.PI * 2) * maxTiltDeg;
    const rigRotY = THREE.MathUtils.degToRad(yawDeg);

    // Vòng đế xoay đủ 360° theo progress
    const turntableRotY = clampedProgress * Math.PI * 2;

    // Neo xoay Pitch quanh tâm thẻ [0, 1.15, 0] để chân thẻ không bị trượt khỏi mặt đế
    const pivotY = 1.15;

    return (
      <group
        ref={ref}
        name="MannequinDepthCard25D"
        position={position}
        rotation={rotation}
        scale={scale}
        visible={visible}
        {...restProps}
      >
        {/* Cụm Nghiêng 2.5D (Mannequin Silhouette Z=-0.04 + Garment Depth Layer Z>=+0.02) */}
        <group
          name="DepthCardTiltRig"
          position={[0, pivotY, 0]}
          rotation={[rigRotX, rigRotY, 0]}
        >
          <group position={[0, -pivotY, 0]}>
            {showMannequin && (
              <MannequinSilhouettePlane
                bodyType={bodyType}
                resolvedAccent={resolvedAccent}
              />
            )}
            <GarmentDepthLayer
              mode={mode}
              layers={layers}
              garmentTextureUrl={garmentTextureUrl}
              depthMapUrl={depthMapUrl}
              displacementScale={displacementScale}
              bodyType={bodyType}
              resolvedAccent={resolvedAccent}
              pbr={pbr}
            />
          </group>
        </group>

        {/* Vòng Đế Tọa Độ CAD Xoay 360° Độc Lập */}
        {showTurntableRing && (
          <TurntableRing
            rotationY={turntableRotY}
            resolvedAccent={resolvedAccent}
          />
        )}
      </group>
    );
  }
);

MannequinDepthCard25D.displayName = 'MannequinDepthCard25D';

export default MannequinDepthCard25D;