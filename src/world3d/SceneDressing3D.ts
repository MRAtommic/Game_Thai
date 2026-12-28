import * as THREE from 'three';

function seeded(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * Adds rich, grounded Thai rural environmental dressing across the Isaan 3D village
 * without blocking walkways, stairs, doors, or road lanes:
 * - Bamboo farm fences & hay bales on both sides of the road
 * - Under-stilt living props (firewood stack, woven baskets, rice sacks, water basin, bench)
 * - Overhead warm festoon string bulbs across house veranda & yard
 * - Roadside Thai kilometer markers, banana clumps, potted marigolds & rural roadside sala
 * - Layered tropical midground trees framing the skyline
 */
export function buildIsaan3DSceneDressing(scene: THREE.Scene): {
  group: THREE.Group;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
} {
  const group = new THREE.Group();
  const rand = seeded(4519);

  const bambooMat = new THREE.MeshStandardMaterial({ color: '#785a32', roughness: 0.9 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#422c1b', roughness: 0.88 });
  const hayMat = new THREE.MeshStandardMaterial({ color: '#b59246', roughness: 0.96 });
  const sackMat = new THREE.MeshStandardMaterial({ color: '#c4b18e', roughness: 0.92 });
  const clayMat = new THREE.MeshStandardMaterial({ color: '#7d3a24', roughness: 0.65 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2b5e28', roughness: 0.84 });
  const leafLightMat = new THREE.MeshStandardMaterial({ color: '#447834', roughness: 0.82 });
  const whiteStoneMat = new THREE.MeshStandardMaterial({ color: '#cfd5dc', roughness: 0.85 });
  const blackBandMat = new THREE.MeshStandardMaterial({ color: '#22262e', roughness: 0.88 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.55 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#14161c' });

  // 1. Bamboo Rail Farm Fences flanking North paddy edge (z = -17.6) & South edge (z = 10.2)
  const postGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.05, 6);
  const railGeo = new THREE.CylinderGeometry(0.032, 0.032, 3.2, 6);
  railGeo.rotateZ(Math.PI * 0.5);

  const postTransforms: THREE.Matrix4[] = [];
  const railTransforms: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let x = -110; x <= 126; x += 3.2) {
    // Leave clean openings around stilt house (-10..+12), pond (+17..+26), temple gate (+24..+32)
    if (x > -8 && x < 12) continue;
    if (x > 16 && x < 31) continue;
    for (const fz of [-17.4, 10.25]) {
      if (fz < 0 && x > 32 && x < 58) continue;
      dummy.position.set(x, 0.52, fz);
      dummy.rotation.set((rand() - 0.5) * 0.06, 0, (rand() - 0.5) * 0.06);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      postTransforms.push(dummy.matrix.clone());

      for (const ry of [0.42, 0.78]) {
        dummy.position.set(x + 1.6, ry, fz);
        dummy.rotation.set(0, 0, (rand() - 0.5) * 0.03);
        dummy.updateMatrix();
        railTransforms.push(dummy.matrix.clone());
      }
    }
  }
  const postsInst = new THREE.InstancedMesh(postGeo, bambooMat, postTransforms.length);
  postTransforms.forEach((m, i) => postsInst.setMatrixAt(i, m));
  postsInst.castShadow = true;
  postsInst.instanceMatrix.needsUpdate = true;
  const railsInst = new THREE.InstancedMesh(railGeo, bambooMat, railTransforms.length);
  railTransforms.forEach((m, i) => railsInst.setMatrixAt(i, m));
  railsInst.instanceMatrix.needsUpdate = true;
  group.add(postsInst, railsInst);

  // 2. Golden Cylindrical Hay Bales (ฟางอัดก้อน) scattered organically on paddy edges
  const baleGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.85, 12);
  baleGeo.rotateZ(Math.PI * 0.5);
  const baleSpots: Array<[number, number, number]> = [
    [-26, 0.54, -14.2], [-24.8, 0.54, -14.5], [-25.4, 1.38, -14.3],
    [-12.5, 0.54, -13.0], [-11.3, 0.54, -13.3],
    [13.5, 0.54, -12.6], [14.7, 0.54, -12.2],
    [66, 0.54, 12.2], [67.2, 0.54, 12.4],
    [-38, 0.54, 12.1], [-36.9, 0.54, 12.5],
    [82, 0.54, -14.0], [-68, 0.54, -14.6],
  ];
  const balesInst = new THREE.InstancedMesh(baleGeo, hayMat, baleSpots.length);
  baleSpots.forEach(([bx, by, bz], i) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.setScalar(0.92 + rand() * 0.16);
    dummy.updateMatrix();
    balesInst.setMatrixAt(i, dummy.matrix);
  });
  balesInst.castShadow = true;
  balesInst.receiveShadow = true;
  balesInst.instanceMatrix.needsUpdate = true;
  group.add(balesInst);

  // 3. Rural Thai Roadside Kilometer Stones (หลักกิโลเมตร) every 28m along road north edge
  for (let kx = -92; kx <= 116; kx += 28) {
    const stone = new THREE.Group();
    stone.position.set(kx, 0, 2.75);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.18), whiteStoneMat);
    body.position.y = 0.31;
    body.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.2), blackBandMat);
    cap.position.y = 0.65;
    stone.add(body, cap);
    group.add(stone);
  }

  // 4. Rich Under-Stilt & Front-Yard Living Props around Noom's Stilt House (x = -5..+6)
  // Stacked firewood next to campfire (-3.3, -3.9)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4 - r; c++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.68, 6), darkWoodMat);
      log.rotation.z = Math.PI * 0.5;
      log.position.set(-3.45, 0.06 + r * 0.105, -4.15 + c * 0.12 + r * 0.06);
      log.castShadow = true;
      group.add(log);
    }
  }
  // Wooden bench beside front yard (-1.1, -2.65)
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.07, 0.42), darkWoodMat);
  benchTop.position.set(-1.1, 0.42, -2.55);
  benchTop.castShadow = true;
  group.add(benchTop);
  for (const lx of [-1.72, -0.48]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.36), bambooMat);
    leg.position.set(lx, 0.21, -2.55);
    group.add(leg);
  }
  // Rice sacks leaning under the stairs (+3.1, -6.2)
  for (let si = 0; si < 3; si++) {
    const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), sackMat);
    sack.scale.set(0.95, 1.32, 0.78);
    sack.position.set(2.5 + si * 0.42, 0.32, -6.35 + (si % 2) * 0.25);
    sack.rotation.set(0.15, si * 0.5, (si - 1) * 0.12);
    sack.castShadow = true;
    group.add(sack);
  }
  // Potted clay water basin & terracotta marigold pots flanking stair foot and house front
  const potSpots: Array<[number, number, string]> = [
    [4.45, 0.35, '#f59e0b'],
    [6.65, 0.35, '#fb923c'],
    [-4.3, -2.1, '#facc15'],
    [0.8, -2.1, '#f59e0b'],
    [-5.8, -1.9, '#fb923c'],
    [25.6, 0.8, '#facc15'],
    [27.5, 0.8, '#facc15'],
  ];
  for (const [px, pz, flowerHex] of potSpots) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.15, 0.34, 9), clayMat);
    pot.position.set(px, 0.17, pz);
    pot.castShadow = true;
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), leafMat);
    bush.position.set(px, 0.44, pz);
    const bloom = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.08, 0),
      new THREE.MeshStandardMaterial({ color: flowerHex, roughness: 0.65 })
    );
    bloom.position.set(px + 0.08, 0.62, pz + 0.06);
    const bloom2 = bloom.clone();
    bloom2.position.set(px - 0.1, 0.58, pz - 0.04);
    group.add(pot, bush, bloom, bloom2);
  }

  // Clothesline hanging traditional Thai fabrics near stilt house west side (-7.2, -3.2)
  for (const px of [-8.2, -6.0]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 2.0, 6), bambooMat);
    p.position.set(px, 1.0, -3.2);
    group.add(p);
  }
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 2.25, 4), wireMat);
  line.rotation.z = Math.PI * 0.5;
  line.position.set(-7.1, 1.88, -3.2);
  group.add(line);
  ['#c94c4c', '#3d708c', '#e6d5b8'].forEach((col, i) => {
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.68),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide })
    );
    cloth.position.set(-7.7 + i * 0.6, 1.52, -3.2);
    cloth.rotation.y = (i - 1) * 0.14;
    group.add(cloth);
  });

  // 5. Lush Tropical Banana Clumps & Midground Trees (filling empty gaps left/right/across road!)
  const addBananaClump = (cx: number, cz: number, sc = 1.0) => {
    const bg = new THREE.Group();
    bg.position.set(cx, 0, cz);
    for (let s = 0; s < 3; s++) {
      const ang = (s / 3) * Math.PI * 2 + rand() * 0.5;
      const h = (2.1 + s * 0.42) * sc;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * sc, 0.13 * sc, h, 7), leafLightMat);
      stalk.position.set(Math.cos(ang) * 0.28 * sc, h * 0.5, Math.sin(ang) * 0.28 * sc);
      stalk.castShadow = true;
      bg.add(stalk);
      for (let l = 0; l < 5; l++) {
        const la = (l / 5) * Math.PI * 2 + s;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.35 * sc, 0.04, 0.34 * sc), l % 2 === 0 ? leafMat : leafLightMat);
        leaf.position.set(
          stalk.position.x + Math.cos(la) * 0.62 * sc,
          h - 0.12,
          stalk.position.z + Math.sin(la) * 0.62 * sc
        );
        leaf.rotation.y = -la;
        leaf.rotation.z = -0.32;
        bg.add(leaf);
      }
    }
    group.add(bg);
  };
  [
    [-7.8, -11.5, 1.15],
    [13.4, -3.2, 1.0],
    [15.6, -10.8, 1.2],
    [-2.5, 11.4, 1.18],
    [12.8, 11.2, 1.05],
    [29.5, 11.4, 1.12],
    [-22.5, 11.6, 1.1],
    [48.5, 11.3, 1.15],
    [-42.0, -13.0, 1.15],
    [62.0, -13.2, 1.1],
    [94.0, 11.6, 1.2],
  ].forEach(([bx, bz, bs]) => addBananaClump(bx, bz, bs));

  // Small Rural Roadside Waiting Sala (ศาลาพักรอรถ) across the street at x = 2.0, z = 11.8 (visually anchors South view!)
  const sala = new THREE.Group();
  sala.position.set(2.0, 0, 12.2);
  const salaBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 2.2), whiteStoneMat);
  salaBase.position.y = 0.11;
  sala.add(salaBase);
  for (const px of [-1.45, 1.45]) {
    for (const pz of [-0.9, 0.9]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.5, 8), darkWoodMat);
      col.position.set(px, 1.25, pz);
      col.castShadow = true;
      sala.add(col);
    }
  }
  const salaBench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.55), bambooMat);
  salaBench.position.set(0, 0.52, -0.45);
  const salaRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.35, 4), new THREE.MeshStandardMaterial({ color: '#7d281f', roughness: 0.72 }));
  salaRoof.position.y = 3.1;
  salaRoof.rotation.y = Math.PI * 0.25;
  salaRoof.castShadow = true;
  sala.add(salaBench, salaRoof);
  group.add(sala);

  // 6. Warm Overhead Festoon String Lights (สายไฟหลอดปิงปอง) across stilt house, shrine & road poles!
  const festoonBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff6d8',
    emissive: '#ffb84d',
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });
  const festoonSpans: Array<[THREE.Vector3, THREE.Vector3, number]> = [
    [new THREE.Vector3(-4.6, 3.35, -2.2), new THREE.Vector3(4.6, 3.35, -2.2), 6],
    [new THREE.Vector3(6.2, 3.6, -2.2), new THREE.Vector3(17.5, 3.2, -4.1), 7],
    [new THREE.Vector3(-8.6, 4.4, -3.5), new THREE.Vector3(-4.7, 3.5, -2.2), 4],
    [new THREE.Vector3(17.5, 3.4, -4.0), new THREE.Vector3(26.5, 4.3, -2.3), 6],
  ];
  for (const [a, b, bulbs] of festoonSpans) {
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    mid.y -= 0.42;
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.014, 4, false), wireMat));
    for (let i = 1; i < bulbs; i++) {
      const pt = curve.getPoint(i / bulbs);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), festoonBulbMat);
      bulb.position.set(pt.x, pt.y - 0.06, pt.z);
      group.add(bulb);
    }
  }

  // Roadside steel guard posts along the pond edge (+17.5 .. +25.5)
  for (let gx = 18.0; gx <= 25.0; gx += 1.75) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), metalMat);
    post.position.set(gx, 0.36, 2.7);
    group.add(post);
  }

  scene.add(group);
  return {
    group,
    update: (clock, isNight, isDusk) => {
      festoonBulbMat.emissiveIntensity = isNight
        ? 2.6 + Math.sin(clock * 2.4) * 0.25
        : isDusk
          ? 2.0 + Math.sin(clock * 2.4) * 0.15
          : 0.15;
    },
  };
}

