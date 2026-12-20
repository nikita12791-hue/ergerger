import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DYNAMIC_FLAG = '__kyivDynamic';
const MUTABLE_MAT_FLAG = '__kyivMutableMat';

/** Marks one or more objects (and their entire subtrees) as dynamic so batching and culling skip them. */
export function markDynamic(...objs: (THREE.Object3D | null | undefined)[]): void {
  for (let i = 0; i < objs.length; i++) {
    const obj = objs[i];
    if (obj) {
      obj.userData[DYNAMIC_FLAG] = true;
    }
  }
}

/** Marks materials whose color/emissive properties animate at runtime so static batching keeps them isolated. */
export function markMutableMaterial(...mats: (THREE.Material | null | undefined)[]): void {
  for (let i = 0; i < mats.length; i++) {
    const mat = mats[i];
    if (mat) {
      mat.userData[MUTABLE_MAT_FLAG] = true;
    }
  }
}

function hasDynamicAncestor(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.userData[DYNAMIC_FLAG]) return true;
    cur = cur.parent;
  }
  return false;
}

interface CullingEntry {
  mesh: THREE.Object3D;
  cx: number;
  cy: number;
  cz: number;
  groundShowDist: number;
  aerialShowDist: number;
  hysteresis: number;
  visible: boolean;
  /** Low-height static batched tiles expand their range when high up so the horizon stays rich. */
  isBatchedLowTile?: boolean;
  /** Medium/large static building meshes expand with drawDistance so facades/roofs never vanish early. */
  isBuildingDetail?: boolean;
  /** Dynamic sub-pixel detail mesh: recompute live world position and never override update() hiding. */
  isDynamicDetail?: boolean;
  culledByOpt?: boolean;
}

export type OptimizerQualityTier = 'low' | 'medium' | 'high';

export interface SceneOptimizerHandle {
  mergedSourceCount: number;
  batchedMeshCount: number;
  culledCandidateCount: number;
  update: (cameraPos: THREE.Vector3) => void;
  setQualityTier: (tier: OptimizerQualityTier) => void;
  setDetailScale: (mult: number) => void;
  setDrawDistance: (dist: number) => void;
  dispose: () => void;
}

export interface OptimizeSceneOptions {
  /** Root object names whose static opaque meshes may be safely merged into spatial tiles. */
  batchRootNames: string[];
  /** Root object names whose remaining small/medium static meshes may be distance-culled. */
  cullRootNames?: string[];
  /** Root object names treated as skyline/terrain silhouettes that must never be culled as whole tiles. */
  alwaysVisibleTileRoots?: string[];
  /** Spatial tile size (meters) for merged static chunks so frustum culling stays tight. */
  tileSize?: number;
  /** Disable castShadow on meshes whose largest world bounding dimension is below this size. */
  minShadowCastSize?: number;
  /** Disable receiveShadow on tiny meshes below this size. */
  minShadowReceiveSize?: number;
  /** Initial graphics tier for distance culling & fast Lambert shading. */
  initialQualityTier?: OptimizerQualityTier;
  /** Do not split static merge buckets by castShadow/receiveShadow flags (big draw-call win when shadows are off). */
  ignoreShadowSplit?: boolean;
  /** Quantize PBR roughness/metalness/envMapIntensity in merge keys so nearly identical static materials share one batch. */
  quantizePbr?: boolean;
  /** Merge untextured and tinted textured opaque static meshes into shared vertex-color batches (huge draw-call reduction, zero visual loss). */
  mergeVertexColors?: boolean;
  /** Do not split static merge buckets solely by receiveShadow (cuts duplicate draw calls with zero visual loss). */
  ignoreReceiveShadowSplit?: boolean;
  /** Also convert distant/small static non-emissive MeshStandardMaterials to fast MeshLambertMaterial on medium tier when needed. */
  fastShaderOnMedium?: boolean;
}

interface BucketEntry {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  isAlwaysVisibleTile: boolean;
  useVertexColor: boolean;
  meshes: THREE.Mesh[];
}

/** Fast world-space AABB using cached geometry.boundingBox instead of recursive Box3.setFromObject. */
function computeMeshWorldBox(mesh: THREE.Mesh, outBox: THREE.Box3): boolean {
  const geo = mesh.geometry;
  if (!geo || !geo.attributes.position) return false;
  if (!geo.boundingBox) {
    geo.computeBoundingBox();
  }
  if (!geo.boundingBox || geo.boundingBox.isEmpty()) return false;
  outBox.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
  return !outBox.isEmpty();
}

