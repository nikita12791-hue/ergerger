import * as THREE from 'three';
import type { KyivTextureLibrary } from './textures';
import type { BoxCollider } from './worldTerrain';
import { markDynamic, markMutableMaterial } from './sceneOptimizer';

export interface KyivExpansion4Params {
  colliders: BoxCollider[];
  disposables: { dispose: () => void }[];
  textures: KyivTextureLibrary;
}

export interface KyivExpansion4Handle {
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
  dispose: () => void;
}

function makeBannerTex(
  title: string,
  subtitle: string,
  bg: string,
  border: string,
  fg: string,
  subFg: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = fg;
    ctx.font = 'bold 42px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, c.width / 2, c.height * 0.42);
    ctx.fillStyle = subFg;
    ctx.font = 'bold 21px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(subtitle, c.width / 2, c.height * 0.72);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeParkingFloorTex(levelLabel: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 650; i++) {
      const x = (i * 97) % 512;
      const y = (i * 61) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, y, 4, 4);
    }
    ctx.fillStyle = '#facc15';
    for (let x = 28; x <= 484; x += 64) {
      ctx.fillRect(x, 18, 6, 120);
      ctx.fillRect(x, 374, 6, 120);
    }
    ctx.fillRect(28, 138, 462, 5);
    ctx.fillRect(28, 370, 462, 5);
    ctx.fillStyle = '#e2e8f0';
    for (let x = 24; x < 490; x += 48) {
      ctx.fillRect(x, 253, 28, 6);
    }
    ctx.fillStyle = 'rgba(250,204,21,0.52)';
    ctx.font = 'bold 60px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(levelLabel, 256, 206);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildKyivExpansion4(scene: THREE.Scene, params: KyivExpansion4Params): KyivExpansion4Handle {
  const { colliders, disposables, textures } = params;
  const root = new THREE.Group();
  root.name = 'KyivExpansion4';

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

  // Shared fast Lambert / Basic materials (ZERO global PointLight overhead!)
  const asphaltTex = track(textures.asphaltSnow.clone());
  asphaltTex.wrapS = THREE.RepeatWrapping;
  asphaltTex.wrapT = THREE.RepeatWrapping;
  asphaltTex.repeat.set(10, 1.5);
  asphaltTex.needsUpdate = true;

  const cobbleTex = track(textures.cobblestoneSnow.clone());
  cobbleTex.wrapS = THREE.RepeatWrapping;
  cobbleTex.wrapT = THREE.RepeatWrapping;
  cobbleTex.repeat.set(8, 1);
  cobbleTex.needsUpdate = true;

  const asphaltMat = track(new THREE.MeshLambertMaterial({ color: 0x3b4452, map: asphaltTex }));
  const sidewalkMat = track(new THREE.MeshLambertMaterial({ color: 0xe2e8f0, map: cobbleTex }));
  const concreteMat = track(new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
  const darkConcreteMat = track(new THREE.MeshLambertMaterial({ color: 0x475569 }));
  const whiteMat = track(new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
  const steelMat = track(new THREE.MeshLambertMaterial({ color: 0x334155 }));
  const redMat = track(new THREE.MeshLambertMaterial({ color: 0xc81e1e }));
  const blueMat = track(new THREE.MeshLambertMaterial({ color: 0x1d4ed8 }));
  const yellowMat = track(new THREE.MeshLambertMaterial({ color: 0xeab308 }));
  const oliveMat = track(new THREE.MeshLambertMaterial({ color: 0x4d5d45 }));
  const pineMat = track(new THREE.MeshLambertMaterial({ color: 0x1e4d34 }));
  const trunkMat = track(new THREE.MeshLambertMaterial({ color: 0x4d3423 }));
  const warmGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xffe49e }));
  const cyanGlowMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const redBeaconMat = track(new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
  markMutableMaterial(redBeaconMat);

  // =========================================================================
  // 1. ПІВНІЧНИЙ (МОСКОВСЬКИЙ) МІСТ — Connected flush to Obolon & Troieshchyna
  //    (z=428, x=22..276, deck y=3.6, lively moving traffic in both lanes!)
  // =========================================================================
  const nbGrp = new THREE.Group();
  nbGrp.name = 'NorthBridge';
  const nbZ = 428;
  const nbDeckY = 3.6;
  const nbFlatStart = 42;
  const nbFlatEnd = 254;
  const nbFlatLen = nbFlatEnd - nbFlatStart; // 212
  const nbMidX = (nbFlatStart + nbFlatEnd) * 0.5; // 148

  // Main asphalt deck + raised stone sidewalks on both sides (properly scaled UV repeats!)
  const nbDeckTex = track(textures.asphaltSnow.clone());
  nbDeckTex.wrapS = THREE.RepeatWrapping;
  nbDeckTex.wrapT = THREE.RepeatWrapping;
  nbDeckTex.repeat.set(14, 1.2);
  nbDeckTex.needsUpdate = true;
  const nbDeckMat = track(new THREE.MeshLambertMaterial({ color: 0x475569, map: nbDeckTex }));

  const nbRampTex = track(textures.asphaltSnow.clone());
  nbRampTex.wrapS = THREE.RepeatWrapping;
  nbRampTex.wrapT = THREE.RepeatWrapping;
  nbRampTex.repeat.set(1.6, 1.2);
  nbRampTex.needsUpdate = true;
  const nbRampMat = track(new THREE.MeshLambertMaterial({ color: 0x475569, map: nbRampTex }));

  const nbSpurTex = track(textures.asphaltSnow.clone());
  nbSpurTex.wrapS = THREE.RepeatWrapping;
  nbSpurTex.wrapT = THREE.RepeatWrapping;
  nbSpurTex.repeat.set(1.2, 2.0);
  nbSpurTex.needsUpdate = true;
  const nbSpurMat = track(new THREE.MeshLambertMaterial({ color: 0x475569, map: nbSpurTex }));

  const nbWalkTex = track(textures.cobblestoneSnow.clone());
  nbWalkTex.wrapS = THREE.RepeatWrapping;
  nbWalkTex.wrapT = THREE.RepeatWrapping;
  nbWalkTex.repeat.set(20, 0.8);
  nbWalkTex.needsUpdate = true;
  const nbWalkMat = track(new THREE.MeshLambertMaterial({ color: 0xe2e8f0, map: nbWalkTex }));

  const nbDeck = new THREE.Mesh(track(new THREE.BoxGeometry(nbFlatLen, 0.9, 15.6)), nbDeckMat);
  nbDeck.position.set(nbMidX, nbDeckY - 0.45, nbZ);
  nbDeck.receiveShadow = true;
  nbGrp.add(nbDeck);

  const walkGeo = track(new THREE.BoxGeometry(nbFlatLen, 0.28, 2.2));
  const walkN = new THREE.Mesh(walkGeo, nbWalkMat);
  walkN.position.set(nbMidX, nbDeckY + 0.12, nbZ + 8.6);
  const walkS = new THREE.Mesh(walkGeo, nbWalkMat);
  walkS.position.set(nbMidX, nbDeckY + 0.12, nbZ - 8.6);
  nbGrp.add(walkN, walkS);

  // Outer concrete guardrails
  const railGeo = track(new THREE.BoxGeometry(nbFlatLen, 1.05, 0.45));
  const railN = new THREE.Mesh(railGeo, concreteMat);
  railN.position.set(nbMidX, nbDeckY + 0.55, nbZ + 9.65);
  const railS = new THREE.Mesh(railGeo, concreteMat);
  railS.position.set(nbMidX, nbDeckY + 0.55, nbZ - 9.65);
  nbGrp.add(railN, railS);

  // Smooth sloped West ramp (x: 24..42) -> Obolon & East ramp (x: 254..272) -> Troieshchyna
  // Top surface passes exactly through y=0.08 at bank ends and y=3.60 at bridge ends (zero z-fight!)
  const nbBaseY = 0.08;
  const rampRun = 18;
  const rampRise = nbDeckY - nbBaseY;
  const rampHyp = Math.hypot(rampRun, rampRise);
  const rampAng = Math.atan2(rampRise, rampRun);
  const rampHalfThick = 0.45;
  const rampMidY = (nbDeckY + nbBaseY) * 0.5;
  const rampGeo = track(new THREE.BoxGeometry(rampHyp, rampHalfThick * 2, 15.6));
  const rampW = new THREE.Mesh(rampGeo, nbRampMat);
  rampW.position.set(
    nbFlatStart - rampRun * 0.5 + rampHalfThick * Math.sin(rampAng),
    rampMidY - rampHalfThick * Math.cos(rampAng),
    nbZ,
  );
  rampW.rotation.z = rampAng;
  const rampE = new THREE.Mesh(rampGeo, nbRampMat);
  rampE.position.set(
    nbFlatEnd + rampRun * 0.5 - rampHalfThick * Math.sin(rampAng),
    rampMidY - rampHalfThick * Math.cos(rampAng),
    nbZ,
  );
  rampE.rotation.z = -rampAng;
  nbGrp.add(rampW, rampE);

  // Matching sloped sidewalks & guardrails along both bridge ramps
  const rampWalkGeo = track(new THREE.BoxGeometry(rampHyp, 0.28, 2.2));
  const rampRailGeo = track(new THREE.BoxGeometry(rampHyp, 1.05, 0.45));
  for (const sz of [-8.6, 8.6]) {
    const rw = new THREE.Mesh(rampWalkGeo, nbWalkMat);
    rw.position.set(nbFlatStart - rampRun * 0.5, rampMidY + 0.12, nbZ + sz);
    rw.rotation.z = rampAng;
    const re = new THREE.Mesh(rampWalkGeo, nbWalkMat);
    re.position.set(nbFlatEnd + rampRun * 0.5, rampMidY + 0.12, nbZ + sz);
    re.rotation.z = -rampAng;
    nbGrp.add(rw, re);
  }
  for (const sz of [-9.65, 9.65]) {
    const rrW = new THREE.Mesh(rampRailGeo, concreteMat);
    rrW.position.set(nbFlatStart - rampRun * 0.5, rampMidY + 0.55, nbZ + sz);
    rrW.rotation.z = rampAng;
    const rrE = new THREE.Mesh(rampRailGeo, concreteMat);
    rrE.position.set(nbFlatEnd + rampRun * 0.5, rampMidY + 0.55, nbZ + sz);
    rrE.rotation.z = -rampAng;
    nbGrp.add(rrW, rrE);
  }

  // Non-overlapping flush approach pads & spurs joining Obolon (z=444..456) and Troieshchyna (x=269..280)
  const obolonPad = new THREE.Mesh(track(new THREE.BoxGeometry(9.0, 0.16, 15.8)), nbSpurMat);
  obolonPad.position.set(19.6, 0.0, nbZ); // x: 15.1..24.1 top y=0.08 right at West ramp foot!
  const obolonSpur = new THREE.Mesh(track(new THREE.BoxGeometry(15.6, 0.14, 19.5)), nbSpurMat);
  obolonSpur.position.set(22.9, -0.01, 445.5); // z: 435.75..455.25 top y=0.06 cleanly north of ramp!
  const troPad = new THREE.Mesh(track(new THREE.BoxGeometry(11.0, 0.16, 16.0)), nbSpurMat);
  troPad.position.set(277.4, 0.0, nbZ); // x: 271.9..282.9 top y=0.08 right at East ramp foot!
  nbGrp.add(obolonPad, obolonSpur, troPad);

  // Dashed center lane stripes along deck and both sloped ramps
  const stripeGeo = track(new THREE.BoxGeometry(5.5, 0.08, 0.35));
  const stripeInst = new THREE.InstancedMesh(stripeGeo, whiteMat, 30);
  let stIdx = 0;
  for (let i = 0; i < 26; i++) {
    dummy.position.set(46 + i * 8, nbDeckY + 0.06, nbZ);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stripeInst.setMatrixAt(stIdx++, dummy.matrix);
  }
  for (const t of [0.25, 0.72]) {
    dummy.position.set(24 + rampRun * t, nbBaseY + rampRise * t + 0.06, nbZ);
    dummy.rotation.set(0, 0, rampAng);
    dummy.scale.set(0.8, 1, 1);
    dummy.updateMatrix();
    stripeInst.setMatrixAt(stIdx++, dummy.matrix);
    dummy.position.set(nbFlatEnd + rampRun * t, nbDeckY - rampRise * t + 0.06, nbZ);
    dummy.rotation.set(0, 0, -rampAng);
    dummy.updateMatrix();
    stripeInst.setMatrixAt(stIdx++, dummy.matrix);
  }
  stripeInst.count = stIdx;
  stripeInst.instanceMatrix.needsUpdate = true;
  nbGrp.add(stripeInst);

  // Piers resting solidly into Dnipro river bed
  const pierGeo = track(new THREE.BoxGeometry(3.4, 6.8, 17.5));
  for (const px of [80, 148, 216]) {
    const p = new THREE.Mesh(pierGeo, darkConcreteMat);
    p.position.set(px, nbDeckY - 3.6, nbZ);
    nbGrp.add(p);
  }

  // Iconic White A-Shaped Pylon + Fan Cables
  const pyX = 148;
  const legGeo = track(new THREE.BoxGeometry(3.2, 58, 3.6));
  const legN = new THREE.Mesh(legGeo, whiteMat);
  legN.position.set(pyX, 29.0, nbZ + 7.2);
  legN.rotation.x = -0.15;
  const legS = new THREE.Mesh(legGeo, whiteMat);
  legS.position.set(pyX, 29.0, nbZ - 7.2);
  legS.rotation.x = 0.15;
  const crossLow = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 2.8, 13.6)), whiteMat);
  crossLow.position.set(pyX, 28.0, nbZ);
  const crossTop = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 3.2, 6.4)), whiteMat);
  crossTop.position.set(pyX, 55.2, nbZ);
  const pylonBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.9, 8, 8)), redBeaconMat);
  pylonBeacon.position.set(pyX, 57.6, nbZ);
  nbGrp.add(legN, legS, crossLow, crossTop, pylonBeacon);

  const cableMat = track(new THREE.MeshBasicMaterial({ color: 0xcbd5e1 }));
  const addCable = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
    const a = new THREE.Vector3(x1, y1, z1);
    const b = new THREE.Vector3(x2, y2, z2);
    const len = a.distanceTo(b);
    const cyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, len, 5)), cableMat);
    cyl.position.copy(a).add(b).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    nbGrp.add(cyl);
  };
  for (const dx of [-88, -68, -48, -28, 28, 48, 68, 88]) {
    addCable(pyX, 53.5, nbZ + 1.4, pyX + dx, nbDeckY + 0.5, nbZ + 8.6);
    addCable(pyX, 53.5, nbZ - 1.4, pyX + dx, nbDeckY + 0.5, nbZ - 8.6);
  }

  // Double-sided overhead gantry signage & paired warm streetlights along the entire span
  const nbSignTex = track(makeBannerTex('ПІВНІЧНИЙ МІСТ', 'ОБОЛОНЬ ↔ ТРОЄЩИНА', '#0f172a', '#38bdf8', '#f8fafc', '#bae6fd'));
  const nbSignMat = track(new THREE.MeshBasicMaterial({ map: nbSignTex }));
  for (const gx of [54, 242]) {
    const postL = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 7.6, 0.6)), steelMat);
    postL.position.set(gx, nbDeckY + 3.8, nbZ + 9.2);
    const postR = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 7.6, 0.6)), steelMat);
    postR.position.set(gx, nbDeckY + 3.8, nbZ - 9.2);
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.8, 19.0)), steelMat);
    beam.position.set(gx, nbDeckY + 7.4, nbZ);
    const sign = new THREE.Mesh(track(new THREE.PlaneGeometry(11.5, 2.8)), nbSignMat);
    sign.position.set(gx + (gx < 100 ? -0.42 : 0.42), nbDeckY + 7.5, nbZ);
    sign.rotation.y = gx < 100 ? -Math.PI / 2 : Math.PI / 2;
    nbGrp.add(postL, postR, beam, sign);
  }
  for (let i = 0; i < 9; i++) {
    const lx = 56 + i * 23;
    for (const sz of [-9.0, 9.0]) {
      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 5)), steelMat);
      pole.position.set(lx, nbDeckY + 3.1, nbZ + sz);
      const lamp = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 0.25, 0.45)), warmGlowMat);
      lamp.position.set(lx, nbDeckY + 6.2, nbZ + sz * 0.88);
      nbGrp.add(pole, lamp);
    }
  }

  // Animated shuttle cars driving smoothly across BOTH ramps AND full bridge span (never pop out mid-span!)
  const bridgeCars: { grp: THREE.Group; laneZ: number; dir: number; speed: number; offset: number }[] = [];
  const bridgeCarPalette = [0xef4444, 0x3b82f6, 0xe2e8f0, 0xf59e0b, 0x10b981, 0x64748b, 0xec4899, 0xf8fafc];
  const carBodyGeo = track(new THREE.BoxGeometry(4.2, 1.05, 1.9));
  const carCabGeo = track(new THREE.BoxGeometry(2.3, 0.72, 1.72));
  const carHeadGeo = track(new THREE.SphereGeometry(0.16, 5, 5));
  const carTailMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const nbCarSpan = 248; // x: 24..272 (full bridge + west & east ramps)
  for (let i = 0; i < 8; i++) {
    const cg = new THREE.Group();
    const bMat = track(new THREE.MeshLambertMaterial({ color: bridgeCarPalette[i] }));
    const body = new THREE.Mesh(carBodyGeo, bMat);
    body.position.y = 0.72;
    const cab = new THREE.Mesh(carCabGeo, darkConcreteMat);
    cab.position.set(-0.2, 1.48, 0);
    const hl = new THREE.Mesh(carHeadGeo, warmGlowMat);
    hl.position.set(2.12, 0.75, 0.6);
    const hr = new THREE.Mesh(carHeadGeo, warmGlowMat);
    hr.position.set(2.12, 0.75, -0.6);
    const tl = new THREE.Mesh(carHeadGeo, carTailMat);
    tl.position.set(-2.12, 0.75, 0.6);
    const tr = new THREE.Mesh(carHeadGeo, carTailMat);
    tr.position.set(-2.12, 0.75, -0.6);
    cg.add(body, cab, hl, hr, tl, tr);
    cg.traverse((obj) => {
      obj.frustumCulled = false;
    });
    const dir = i % 2 === 0 ? 1 : -1;
    const laneZ = nbZ + (dir === 1 ? 3.8 : -3.8);
    cg.rotation.order = 'YXZ';
    cg.rotation.y = dir === 1 ? 0 : Math.PI;
    cg.position.set(nbMidX, nbDeckY + 0.06, laneZ);
    markDynamic(cg);
    nbGrp.add(cg);
    bridgeCars.push({ grp: cg, laneZ, dir, speed: 12 + (i % 3) * 3.5, offset: (i * 62) % nbCarSpan });
  }
  root.add(nbGrp);

  // =========================================================================
  // 2. МУЗЕЙ АВІАЦІЇ — Moved cleanly WEST of Zhuliany runway fence!
  //    Center: (-466, -268), clear of runway (-374..-342, -335..-130)
  //    Connected via dedicated paved road + raised pedestrian sidewalk!
  // =========================================================================
  const avGrp = new THREE.Group();
  avGrp.name = 'AviationMuseum';
  const avX = -466;
  const avZ = -268;

  const avSlab = new THREE.Mesh(track(new THREE.BoxGeometry(84, 0.65, 68)), concreteMat);
  avSlab.position.set(avX, -0.24, avZ);
  avSlab.receiveShadow = true;
  avGrp.add(avSlab);

  // Low perimeter curb framing the museum apron
  const avCurbNS = track(new THREE.BoxGeometry(85, 0.35, 0.9));
  const avCurbWE = track(new THREE.BoxGeometry(0.9, 0.35, 68));
  const cN = new THREE.Mesh(avCurbNS, darkConcreteMat);
  cN.position.set(avX, 0.2, avZ + 34);
  const cS = new THREE.Mesh(avCurbNS, darkConcreteMat);
  cS.position.set(avX, 0.2, avZ - 34);
  const cW = new THREE.Mesh(avCurbWE, darkConcreteMat);
  cW.position.set(avX - 42, 0.2, avZ);
  const cE = new THREE.Mesh(avCurbWE, darkConcreteMat);
  cE.position.set(avX + 42, 0.2, avZ);
  avGrp.add(cN, cS, cW, cE);

  // Access ROAD + raised PEDESTRIAN SIDEWALK wrapping safely SOUTH of the runway fence (z=-348) to Zhuliany terminal!
  const linkW1 = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 0.18, 48)), asphaltMat);
  linkW1.position.set(avX + 22, 0.04, avZ - 58); // x=-444, z: -350..-302
  const walkW1 = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.24, 48)), sidewalkMat);
  walkW1.position.set(avX + 15, 0.08, avZ - 58);
  const linkN = new THREE.Mesh(track(new THREE.BoxGeometry(186, 0.18, 10.5)), asphaltMat);
  linkN.position.set(-356, 0.04, -346); // x: -449..-263 safely south of runway fence z=-335!
  const avWalkS = new THREE.Mesh(track(new THREE.BoxGeometry(186, 0.24, 3.6)), sidewalkMat);
  avWalkS.position.set(-356, 0.08, -352.8);
  const linkE = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 0.18, 82)), asphaltMat);
  linkE.position.set(-266, 0.04, -308); // joins Zhuliany terminal entrance z=-270!
  const walkE = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.24, 82)), sidewalkMat);
  walkE.position.set(-259.2, 0.08, -308);
  avGrp.add(linkW1, walkW1, linkN, avWalkS, linkE, walkE);

  // Pedestrian crosswalk stripes + streetlamps along the museum walkway
  const cwGeo = track(new THREE.BoxGeometry(1.1, 0.08, 2.8));
  for (let i = -2; i <= 2; i++) {
    const cw = new THREE.Mesh(cwGeo, whiteMat);
    cw.position.set(-444 + i * 1.9, 0.15, -304);
    avGrp.add(cw);
  }
  for (let i = 0; i < 6; i++) {
    const lx = -442 + i * 34;
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.14, 5.4, 5)), steelMat);
    pole.position.set(lx, 2.7, -354.5);
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 6, 6)), warmGlowMat);
    bulb.position.set(lx, 5.5, -354.5);
    avGrp.add(pole, bulb);
  }

  // Museum Welcome Arch Sign at the south entrance
  const avSignTex = track(makeBannerTex('МУЗЕЙ АВІАЦІЇ', 'ЖУЛЯНИ · АН-24 · ТУ-134 · МІ-8', '#0c4a6e', '#fde047', '#ffffff', '#bae6fd'));
  const avSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(14.5, 3.4)),
    track(new THREE.MeshBasicMaterial({ map: avSignTex })),
  );
  avSign.position.set(avX + 22, 6.2, avZ - 34);
  avSign.rotation.y = Math.PI;
  const avSignFront = new THREE.Mesh(
    track(new THREE.PlaneGeometry(14.5, 3.4)),
    track(new THREE.MeshBasicMaterial({ map: avSignTex })),
  );
  avSignFront.position.set(avX + 22, 6.2, avZ - 33.8);
  const avPostL = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 6.4, 0.65)), steelMat);
  avPostL.position.set(avX + 14.5, 3.2, avZ - 33.9);
  const avPostR = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 6.4, 0.65)), steelMat);
  avPostR.position.set(avX + 29.5, 3.2, avZ - 33.9);
  avGrp.add(avSign, avSignFront, avPostL, avPostR);

  // Vintage Aircraft Exhibits
  const buildAirliner = (px: number, pz: number, rotY: number, isJet: boolean) => {
    const ag = new THREE.Group();
    const fusMat = isJet ? whiteMat : track(new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    const fuse = new THREE.Mesh(track(new THREE.CylinderGeometry(1.5, 1.3, 21, 10)).rotateX(Math.PI / 2), fusMat);
    fuse.position.y = 3.2;
    const nose = new THREE.Mesh(track(new THREE.ConeGeometry(1.5, 4.0, 10)).rotateX(Math.PI / 2), fusMat);
    nose.position.set(0, 3.2, 12.5);
    const cheatline = new THREE.Mesh(track(new THREE.BoxGeometry(3.1, 0.42, 19.5)), isJet ? redMat : blueMat);
    cheatline.position.set(0, 3.3, 0.4);
    const wing = new THREE.Mesh(track(new THREE.BoxGeometry(22, 0.35, 4.0)), fusMat);
    wing.position.set(0, isJet ? 2.6 : 4.2, 0.5);
    const tail = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 5.2, 3.6)), isJet ? redMat : blueMat);
    tail.position.set(0, 6.0, -9.4);
    const hStab = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 0.3, 2.2)), fusMat);
    hStab.position.set(0, isJet ? 8.2 : 4.6, -9.8);
    for (const ex of [-4.6, 4.6]) {
      const eng = new THREE.Mesh(track(new THREE.CylinderGeometry(0.7, 0.7, 3.3, 8)).rotateX(Math.PI / 2), steelMat);
      eng.position.set(isJet ? ex * 0.48 : ex, isJet ? 3.8 : 3.9, isJet ? -7.0 : 1.4);
      ag.add(eng);
    }
    const lgGeo = track(new THREE.CylinderGeometry(0.22, 0.25, 2.6, 6));
    for (const [gx, gz] of [[0, 7.2], [-2.8, -1.2], [2.8, -1.2]]) {
      const lg = new THREE.Mesh(lgGeo, steelMat);
      lg.position.set(gx, 1.3, gz);
      ag.add(lg);
    }
    ag.add(fuse, nose, cheatline, wing, tail, hStab);
    ag.position.set(px, 0.08, pz);
    ag.rotation.y = rotY;
    avGrp.add(ag);
    addBoxCollider(px, pz, 12, 16, 6.5);
  };
  buildAirliner(avX - 18, avZ + 8, 0.55, true);
  buildAirliner(avX + 16, avZ + 12, -0.45, false);

  // Mi-8 Helicopter with slowly spinning display rotor
  const miGrp = new THREE.Group();
  const miBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 2.6, 8.8)), oliveMat);
  miBody.position.y = 2.6;
  const miBoom = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.72, 7.6, 8)).rotateX(Math.PI / 2), oliveMat);
  miBoom.position.set(0, 3.2, -7.8);
  const miTail = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 2.8, 1.8)), oliveMat);
  miTail.position.set(0, 4.2, -11.4);
  const rotorPivot = new THREE.Group();
  rotorPivot.position.set(0, 4.4, 0.4);
  const bGeo = track(new THREE.BoxGeometry(12.2, 0.14, 0.42));
  rotorPivot.add(new THREE.Mesh(bGeo, steelMat));
  const b2 = new THREE.Mesh(bGeo, steelMat);
  b2.rotation.y = Math.PI / 2;
  rotorPivot.add(b2);
  markDynamic(rotorPivot);
  miGrp.add(miBody, miBoom, miTail, rotorPivot);
  miGrp.position.set(avX - 14, 0.08, avZ - 18);
  miGrp.rotation.y = 1.05;
  avGrp.add(miGrp);
  addBoxCollider(avX - 14, avZ - 18, 6.0, 9.5, 4.6);

  const radarMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.9, 14, 6)), redMat);
  radarMast.position.set(avX - 34, 7.0, avZ + 22);
  const radarDish = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 2.2, 0.4)), whiteMat);
  radarDish.position.set(avX - 34, 14.8, avZ + 22);
  markDynamic(radarDish);
  avGrp.add(radarMast, radarDish);
  root.add(avGrp);

  // =========================================================================
  // 3. БАГАТОРІВНЕВИЙ ПАРКІНГ (P1–P3) — Moved onto FLAT open west outskirts!
  //    Center: (-492, 68), clear of KPI hill (-384..), Mamayeva (z>=122), Chaika (z<=8)
  // =========================================================================
  const pkGrp = new THREE.Group();
  pkGrp.name = 'MultiLevelParking';
  const pkX = -492;
  const pkZ = 68;
  const pkW = 54;
  const pkD = 42;
  const levels = [0.14, 4.6, 9.0];

  // Solid deep concrete foundation skirt so zero floating or terrain gap!
  const pkFound = new THREE.Mesh(track(new THREE.BoxGeometry(pkW + 6, 0.9, pkD + 6)), darkConcreteMat);
  pkFound.position.set(pkX, -0.32, pkZ);
  pkGrp.add(pkFound);

  // Clean north asphalt road linking Parking Garage directly to Chaika east avenue (z=-80)
  // Positioned at x=-434 (clear of Chaika oval x<=-443 and clear of AZS/STO x>=-419!)
  const pkRoadTex = track(textures.asphaltSnow.clone());
  pkRoadTex.wrapS = THREE.RepeatWrapping;
  pkRoadTex.wrapT = THREE.RepeatWrapping;
  pkRoadTex.repeat.set(0.9, 12.0);
  pkRoadTex.needsUpdate = true;
  const pkRoadMat = track(new THREE.MeshLambertMaterial({ color: 0x475569, map: pkRoadTex }));
  const pkEntryTex = track(textures.asphaltSnow.clone());
  pkEntryTex.wrapS = THREE.RepeatWrapping;
  pkEntryTex.wrapT = THREE.RepeatWrapping;
  pkEntryTex.repeat.set(2.4, 1.2);
  pkEntryTex.needsUpdate = true;
  const pkEntryMat = track(new THREE.MeshLambertMaterial({ color: 0x475569, map: pkEntryTex }));
  const pkRoad = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 0.16, 156)), pkRoadMat);
  pkRoad.position.set(-434, 0.04, -2); // z: -80..76 -> meets Chaika approach road seamlessly!
  const pkEntry = new THREE.Mesh(track(new THREE.BoxGeometry(36, 0.16, 18)), pkEntryMat);
  pkEntry.position.set(-447, 0.05, pkZ); // x: -465..-429 flush from Parking east face to pkRoad!
  const pkWalk = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.22, 156)), sidewalkMat);
  pkWalk.position.set(-427.2, 0.08, -2);
  pkGrp.add(pkRoad, pkEntry, pkWalk);

  levels.forEach((ly, idx) => {
    const tex = track(makeParkingFloorTex(`P${idx + 1}`));
    const deckMat = track(new THREE.MeshLambertMaterial({ map: tex, color: 0xe2e8f0 }));
    const slab = new THREE.Mesh(track(new THREE.BoxGeometry(pkW, 0.55, pkD)), deckMat);
    slab.position.set(pkX, ly - 0.27, pkZ);
    slab.receiveShadow = true;
    pkGrp.add(slab);

    const wallH = 1.15;
    const wN = new THREE.Mesh(track(new THREE.BoxGeometry(pkW, wallH, 0.65)), concreteMat);
    wN.position.set(pkX, ly + wallH * 0.5, pkZ + pkD / 2 - 0.3);
    const wS = new THREE.Mesh(track(new THREE.BoxGeometry(pkW, wallH, 0.65)), concreteMat);
    wS.position.set(pkX, ly + wallH * 0.5, pkZ - pkD / 2 + 0.3);
    const wW = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, wallH, pkD)), concreteMat);
    wW.position.set(pkX - pkW / 2 + 0.3, ly + wallH * 0.5, pkZ);
    pkGrp.add(wN, wS, wW);

    if (idx > 0) {
      const wE = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, wallH, pkD)), concreteMat);
      wE.position.set(pkX + pkW / 2 - 0.3, ly + wallH * 0.5, pkZ);
      pkGrp.add(wE);
    }
    if (idx < 2) {
      for (const sx of [-14, 0, 14]) {
        const strip = new THREE.Mesh(track(new THREE.BoxGeometry(8.5, 0.16, 0.55)), cyanGlowMat);
        strip.position.set(pkX + sx, ly + 4.02, pkZ);
        pkGrp.add(strip);
      }
    }
  });

  const colGeo = track(new THREE.BoxGeometry(1.1, 8.9, 1.1));
  const bumpGeo = track(new THREE.BoxGeometry(1.24, 1.35, 1.24));
  for (const cx of [-22, -6, 10, 24]) {
    for (const cz of [-16, 0, 16]) {
      if (cx === -6 && cz === 0) continue;
      const col = new THREE.Mesh(colGeo, concreteMat);
      col.position.set(pkX + cx, 4.55, pkZ + cz);
      const bump = new THREE.Mesh(bumpGeo, yellowMat);
      bump.position.set(pkX + cx, 0.85, pkZ + cz);
      pkGrp.add(col, bump);
    }
  }

  // Wide drivable ramps P1 -> P2 -> P3
  const pkRampLen = 19.5;
  const pkRampAng = Math.atan2(4.46, pkRampLen);
  const ramp1 = new THREE.Mesh(track(new THREE.BoxGeometry(pkRampLen, 0.45, 7.6)), darkConcreteMat);
  ramp1.position.set(pkX - 2, 2.35, pkZ - 13);
  ramp1.rotation.z = -pkRampAng;
  const ramp2 = new THREE.Mesh(track(new THREE.BoxGeometry(pkRampLen, 0.45, 7.6)), darkConcreteMat);
  ramp2.position.set(pkX + 4, 6.8, pkZ + 13);
  ramp2.rotation.z = pkRampAng;
  pkGrp.add(ramp1, ramp2);

  // Entry barrier bar & illuminated roof signage
  const pkSignTex = track(makeBannerTex('ПАРКІНГ · P1–P3', 'ЗАЇЗД ДЛЯ АВТО · БЕЗКОШТОВНО', '#0f172a', '#facc15', '#facc15', '#f8fafc'));
  const pkSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(14, 3.6)),
    track(new THREE.MeshBasicMaterial({ map: pkSignTex })),
  );
  pkSign.position.set(pkX + pkW / 2 + 0.4, 11.4, pkZ);
  pkSign.rotation.y = Math.PI / 2;
  const gateBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.22, 6.8)), redMat);
  gateBar.position.set(pkX + pkW / 2 + 2.2, 2.8, pkZ - 1.2);
  gateBar.rotation.x = 0.55; // raised open gate
  pkGrp.add(pkSign, gateBar);
  root.add(pkGrp);

  // =========================================================================
  // 4. ЛІСОВИЙ СЕРПАНТИН — Relocated to guaranteed EMPTY south-east clearing!
  //    Center: (322, -754), x: 248..396, z: -832..-676
  //    Clear of Holosiiv (x<=134), SE metro viaduct (x<=230), TEC-5 (z>=-648)!
  // =========================================================================
  const hsGrp = new THREE.Group();
  hsGrp.name = 'HolosiivSerpentine';

  // Flat clearing pad so terrain matches smoothly
  const hsPad = new THREE.Mesh(
    track(new THREE.BoxGeometry(168, 0.5, 174)),
    track(new THREE.MeshLambertMaterial({ color: 0xdfe9f5 })),
  );
  hsPad.position.set(324, -0.22, -754);
  hsPad.receiveShadow = true;
  hsGrp.add(hsPad);

  // Straight connector road west to South Belt East Roundabout (184, -868 -> 252, -812)
  const hsConn = new THREE.Mesh(track(new THREE.BoxGeometry(88, 0.18, 10.5)), asphaltMat);
  hsConn.position.set(222, 0.06, -842);
  hsConn.rotation.y = -0.58;
  hsGrp.add(hsConn);

  const hsPoints = [
    new THREE.Vector3(256, 0.16, -818),
    new THREE.Vector3(312, 0.16, -826),
    new THREE.Vector3(378, 0.16, -804),
    new THREE.Vector3(322, 0.16, -772),
    new THREE.Vector3(264, 0.16, -736),
    new THREE.Vector3(326, 0.16, -692),
    new THREE.Vector3(386, 0.16, -714),
    new THREE.Vector3(368, 0.16, -764),
  ];
  const hsCurve = new THREE.CatmullRomCurve3(hsPoints, false, 'catmullrom', 0.45);
  const segCount = 60;
  const hsSamples = hsCurve.getPoints(segCount);

  const segRoadGeo = track(new THREE.BoxGeometry(9.6, 0.18, 6.6));
  const roadInst = new THREE.InstancedMesh(segRoadGeo, asphaltMat, segCount);
  const grRedInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.45, 0.72, 4.8)), redMat, segCount);
  const grWhiteInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.45, 0.72, 4.8)), whiteMat, segCount);

  // Place decorative snowy pines ONLY strictly clear of ALL road segments (>= 12.5m away!)
  const pineCoords: [number, number][] = [];
  for (let gx = 248; gx <= 400; gx += 18) {
    for (let gz = -834; gz <= -674; gz += 18) {
      let minDistSq = Infinity;
      for (let i = 0; i <= segCount; i += 2) {
        const dx = gx - hsSamples[i].x;
        const dz = gz - hsSamples[i].z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) minDistSq = dSq;
      }
      if (minDistSq >= 13.5 * 13.5) {
        pineCoords.push([gx + ((gz * 3) % 5) - 2, gz + ((gx * 5) % 5) - 2]);
      }
    }
  }
  const pineTrunkInst = new THREE.InstancedMesh(
    track(new THREE.CylinderGeometry(0.28, 0.4, 3.0, 6)),
    trunkMat,
    Math.max(1, pineCoords.length),
  );
  const pineConeInst = new THREE.InstancedMesh(
    track(new THREE.ConeGeometry(2.6, 6.8, 7)),
    pineMat,
    Math.max(1, pineCoords.length),
  );
  pineCoords.forEach(([px, pz], idx) => {
    dummy.position.set(px, 1.5, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pineTrunkInst.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(px, 5.2, pz);
    dummy.updateMatrix();
    pineConeInst.setMatrixAt(idx, dummy.matrix);
  });
  pineTrunkInst.count = pineCoords.length;
  pineConeInst.count = pineCoords.length;
  pineTrunkInst.instanceMatrix.needsUpdate = true;
  pineConeInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < segCount; i++) {
    const a = hsSamples[i];
    const b = hsSamples[i + 1];
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const yaw = Math.atan2(dir.x, dir.z);

    dummy.position.set(mid.x, 0.12, mid.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, Math.max(0.8, len / 5.4));
    dummy.updateMatrix();
    roadInst.setMatrixAt(i, dummy.matrix);

    const sideX = Math.cos(yaw) * 5.2;
    const sideZ = -Math.sin(yaw) * 5.2;
    dummy.position.set(mid.x + sideX, 0.42, mid.z + sideZ);
    dummy.scale.set(1, 1, Math.max(0.6, len / 4.6));
    dummy.updateMatrix();
    grRedInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(mid.x - sideX, 0.42, mid.z - sideZ);
    dummy.updateMatrix();
    grWhiteInst.setMatrixAt(i, dummy.matrix);

    if (i % 7 === 3) {
      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.14, 5.6, 5)), steelMat);
      pole.position.set(mid.x + sideX * 1.18, 2.8, mid.z + sideZ * 1.18);
      const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 6, 6)), warmGlowMat);
      bulb.position.set(mid.x + sideX * 1.18, 5.7, mid.z + sideZ * 1.18);
      hsGrp.add(pole, bulb);
    }
  }
  roadInst.instanceMatrix.needsUpdate = true;
  grRedInst.instanceMatrix.needsUpdate = true;
  grWhiteInst.instanceMatrix.needsUpdate = true;
  hsGrp.add(roadInst, grRedInst, grWhiteInst, pineTrunkInst, pineConeInst);

  const hsSignTex = track(makeBannerTex('ЛІСОВИЙ СЕРПАНТИН', 'ВІЛЬНА ТРАСА · ПОВОРОТИ', '#14532d', '#fde047', '#ffffff', '#bbf7d0'));
  const hsSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(11.5, 3.0)),
    track(new THREE.MeshBasicMaterial({ map: hsSignTex })),
  );
  hsSign.position.set(256, 5.2, -818);
  hsSign.rotation.y = Math.PI * 0.45;
  hsGrp.add(hsSign);
  root.add(hsGrp);

  scene.add(root);

  return {
    update: (dt: number, elapsed: number, playerPos: THREE.Vector3) => {
      // North Bridge red aviation beacon pulse
      redBeaconMat.color.setHex(Math.sin(elapsed * 3.0) > 0 ? 0xff4444 : 0x551111);

      // Lively cars driving smoothly across BOTH ramps and the full North Bridge span (never pop out!)
      if ((playerPos.x - nbMidX) ** 2 + (playerPos.z - nbZ) ** 2 < 520 * 520) {
        const rampStartX = nbFlatStart - rampRun; // 24
        const rampEndX = nbFlatEnd + rampRun; // 272
        for (let i = 0; i < bridgeCars.length; i++) {
          const bc = bridgeCars[i];
          const progress = (elapsed * bc.speed + bc.offset) % nbCarSpan;
          const bx = bc.dir === 1 ? rampStartX + progress : rampEndX - progress;
          let by = nbDeckY + 0.06;
          let pitch = 0;
          if (bx < nbFlatStart) {
            const t = (bx - rampStartX) / rampRun;
            by = nbBaseY + t * rampRise + 0.06;
            pitch = bc.dir === 1 ? rampAng : -rampAng;
          } else if (bx > nbFlatEnd) {
            const t = (rampEndX - bx) / rampRun;
            by = nbBaseY + t * rampRise + 0.06;
            pitch = bc.dir === 1 ? -rampAng : rampAng;
          }
          // Subtle ease-in/out only at the very outer ends of the ramps so cars enter/exit naturally
          const edgeDist = Math.min(bx - rampStartX, rampEndX - bx);
          const sc = edgeDist < 3.0 ? Math.max(0.01, edgeDist / 3.0) : 1.0;
          bc.grp.position.set(bx, by, bc.laneZ);
          bc.grp.rotation.z = pitch;
          bc.grp.scale.setScalar(sc);
        }
      }

      // Aviation museum slow rotor & radar spin (distance-gated)
      if ((playerPos.x - avX) ** 2 + (playerPos.z - avZ) ** 2 < 320 * 320) {
        rotorPivot.rotation.y += dt * 0.8;
        radarDish.rotation.y += dt * 0.55;
      }
    },
    dispose: () => {
      scene.remove(root);
    },
  };
}
