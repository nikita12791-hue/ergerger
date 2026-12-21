import * as THREE from 'three';
import type { ShopItem } from '../types/scene';
import type { KyivTextureLibrary } from './textures';
import type { BoxCollider } from './worldTerrain';
import { markDynamic, markMutableMaterial } from './sceneOptimizer';

export interface KyivExpansion3Params {
  colliders: BoxCollider[];
  shopZones: {
    x: number;
    y: number;
    z: number;
    radius: number;
    info: { shopId: string; title: string; cashierName: string; items: ShopItem[] };
  }[];
  disposables: { dispose: () => void }[];
  textures: KyivTextureLibrary;
}

export interface KyivExpansion3Handle {
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
  dispose: () => void;
}

function makeSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  borderHex: string,
  textHex: string,
  subHex: string,
  stripeHazard = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);
    if (stripeHazard) {
      ctx.fillStyle = '#eab308';
      for (let x = -160; x < c.width + 160; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 24, 0);
        ctx.lineTo(x + 4, 24);
        ctx.lineTo(x - 20, 24);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, c.height - 24);
        ctx.lineTo(x + 24, c.height - 24);
        ctx.lineTo(x + 4, c.height);
        ctx.lineTo(x - 20, c.height);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = textHex;
    ctx.font = 'bold 46px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, c.width / 2, c.height * 0.44);
    ctx.fillStyle = subHex;
    ctx.font = 'bold 24px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(subtitle, c.width / 2, c.height * 0.72);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const s = 16;
    for (let y = 0; y < 64; y += s) {
      for (let x = 0; x < 256; x += s) {
        ctx.fillStyle = ((x / s + y / s) & 1) === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(x, y, s, s);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeRadiationIconTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = '#111827';
    ctx.translate(128, 128);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 88, i * ((Math.PI * 2) / 3) - 0.52, i * ((Math.PI * 2) / 3) + 0.52);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMistTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(134, 168, 122, 0.36)');
    grad.addColorStop(0.55, 'rgba(110, 138, 108, 0.16)');
    grad.addColorStop(1, 'rgba(80, 105, 82, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSarcophagusTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Base weathered galvanized steel cladding
    ctx.fillStyle = '#73828f';
    ctx.fillRect(0, 0, 512, 512);
    // Vertical corrugated standing-seam ribs
    for (let x = 0; x < 512; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(30,41,59,0.28)' : 'rgba(226,232,240,0.16)';
      ctx.fillRect(x, 0, 5, 512);
      ctx.fillStyle = 'rgba(15,23,42,0.14)';
      ctx.fillRect(x + 6, 0, 2, 512);
    }
    // Horizontal riveted structural panel bands
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = 'rgba(30,41,59,0.42)';
      ctx.fillRect(0, y, 512, 5);
      ctx.fillStyle = 'rgba(203,213,225,0.2)';
      ctx.fillRect(0, y + 5, 512, 2);
      for (let x = 8; x < 512; x += 32) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y + 10, 3, 3);
        ctx.fillRect(x, y + 54, 3, 3);
      }
    }
    // Darker industrial louver vents across mid-band
    for (let y = 192; y < 256; y += 10) {
      ctx.fillStyle = 'rgba(15,23,42,0.52)';
      ctx.fillRect(24, y, 180, 5);
      ctx.fillRect(308, y, 180, 5);
    }
    // Subtle weathering, soot & rust streaks
    for (let i = 0; i < 42; i++) {
      const rx = (i * 89) % 512;
      const ry = (i * 53) % 440;
      const rw = 8 + (i % 4) * 7;
      const rh = 24 + (i % 5) * 18;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(92,64,51,0.18)' : 'rgba(30,41,59,0.16)';
      ctx.fillRect(rx, ry, rw, rh);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function makePripyatFacadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Weathered grey-olive Soviet concrete panels
    ctx.fillStyle = '#737972';
    ctx.fillRect(0, 0, 512, 512);
    // Panel seam grid (4 cols x 4 rows per tile)
    const cw = 128;
    const ch = 128;
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const px = gx * cw;
        const py = gy * ch;
        // Slight tone variation per precast slab
        const shade = ((gx * 7 + gy * 13) % 5) * 4 - 8;
        ctx.fillStyle = `rgb(${115 + shade},${121 + shade},${113 + shade})`;
        ctx.fillRect(px + 2, py + 2, cw - 4, ch - 4);
        // Dark mortar joint
        ctx.strokeStyle = 'rgba(38,42,38,0.65)';
        ctx.lineWidth = 3;
        ctx.strokeRect(px, py, cw, ch);
        // Weathering drip under windowsill
        ctx.fillStyle = 'rgba(42,50,40,0.34)';
        ctx.fillRect(px + 26, py + 82, 76, 36);
        // Recessed hollow window frame
        const broken = (gx * 3 + gy * 5) % 4 === 0;
        ctx.fillStyle = '#1d2420';
        ctx.fillRect(px + 28, py + 24, 72, 58);
        // Mullions
        ctx.fillStyle = '#474e47';
        ctx.fillRect(px + 62, py + 24, 4, 58);
        ctx.fillRect(px + 28, py + 44, 72, 4);
        // Glass shard glint on intact panes
        if (!broken) {
          ctx.fillStyle = 'rgba(148,163,184,0.28)';
          ctx.fillRect(px + 31, py + 27, 28, 15);
          ctx.fillRect(px + 68, py + 50, 29, 28);
        } else {
          // Cracked empty dark corner
          ctx.fillStyle = 'rgba(10,14,12,0.75)';
          ctx.beginPath();
          ctx.moveTo(px + 28, py + 24);
          ctx.lineTo(px + 60, py + 24);
          ctx.lineTo(px + 42, py + 82);
          ctx.lineTo(px + 28, py + 82);
          ctx.closePath();
          ctx.fill();
        }
        // Concrete sill
        ctx.fillStyle = '#9aa199';
        ctx.fillRect(px + 24, py + 80, 80, 6);
        // Moss/rust streak along seam
        if ((gx + gy) % 2 === 0) {
          ctx.fillStyle = 'rgba(65,78,52,0.25)';
          ctx.fillRect(px + 4, py + 6, 12, 60);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeCrackedConcreteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5f6760';
    ctx.fillRect(0, 0, 512, 512);
    // Concrete slab grid
    for (let y = 0; y < 512; y += 128) {
      for (let x = 0; x < 512; x += 128) {
        const delta = ((x * 3 + y * 5) % 18) - 9;
        ctx.fillStyle = `rgb(${95 + delta},${102 + delta},${96 + delta})`;
        ctx.fillRect(x + 2, y + 2, 124, 124);
        ctx.strokeStyle = 'rgba(30,36,31,0.55)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, 128, 128);
      }
    }
    // Mottled ash, dust, moss & frost speckles
    for (let i = 0; i < 160; i++) {
      const px = (i * 97) % 512;
      const py = (i * 61) % 512;
      const r = 6 + (i % 5) * 6;
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(212,226,238,0.16)'
          : i % 3 === 0
            ? 'rgba(68,86,58,0.22)'
            : 'rgba(38,44,40,0.18)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle slab cracks
    ctx.strokeStyle = 'rgba(24,28,24,0.58)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      let cx = (i * 113) % 512;
      let cy = (i * 79) % 512;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += ((i + s * 7) % 21) - 10;
        cy += 10 + ((i + s * 3) % 14);
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function makeCopperRoofTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(19,78,74,0.45)' : 'rgba(94,234,212,0.22)';
      ctx.fillRect(x, 0, 4, 256);
    }
    for (let y = 0; y < 256; y += 48) {
      ctx.fillStyle = 'rgba(15,52,48,0.3)';
      ctx.fillRect(0, y, 256, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function makeWeatheredSteelTexture(baseHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = 'rgba(15,23,42,0.16)';
      ctx.fillRect(0, y, 256, 3);
    }
    for (let i = 0; i < 40; i++) {
      const rx = (i * 67) % 256;
      const ry = (i * 43) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(15,23,42,0.14)' : 'rgba(226,232,240,0.10)';
      ctx.fillRect(rx, ry, 10 + (i % 4) * 6, 18 + (i % 3) * 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function buildKyivExpansion3(scene: THREE.Scene, params: KyivExpansion3Params): KyivExpansion3Handle {
  const { colliders, shopZones, disposables, textures } = params;
  const root = new THREE.Group();
  root.name = 'KyivExpansion3';

  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };
  const addBoxCollider = (cx: number, cz: number, sx: number, sz: number, topY: number, minY = -0.5) => {
    colliders.push({
      minX: cx - sx / 2,
      maxX: cx + sx / 2,
      minZ: cz - sz / 2,
      maxZ: cz + sz / 2,
      minY,
      maxY: topY,
    });
  };
  const dummy = new THREE.Object3D();

  // Shared fast Lambert / Basic materials (ZERO global PointLight/SpotLight overhead!)
  const snowMat = track(new THREE.MeshLambertMaterial({ color: 0xdfe9f5 }));
  const asphaltMat = track(new THREE.MeshLambertMaterial({ color: 0x3b4452, map: textures.asphaltSnow }));
  const concreteMat = track(new THREE.MeshLambertMaterial({ color: 0x7c8594 }));
  const darkConcreteMat = track(new THREE.MeshLambertMaterial({ color: 0x4b5563 }));
  const whiteMat = track(new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
  const redMat = track(new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  const yellowMat = track(new THREE.MeshLambertMaterial({ color: 0xd9a928 }));
  const steelMat = track(new THREE.MeshLambertMaterial({ color: 0x334155 }));
  const pineMat = track(new THREE.MeshLambertMaterial({ color: 0x1e4d34 }));
  const trunkMat = track(new THREE.MeshLambertMaterial({ color: 0x4d3423 }));
  const warmGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xffe49e }));
  const cyanGlowMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const greenGlowMat = track(new THREE.MeshBasicMaterial({ color: 0x84cc16 }));
  const redGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xf87171 }));

  // =========================================================================
  // 1. АВТОДРОМ «ЧАЙКА» (center: -505, -80) — Racing Oval, Pits & Drift Pad
  // =========================================================================
  const chX = -505;
  const chZ = -80;
  const chGrp = new THREE.Group();
  chGrp.name = 'AutodromeChaika';

  // Ground apron covering entire complex (skirt down below terrain so zero floating)
  const chBase = new THREE.Mesh(track(new THREE.BoxGeometry(156, 0.85, 174)), snowMat);
  chBase.position.set(chX, -0.37, chZ);
  chBase.receiveShadow = true;
  chGrp.add(chBase);

  // Build stadium/oval asphalt track loop via extruded ring shape (rxOuter=62, rzOuter=74; rxInner=42, rzInner=54)
  const makeOvalPoints = (rx: number, rz: number, segs: number): THREE.Vector2[] => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector2(Math.cos(a) * rx, Math.sin(a) * rz));
    }
    return pts;
  };
  const trackShape = new THREE.Shape(makeOvalPoints(62, 74, 48));
  trackShape.holes.push(new THREE.Path(makeOvalPoints(42, 54, 48).reverse()));
  const trackGeo = track(new THREE.ShapeGeometry(trackShape, 1));
  trackGeo.rotateX(-Math.PI / 2);
  const trackMesh = new THREE.Mesh(trackGeo, asphaltMat);
  trackMesh.position.set(chX, 0.11, chZ);
  trackMesh.receiveShadow = true;
  chGrp.add(trackMesh);

  // Center drift donut pad inside the oval
  const driftPadGeo = track(new THREE.CylinderGeometry(20, 20, 0.14, 32));
  const driftPad = new THREE.Mesh(driftPadGeo, asphaltMat);
  driftPad.position.set(chX, 0.08, chZ);
  driftPad.receiveShadow = true;
  chGrp.add(driftPad);

  // Painted circular drift ring markings
  const driftRing = new THREE.Mesh(
    track(new THREE.RingGeometry(11.5, 12.2, 32)).rotateX(-Math.PI / 2),
    whiteMat,
  );
  driftRing.position.set(chX, 0.165, chZ);
  chGrp.add(driftRing);
  const driftCenterRing = new THREE.Mesh(
    track(new THREE.RingGeometry(3.5, 4.1, 24)).rotateX(-Math.PI / 2),
    redMat,
  );
  driftCenterRing.position.set(chX, 0.165, chZ);
  chGrp.add(driftCenterRing);

  // Connecting road east from Chaika straight towards main Kyiv west bank
  const chAccessRoad = new THREE.Mesh(track(new THREE.BoxGeometry(88, 0.14, 14)), asphaltMat);
  chAccessRoad.position.set(chX + 104, 0.06, chZ);
  chGrp.add(chAccessRoad);

  // Instanced red-white rumble curbs & tire barriers around track perimeter
  const curbGeo = track(new THREE.BoxGeometry(3.2, 0.18, 1.35));
  const curbCount = 96;
  const curbRedInst = new THREE.InstancedMesh(curbGeo, redMat, curbCount / 2);
  const curbWhiteInst = new THREE.InstancedMesh(curbGeo, whiteMat, curbCount / 2);
  let rIdx = 0;
  let wIdx = 0;
  for (let i = 0; i < curbCount; i++) {
    const a = (i / curbCount) * Math.PI * 2;
    const isOuter = i % 2 === 0;
    const rx = isOuter ? 63.0 : 41.0;
    const rz = isOuter ? 75.0 : 53.0;
    const px = chX + Math.cos(a) * rx;
    const pz = chZ + Math.sin(a) * rz;
    const tx = -Math.sin(a) * rx;
    const tz = Math.cos(a) * rz;
    dummy.position.set(px, 0.13, pz);
    dummy.rotation.set(0, Math.atan2(tx, tz) + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    if (((i >> 1) & 1) === 0 && rIdx < curbRedInst.count) {
      curbRedInst.setMatrixAt(rIdx++, dummy.matrix);
    } else if (wIdx < curbWhiteInst.count) {
      curbWhiteInst.setMatrixAt(wIdx++, dummy.matrix);
    }
  }
  curbRedInst.count = rIdx;
  curbWhiteInst.count = wIdx;
  curbRedInst.instanceMatrix.needsUpdate = true;
  curbWhiteInst.instanceMatrix.needsUpdate = true;
  chGrp.add(curbRedInst, curbWhiteInst);

  // Outer tire barriers (40 black/white stacks)
  const tireMat = track(new THREE.MeshLambertMaterial({ color: 0x18181b }));
  const tireInst = new THREE.InstancedMesh(
    track(new THREE.CylinderGeometry(0.65, 0.65, 0.9, 8)),
    tireMat,
    40,
  );
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    dummy.position.set(chX + Math.cos(a) * 65.5, 0.5, chZ + Math.sin(a) * 77.5);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1.2, 1, 1.2);
    dummy.updateMatrix();
    tireInst.setMatrixAt(i, dummy.matrix);
  }
  tireInst.instanceMatrix.needsUpdate = true;
  chGrp.add(tireInst);

  // Checkered Start / Finish Line on East straight (x = chX + 52, z = chZ)
  const checkerTex = track(makeCheckerTexture());
  const checkerLine = new THREE.Mesh(
    track(new THREE.PlaneGeometry(20, 3.6)).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ map: checkerTex })),
  );
  checkerLine.position.set(chX + 52, 0.145, chZ);
  chGrp.add(checkerLine);

  // Start / Finish Gantry Arch with illuminated sign & pulsing race lights
  const gantryX = chX + 52;
  const gantryPostGeo = track(new THREE.BoxGeometry(1.1, 10.5, 1.1));
  const postL = new THREE.Mesh(gantryPostGeo, steelMat);
  postL.position.set(gantryX - 10.8, 5.2, chZ);
  const postR = new THREE.Mesh(gantryPostGeo, steelMat);
  postR.position.set(gantryX + 10.8, 5.2, chZ);
  const gantryBeam = new THREE.Mesh(track(new THREE.BoxGeometry(23.6, 2.2, 1.4)), steelMat);
  gantryBeam.position.set(gantryX, 9.8, chZ);
  const chaikaSignTex = track(
    makeSignTexture('АВТОДРОМ «ЧАЙКА»', 'СТАРТ · ФІНІШ · ДРИФТ-ТРЕК', '#0f172a', '#ef4444', '#f8fafc', '#fde047'),
  );
  const chaikaSignMat = track(new THREE.MeshBasicMaterial({ map: chaikaSignTex }));
  const signF = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 4.4)), chaikaSignMat);
  signF.position.set(gantryX, 10.2, chZ + 0.76);
  const signB = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 4.4)), chaikaSignMat);
  signB.position.set(gantryX, 10.2, chZ - 0.76);
  signB.rotation.y = Math.PI;
  chGrp.add(postL, postR, gantryBeam, signF, signB);
  addBoxCollider(gantryX - 10.8, chZ, 1.3, 1.3, 10.5);
  addBoxCollider(gantryX + 10.8, chZ, 1.3, 1.3, 10.5);

  const raceLightMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  markMutableMaterial(raceLightMat);
  const raceLights: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 1.85, 0.7)), steelMat);
    housing.position.set(gantryX - 4.8 + i * 2.4, 8.2, chZ + 0.65);
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 8, 8)), raceLightMat);
    bulb.position.set(gantryX - 4.8 + i * 2.4, 8.2, chZ + 0.96);
    chGrp.add(housing, bulb);
    raceLights.push(bulb);
  }

  // Pit-Lane Garages inside east infield + overhang canopy + numbered box banners + pit wall
  const pitRoof = new THREE.Mesh(track(new THREE.BoxGeometry(10, 0.9, 36)), redMat);
  pitRoof.position.set(chX + 30, 5.2, chZ);
  const pitCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 0.35, 36)), steelMat);
  pitCanopy.position.set(chX + 36.8, 4.65, chZ);
  const pitBody = new THREE.Mesh(track(new THREE.BoxGeometry(9.2, 5.0, 34)), whiteMat);
  pitBody.position.set(chX + 30, 2.5, chZ);
  const pitWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 1.25, 34)), concreteMat);
  pitWall.position.set(chX + 41.2, 0.65, chZ);
  chGrp.add(pitRoof, pitCanopy, pitBody, pitWall);
  addBoxCollider(chX + 30, chZ, 10, 35, 5.8);
  addBoxCollider(chX + 41.2, chZ, 0.8, 34, 1.4);
  for (let g = 0; g < 4; g++) {
    const door = new THREE.Mesh(track(new THREE.PlaneGeometry(6.2, 3.6)), darkConcreteMat);
    door.position.set(chX + 34.65, 1.9, chZ - 12 + g * 8);
    door.rotation.y = Math.PI / 2;
    const boxTex = track(
      makeSignTexture(`BOX 0${g + 1}`, 'PIT LANE', '#0f172a', '#ef4444', '#f8fafc', '#fde047'),
    );
    const boxBanner = new THREE.Mesh(
      track(new THREE.PlaneGeometry(5.6, 1.25)),
      track(new THREE.MeshBasicMaterial({ map: boxTex })),
    );
    boxBanner.position.set(chX + 39.06, 4.65, chZ - 12 + g * 8);
    boxBanner.rotation.y = Math.PI / 2;
    chGrp.add(door, boxBanner);
  }

  // Grandstand Bleachers on East outside + instanced colored seats & spectator silhouettes
  const standX = chX + 71;
  for (let tier = 0; tier < 4; tier++) {
    const step = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.8, 1.1 + tier * 0.9, 38)),
      tier % 2 === 0 ? concreteMat : redMat,
    );
    step.position.set(standX + tier * 2.2, (1.1 + tier * 0.9) / 2, chZ);
    chGrp.add(step);
  }
  const seatCount = 4 * 16;
  const seatInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.65, 0.55, 0.7)), yellowMat, seatCount);
  const specGeo = track(new THREE.CylinderGeometry(0.28, 0.34, 1.45, 6));
  const specMat = track(new THREE.MeshLambertMaterial({ color: 0x334155 }));
  const specInst = new THREE.InstancedMesh(specGeo, specMat, 36);
  let sIdx = 0;
  let spIdx = 0;
  for (let tier = 0; tier < 4; tier++) {
    const sy = 1.1 + tier * 0.9;
    for (let c = 0; c < 16; c++) {
      dummy.position.set(standX + tier * 2.2 - 0.5, sy + 0.25, chZ - 16.5 + c * 2.2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      seatInst.setMatrixAt(sIdx++, dummy.matrix);
      if ((tier + c * 3) % 2 === 0 && spIdx < 36) {
        dummy.position.set(standX + tier * 2.2 - 0.3, sy + 0.9, chZ - 16.5 + c * 2.2);
        dummy.updateMatrix();
        specInst.setMatrixAt(spIdx++, dummy.matrix);
      }
    }
  }
  seatInst.instanceMatrix.needsUpdate = true;
  specInst.count = spIdx;
  specInst.instanceMatrix.needsUpdate = true;
  const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 0.4, 40)), whiteMat);
  canopy.position.set(standX + 3.3, 8.6, chZ);
  chGrp.add(seatInst, specInst, canopy);
  addBoxCollider(standX + 3.3, chZ, 9.5, 38, 8.8);

  // Additional stacked tire barriers along tight infield & west hairpin corners
  const stackRedInst = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.68, 0.68, 0.85, 8)), redMat, 24);
  const stackWhiteInst = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.68, 0.68, 0.85, 8)), whiteMat, 24);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const tx = chX + Math.cos(a) * 39.2;
    const tz = chZ + Math.sin(a) * 51.2;
    dummy.position.set(tx, 0.48, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stackRedInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, 1.32, tz);
    dummy.updateMatrix();
    stackWhiteInst.setMatrixAt(i, dummy.matrix);
  }
  stackRedInst.instanceMatrix.needsUpdate = true;
  stackWhiteInst.instanceMatrix.needsUpdate = true;
  chGrp.add(stackRedInst, stackWhiteInst);

  // Trackside Fuel Station «АЗС · ЧАЙКА» (north of approach road)
  const azsX = chX + 96;
  const azsZ = chZ - 20;
  const azsApron = new THREE.Mesh(track(new THREE.BoxGeometry(20, 0.14, 15)), concreteMat);
  azsApron.position.set(azsX, 0.09, azsZ);
  const azsCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(18, 0.85, 11)), redMat);
  azsCanopy.position.set(azsX, 5.2, azsZ);
  const azsFascia = new THREE.Mesh(track(new THREE.BoxGeometry(18.2, 0.35, 11.2)), warmGlowMat);
  azsFascia.position.set(azsX, 4.59, azsZ);
  const azsSignTex = track(makeSignTexture('АЗС · ЧАЙКА 98/100', 'ПАЛЬНЕ · ПІТ-СТОП', '#7f1d1d', '#fde047', '#ffffff', '#fde047'));
  const azsSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(14, 2.5)),
    track(new THREE.MeshBasicMaterial({ map: azsSignTex })),
  );
  azsSign.position.set(azsX, 5.4, azsZ + 5.68);
  chGrp.add(azsApron, azsCanopy, azsFascia, azsSign);
  for (const dx of [-7, 7]) {
    for (const dz of [-4, 4]) {
      const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 5.0, 0.55)), whiteMat);
      col.position.set(azsX + dx, 2.5, azsZ + dz);
      chGrp.add(col);
    }
  }
  for (const px of [-3.5, 3.5]) {
    const pump = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 2.1, 0.85)), whiteMat);
    pump.position.set(azsX + px, 1.1, azsZ);
    const screen = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.5, 0.9)), cyanGlowMat);
    screen.position.set(azsX + px, 1.65, azsZ);
    chGrp.add(pump, screen);
  }
  addBoxCollider(azsX - 7, azsZ, 0.8, 8.5, 5.0);
  addBoxCollider(azsX + 7, azsZ, 0.8, 8.5, 5.0);

  // Trackside Service Bay «СТО · ЧАЙКА» (south of approach road)
  const stoX = chX + 96;
  const stoZ = chZ + 22;
  const stoBody = new THREE.Mesh(track(new THREE.BoxGeometry(18, 5.6, 12)), whiteMat);
  stoBody.position.set(stoX, 2.8, stoZ);
  const stoRoof = new THREE.Mesh(track(new THREE.BoxGeometry(19, 0.65, 13)), steelMat);
  stoRoof.position.set(stoX, 5.8, stoZ);
  const stoStripe = new THREE.Mesh(track(new THREE.BoxGeometry(18.2, 0.5, 12.2)), yellowMat);
  stoStripe.position.set(stoX, 4.9, stoZ);
  const stoDoorL = new THREE.Mesh(track(new THREE.PlaneGeometry(5.8, 3.9)), darkConcreteMat);
  stoDoorL.position.set(stoX - 4.2, 2.0, stoZ - 6.08);
  stoDoorL.rotation.y = Math.PI;
  const stoDoorR = new THREE.Mesh(track(new THREE.PlaneGeometry(5.8, 3.9)), darkConcreteMat);
  stoDoorR.position.set(stoX + 4.2, 2.0, stoZ - 6.08);
  stoDoorR.rotation.y = Math.PI;
  const stoSignTex = track(makeSignTexture('СТО · ЧАЙКА МОТОРС', 'ШИНОМОНТАЖ · РЕМОНТ · БАЛАНС', '#0f172a', '#eab308', '#fde047', '#f8fafc'));
  const stoSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(14, 2.6)),
    track(new THREE.MeshBasicMaterial({ map: stoSignTex })),
  );
  stoSign.position.set(stoX, 6.2, stoZ - 6.6);
  stoSign.rotation.y = Math.PI;
  chGrp.add(stoBody, stoRoof, stoStripe, stoDoorL, stoDoorR, stoSign);
  addBoxCollider(stoX, stoZ, 18.2, 12.2, 6.0);

  // Checkpoint marker pylons (CP1 North, CP2 West, CP3 South) — visual guides for lap timer
  const cpCoords: [number, number][] = [
    [chX, chZ + 64],
    [chX - 52, chZ],
    [chX, chZ - 64],
  ];
  for (const [cx, cz] of cpCoords) {
    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(6.8, 0.35, 8, 24, Math.PI)),
      cyanGlowMat,
    );
    ring.position.set(cx, 0.1, cz);
    ring.rotation.y = cx === chX ? Math.PI / 2 : 0;
    chGrp.add(ring);
  }

  // 4 Floodlight towers (emissive heads, zero global PointLights!)
  const floodPositions: [number, number][] = [
    [chX - 66, chZ - 60],
    [chX - 66, chZ + 60],
    [chX + 66, chZ - 60],
    [chX + 66, chZ + 60],
  ];
  for (const [fx, fz] of floodPositions) {
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.45, 19, 6)), steelMat);
    pole.position.set(fx, 9.5, fz);
    const head = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 1.4, 0.9)), warmGlowMat);
    head.position.set(fx, 19.2, fz);
    head.lookAt(chX, 0, chZ);
    chGrp.add(pole, head);
  }

  // Pitstop cafe / tuning kiosk
  shopZones.push({
    x: chX + 36.5,
    y: 0.1,
    z: chZ + 14,
    radius: 5.5,
    info: {
      shopId: 'chaika_pitstop',
      title: 'Піт-стоп Автодрому «Чайка»',
      cashierName: 'Механік Тарас',
      items: [
        { id: 'chaika_espresso', name: 'Піт-стоп еспресо', price: 65, hpRestore: 18, kind: 'drink' },
        { id: 'chaika_hotdog', name: 'Гоночний хот-дог', price: 95, hpRestore: 28, kind: 'food' },
      ],
    },
  });
  root.add(chGrp);

  // =========================================================================
  // 2. РУСАНІВКА / ПОЗНЯКИ («Київська Венеція») (center: 545, -400)
  // =========================================================================
  const ruX = 545;
  const ruZ = -400;
  const ruGrp = new THREE.Group();
  ruGrp.name = 'RusanivkaVenice';

  const cloneTiledTex = (base: THREE.CanvasTexture, rx: number, ry: number): THREE.CanvasTexture => {
    const t = track(base.clone());
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return t;
  };

  // Rippled animated canal water CanvasTexture (scrolling inside update())
  const ruWaterTex = track(
    (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#156599';
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 65; i++) {
          const x = (i * 73) % 256;
          const y = (i * 41) % 256;
          const w = 22 + (i % 4) * 14;
          const h = 4 + (i % 3) * 3;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(186,230,253,0.34)' : 'rgba(56,189,248,0.22)';
          ctx.fillRect(x, y, w, h);
        }
        for (let i = 0; i < 28; i++) {
          const x = (i * 97 + 15) % 256;
          const y = (i * 59 + 11) % 256;
          ctx.strokeStyle = 'rgba(224,242,254,0.28)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, 8 + (i % 5) * 4, 0.2, 1.8);
          ctx.stroke();
        }
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(6, 6);
      return t;
    })(),
  );

  // Water canal basin (rippled turquoise-blue water, bright on all quality tiers)
  const canalWaterMat = track(
    new THREE.MeshLambertMaterial({
      map: ruWaterTex,
      color: 0xaadfff,
      emissive: 0x0c4a78,
      emissiveIntensity: 0.34,
    }),
  );
  const canalBasin = new THREE.Mesh(track(new THREE.BoxGeometry(144, 0.65, 154)), canalWaterMat);
  canalBasin.position.set(ruX, -0.22, ruZ);
  ruGrp.add(canalBasin);

  // Outer waterfront promenade frame (trimmed N/S strips so zero corner Z-fighting!)
  const rimThick = 16;
  const rimCobbleNS = cloneTiledTex(textures.cobblestoneSnow, 14, 2);
  const rimCobbleWE = cloneTiledTex(textures.cobblestoneSnow, 2, 18);
  const rimMatNS = track(new THREE.MeshLambertMaterial({ map: rimCobbleNS, color: 0xeaf2fb }));
  const rimMatWE = track(new THREE.MeshLambertMaterial({ map: rimCobbleWE, color: 0xeaf2fb }));
  const ruGraniteTexH = cloneTiledTex(textures.graniteWall, 14, 1);
  const ruGraniteTexV = cloneTiledTex(textures.graniteWall, 1, 14);
  const ruGraniteMatH = track(new THREE.MeshLambertMaterial({ map: ruGraniteTexH, color: 0xdbe4ef }));
  const ruGraniteMatV = track(new THREE.MeshLambertMaterial({ map: ruGraniteTexV, color: 0xdbe4ef }));

  const ruGraniteTexSmall = cloneTiledTex(textures.graniteWall, 2, 1);
  const ruGraniteMatSmall = track(new THREE.MeshLambertMaterial({ map: ruGraniteTexSmall, color: 0xeaf0f6 }));
  const ruGraniteTexCap = cloneTiledTex(textures.graniteWall, 2, 2);
  const ruGraniteMatCap = track(new THREE.MeshLambertMaterial({ map: ruGraniteTexCap, color: 0xd8e0ea }));
  const ruRoadTex = cloneTiledTex(textures.asphaltSnow, 2, 1);
  const ruRoadMat = track(new THREE.MeshLambertMaterial({ map: ruRoadTex, color: 0x4b5563 }));

  const rimN = new THREE.Mesh(track(new THREE.BoxGeometry(144 - rimThick * 2, 0.72, rimThick)), rimMatNS);
  rimN.position.set(ruX, -0.02, ruZ + 77 - rimThick / 2);
  const rimS = new THREE.Mesh(track(new THREE.BoxGeometry(144 - rimThick * 2, 0.72, rimThick)), rimMatNS);
  rimS.position.set(ruX, -0.02, ruZ - 77 + rimThick / 2);
  const rimW = new THREE.Mesh(track(new THREE.BoxGeometry(rimThick, 0.72, 154)), rimMatWE);
  rimW.position.set(ruX - 72 + rimThick / 2, -0.02, ruZ);
  const rimE = new THREE.Mesh(track(new THREE.BoxGeometry(rimThick, 0.72, 154)), rimMatWE);
  rimE.position.set(ruX + 72 - rimThick / 2, -0.02, ruZ);
  ruGrp.add(rimN, rimS, rimW, rimE);

  // Granite canal quay copings framing the outer canal walls (trimmed N/S/W/E — zero corner Z-fight!)
  const qN = new THREE.Mesh(track(new THREE.BoxGeometry(114, 0.8, 1.2)), ruGraniteMatH);
  qN.position.set(ruX, 0.0, ruZ + 61);
  const qS = new THREE.Mesh(track(new THREE.BoxGeometry(114, 0.8, 1.2)), ruGraniteMatH);
  qS.position.set(ruX, 0.0, ruZ - 61);
  const qW = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.8, 120.8)), ruGraniteMatV);
  qW.position.set(ruX - 56, 0.0, ruZ);
  const qE = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.8, 120.8)), ruGraniteMatV);
  qE.position.set(ruX + 56, 0.0, ruZ);
  ruGrp.add(qN, qS, qW, qE);

  // Connecting road straight west from Rusanivka to Osokorky/Pozniaky (x: 448..474)
  const ruRoad = new THREE.Mesh(track(new THREE.BoxGeometry(30, 0.2, 12)), ruRoadMat);
  ruRoad.position.set(ruX - 85, 0.04, ruZ);
  ruGrp.add(ruRoad);

  // Central Rusanivka Island (textured snowy turf + granite quay frame + stone cross walkways!)
  const islandSnowTex = cloneTiledTex(textures.snowGround, 7, 8);
  const islandMat = track(new THREE.MeshLambertMaterial({ map: islandSnowTex, color: 0xecf4fc }));
  const island = new THREE.Mesh(track(new THREE.BoxGeometry(68, 0.78, 78)), islandMat);
  island.position.set(ruX, 0.02, ruZ);
  island.receiveShadow = true;
  ruGrp.add(island);

  // Granite island quay curbs (trimmed W/E — zero corner Z-fight!)
  const iqN = new THREE.Mesh(track(new THREE.BoxGeometry(69.2, 0.86, 1.2)), ruGraniteMatH);
  iqN.position.set(ruX, 0.02, ruZ + 39);
  const iqS = new THREE.Mesh(track(new THREE.BoxGeometry(69.2, 0.86, 1.2)), ruGraniteMatH);
  iqS.position.set(ruX, 0.02, ruZ - 39);
  const iqW = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.86, 76.8)), ruGraniteMatV);
  iqW.position.set(ruX - 34, 0.02, ruZ);
  const iqE = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.86, 76.8)), ruGraniteMatV);
  iqE.position.set(ruX + 34, 0.02, ruZ);
  ruGrp.add(iqN, iqS, iqW, iqE);

  // Paved stone cross walkways + central circular plaza leading from all 4 bridges to gazebo
  const walkTexWE = cloneTiledTex(textures.cobblestoneSnow, 8, 1.5);
  const walkTexNS = cloneTiledTex(textures.cobblestoneSnow, 1.5, 9);
  const walkWE = new THREE.Mesh(
    track(new THREE.BoxGeometry(67, 0.06, 6.4)),
    track(new THREE.MeshLambertMaterial({ map: walkTexWE, color: 0xf1f5f9 })),
  );
  walkWE.position.set(ruX, 0.43, ruZ);
  const walkNS = new THREE.Mesh(
    track(new THREE.BoxGeometry(6.4, 0.06, 77)),
    track(new THREE.MeshLambertMaterial({ map: walkTexNS, color: 0xf1f5f9 })),
  );
  walkNS.position.set(ruX, 0.425, ruZ);
  const plazaDisk = new THREE.Mesh(
    track(new THREE.CylinderGeometry(10.5, 10.8, 0.08, 24)),
    track(new THREE.MeshLambertMaterial({ map: cloneTiledTex(textures.cobblestoneSnow, 3, 3), color: 0xf1f5f9 })),
  );
  plazaDisk.position.set(ruX, 0.435, ruZ);
  ruGrp.add(walkWE, walkNS, plazaDisk);

  // Welcome sign on West entrance bridge (supported on steel posts)
  const ruSignTex = track(
    makeSignTexture('РУСАНІВКА', 'КИЇВСЬКА ВЕНЕЦІЯ · ФОНТАНИ', '#0c4a6e', '#38bdf8', '#f8fafc', '#bae6fd'),
  );
  const ruSignMat = track(new THREE.MeshBasicMaterial({ map: ruSignTex }));
  const ruSign = new THREE.Mesh(track(new THREE.PlaneGeometry(11.5, 3.4)), ruSignMat);
  ruSign.position.set(ruX - 66, 5.2, ruZ);
  ruSign.rotation.y = Math.PI / 2;
  const ruSignBack = new THREE.Mesh(track(new THREE.PlaneGeometry(11.5, 3.4)), ruSignMat);
  ruSignBack.position.set(ruX - 65.8, 5.2, ruZ);
  ruSignBack.rotation.y = -Math.PI / 2;
  const ruPostGeo = track(new THREE.CylinderGeometry(0.18, 0.24, 5.6, 8));
  const ruPostL = new THREE.Mesh(ruPostGeo, ruGraniteMatSmall);
  ruPostL.position.set(ruX - 65.9, 2.8, ruZ - 5.2);
  const ruPostR = new THREE.Mesh(ruPostGeo, ruGraniteMatSmall);
  ruPostR.position.set(ruX - 65.9, 2.8, ruZ + 5.2);
  ruGrp.add(ruSign, ruSignBack, ruPostL, ruPostR);

  // 4 Ornate Arched Pedestrian Bridges crossing the canal (W, E, N, S) with cobblestone decks & stone arches
  const bridgeDeckTex = cloneTiledTex(textures.cobblestoneSnow, 5, 1.5);
  const bridgeDeckMat = track(new THREE.MeshLambertMaterial({ map: bridgeDeckTex, color: 0xeaf2fb }));
  const bridgeStoneMat = ruGraniteMatSmall;
  const buildCanalBridge = (bx: number, bz: number, rotateY: number, span: number) => {
    const bg = new THREE.Group();
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(span, 0.55, 6.4)), bridgeDeckMat);
    deck.position.y = 1.05;
    bg.add(deck);
    const archGeo = track(new THREE.TorusGeometry(span * 0.44, 0.36, 8, 22, Math.PI));
    const archL = new THREE.Mesh(archGeo, bridgeStoneMat);
    archL.position.set(0, 0.9, 3.0);
    const archR = new THREE.Mesh(archGeo, bridgeStoneMat);
    archR.position.set(0, 0.9, -3.0);
    const railGlowL = new THREE.Mesh(track(new THREE.BoxGeometry(span - 0.6, 0.16, 0.16)), warmGlowMat);
    railGlowL.position.set(0, 2.05, 3.05);
    const railGlowR = new THREE.Mesh(track(new THREE.BoxGeometry(span - 0.6, 0.16, 0.16)), warmGlowMat);
    railGlowR.position.set(0, 2.05, -3.05);
    bg.add(archL, archR, railGlowL, railGlowR);
    bg.position.set(bx, 0, bz);
    bg.rotation.y = rotateY;
    ruGrp.add(bg);
  };
  buildCanalBridge(ruX - 45, ruZ, 0, 26);
  buildCanalBridge(ruX + 45, ruZ, 0, 26);
  buildCanalBridge(ruX, ruZ + 49, Math.PI / 2, 26);
  buildCanalBridge(ruX, ruZ - 49, Math.PI / 2, 26);

  // 4 Animated Illuminated Dancing Canal Fountains!
  interface FountainRig {
    core: THREE.Mesh;
    ring: THREE.Mesh;
    halo: THREE.Mesh;
    phase: number;
  }
  const fountains: FountainRig[] = [];
  const fountainColorMats = [
    track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })),
    track(new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.85 })),
    track(new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 })),
    track(new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })),
  ];
  fountainColorMats.forEach((m) => markMutableMaterial(m));
  const fCoords: [number, number][] = [
    [ruX - 44, ruZ - 47],
    [ruX + 44, ruZ - 47],
    [ruX - 44, ruZ + 47],
    [ruX + 44, ruZ + 47],
  ];
  const fCoreGeo = track(new THREE.ConeGeometry(1.8, 12.5, 10, 1, true));
  const fRingGeo = track(new THREE.TorusGeometry(4.2, 0.3, 8, 22));
  const fHaloGeo = track(new THREE.CircleGeometry(7.2, 24).rotateX(-Math.PI / 2));
  fCoords.forEach(([fx, fz], idx) => {
    const fMat = fountainColorMats[idx];
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(2.6, 3.0, 0.9, 12)), ruGraniteMatSmall);
    base.position.set(fx, 0.1, fz);
    const core = new THREE.Mesh(fCoreGeo, fMat);
    core.position.set(fx, 6.2, fz);
    const ring = new THREE.Mesh(fRingGeo, fMat);
    ring.position.set(fx, 1.4, fz);
    ring.rotation.x = Math.PI / 2;
    const halo = new THREE.Mesh(
      fHaloGeo,
      track(new THREE.MeshBasicMaterial({ color: fMat.color.getHex(), transparent: true, opacity: 0.28 })),
    );
    halo.position.set(fx, 0.18, fz);
    markDynamic(core, ring, halo);
    ruGrp.add(base, core, ring, halo);
    fountains.push({ core, ring, halo, phase: idx * 1.6 });
  });

  // Textured Rusanivka / Pozniaky waterfront high-rise towers using Kyiv architectural facades
  const towerFacadeLibrary = [
    { tex: cloneTiledTex(textures.facadeCream, 1.5, 2.5), tint: 0xffffff },
    { tex: cloneTiledTex(textures.facadeOchre, 1.5, 2.5), tint: 0xfff8eb },
    { tex: cloneTiledTex(textures.facadeSage, 1.5, 2.5), tint: 0xf1fdfa },
    { tex: cloneTiledTex(textures.facadeBankGlass, 2, 3), tint: 0xdbeafe },
    { tex: cloneTiledTex(textures.facadeBrick, 1.5, 2.5), tint: 0xffe4d6 },
  ];
  const towerSpots: [number, number, number, number, number][] = [
    [ruX - 64, ruZ - 54, 14, 14, 34],
    [ruX - 64, ruZ + 52, 14, 14, 28],
    [ruX + 64, ruZ - 52, 14, 14, 40],
    [ruX + 64, ruZ + 4, 14, 18, 46],
    [ruX + 64, ruZ + 54, 14, 14, 32],
    [ruX - 24, ruZ + 69, 18, 12, 36],
    [ruX + 26, ruZ + 69, 18, 12, 30],
    [ruX - 24, ruZ - 69, 18, 12, 38],
    [ruX + 26, ruZ - 69, 18, 12, 29],
  ];
  towerSpots.forEach(([tx, tz, sx, sz, h], idx) => {
    const facade = towerFacadeLibrary[idx % towerFacadeLibrary.length];
    const tMat = track(
      new THREE.MeshLambertMaterial({ map: facade.tex, color: facade.tint }),
    );
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(sx, h, sz)), tMat);
    body.position.set(tx, h / 2, tz);
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(sx + 0.8, 1.1, sz + 0.8)), ruGraniteMatCap);
    cap.position.set(tx, h + 0.45, tz);
    const crownGlow = new THREE.Mesh(track(new THREE.BoxGeometry(sx + 0.3, 0.45, sz + 0.3)), idx % 2 === 0 ? cyanGlowMat : warmGlowMat);
    crownGlow.position.set(tx, h - 0.5, tz);
    ruGrp.add(body, cap, crownGlow);
    addBoxCollider(tx, tz, sx, sz, h + 1);
  });

  // Glowing warm window highlights (instanced) on tower canal-facing sides (both N/S & W/E!)
  const winInst = new THREE.InstancedMesh(track(new THREE.PlaneGeometry(1.7, 2.0)), warmGlowMat, 288);
  let winIdx = 0;
  for (const [tx, tz, sx, sz, h] of towerSpots) {
    const rows = Math.min(5, Math.floor((h - 6) / 6));
    for (let r = 0; r < rows; r++) {
      for (let k = -1; k <= 1; k++) {
        if (winIdx >= 288) break;
        const wy = 6 + r * 6;
        const faceZ = tz > ruZ ? -sz / 2 - 0.08 : sz / 2 + 0.08;
        dummy.position.set(tx + k * (sx * 0.28), wy, tz + faceZ);
        dummy.rotation.set(0, tz > ruZ ? Math.PI : 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        winInst.setMatrixAt(winIdx++, dummy.matrix);
        if (winIdx < 288 && Math.abs(tx - ruX) > 40) {
          const faceX = tx > ruX ? -sx / 2 - 0.08 : sx / 2 + 0.08;
          dummy.position.set(tx + faceX, wy, tz + k * (sz * 0.28));
          dummy.rotation.set(0, tx > ruX ? -Math.PI / 2 : Math.PI / 2, 0);
          dummy.updateMatrix();
          winInst.setMatrixAt(winIdx++, dummy.matrix);
        }
      }
    }
  }
  winInst.count = winIdx;
  winInst.instanceMatrix.needsUpdate = true;
  ruGrp.add(winInst);

  // Island centerpiece gazebo (marble base + textured copper-teal roof + warm cornice glow) + snowy pines
  const gazeboFloorMat = track(
    new THREE.MeshLambertMaterial({ map: cloneTiledTex(textures.marbleFloor, 3, 3), color: 0xf8fafc }),
  );
  const copperRoofTex = track(makeCopperRoofTexture());
  const gazeboRoofMat = track(new THREE.MeshLambertMaterial({ map: copperRoofTex, color: 0xe6fffb }));
  const gazeboBase = new THREE.Mesh(track(new THREE.CylinderGeometry(5.5, 5.8, 0.6, 12)), gazeboFloorMat);
  gazeboBase.position.set(ruX, 0.65, ruZ);
  const gazeboRoof = new THREE.Mesh(track(new THREE.ConeGeometry(6.2, 3.2, 12)), gazeboRoofMat);
  gazeboRoof.position.set(ruX, 5.5, ruZ);
  const gazeboRing = new THREE.Mesh(track(new THREE.TorusGeometry(5.75, 0.16, 6, 20)), warmGlowMat);
  gazeboRing.rotation.x = Math.PI / 2;
  gazeboRing.position.set(ruX, 4.05, ruZ);
  ruGrp.add(gazeboBase, gazeboRoof, gazeboRing);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.24, 3.6, 8)), bridgeStoneMat);
    col.position.set(ruX + Math.cos(a) * 4.5, 2.55, ruZ + Math.sin(a) * 4.5);
    ruGrp.add(col);
  }
  const treeCoords: [number, number][] = [
    [ruX - 20, ruZ - 22], [ruX + 20, ruZ - 22], [ruX - 20, ruZ + 22], [ruX + 20, ruZ + 22],
    [ruX - 22, ruZ], [ruX + 22, ruZ], [ruX, ruZ - 24], [ruX, ruZ + 24],
  ];
  const trTrunkInst = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6)), trunkMat, treeCoords.length);
  const trPineInst = new THREE.InstancedMesh(track(new THREE.ConeGeometry(2.1, 5.2, 7)), pineMat, treeCoords.length);
  treeCoords.forEach(([tx, tz], i) => {
    dummy.position.set(tx, 1.4, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trTrunkInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, 4.4, tz);
    dummy.updateMatrix();
    trPineInst.setMatrixAt(i, dummy.matrix);
  });
  trTrunkInst.instanceMatrix.needsUpdate = true;
  trPineInst.instanceMatrix.needsUpdate = true;
  ruGrp.add(trTrunkInst, trPineInst);

  // Boat Rental Pier («ПРОКАТ ЧОВНІВ») on west inner shore of Rusanivka Island overlooking the lit fountain canal!
  const pierX = ruX - 38.5;
  const pierZ = ruZ + 22;
  const woodDeckMat = track(new THREE.MeshLambertMaterial({ color: 0x7c5434 }));
  const pierDeck = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 0.32, 6.2)), woodDeckMat);
  pierDeck.position.set(pierX, 0.42, pierZ);
  const pierPostGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 1.6, 6));
  for (const dx of [-4.2, 0, 4.2]) {
    for (const dz of [-2.8, 2.8]) {
      const pile = new THREE.Mesh(pierPostGeo, trunkMat);
      pile.position.set(pierX + dx, 0.25, pierZ + dz);
      ruGrp.add(pile);
    }
  }
  const pierLampL = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 8, 8)), warmGlowMat);
  pierLampL.position.set(pierX - 4.2, 2.55, pierZ - 2.8);
  const pierLampR = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 8, 8)), warmGlowMat);
  pierLampR.position.set(pierX - 4.2, 2.55, pierZ + 2.8);
  const pierPoleL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 6)), steelMat);
  pierPoleL.position.set(pierX - 4.2, 1.5, pierZ - 2.8);
  const pierPoleR = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 6)), steelMat);
  pierPoleR.position.set(pierX - 4.2, 1.5, pierZ + 2.8);
  const pierSignTex = track(
    makeSignTexture('ПРОКАТ ЧОВНІВ', 'КАТАМАРАНИ · ПРОГУЛЯНКИ', '#0c4a6e', '#38bdf8', '#f8fafc', '#fde047'),
  );
  const pierSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(5.6, 1.6)),
    track(new THREE.MeshBasicMaterial({ map: pierSignTex })),
  );
  pierSign.position.set(pierX + 4.0, 2.9, pierZ);
  pierSign.rotation.y = Math.PI / 2;
  const pierSignBack = new THREE.Mesh(
    track(new THREE.PlaneGeometry(5.6, 1.6)),
    track(new THREE.MeshBasicMaterial({ map: pierSignTex })),
  );
  pierSignBack.position.set(pierX + 3.9, 2.9, pierZ);
  pierSignBack.rotation.y = -Math.PI / 2;
  const pierArchPostL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.13, 3.0, 6)), steelMat);
  pierArchPostL.position.set(pierX + 3.95, 1.5, pierZ - 2.5);
  const pierArchPostR = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.13, 3.0, 6)), steelMat);
  pierArchPostR.position.set(pierX + 3.95, 1.5, pierZ + 2.5);
  ruGrp.add(pierDeck, pierPoleL, pierPoleR, pierLampL, pierLampR, pierSign, pierSignBack, pierArchPostL, pierArchPostR);

  // 3 gently bobbing moored boats / pedal catamarans along the pier
  const pierBoats: { group: THREE.Group; baseY: number; phase: number }[] = [];
  const boatColors = [0xf8fafc, 0x0ea5e9, 0xf59e0b];
  boatColors.forEach((hex, idx) => {
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.1, 0.52, 4.4)),
      track(new THREE.MeshLambertMaterial({ color: hex })),
    );
    hull.position.y = 0.2;
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.25, 0.85)), woodDeckMat);
    seat.position.set(0, 0.5, 0.2);
    const canopyMat = track(new THREE.MeshLambertMaterial({ color: idx === 1 ? 0xfef3c7 : 0x1e3a8a }));
    const shade = new THREE.Mesh(track(new THREE.BoxGeometry(1.85, 0.12, 2.2)), canopyMat);
    shade.position.set(0, 1.45, 0.1);
    bg.add(hull, seat);
    if (idx > 0) bg.add(shade);
    const bz = pierZ - 5.2 + idx * 5.2;
    const bx = pierX - 6.6;
    bg.position.set(bx, 0.15, bz);
    bg.rotation.y = (idx - 1) * 0.14;
    markDynamic(bg);
    ruGrp.add(bg);
    pierBoats.push({ group: bg, baseY: 0.15, phase: idx * 1.9 });
  });

  shopZones.push({
    x: ruX,
    y: 0.4,
    z: ruZ,
    radius: 6.0,
    info: {
      shopId: 'rusanivka_cafe',
      title: 'Кав’ярня «Русанівські фонтани»',
      cashierName: 'Бариста Олена',
      items: [
        { id: 'ru_latte', name: 'Венеційський лате', price: 85, hpRestore: 20, kind: 'drink' },
        { id: 'ru_waffle', name: 'Бельгійська вафля', price: 110, hpRestore: 26, kind: 'food' },
      ],
    },
  });
  root.add(ruGrp);

  // =========================================================================
  // 3. ЧОРНОБИЛЬСЬКА ЗОНА / ПРИП’ЯТЬ + МЕТРО «ЧОРНОБИЛЬ» (center: -508, 468)
  // =========================================================================
  const czX = -508;
  const czZ = 468;
  const czGrp = new THREE.Group();
  czGrp.name = 'ChornobylZone';

  // Cracked ash-grey concrete exclusion zone slab (procedural weathered texture!)
  const czConcreteTex = track(makeCrackedConcreteTexture());
  const czBaseMat = track(new THREE.MeshLambertMaterial({ map: czConcreteTex, color: 0xd8dfd8 }));
  const czSteelDarkTex = track(makeWeatheredSteelTexture('#475569'));
  const czSteelDarkMat = track(new THREE.MeshLambertMaterial({ map: czSteelDarkTex, color: 0xdbe3ec }));
  const czChimWhiteTex = track(makeWeatheredSteelTexture('#d8dde3'));
  const czChimRedTex = track(makeWeatheredSteelTexture('#b92b27'));
  const czChimWhiteMat = track(new THREE.MeshLambertMaterial({ map: czChimWhiteTex, color: 0xf1f5f9 }));
  const czChimRedMat = track(new THREE.MeshLambertMaterial({ map: czChimRedTex, color: 0xffecec }));
  const czBase = new THREE.Mesh(track(new THREE.BoxGeometry(156, 0.9, 158)), czBaseMat);
  czBase.position.set(czX, -0.37, czZ);
  czBase.receiveShadow = true;
  czGrp.add(czBase);

  // Radiation Warning Checkpoint Gate facing East (facing main Kyiv outskirts!)
  const gateX = czX + 64;
  const gatePostGeo = track(new THREE.BoxGeometry(1.4, 9.2, 1.4));
  const gPostL = new THREE.Mesh(gatePostGeo, yellowMat);
  gPostL.position.set(gateX, 4.6, czZ - 9);
  const gPostR = new THREE.Mesh(gatePostGeo, yellowMat);
  gPostR.position.set(gateX, 4.6, czZ + 9);
  const gBeam = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 3.6, 20)), czSteelDarkMat);
  gBeam.position.set(gateX, 8.2, czZ);
  const czSignTex = track(
    makeSignTexture('ЗОНА ЧАЕС · ПРИП’ЯТЬ', 'ОБЕРЕЖНО · РАДІАЦІЙНИЙ КОНТРОЛЬ', '#18181b', '#eab308', '#fde047', '#f8fafc', true),
  );
  const czSignMat = track(new THREE.MeshBasicMaterial({ map: czSignTex }));
  const czSignF = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 4.2)), czSignMat);
  czSignF.position.set(gateX + 0.9, 8.3, czZ);
  czSignF.rotation.y = Math.PI / 2;
  const czSignB = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 4.2)), czSignMat);
  czSignB.position.set(gateX - 0.9, 8.3, czZ);
  czSignB.rotation.y = -Math.PI / 2;
  czGrp.add(gPostL, gPostR, gBeam, czSignF, czSignB);

  // Iconic Yellow Pripyat Ferris Wheel (34m tall — clearly visible from the outskirts!)
  const fwX = czX - 4;
  const fwZ = czZ + 12;
  const fwPivot = new THREE.Group();
  fwPivot.position.set(fwX, 19.5, fwZ);
  const fwLegGeo = track(new THREE.CylinderGeometry(0.45, 0.72, 22, 6));
  const fwLegL1 = new THREE.Mesh(fwLegGeo, czSteelDarkMat);
  fwLegL1.position.set(fwX - 3.6, 9.8, fwZ - 4.2);
  fwLegL1.rotation.x = 0.22;
  const fwLegL2 = new THREE.Mesh(fwLegGeo, czSteelDarkMat);
  fwLegL2.position.set(fwX - 3.6, 9.8, fwZ + 4.2);
  fwLegL2.rotation.x = -0.22;
  const fwLegR1 = new THREE.Mesh(fwLegGeo, czSteelDarkMat);
  fwLegR1.position.set(fwX + 3.6, 9.8, fwZ - 4.2);
  fwLegR1.rotation.x = 0.22;
  const fwLegR2 = new THREE.Mesh(fwLegGeo, czSteelDarkMat);
  fwLegR2.position.set(fwX + 3.6, 9.8, fwZ + 4.2);
  fwLegR2.rotation.x = -0.22;
  czGrp.add(fwLegL1, fwLegL2, fwLegR1, fwLegR2);

  const fwRimMat = track(new THREE.MeshLambertMaterial({ map: czSteelDarkTex, color: 0xb0bac2 }));
  const fwRim = new THREE.Mesh(track(new THREE.TorusGeometry(13.5, 0.52, 8, 28)), fwRimMat);
  fwRim.rotation.y = Math.PI / 2;
  fwPivot.add(fwRim);
  const fwInnerRim = new THREE.Mesh(track(new THREE.TorusGeometry(7.5, 0.28, 6, 20)), fwRimMat);
  fwInnerRim.rotation.y = Math.PI / 2;
  fwPivot.add(fwInnerRim);
  const gondolaGeo = track(new THREE.BoxGeometry(2.1, 1.8, 1.8));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const spoke = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 27, 5)), fwRimMat);
    spoke.rotation.x = a;
    if (i < 8) fwPivot.add(spoke);
    const gondola = new THREE.Mesh(gondolaGeo, yellowMat);
    gondola.position.set(0, Math.sin(a) * 13.5, Math.cos(a) * 13.5);
    fwPivot.add(gondola);
  }
  markDynamic(fwPivot);
  czGrp.add(fwPivot);

  // ChNPP New Safe Confinement Arch (Саркофаг) — properly upright arch + corrugated cladding + closed gable walls + steel ribs!
  const archX = czX - 38;
  const archZ = czZ - 36;
  const sarcophagusTex = track(makeSarcophagusTexture());
  const archShellMat = track(
    new THREE.MeshLambertMaterial({ map: sarcophagusTex, color: 0xdbe3ea, side: THREE.DoubleSide }),
  );
  const gableTex = cloneTiledTex(sarcophagusTex, 2, 1.5);
  const archGableMat = track(
    new THREE.MeshLambertMaterial({ map: gableTex, color: 0xcbd5e1, side: THREE.DoubleSide }),
  );
  // Rotate ONLY around Z by +90deg so cylinder axis lies along X and arch peak points straight UP (+Y)!
  const nscArch = new THREE.Mesh(
    track(new THREE.CylinderGeometry(20, 20, 34, 24, 1, true, 0, Math.PI)),
    archShellMat,
  );
  nscArch.rotation.z = Math.PI / 2;
  nscArch.position.set(archX, 0.08, archZ);
  czGrp.add(nscArch);

  // Closed East & West semicircular gable end walls
  const gableGeo = track(new THREE.CircleGeometry(20, 24, 0, Math.PI));
  const gableE = new THREE.Mesh(gableGeo, archGableMat);
  gableE.rotation.y = Math.PI / 2;
  gableE.position.set(archX + 17.0, 0.08, archZ);
  const gableW = new THREE.Mesh(gableGeo, archGableMat);
  gableW.rotation.y = -Math.PI / 2;
  gableW.position.set(archX - 17.0, 0.08, archZ);
  czGrp.add(gableE, gableW);

  // 4 External structural steel arch ribs along the vault
  const ribGeo = track(new THREE.TorusGeometry(20.15, 0.56, 8, 28, Math.PI));
  for (const dx of [-15.2, -5.0, 5.0, 15.2]) {
    const rib = new THREE.Mesh(ribGeo, czSteelDarkMat);
    rib.rotation.y = Math.PI / 2;
    rib.position.set(archX + dx, 0.08, archZ);
    czGrp.add(rib);
  }
  // Flanking concrete rail plinth beams + ChNPP stencil sign on East gable wall
  const plinthGeo = track(new THREE.BoxGeometry(36.4, 1.5, 2.2));
  const plinthN = new THREE.Mesh(plinthGeo, ruGraniteMatCap);
  plinthN.position.set(archX, 0.8, archZ + 19.6);
  const plinthS = new THREE.Mesh(plinthGeo, ruGraniteMatCap);
  plinthS.position.set(archX, 0.8, archZ - 19.6);
  const nscSignTex = track(
    makeSignTexture('ЧАЕС · ОБ’ЄКТ УКРИТТЯ', 'НОВИЙ БЕЗПЕЧНИЙ КОНФАЙНМЕНТ · БЛОК 4', '#1f2937', '#eab308', '#fde047', '#cbd5e1', true),
  );
  const nscSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(18, 4.6)),
    track(new THREE.MeshBasicMaterial({ map: nscSignTex })),
  );
  nscSign.rotation.y = Math.PI / 2;
  nscSign.position.set(archX + 17.25, 11.0, archZ);
  czGrp.add(plinthN, plinthS, nscSign);
  addBoxCollider(archX, archZ, 34, 40, 20);

  // Iconic Red-White Ventilation Chimney (52m tall!) with weathered painted steel + flange rings
  const chimX = archX + 22;
  const chimZ = archZ - 8;
  for (let s = 0; s < 6; s++) {
    const topR = 2.2 - s * 0.16;
    const botR = 2.36 - s * 0.16;
    const seg = new THREE.Mesh(
      track(new THREE.CylinderGeometry(topR, botR, 8.6, 12)),
      s % 2 === 0 ? czChimWhiteMat : czChimRedMat,
    );
    seg.position.set(chimX, 4.3 + s * 8.6, chimZ);
    const flange = new THREE.Mesh(
      track(new THREE.TorusGeometry(botR + 0.08, 0.16, 6, 14)),
      czSteelDarkMat,
    );
    flange.rotation.x = Math.PI / 2;
    flange.position.set(chimX, s * 8.6 + 0.2, chimZ);
    czGrp.add(seg, flange);
  }
  const chimBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.9, 8, 8)), redGlowMat);
  chimBeacon.position.set(chimX, 52.8, chimZ);
  markMutableMaterial(redGlowMat);
  czGrp.add(chimBeacon);

  // Duga Radar Lattice Silhouette (north-west corner)
  const dugaX = czX - 54;
  const dugaZ = czZ + 38;
  for (let i = 0; i < 6; i++) {
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.7, 42, 6)), czSteelDarkMat);
    mast.position.set(dugaX, 21, dugaZ - 20 + i * 8);
    czGrp.add(mast);
  }
  for (let h = 10; h <= 40; h += 10) {
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.85, 42)), czSteelDarkMat);
    bar.position.set(dugaX, h, dugaZ);
    czGrp.add(bar);
  }

  // Weathered Pripyat Soviet Panel Buildings with full 4-sided textured precast facades & roof parapets
  const pripyatBaseTex = track(makePripyatFacadeTexture());
  const pripyatBlocks: [number, number, number, number, number][] = [
    [czX + 24, czZ + 44, 24, 12, 22],
    [czX + 28, czZ - 42, 22, 12, 18],
    [czX - 24, czZ + 50, 20, 12, 26],
  ];
  for (const [bx, bz, sx, sz, h] of pripyatBlocks) {
    const sideTexLong = cloneTiledTex(pripyatBaseTex, Math.max(1, Math.round(sx / 10)), Math.max(1, Math.round(h / 10)));
    const sideTexShort = cloneTiledTex(pripyatBaseTex, Math.max(1, Math.round(sz / 10)), Math.max(1, Math.round(h / 10)));
    const sideMatLong = track(new THREE.MeshLambertMaterial({ map: sideTexLong, color: 0xd9dfd7 }));
    const sideMatShort = track(new THREE.MeshLambertMaterial({ map: sideTexShort, color: 0xcfd6cd }));
    const roofMat = czSteelDarkMat;
    // BoxGeometry material order: +x, -x, +y, -y, +z, -z
    const blk = new THREE.Mesh(
      track(new THREE.BoxGeometry(sx, h, sz)),
      [sideMatShort, sideMatShort, roofMat, roofMat, sideMatLong, sideMatLong],
    );
    blk.position.set(bx, h / 2, bz);
    const parapet = new THREE.Mesh(track(new THREE.BoxGeometry(sx + 0.7, 0.9, sz + 0.7)), ruGraniteMatCap);
    parapet.position.set(bx, h + 0.4, bz);
    const entryDoor = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 2.8, 0.6)), czSteelDarkMat);
    entryDoor.position.set(bx, 1.4, bz - sz / 2 - 0.15);
    czGrp.add(blk, parapet, entryDoor);
    addBoxCollider(bx, bz, sx, sz, h);
  }

  // Radiation Warning Signboard & Hazard Barrels
  const radTex = track(makeRadiationIconTexture());
  const radBoard = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.25, 2.6, 2.6)),
    track(new THREE.MeshBasicMaterial({ map: radTex })),
  );
  radBoard.position.set(czX + 52, 2.4, czZ - 14);
  const radPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 3.0, 6)), czSteelDarkMat);
  radPole.position.set(czX + 52, 1.5, czZ - 14);
  czGrp.add(radBoard, radPole);

  const barrelInst = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.45, 0.45, 1.25, 8)), yellowMat, 12);
  for (let i = 0; i < 12; i++) {
    dummy.position.set(czX + 18 + (i % 4) * 1.4, 0.72, czZ - 10 + Math.floor(i / 4) * 1.5);
    dummy.rotation.set(0, i * 0.5, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    barrelInst.setMatrixAt(i, dummy.matrix);
  }
  barrelInst.instanceMatrix.needsUpdate = true;
  czGrp.add(barrelInst);

  // Palace of Culture «ДК Енергетик» (brutalist white-grey Pripyat landmark with colonnade & mosaic!)
  const dkX = czX + 36;
  const dkZ = czZ + 2;
  const dkSteps = new THREE.Mesh(track(new THREE.BoxGeometry(26, 0.8, 18)), ruGraniteMatCap);
  dkSteps.position.set(dkX, 0.4, dkZ);
  const dkBody = new THREE.Mesh(track(new THREE.BoxGeometry(22, 11.5, 14)), track(new THREE.MeshLambertMaterial({ map: cloneTiledTex(pripyatBaseTex, 2, 1), color: 0xe6e8e3 })));
  dkBody.position.set(dkX, 6.2, dkZ);
  const dkCornice = new THREE.Mesh(track(new THREE.BoxGeometry(24, 1.5, 16)), darkConcreteMat);
  dkCornice.position.set(dkX, 12.2, dkZ);
  const dkGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(17, 6.2)), steelMat);
  dkGlass.position.set(dkX, 5.2, dkZ - 7.06);
  dkGlass.rotation.y = Math.PI;
  const dkSignTex = track(makeSignTexture('ПК «ЕНЕРГЕТИК»', 'ПАЛАЦ КУЛЬТУРИ · ПРИП’ЯТЬ', '#1f2937', '#94a3b8', '#f8fafc', '#cbd5e1'));
  const dkSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(15, 3.0)),
    track(new THREE.MeshBasicMaterial({ map: dkSignTex })),
  );
  dkSign.position.set(dkX, 13.8, dkZ - 7.2);
  dkSign.rotation.y = Math.PI;
  czGrp.add(dkSteps, dkBody, dkCornice, dkGlass, dkSign);
  for (let c = 0; c < 6; c++) {
    const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 11.0, 0.95)), whiteMat);
    col.position.set(dkX - 9.5 + c * 3.8, 5.9, dkZ - 8.2);
    czGrp.add(col);
  }
  addBoxCollider(dkX, dkZ, 23, 15, 12.5);

  // Abandoned Kindergarten («ДИТСАДОК») with rusty swing set & sandbox
  const kgX = czX + 36;
  const kgZ = czZ - 24;
  const kgBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(16, 6.0, 10)),
    track(new THREE.MeshLambertMaterial({ map: cloneTiledTex(pripyatBaseTex, 2, 1), color: 0xc8bfb0 })),
  );
  kgBody.position.set(kgX, 3.0, kgZ);
  const kgRoof = new THREE.Mesh(track(new THREE.BoxGeometry(16.8, 0.6, 10.8)), czSteelDarkMat);
  kgRoof.position.set(kgX, 6.2, kgZ);
  const kgSignTex = track(makeSignTexture('ДИТСАДОК №4', 'ЗАКИНУТА ЗОНА', '#3f3f46', '#eab308', '#fde047', '#d4d4d8'));
  const kgSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(7.2, 1.9)),
    track(new THREE.MeshBasicMaterial({ map: kgSignTex })),
  );
  kgSign.position.set(kgX, 4.9, kgZ + 5.15);
  kgSign.rotation.z = -0.09; // crooked weathered sign
  // Rusty swing frame & concrete sandbox outside
  const rustMat = track(new THREE.MeshLambertMaterial({ color: 0x7c4a32 }));
  const swTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.09, 4.4, 6)).rotateZ(Math.PI / 2), rustMat);
  swTop.position.set(kgX - 11, 2.8, kgZ);
  const swLeg1 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 3.0, 5)), rustMat);
  swLeg1.position.set(kgX - 13, 1.4, kgZ);
  const swLeg2 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 3.0, 5)), rustMat);
  swLeg2.position.set(kgX - 9, 1.4, kgZ);
  const sandbox = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.45, 4.2)), darkConcreteMat);
  sandbox.position.set(kgX - 11, 0.25, kgZ + 6.0);
  czGrp.add(kgBody, kgRoof, kgSign, swTop, swLeg1, swLeg2, sandbox);
  addBoxCollider(kgX, kgZ, 16.4, 10.4, 6.4);

  // Abandoned Soviet LAZ/Ikarus Buses & Military Truck near checkpoint & Sarcophagus
  const buildRustyBus = (bx: number, bz: number, rotY: number) => {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(3.0, 2.8, 10.5)), rustMat);
    body.position.y = 1.9;
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(2.9, 0.25, 10.2)), darkConcreteMat);
    roof.position.y = 3.35;
    const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(3.06, 0.45, 10.55)), yellowMat);
    stripe.position.y = 1.6;
    const winBand = new THREE.Mesh(track(new THREE.BoxGeometry(3.08, 0.9, 9.4)), steelMat);
    winBand.position.y = 2.55;
    const wheelGeo = track(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 8).rotateZ(Math.PI / 2));
    for (const wz of [-3.3, 3.3]) {
      for (const wx of [-1.45, 1.45]) {
        const wh = new THREE.Mesh(wheelGeo, tireMat);
        wh.position.set(wx, 0.55, wz);
        bg.add(wh);
      }
    }
    bg.add(body, roof, stripe, winBand);
    bg.position.set(bx, 0.08, bz);
    bg.rotation.y = rotY;
    czGrp.add(bg);
    addBoxCollider(bx, bz, 3.4, 10.5, 3.5);
  };
  buildRustyBus(czX + 46, czZ + 28, 0.45);
  buildRustyBus(czX + 8, czZ - 26, -1.15);

  // Abandoned armored truck silhouette near Sarcophagus perimeter
  const trkX = czX - 10;
  const trkZ = czZ - 32;
  const trkGrp = new THREE.Group();
  const oliveMat = track(new THREE.MeshLambertMaterial({ color: 0x4b5842 }));
  const trkHull = new THREE.Mesh(track(new THREE.BoxGeometry(2.9, 1.65, 6.8)), oliveMat);
  trkHull.position.y = 1.3;
  const trkCab = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, 1.1, 2.3)), oliveMat);
  trkCab.position.set(0, 2.45, 1.6);
  const trkWhGeo = track(new THREE.CylinderGeometry(0.58, 0.58, 0.48, 8).rotateZ(Math.PI / 2));
  for (const wz of [-2.2, 0.1, 2.3]) {
    for (const wx of [-1.45, 1.45]) {
      const wh = new THREE.Mesh(trkWhGeo, tireMat);
      wh.position.set(wx, 0.58, wz);
      trkGrp.add(wh);
    }
  }
  trkGrp.add(trkHull, trkCab);
  trkGrp.position.set(trkX, 0.08, trkZ);
  trkGrp.rotation.y = 0.72;
  czGrp.add(trkGrp);
  addBoxCollider(trkX, trkZ, 3.4, 6.8, 3.0);

  // Flickering eerie streetlamp bulbs along Pripyat avenue (zero PointLights, pure MeshBasicMaterial flicker!)
  const flickerBulbs: { mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const lx = czX - 18 + (i % 3) * 24;
    const lz = czZ + (i < 3 ? -8 : 16);
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 6)), czSteelDarkMat);
    pole.position.set(lx, 3.8, lz);
    const bMat = track(new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    markMutableMaterial(bMat);
    const bulb = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 0.3, 0.45)), bMat);
    bulb.position.set(lx, 7.6, lz);
    czGrp.add(pole, bulb);
    flickerBulbs.push({ mat: bMat, phase: i * 1.73 });
  }

  // Dedicated Atmospheric Metro Station Entrance «М ЧОРНОБИЛЬ» (at -458, 418)
  const mX = -458;
  const mZ = 418;
  const metroPavilion = new THREE.Group();
  const mBase = new THREE.Mesh(track(new THREE.BoxGeometry(11, 0.6, 10)), ruGraniteMatCap);
  mBase.position.y = 0.25;
  const mRoof = new THREE.Mesh(track(new THREE.BoxGeometry(12.2, 0.85, 11.2)), czSteelDarkMat);
  mRoof.position.y = 4.6;
  const mStripe = new THREE.Mesh(track(new THREE.BoxGeometry(12.4, 0.42, 11.4)), yellowMat);
  mStripe.position.y = 4.15;
  const mWallTex = cloneTiledTex(textures.graniteWall, 2, 1);
  const mCore = new THREE.Mesh(
    track(new THREE.BoxGeometry(6.8, 3.2, 6.2)),
    track(new THREE.MeshLambertMaterial({ map: mWallTex, color: 0x3f5443 })),
  );
  mCore.position.y = 1.9;
  const mSignTex = track(
    makeSignTexture('М  ЧОРНОБИЛЬ', 'СПЕЦЛІНІЯ · ПРИП’ЯТЬ · ЧАЕС', '#111827', '#eab308', '#84cc16', '#fde047', true),
  );
  const mSign = new THREE.Mesh(track(new THREE.PlaneGeometry(9.6, 2.8)), track(new THREE.MeshBasicMaterial({ map: mSignTex })));
  mSign.position.set(0, 6.2, 5.4);
  const mSignB = new THREE.Mesh(track(new THREE.PlaneGeometry(9.6, 2.8)), track(new THREE.MeshBasicMaterial({ map: mSignTex })));
  mSignB.position.set(0, 6.2, -5.4);
  mSignB.rotation.y = Math.PI;
  const mGlowBar = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 0.22, 0.22)), greenGlowMat);
  mGlowBar.position.set(0, 3.7, 3.15);
  metroPavilion.add(mBase, mRoof, mStripe, mCore, mSign, mSignB, mGlowBar);
  metroPavilion.position.set(mX, 0, mZ);
  czGrp.add(metroPavilion);
  addBoxCollider(mX - 4.2, mZ, 2.2, 8.8, 4.6);
  addBoxCollider(mX + 4.2, mZ, 2.2, 8.8, 4.6);

  // Drifting Eerie Radioactive Mist Discs (ultra-lightweight transparent MeshBasicMaterial)
  const mistTex = track(makeMistTexture());
  const mistMat = track(
    new THREE.MeshBasicMaterial({
      map: mistTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const mistClouds: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number; speed: number }[] = [];
  const mistGeo = track(new THREE.PlaneGeometry(34, 34).rotateX(-Math.PI / 2));
  for (let i = 0; i < 10; i++) {
    const mx = czX - 54 + (i % 5) * 26;
    const mz = czZ - 40 + Math.floor(i / 5) * 62;
    const mc = new THREE.Mesh(mistGeo, mistMat);
    mc.position.set(mx, 1.8 + (i % 3) * 1.4, mz);
    markDynamic(mc);
    czGrp.add(mc);
    mistClouds.push({ mesh: mc, baseX: mx, baseZ: mz, phase: i * 1.1, speed: 0.14 + (i % 3) * 0.05 });
  }

  shopZones.push({
    x: czX + 42,
    y: 0.1,
    z: czZ + 22,
    radius: 5.5,
    info: {
      shopId: 'chornobyl_stalker',
      title: 'Польовий штаб сталкерів «Прип’ять»',
      cashierName: 'Сталкер Андрій',
      items: [
        { id: 'cz_tea', name: 'Гарячий чай з термоса', price: 70, hpRestore: 22, kind: 'drink' },
        { id: 'cz_ration', name: 'Сухпайок зони', price: 120, hpRestore: 32, kind: 'food' },
      ],
    },
  });
  root.add(czGrp);

  scene.add(root);

  const _fCol = new THREE.Color();

  return {
    update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => {
      // Chaika 5-light F1 start gantry sequence (distance-gated)
      if ((playerPos.x - chX) ** 2 + (playerPos.z - chZ) ** 2 < 260 * 260) {
        const phase = Math.floor(elapsed * 1.35) % 6;
        raceLightMat.color.setHex(phase === 5 ? 0x22c55e : 0xef4444);
        for (let i = 0; i < raceLights.length; i++) {
          raceLights[i].visible = phase === 5 || i <= phase;
        }
      }

      // Rusanivka dancing fountains + gently rippling canal water + bobbing pier boats (distance-gated)
      if ((playerPos.x - ruX) ** 2 + (playerPos.z - ruZ) ** 2 < 320 * 320) {
        ruWaterTex.offset.x += dt * 0.035;
        ruWaterTex.offset.y += dt * 0.022;
        for (let i = 0; i < fountains.length; i++) {
          const f = fountains[i];
          const w = 0.65 + 0.52 * Math.sin(elapsed * 2.2 + f.phase);
          f.core.scale.set(0.85 + w * 0.25, w, 0.85 + w * 0.25);
          f.core.position.y = 6.2 * w;
          const rScale = 0.72 + 0.38 * Math.sin(elapsed * 1.9 + f.phase + 1.0);
          f.ring.scale.setScalar(rScale);
          f.ring.position.y = 1.0 + Math.abs(Math.sin(elapsed * 1.6 + f.phase)) * 2.4;
          _fCol.setHSL((elapsed * 0.08 + i * 0.25) % 1, 0.88, 0.62);
          fountainColorMats[i].color.copy(_fCol);
          (f.halo.material as THREE.MeshBasicMaterial).color.copy(_fCol);
        }
        for (let i = 0; i < pierBoats.length; i++) {
          const b = pierBoats[i];
          b.group.position.y = b.baseY + Math.sin(elapsed * 1.8 + b.phase) * 0.09;
          b.group.rotation.z = Math.sin(elapsed * 1.3 + b.phase) * 0.04;
        }
      }

      // Chornobyl eerie creaking wheel + drifting mist + chimney beacon + flickering lamps
      const distCzSq = (playerPos.x - czX) ** 2 + (playerPos.z - czZ) ** 2;
      if (distCzSq < 480 * 480) {
        fwPivot.rotation.x += dt * 0.045;
        redGlowMat.color.setHex(Math.sin(elapsed * 2.6) > 0 ? 0xff4444 : 0x5f1111);
        for (let i = 0; i < mistClouds.length; i++) {
          const mc = mistClouds[i];
          mc.mesh.position.x = mc.baseX + Math.sin(elapsed * mc.speed + mc.phase) * 9;
          mc.mesh.position.z = mc.baseZ + Math.cos(elapsed * mc.speed * 0.8 + mc.phase) * 7;
        }
        for (let i = 0; i < flickerBulbs.length; i++) {
          const fl = flickerBulbs[i];
          const v = Math.sin(elapsed * 9.5 + fl.phase) * Math.sin(elapsed * 3.1 + fl.phase * 2.0);
          fl.mat.color.setHex(v > 0.15 ? 0xfbbf24 : v > -0.35 ? 0x6b4e16 : 0x1e2022);
        }
      }
    },
    dispose: () => {
      scene.remove(root);
    },
  };
}