function normalizeForMerge(
  mesh: THREE.Mesh,
  bakeColor: THREE.Color | null = null,
  bakeEmissive = false,
): THREE.BufferGeometry | null {
  const src = mesh.geometry;
  if (!src || !src.attributes.position) return null;

  let geo = src.clone();
  if (geo.index) {
    const nonIndexed = geo.toNonIndexed();
    geo.dispose();
    geo = nonIndexed;
  }
  geo.applyMatrix4(mesh.matrixWorld);

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  // Ensure consistent attribute set across merged geometries: keep position, normal, uv (+ optional vertex color)
  const posCount = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  const keep = new Set(['position', 'normal', 'uv']);
  if (bakeColor) {
    const colors = new Float32Array(posCount * 3);
    const cr = bakeEmissive ? Math.min(1, bakeColor.r) : bakeColor.r;
    const cg = bakeEmissive ? Math.min(1, bakeColor.g) : bakeColor.g;
    const cb = bakeEmissive ? Math.min(1, bakeColor.b) : bakeColor.b;
    for (let i = 0; i < posCount; i++) {
      const idx = i * 3;
      colors[idx] = cr;
      colors[idx + 1] = cg;
      colors[idx + 2] = cb;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    keep.add('color');
  }
  for (const name of Object.keys(geo.attributes)) {
    if (!keep.has(name)) {
      geo.deleteAttribute(name);
    }
  }
  // Drop morph attributes / groups that can prevent merging
  geo.clearGroups();
  return geo;
}

function canBatchMesh(mesh: THREE.Mesh, maxDim: number, maxSizeForTile: number): boolean {
  if (!mesh.visible) return false;
  if (
    (mesh as THREE.InstancedMesh).isInstancedMesh ||
    (mesh as THREE.SkinnedMesh).isSkinnedMesh
  ) {
    return false;
  }
  if (Array.isArray(mesh.material)) return false;
  const mat = mesh.material;
  if (!mat) return false;
  if (mat.transparent) return false;
  if ((mat as THREE.Material & { fog?: boolean }).fog === false) return false;
  // Skip custom shaders or clip-dependent / animated materials safely
  if ((mat as THREE.ShaderMaterial).isShaderMaterial) return false;
  if (hasDynamicAncestor(mesh)) return false;
  if (!Number.isFinite(maxDim) || maxDim <= 0 || maxDim > maxSizeForTile) return false;
  return true;
}

function hasActiveEmissive(std: THREE.MeshStandardMaterial): boolean {
  return (
    std.emissiveIntensity !== 0 &&
    (std.emissive.r > 0 || std.emissive.g > 0 || std.emissive.b > 0)
  );
}

function isUntexturedOpaqueEmissive(mat: THREE.Material): boolean {
  if (mat.userData[MUTABLE_MAT_FLAG]) return false;
  if (mat.transparent || mat.alphaTest > 0) return false;
  if ((mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return false;
  if (!(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) return false;
  const std = mat as THREE.MeshStandardMaterial;
  if (std.vertexColors || std.wireframe || std.map || std.emissiveMap) return false;
  if (std.bumpMap || std.normalMap || std.roughnessMap || std.metalnessMap || std.aoMap) return false;
  return hasActiveEmissive(std);
}

function canMergeAsVertexColor(mat: THREE.Material): boolean {
  if (mat.userData[MUTABLE_MAT_FLAG]) return false;
  if (mat.transparent || mat.alphaTest > 0) return false;
  if ((mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return false;
  if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.vertexColors || std.wireframe) return false;
    // Allow textured opaque materials too: Three.js multiplies map * vertexColor identically!
    if (std.emissiveMap) return false;
    if (hasActiveEmissive(std)) return isUntexturedOpaqueEmissive(mat);
    return true;
  }
  if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
    const b = mat as THREE.MeshBasicMaterial;
    if (b.vertexColors || b.wireframe) return false;
    return true;
  }
  return false;
}

function getMaterialMergeKey(
  mat: THREE.Material,
  quantizePbr = false,
  useVertexColor = false,
): string {
  if (mat.userData[MUTABLE_MAT_FLAG]) return `u:${mat.uuid}`;
  if (mat.transparent || mat.alphaTest > 0) return `u:${mat.uuid}`;
  if ((mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return `u:${mat.uuid}`;
  if (useVertexColor && isUntexturedOpaqueEmissive(mat)) {
    const std = mat as THREE.MeshStandardMaterial;
    return `emvc|${std.side}|${std.toneMapped ? 1 : 0}`;
  }
  if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    const std = mat as THREE.MeshStandardMaterial;
    // Skip vertex-color materials so per-vertex attributes stay intact; identical static emissives merge safely
    if (std.vertexColors) {
      return `u:${mat.uuid}`;
    }
    const r = quantizePbr ? Math.round(std.roughness * 2) * 50 : Math.round(std.roughness * 100);
    const m = quantizePbr ? Math.round(std.metalness * 2) * 50 : Math.round(std.metalness * 100);
    const env = quantizePbr ? Math.round(std.envMapIntensity) * 100 : Math.round(std.envMapIntensity * 100);
    const activeEm = hasActiveEmissive(std);
    const ei = activeEm
      ? quantizePbr
        ? Math.round(std.emissiveIntensity * 4) * 25
        : Math.round(std.emissiveIntensity * 100)
      : 0;
    const eHex = activeEm || std.emissiveMap ? std.emissive.getHexString() : '000000';
    const bs = std.bumpMap ? Math.round(std.bumpScale * 1000) : 0;
    const ns = std.normalMap ? `${Math.round(std.normalScale.x * 100)},${Math.round(std.normalScale.y * 100)}` : '0';
    return [
      useVertexColor ? 'stdvc' : 'std',
      useVertexColor ? 'vc' : std.color.getHexString(),
      eHex,
      ei,
      r,
      m,
      env,
      std.side,
      std.flatShading ? 1 : 0,
      std.wireframe ? 1 : 0,
      std.polygonOffset ? `${std.polygonOffsetFactor},${std.polygonOffsetUnits}` : '0',
      std.toneMapped ? 1 : 0,
      std.map ? std.map.uuid : '',
      std.emissiveMap ? std.emissiveMap.uuid : '',
      std.bumpMap ? `${std.bumpMap.uuid}:${bs}` : '',
      std.normalMap ? `${std.normalMap.uuid}:${ns}` : '',
      std.roughnessMap ? std.roughnessMap.uuid : '',
      std.metalnessMap ? std.metalnessMap.uuid : '',
      std.aoMap ? std.aoMap.uuid : '',
    ].join('|');
  }
  if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
    const b = mat as THREE.MeshBasicMaterial;
    if (b.vertexColors) return `u:${mat.uuid}`;
    return [
      useVertexColor ? 'basvc' : 'bas',
      useVertexColor ? 'vc' : b.color.getHexString(),
      b.side,
      b.wireframe ? 1 : 0,
      b.polygonOffset ? `${b.polygonOffsetFactor},${b.polygonOffsetUnits}` : '0',
      b.toneMapped ? 1 : 0,
      b.map ? b.map.uuid : '',
    ].join('|');
  }
  return `u:${mat.uuid}`;
}

export function optimizeKyivScene(
  scene: THREE.Scene,
  options: OptimizeSceneOptions,
): SceneOptimizerHandle {
  const tileSize = options.tileSize ?? 160;
  const minShadowCastSize = options.minShadowCastSize ?? 0.8;
  const minShadowReceiveSize = options.minShadowReceiveSize ?? 0.55;
  const maxSizeForTile = tileSize * 1.15;
  const alwaysVisibleSet = new Set(options.alwaysVisibleTileRoots ?? ['KyivTerrain']);

  scene.updateMatrixWorld(true);

  const box = new THREE.Box3();
  const sizeVec = new THREE.Vector3();
  const centerVec = new THREE.Vector3();

  // 1. Global safe shadow pruning & transparent glass depthWrite optimization (fast cached-AABB pass)
  scene.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    if ((obj as THREE.InstancedMesh).isInstancedMesh) return;
    const mesh = obj as THREE.Mesh;
    const mat = Array.isArray(mesh.material) ? null : mesh.material;

    if (mat && mat.transparent && mat.opacity <= 0.7 && !(mat as THREE.SpriteMaterial).isSpriteMaterial) {
      if (mat.opacity <= 0.45) {
        mat.depthWrite = false;
      }
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      return;
    }
    if (mat && (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
      mesh.receiveShadow = false;
    }

    if (mesh.castShadow || mesh.receiveShadow) {
      if (!computeMeshWorldBox(mesh, box)) return;
      box.getSize(sizeVec);
      const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z);
      if (mesh.castShadow && maxDim < minShadowCastSize) {
        mesh.castShadow = false;
      }
      if (mesh.receiveShadow && maxDim < minShadowReceiveSize) {
        mesh.receiveShadow = false;
      }
    }
  });

  // 2. Spatial static chunk batching on approved static roots
  const batchGroup = new THREE.Group();
  batchGroup.name = 'StaticBatchedWorld';
  const createdGeometries: THREE.BufferGeometry[] = [];
  const createdMaterials: THREE.Material[] = [];
  const buckets = new Map<string, BucketEntry>();
  const cullingEntries: CullingEntry[] = [];
  let mergedSourceCount = 0;
  let batchedMeshCount = 0;

  for (const rootName of options.batchRootNames) {
    const rootObj = scene.getObjectByName(rootName);
    if (!rootObj) continue;
    const isAlwaysVisibleRoot = alwaysVisibleSet.has(rootName);

    rootObj.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      if (!computeMeshWorldBox(mesh, box)) return;
      box.getSize(sizeVec);
      const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z);
      if (!canBatchMesh(mesh, maxDim, maxSizeForTile)) return;

      box.getCenter(centerVec);
      const tx = Math.floor(centerVec.x / tileSize);
      const tz = Math.floor(centerVec.z / tileSize);
      const mat = mesh.material as THREE.Material;
      const useVertexColor = Boolean(options.mergeVertexColors && canMergeAsVertexColor(mat));
      const matKey = getMaterialMergeKey(mat, options.quantizePbr, useVertexColor);
      const shadowKey = options.ignoreShadowSplit
        ? 's'
        : options.ignoreReceiveShadowSplit !== false
          ? `${mesh.castShadow ? 1 : 0}`
          : `${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}`;
      const key = `${matKey}|${shadowKey}|${tx}|${tz}|${isAlwaysVisibleRoot ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          material: mat,
          castShadow: mesh.castShadow,
          receiveShadow: mesh.receiveShadow,
          isAlwaysVisibleTile: isAlwaysVisibleRoot,
          useVertexColor,
          meshes: [],
        };
        buckets.set(key, bucket);
      } else {
        if (options.ignoreShadowSplit) {
          bucket.castShadow = bucket.castShadow || mesh.castShadow;
        }
        if (options.ignoreShadowSplit || options.ignoreReceiveShadowSplit !== false) {
          bucket.receiveShadow = bucket.receiveShadow || mesh.receiveShadow;
        }
      }
      bucket.meshes.push(mesh);
    });
  }

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    const geos: THREE.BufferGeometry[] = [];
    const mergedOriginals: THREE.Mesh[] = [];
    const bakeColorTmp = new THREE.Color();
    const isEmissiveVcBatch = bucket.useVertexColor && isUntexturedOpaqueEmissive(bucket.material);
    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      let bakeCol: THREE.Color | null = null;
      if (bucket.useVertexColor) {
        if (isEmissiveVcBatch) {
          const std = m.material as THREE.MeshStandardMaterial;
          const ei = Math.min(1.6, Math.max(0.25, std.emissiveIntensity));
          bakeColorTmp.setRGB(
            Math.min(1, std.color.r * 0.22 + std.emissive.r * ei),
            Math.min(1, std.color.g * 0.22 + std.emissive.g * ei),
            Math.min(1, std.color.b * 0.22 + std.emissive.b * ei),
          );
          bakeCol = bakeColorTmp;
        } else {
          bakeCol = (m.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial).color;
        }
      }
      const g = normalizeForMerge(m, bakeCol, isEmissiveVcBatch);
      if (!g) continue;
      geos.push(g);
      mergedOriginals.push(m);
    }

    if (geos.length < 2) {
      for (const g of geos) g.dispose();
      continue;
    }

    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;

    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    createdGeometries.push(merged);

    let batchMat = bucket.material;
    if (bucket.useVertexColor) {
      if (isEmissiveVcBatch) {
        const srcStd = bucket.material as THREE.MeshStandardMaterial;
        const basicMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          vertexColors: true,
          side: srcStd.side,
          toneMapped: srcStd.toneMapped,
          fog: srcStd.fog,
        });
        createdMaterials.push(basicMat);
        batchMat = basicMat;
      } else {
        const cloned = bucket.material.clone() as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
        cloned.color.setHex(0xffffff);
        cloned.vertexColors = true;
        createdMaterials.push(cloned);
        batchMat = cloned;
      }
    }

    const batchedMesh = new THREE.Mesh(merged, batchMat);
    batchedMesh.castShadow = bucket.castShadow;
    batchedMesh.receiveShadow = bucket.receiveShadow;
    batchedMesh.matrixAutoUpdate = false;
    batchedMesh.updateMatrix();
    batchGroup.add(batchedMesh);

    // Low/medium-height, non-skyline static chunks can be culled beyond street sight range,
    // while expanding toward horizon distance when the player flies or climbs up high.
    if (!bucket.isAlwaysVisibleTile && merged.boundingBox && !merged.boundingBox.isEmpty()) {
      merged.boundingBox.getSize(sizeVec);
      const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z);
      const heightY = sizeVec.y;
      if (heightY < 22.0 && maxDim < 360 && !bucket.castShadow) {
        merged.boundingBox.getCenter(centerVec);
        const isSmallBatch = maxDim < 28;
        const isMidBatch = maxDim < 95;
        cullingEntries.push({
          mesh: batchedMesh,
          cx: centerVec.x,
          cy: centerVec.y,
          cz: centerVec.z,
          groundShowDist: isSmallBatch ? 220 : isMidBatch ? 360 : 480,
          aerialShowDist: isSmallBatch ? 380 : isMidBatch ? 680 : 1050,
          hysteresis: 36,
          visible: true,
          isBatchedLowTile: true,
        });
      }
    }

    for (let i = 0; i < mergedOriginals.length; i++) {
      const orig = mergedOriginals[i];
      if (orig.parent) {
        orig.parent.remove(orig);
      }
    }
    mergedSourceCount += mergedOriginals.length;
    batchedMeshCount += 1;
  }

  if (batchedMeshCount > 0) {
    scene.add(batchGroup);
  }

  // 2b. Local rigid-parent batching for opaque static direct Mesh children inside dynamic groups
  //     (e.g., NPCs, animals, trains, trams, ships, Ferris wheel frame, elevator cabin).
  //     Each merged geometry stays parented to its exact original rigid frame in local matrix space,
  //     so every animation, rotation, door, wheel, arm, leg, and gondola keeps working identically.
  const dynMergedParents = new Set<THREE.Object3D>();
  const localBakeTmp = new THREE.Color();
  const normalizeLocalForMerge = (
    mesh: THREE.Mesh,
    bakeColor: THREE.Color | null,
    bakeEmissive: boolean,
  ): THREE.BufferGeometry | null => {
    const src = mesh.geometry;
    if (!src || !src.attributes.position) return null;
    mesh.updateMatrix();
    let geo = src.clone();
    if (geo.index) {
      const nonIndexed = geo.toNonIndexed();
      geo.dispose();
      geo = nonIndexed;
    }
    geo.applyMatrix4(mesh.matrix);
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }
    const posCount = geo.attributes.position.count;
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
    }
    const keep = new Set(['position', 'normal', 'uv']);
    if (bakeColor) {
      const colors = new Float32Array(posCount * 3);
      const cr = bakeEmissive ? Math.min(1, bakeColor.r) : bakeColor.r;
      const cg = bakeEmissive ? Math.min(1, bakeColor.g) : bakeColor.g;
      const cb = bakeEmissive ? Math.min(1, bakeColor.b) : bakeColor.b;
      for (let i = 0; i < posCount; i++) {
        const idx = i * 3;
        colors[idx] = cr;
        colors[idx + 1] = cg;
        colors[idx + 2] = cb;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      keep.add('color');
    }
    for (const name of Object.keys(geo.attributes)) {
      if (!keep.has(name)) geo.deleteAttribute(name);
    }
    geo.clearGroups();
    return geo;
  };
  for (const rootName of options.batchRootNames) {
    const rootObj = scene.getObjectByName(rootName);
    if (!rootObj) continue;
    rootObj.traverse((parent) => {
      if (dynMergedParents.has(parent)) return;
      if ((parent as THREE.Mesh).isMesh) return;
      if (!hasDynamicAncestor(parent)) return;
      if (parent.children.length < 2) return;
      dynMergedParents.add(parent);

      const localBuckets = new Map<string, BucketEntry>();
      for (let ci = 0; ci < parent.children.length; ci++) {
        const ch = parent.children[ci];
        if (!(ch as THREE.Mesh).isMesh) continue;
        const m = ch as THREE.Mesh;
        if (!m.visible || m.userData[DYNAMIC_FLAG]) continue;
        if ((m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) continue;
        if (Array.isArray(m.material) || !m.material) continue;
        const mat = m.material;
        if (mat.transparent || mat.alphaTest > 0 || mat.userData[MUTABLE_MAT_FLAG]) continue;
        if ((mat as THREE.ShaderMaterial).isShaderMaterial || (mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) continue;
        if ((mat as THREE.Material & { fog?: boolean }).fog === false) continue;
        const useVc = Boolean(options.mergeVertexColors && canMergeAsVertexColor(mat));
        const matKey = getMaterialMergeKey(mat, true, useVc);
        const shadowKey = options.ignoreShadowSplit
          ? 's'
          : `${m.castShadow ? 1 : 0}`;
        const key = `${matKey}|${shadowKey}`;
        let b = localBuckets.get(key);
        if (!b) {
          b = {
            material: mat,
            castShadow: m.castShadow,
            receiveShadow: m.receiveShadow,
            isAlwaysVisibleTile: false,
            useVertexColor: useVc,
            meshes: [],
          };
          localBuckets.set(key, b);
        } else {
          b.receiveShadow = b.receiveShadow || m.receiveShadow;
          if (options.ignoreShadowSplit) b.castShadow = b.castShadow || m.castShadow;
        }
        b.meshes.push(m);
      }

      for (const b of localBuckets.values()) {
        if (b.meshes.length < 2) continue;
        const isEmVc = b.useVertexColor && isUntexturedOpaqueEmissive(b.material);
        const geos: THREE.BufferGeometry[] = [];
        const origs: THREE.Mesh[] = [];
        for (let i = 0; i < b.meshes.length; i++) {
          const m = b.meshes[i];
          let bc: THREE.Color | null = null;
          if (b.useVertexColor) {
            if (isEmVc) {
              const std = m.material as THREE.MeshStandardMaterial;
              const ei = Math.min(1.6, Math.max(0.25, std.emissiveIntensity));
              localBakeTmp.setRGB(
                Math.min(1, std.color.r * 0.22 + std.emissive.r * ei),
                Math.min(1, std.color.g * 0.22 + std.emissive.g * ei),
                Math.min(1, std.color.b * 0.22 + std.emissive.b * ei),
              );
              bc = localBakeTmp;
            } else {
              bc = (m.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial).color;
            }
          }
          const g = normalizeLocalForMerge(m, bc, isEmVc);
          if (!g) continue;
          geos.push(g);
          origs.push(m);
        }
        if (geos.length < 2) {
          for (const g of geos) g.dispose();
          continue;
        }
        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (!merged) continue;
        merged.computeBoundingSphere();
        merged.computeBoundingBox();
        createdGeometries.push(merged);

        let batchMat = b.material;
        if (b.useVertexColor) {
          if (isEmVc) {
            const srcStd = b.material as THREE.MeshStandardMaterial;
            const bm = new THREE.MeshBasicMaterial({
              color: 0xffffff,
              vertexColors: true,
              side: srcStd.side,
              toneMapped: srcStd.toneMapped,
              fog: srcStd.fog,
            });
            createdMaterials.push(bm);
            batchMat = bm;
          } else {
            const cloned = b.material.clone() as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
            cloned.color.setHex(0xffffff);
            cloned.vertexColors = true;
            createdMaterials.push(cloned);
            batchMat = cloned;
          }
        }
        const mergedMesh = new THREE.Mesh(merged, batchMat);
        mergedMesh.castShadow = b.castShadow;
        mergedMesh.receiveShadow = b.receiveShadow;
        mergedMesh.matrixAutoUpdate = false;
        mergedMesh.updateMatrix();
        parent.add(mergedMesh);
        for (let i = 0; i < origs.length; i++) {
          parent.remove(origs[i]);
        }
        mergedSourceCount += origs.length;
        batchedMeshCount += 1;
      }
    });
  }

  // 3. Altitude-aware distance culling for remaining small & medium static meshes.
  //    Major landmarks, tall buildings (height >= 12m), bridges, and towers (maxDim > 9.5m)
  //    stay visible at every altitude so aerial views and rooftops show the full Kyiv skyline.
  const cullRootNames = options.cullRootNames ?? options.batchRootNames;
  for (const rootName of cullRootNames) {
    const rootObj = scene.getObjectByName(rootName);
    if (!rootObj) continue;

    rootObj.traverse((obj) => {
      // Distance-cull sprites (lamp halos, steam puffs, smoke) to eliminate far-field additive overdraw
      if ((obj as THREE.Sprite).isSprite) {
        if (!obj.visible) return;
        const isDynSprite = hasDynamicAncestor(obj);
        obj.getWorldPosition(centerVec);
        cullingEntries.push({
          mesh: obj,
          cx: centerVec.x,
          cy: centerVec.y,
          cz: centerVec.z,
          groundShowDist: isDynSprite ? 105 : 120,
          aerialShowDist: isDynSprite ? 85 : 95,
          hysteresis: 20,
          visible: true,
          isDynamicDetail: isDynSprite,
          culledByOpt: false,
        });
        return;
      }
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      if (!mesh.visible) return;
      if (
        (mesh as THREE.InstancedMesh).isInstancedMesh ||
        (mesh as THREE.SkinnedMesh).isSkinnedMesh
      ) {
        return;
      }
      if (hasDynamicAncestor(mesh)) {
        // Safely distance-cull small/medium sub-pixel parts inside dynamic groups beyond visible detail range.
        // Larger moving bodies (cars, cabins, buses, boats, planes, towers) always remain visible!
        if (!computeMeshWorldBox(mesh, box)) return;
        box.getSize(sizeVec);
        const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z);
        const mat = Array.isArray(mesh.material) ? null : mesh.material;
        const isTrans = Boolean(mat && mat.transparent && !(mat as THREE.SpriteMaterial).isSpriteMaterial);
        const maxDynCull = isTrans ? 5.2 : 3.4;
        if (maxDim <= 0 || maxDim > maxDynCull) return;
        box.getCenter(centerVec);
        let groundShowDist = maxDim < 0.45 ? 52 : maxDim <= 1.05 ? 92 : maxDim <= 2.35 ? 165 : 265;
        let aerialShowDist = maxDim < 0.45 ? 42 : maxDim <= 1.05 ? 78 : maxDim <= 2.35 ? 145 : 240;
        if (isTrans) {
          groundShowDist *= 0.72;
          aerialShowDist *= 0.65;
        }
        cullingEntries.push({
          mesh,
          cx: centerVec.x,
          cy: centerVec.y,
          cz: centerVec.z,
          groundShowDist,
          aerialShowDist,
          hysteresis: 18,
          visible: true,
          isDynamicDetail: true,
          culledByOpt: false,
        });
        return;
      }
      if (!computeMeshWorldBox(mesh, box)) return;

      box.getSize(sizeVec);
      const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z);
      const heightY = sizeVec.y;
      if (maxDim <= 0 || maxDim > 9.5 || heightY >= 12.0) return;

      box.getCenter(centerVec);
      let groundShowDist: number;
      let aerialShowDist: number;
      let hysteresis: number;
      if (maxDim < 0.65) {
        groundShowDist = 48;
        aerialShowDist = 36;
        hysteresis = 10;
      } else if (maxDim < 1.35) {
        groundShowDist = 76;
        aerialShowDist = 56;
        hysteresis = 12;
      } else if (maxDim <= 2.6) {
        groundShowDist = 118;
        aerialShowDist = 86;
        hysteresis = 15;
      } else if (maxDim <= 5.5) {
        groundShowDist = 200;
        aerialShowDist = 155;
        hysteresis = 20;
      } else {
        groundShowDist = 320;
        aerialShowDist = 265;
        hysteresis = 28;
      }

      // Slightly tighter distance culling on small/medium transparent overlays to curb GPU overdraw
      const mat = Array.isArray(mesh.material) ? null : mesh.material;
      if (mat && mat.transparent && !(mat as THREE.SpriteMaterial).isSpriteMaterial) {
        groundShowDist *= 0.72;
        aerialShowDist *= 0.65;
      }

      cullingEntries.push({
        mesh,
        cx: centerVec.x,
        cy: centerVec.y,
        cz: centerVec.z,
        groundShowDist,
        aerialShowDist,
        hysteresis,
        visible: true,
        isBuildingDetail: maxDim > 2.6,
      });
    });
  }

  let activeTier: OptimizerQualityTier = options.initialQualityTier ?? 'high';
  const getTierScales = (tier: OptimizerQualityTier): { ground: number; aerial: number; fastShader: boolean } => {
    if (tier === 'low') return { ground: 0.72, aerial: 0.78, fastShader: true };
    if (tier === 'medium') return { ground: 0.80, aerial: 0.86, fastShader: true };
    return { ground: 1.0, aerial: 1.0, fastShader: false };
  };

  // 4. Safe Lambert fast-shader swap cache (static opaque non-emissive MeshStandardMaterials only).
  //    Matte architecture/snow/brick/concrete/flora (roughness >= 0.45, metalness < 0.25, no normal/roughnessMap)
  //    look virtually identical under MeshLambertMaterial while bypassing GGX PBR + PMREM IBL on every pixel!
  //    Dynamic emissives, transparent glass, and shiny metallic hero items keep full PBR.
  const lambertCache = new Map<THREE.MeshStandardMaterial, THREE.MeshLambertMaterial>();
  const swapEntries: Array<{
    mesh: THREE.Mesh;
    orig: THREE.MeshStandardMaterial;
    fast: THREE.MeshLambertMaterial;
    alwaysFast: boolean;
  }> = [];
  const getOrCreateLambert = (std: THREE.MeshStandardMaterial): THREE.MeshLambertMaterial => {
    let lam = lambertCache.get(std);
    if (!lam) {
      lam = new THREE.MeshLambertMaterial({
        color: std.color.clone(),
        map: std.map,
        side: std.side,
        wireframe: std.wireframe,
        fog: std.fog,
        toneMapped: std.toneMapped,
        polygonOffset: std.polygonOffset,
        polygonOffsetFactor: std.polygonOffsetFactor,
        polygonOffsetUnits: std.polygonOffsetUnits,
        flatShading: std.flatShading,
        vertexColors: std.vertexColors,
        alphaTest: std.alphaTest,
        emissive: std.emissive.clone(),
        emissiveIntensity: std.emissiveIntensity,
        emissiveMap: std.emissiveMap,
      });
      lambertCache.set(std, lam);
    }
    return lam;
  };
  scene.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if (Array.isArray(mesh.material)) return;
    const mat = mesh.material;
    if (!(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
    if ((mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return;
    const std = mat as THREE.MeshStandardMaterial;
    if (std.transparent) return;
    if (std.userData[MUTABLE_MAT_FLAG]) return;
    if (hasDynamicAncestor(mesh)) return;
    const isHighMetal = std.metalness >= 0.72;
    const alwaysFast =
      !isHighMetal &&
      std.roughness >= 0.45 &&
      std.metalness < 0.25 &&
      !std.normalMap &&
      !std.roughnessMap &&
      !std.metalnessMap;
    const fast = getOrCreateLambert(std);
    if (alwaysFast) {
      mesh.material = fast;
    }
    swapEntries.push({ mesh, orig: std, fast, alwaysFast });
  });

  let fastShaderApplied = false;
  let lastCullX = Infinity;
  let lastCullY = Infinity;
  let lastCullZ = Infinity;

  const applyFastShaderMode = (enabled: boolean) => {
    if (enabled === fastShaderApplied) return;
    fastShaderApplied = enabled;
    for (let i = 0; i < swapEntries.length; i++) {
      const s = swapEntries[i];
      if (s.alwaysFast) continue;
      s.mesh.material = enabled ? s.fast : s.orig;
    }
  };

  let detailDistanceMult = 1.0;
  let activeDrawDistance = 1000;

  const setQualityTier = (tier: OptimizerQualityTier) => {
    activeTier = tier;
    const cfg = getTierScales(tier);
    applyFastShaderMode(cfg.fastShader);
    // Force immediate re-evaluation of distance culling with the new tier scale
    lastCullX = Infinity;
    lastCullY = Infinity;
    lastCullZ = Infinity;
  };

  const setDetailScale = (mult: number) => {
    const clamped = Math.max(0.35, Math.min(2.0, Number.isFinite(mult) ? mult : 1.0));
    if (Math.abs(clamped - detailDistanceMult) < 0.005) return;
    detailDistanceMult = clamped;
    lastCullX = Infinity;
    lastCullY = Infinity;
    lastCullZ = Infinity;
  };

  const setDrawDistance = (dist: number) => {
    const clamped = Math.max(250, Math.min(2400, Number.isFinite(dist) ? dist : 1000));
    if (Math.abs(clamped - activeDrawDistance) < 5) return;
    activeDrawDistance = clamped;
    lastCullX = Infinity;
    lastCullY = Infinity;
    lastCullZ = Infinity;
  };

  // Apply initial tier right away
  applyFastShaderMode(getTierScales(activeTier).fastShader);

  const update = (cameraPos: THREE.Vector3) => {
    if (cullingEntries.length === 0) return;
    const mdx = cameraPos.x - lastCullX;
    const mdy = cameraPos.y - lastCullY;
    const mdz = cameraPos.z - lastCullZ;
    // Re-evaluate when camera moves >= 16m or shifts altitude >= 8m
    if (mdx * mdx + mdy * mdy + mdz * mdz < 256 && Math.abs(mdy) < 8) return;
    lastCullX = cameraPos.x;
    lastCullY = cameraPos.y;
    lastCullZ = cameraPos.z;

    const px = cameraPos.x;
    const py = cameraPos.y;
    const pz = cameraPos.z;
    const tierScale = getTierScales(activeTier);
    // Smooth blend from street-level (<= 24m) to aerial view (>= 62m)
    const aerialBlend = py <= 24 ? 0 : py >= 62 ? 1 : (py - 24) / 38;
    const drawBoost = activeDrawDistance > 900 ? Math.min(1.65, 1.0 + (activeDrawDistance - 900) / 1400) : 1.0;
    const lowTileCapG = activeDrawDistance * 0.78;
    const lowTileMinA = activeDrawDistance * 0.85;
    const lowTileCapA = activeDrawDistance;
    const gBase = tierScale.ground * detailDistanceMult;
    const aBase = tierScale.aerial * detailDistanceMult;
    const gBldg = tierScale.ground * Math.max(detailDistanceMult, Math.min(1.35, drawBoost * 0.9));
    const aBldg = tierScale.aerial * Math.max(detailDistanceMult, Math.min(1.4, drawBoost * 0.9));

    for (let i = 0; i < cullingEntries.length; i++) {
      const e = cullingEntries[i];
      let ex = e.cx;
      let ey = e.cy;
      let ez = e.cz;
      if (e.isDynamicDetail) {
        // Skip dynamic items already intentionally hidden by their own update() loop
        if (!e.culledByOpt && !e.mesh.visible) continue;
        // Skip updating world position if parent chain is hidden
        let p = e.mesh.parent;
        let parentHidden = false;
        while (p) {
          if (!p.visible) {
            parentHidden = true;
            break;
          }
          p = p.parent;
        }
        if (parentHidden) continue;
        // Read live world translation directly without triggering ancestor updateWorldMatrix traversal
        const mwe = e.mesh.matrixWorld.elements;
        ex = mwe[12];
        ey = mwe[13];
        ez = mwe[14];
      }
      const dx = ex - px;
      const dz = ez - pz;
      const dy = ey - py;
      // For low batched tiles & aerial view, evaluate horizontal distance so high flight
      // still sees the city directly beneath and across the horizon cleanly.
      const distSq = e.isBatchedLowTile ? dx * dx + dz * dz : dx * dx + dy * dy + dz * dz;
      const gDist = e.isBatchedLowTile
        ? Math.min(
            Math.max(e.groundShowDist * gBase * (e.groundShowDist >= 400 ? drawBoost : 1.0), 180),
            lowTileCapG,
          )
        : e.isBuildingDetail
          ? e.groundShowDist * gBldg
          : e.groundShowDist * gBase;
      const aDist = e.isBatchedLowTile
        ? Math.min(
            Math.max(e.aerialShowDist * aBase, e.aerialShowDist >= 600 ? lowTileMinA : 0),
            lowTileCapA,
          )
        : e.isBuildingDetail
          ? e.aerialShowDist * aBldg
          : e.aerialShowDist * aBase;
      const showDist = gDist + (aDist - gDist) * aerialBlend;
      const showDistSq = showDist * showDist;
      const hideDist = showDist + e.hysteresis;
      const hideDistSq = hideDist * hideDist;

      if (e.isDynamicDetail) {
        if (!e.culledByOpt && distSq > hideDistSq) {
          e.culledByOpt = true;
          e.visible = false;
          e.mesh.visible = false;
        } else if (e.culledByOpt && distSq < showDistSq) {
          e.culledByOpt = false;
          e.visible = true;
          e.mesh.visible = true;
        }
      } else if (e.visible && distSq > hideDistSq) {
        e.visible = false;
        e.mesh.visible = false;
      } else if (!e.visible && distSq < showDistSq) {
        e.visible = true;
        e.mesh.visible = true;
      }
    }
  };

  const dispose = () => {
    if (fastShaderApplied) {
      applyFastShaderMode(false);
    }
    for (const lam of lambertCache.values()) {
      lam.dispose();
    }
    lambertCache.clear();
    if (batchGroup.parent) {
      batchGroup.parent.remove(batchGroup);
    }
    for (let i = 0; i < createdGeometries.length; i++) {
      createdGeometries[i].dispose();
    }
    createdGeometries.length = 0;
    for (let i = 0; i < createdMaterials.length; i++) {
      createdMaterials[i].dispose();
    }
    createdMaterials.length = 0;
  };

  return {
    mergedSourceCount,
    batchedMeshCount,
    culledCandidateCount: cullingEntries.length,
    update,
    setQualityTier,
    setDetailScale,
    setDrawDistance,
    dispose,
  };
}