/**
 * Adds rich, lived-in Bangkok Soi 9 environmental dressing to Dorm 3D
 * without blocking doors, walkways, or moving traffic:
 * - Roadside manhole covers, reflective bollards & striped traffic cones
 * - Front-yard dorm details (parcel table, cardboard delivery boxes, plastic chairs, potted ferns)
 * - Overhead warm festoon lights across entrance & side alley
 * - Opposite-side shopfront awnings, AC condenser units & street-food pushcart silhouettes
 */
export function buildDorm3DSceneDressing(scene: THREE.Scene): {
  group: THREE.Group;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
} {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: '#3b4250', roughness: 0.55, metalness: 0.62 });
  const coneMat = new THREE.MeshStandardMaterial({ color: '#d9531e', roughness: 0.5 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 });
  const boxMat = new THREE.MeshStandardMaterial({ color: '#9c784c', roughness: 0.88 });
  const plasticBlueMat = new THREE.MeshStandardMaterial({ color: '#1d5b96', roughness: 0.42 });
  const potMat = new THREE.MeshStandardMaterial({ color: '#7d3a24', roughness: 0.78 });
  const plantMat = new THREE.MeshStandardMaterial({ color: '#244b2b', roughness: 0.88 });
  const acMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#101218' });

  // 1. Road Cast-Iron Manhole Covers & Storm Drain Grates along Soi 9
  const drainGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.025, 14);
  for (let mx = -96; mx <= 24; mx += 20) {
    const cover = new THREE.Mesh(drainGeo, metalMat);
    cover.position.set(mx, -0.012, 13.8);
    group.add(cover);
  }
  const grateGeo = new THREE.BoxGeometry(0.7, 0.02, 0.42);
  for (let gx = -62; gx <= 26; gx += 12) {
    const grate = new THREE.Mesh(grateGeo, metalMat);
    grate.position.set(gx, -0.012, 11.2);
    group.add(grate);
  }

  // 2. Classic Thai Red-Orange Traffic Cones & Reflective Curb Bollards
  const coneSpots: Array<[number, number]> = [
    [-12.6, 10.1], [-10.8, 10.1], [2.4, 10.1], [4.2, 10.1],
    [-23.2, 10.1], [-31.0, 10.1], [-46.2, 10.1], [-55.8, 10.1],
  ];
  for (const [cx, cz] of coneSpots) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.32), new THREE.MeshStandardMaterial({ color: '#1e2228' }));
    base.position.set(cx, 0.02, cz);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.58, 10), coneMat);
    cone.position.set(cx, 0.31, cz);
    cone.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.1, 10), whiteMat);
    stripe.position.set(cx, 0.34, cz);
    group.add(base, cone, stripe);
  }

  // 3. Dorm Front-Yard Living Clutter: Parcel Table, Delivery Boxes, Plastic Chairs & Potted Plants
  const pTable = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.65), metalMat);
  pTable.position.set(1.9, 0.72, 3.6);
  group.add(pTable);
  for (const lx of [1.3, 2.5]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.58), metalMat);
    leg.position.set(lx, 0.36, 3.6);
    group.add(leg);
  }
  [
    [1.6, 0.88, 3.55, 0.32, 0.24, 0.26],
    [2.05, 0.84, 3.62, 0.28, 0.18, 0.22],
    [1.92, 1.01, 3.58, 0.22, 0.16, 0.2],
  ].forEach(([bx, by, bz, bw, bh, bd], bi) => {
    const parcel = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), boxMat);
    parcel.position.set(bx, by, bz);
    parcel.rotation.y = (bi - 1) * 0.22;
    parcel.castShadow = true;
    group.add(parcel);
  });

  // Thai blue plastic stools & planter boxes along front yard curb
  [
    [-5.8, 7.6], [-5.2, 8.2], [3.6, 4.1],
  ].forEach(([sx, sz]) => {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 8), plasticBlueMat);
    stool.position.set(sx, 0.21, sz);
    stool.castShadow = true;
    group.add(stool);
  });
  [
    [-12.2, 3.2], [-9.6, 3.2], [0.2, 3.2], [3.2, 3.2], [11.4, 3.2], [13.2, 3.2],
    [-46.2, 3.2], [-56.6, 3.2], [22.8, 3.2],
  ].forEach(([px, pz]) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.38, 9), potMat);
    pot.position.set(px, 0.19, pz);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), plantMat);
    bush.position.set(px, 0.54, pz);
    group.add(pot, bush);
  });

  // 4. Opposite Side of Soi 9 (z = 21.3..22.0): Striped Awnings, AC Condenser Boxes & Parked Delivery Carts
  const awCols = ['#8f2424', '#1d4ed8', '#15803d', '#b45309'];
  for (let ox = -62; ox <= 22; ox += 10) {
    const aw = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.08, 1.8),
      new THREE.MeshStandardMaterial({ color: awCols[Math.floor(Math.abs(ox / 10)) % awCols.length], roughness: 0.8 })
    );
    aw.position.set(ox, 2.75, 21.2);
    aw.rotation.x = 0.22;
    group.add(aw);
    // Wall-mounted AC condenser unit beside shophouse awning
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.58, 0.38), acMat);
    ac.position.set(ox + 3.4, 3.1, 21.8);
    group.add(ac);
  }

  // Opposite-side glowing Thai alley signboxes adding vertical night depth across the street
  const neonCols = ['#ffbe66', '#67e8f9', '#fca5a5', '#86efac'];
  const neonMats: THREE.MeshStandardMaterial[] = [];
  for (let sx = -54; sx <= 16; sx += 18) {
    const nm = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: neonCols[Math.abs(sx) % neonCols.length],
      emissiveIntensity: 1.6,
      roughness: 0.3,
    });
    neonMats.push(nm);
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 0.65), nm);
    signBox.position.set(sx, 4.4, 21.6);
    group.add(signBox);
  }

  // 5. Warm Overhead Festoon Bulbs framing the Dorm Entrance Courtyard (-6.8 .. +4.8)
  const dormFestoonMat = new THREE.MeshStandardMaterial({
    color: '#fff4d4',
    emissive: '#ffbc5e',
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const spans: Array<[THREE.Vector3, THREE.Vector3, number]> = [
    [new THREE.Vector3(-7.0, 2.85, 5.6), new THREE.Vector3(-3.3, 3.05, 3.0), 5],
    [new THREE.Vector3(0.4, 3.05, 3.0), new THREE.Vector3(6.2, 2.45, 5.2), 6],
  ];
  for (const [a, b, n] of spans) {
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    mid.y -= 0.32;
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.014, 4, false), wireMat));
    for (let i = 1; i < n; i++) {
      const pt = curve.getPoint(i / n);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), dormFestoonMat);
      bulb.position.set(pt.x, pt.y - 0.05, pt.z);
      group.add(bulb);
    }
  }

  scene.add(group);
  return {
    group,
    update: (clock, isNight, isDusk) => {
      const glow = isNight ? 2.2 : isDusk ? 1.65 : 0.25;
      dormFestoonMat.emissiveIntensity = glow + Math.sin(clock * 2.1) * 0.14;
      neonMats.forEach((m, i) => {
        m.emissiveIntensity = isNight ? 1.7 + (i === 1 ? Math.sin(clock * 14) * 0.35 : 0) : isDusk ? 1.2 : 0.15;
      });
    },
  };
}
