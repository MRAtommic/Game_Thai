import * as THREE from 'three';
import { createCh5CharacterTexture } from '../art/Chapter5Sprites';

export interface PalanquinAssembly {
  group: THREE.Group;
  cabin: THREE.Group;
  bearers: Array<{ legL: THREE.Mesh; legR: THREE.Mesh; phase: number }>;
  lanterns: THREE.Mesh[];
  glow: THREE.PointLight;
}

/** Shared 3D Detailed Lanna Funeral Palanquin + 4 Decapitated Bearers + Seated Jao Nang. */
export function createNorthernPalanquinAssembly(): PalanquinAssembly {
  const group = new THREE.Group();
  const cabin = new THREE.Group();
  const bearers: Array<{ legL: THREE.Mesh; legR: THREE.Mesh; phase: number }> = [];
  const lanterns: THREE.Mesh[] = [];

  const teakMat = new THREE.MeshStandardMaterial({ color: '#26100a', roughness: 0.85 });
  const lacquerMat = new THREE.MeshStandardMaterial({ color: '#450a0a', roughness: 0.65 });
  const tarnishedGoldMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.45, metalness: 0.55 });
  const shroudMat = new THREE.MeshStandardMaterial({ color: '#1c1215', roughness: 0.94 });
  const bloodMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.4 });
  const boneMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
  const corpseSkinMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });

  // Twin 5.0m curved dark-teak carrying poles
  [-0.78, 0.78].forEach((pz) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 5.1, 8), teakMat);
    pole.rotation.z = Math.PI / 2;
    pole.position.set(0, 1.05, pz);
    cabin.add(pole);
  });

  // 3-tier carved Lanna palanquin base
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 1.7), lacquerMat);
  base1.position.set(0, 1.16, 0);
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.16, 1.48), tarnishedGoldMat);
  base2.position.set(0, 1.34, 0);
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 1.38), teakMat);
  cabinFloor.position.set(0, 1.48, 0);
  cabin.add(base1, base2, cabinFloor);

  // 4 carved corner pillars
  [
    [-0.78, -0.58],
    [0.78, -0.58],
    [-0.78, 0.58],
    [0.78, 0.58],
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.38, 8), lacquerMat);
    pillar.position.set(px, 2.22, pz);
    cabin.add(pillar);
  });

  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 1.28, 0.08),
    new THREE.MeshStandardMaterial({ color: '#090204', roughness: 0.95 })
  );
  backWall.position.set(0, 2.16, -0.56);
  cabin.add(backWall);

  [-0.74, 0.74].forEach((cx) => {
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.95), bloodMat);
    curtain.position.set(cx, 2.22, 0);
    cabin.add(curtain);
  });

  // Royal crimson & gold seat cushion + folded seated Phasin skirt on cabin floor
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.72), lacquerMat);
  seatCushion.position.set(0, 1.59, -0.04);
  const seatedSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.28, 8), bloodMat);
  seatedSkirt.scale.set(1.25, 1, 0.85);
  seatedSkirt.position.set(0, 1.76, -0.04);
  cabin.add(seatCushion, seatedSkirt);

  // Detailed spectral Jao Nang Bua Kham SEATED inside the dark crimson cabin (upper torso from waist up)
  const jaoTex = createCh5CharacterTexture('jao_nang', 0);
  jaoTex.repeat.set(1, 0.62);
  jaoTex.offset.set(0, 0.38);
  const jaoMat = new THREE.MeshStandardMaterial({
    map: jaoTex,
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  const jaoMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 1.06), jaoMat);
  jaoMesh.position.set(0, 2.24, -0.05);
  const cabinInnerLight = new THREE.PointLight('#fca5a5', 1.45, 3.2);
  cabinInnerLight.position.set(0, 2.45, 0.45);
  cabin.add(jaoMesh, cabinInnerLight);

  // 2-tier Lanna castle roof + tarnished gold Chofa finial
  const roof1 = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.72, 4), lacquerMat);
  roof1.rotation.y = Math.PI / 4;
  roof1.position.set(0, 3.22, 0);
  const roof2 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.65, 4), tarnishedGoldMat);
  roof2.rotation.y = Math.PI / 4;
  roof2.position.set(0, 3.68, 0);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.58, 6), tarnishedGoldMat);
  spire.position.set(0, 4.18, 0);
  cabin.add(roof1, roof2, spire);

  // 4 swaying blood-red spirit lanterns hanging from the roof eaves
  [
    [-0.95, -0.75],
    [0.95, -0.75],
    [-0.95, 0.75],
    [0.95, 0.75],
  ].forEach(([lx, lz]) => {
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.07, 0.24, 7),
      new THREE.MeshBasicMaterial({ color: '#dc2626' })
    );
    lantern.position.set(lx, 2.75, lz);
    cabin.add(lantern);
    lanterns.push(lantern);
  });

  group.add(cabin);

  // 4 Decapitated 3D Corpse Bearers (2 front, 2 back) under the poles
  [
    [-1.78, -0.78, 0],
    [-1.78, 0.78, 1.6],
    [1.78, -0.78, 3.1],
    [1.78, 0.78, 4.7],
  ].forEach(([bx, bz, phase]) => {
    const b = new THREE.Group();
    b.position.set(bx, 0, bz);

    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.72, 6), shroudMat);
    legL.position.set(0, 0.36, -0.1);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.72, 6), shroudMat);
    legR.position.set(0, 0.36, 0.1);
    b.add(legL, legR);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.85, 7), shroudMat);
    torso.position.set(0, 1.05, 0);
    torso.rotation.z = -0.12;
    b.add(torso);

    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 8), bloodMat);
    stump.position.set(0.05, 1.48, 0);
    const spineBone = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.09, 6), boneMat);
    spineBone.position.set(0.05, 1.52, 0);
    const bloodChest = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.26), bloodMat);
    bloodChest.position.set(0.08, 1.28, 0);
    b.add(stump, spineBone, bloodChest);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 6), corpseSkinMat);
    arm.position.set(0, 1.18, 0);
    b.add(arm);

    bearers.push({ legL, legR, phase });
    group.add(b);
  });

  const ghostMist = new THREE.Mesh(
    new THREE.CircleGeometry(2.8, 18),
    new THREE.MeshBasicMaterial({ color: '#7f1d1d', transparent: true, opacity: 0.32, depthWrite: false })
  );
  ghostMist.rotation.x = -Math.PI / 2;
  ghostMist.position.y = 0.03;

  const glow = new THREE.PointLight(0xef4444, 0, 18);
  glow.position.set(0, 2.2, 1.4);
  group.add(ghostMist, glow);

  return { group, cabin, bearers, lanterns, glow };
}
