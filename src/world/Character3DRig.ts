import * as THREE from 'three';

export interface Human3DRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  handAnchor: THREE.Group;
  eyeLights?: THREE.Mesh[];
}

export interface PheePop3DRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  limbFL: THREE.Group;
  limbFR: THREE.Group;
  limbBL: THREE.Group;
  limbBR: THREE.Group;
  eyeMats: THREE.MeshBasicMaterial[];
}

export interface HumanRigColors {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  hat?: string;
  bandolier?: boolean;
  sash?: string;
}

export function create3DHumanRig(cols: HumanRigColors): Human3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: cols.skin, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cols.shirt, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cols.pants, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: cols.hair, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.6 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.24), shirtMat);
  torso.position.y = 1.05;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Belt & buckle
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.25), bootMat);
  belt.position.y = 0.79;
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.07, 0.26),
    new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.7, roughness: 0.3 })
  );
  buckle.position.y = 0.79;
  body.add(belt, buckle);

  if (cols.bandolier) {
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.62, 0.26),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 })
    );
    strap.position.y = 1.05;
    strap.rotation.z = 0.48;
    body.add(strap);
  }
  if (cols.sash) {
    const sash = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.64, 0.26),
      new THREE.MeshStandardMaterial({ color: cols.sash, roughness: 0.75 })
    );
    sash.position.y = 1.05;
    sash.rotation.z = -0.46;
    body.add(sash);
  }

  // Head + Hair + Eyes
  const head = new THREE.Group();
  head.position.y = 1.48;
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.3), skinMat);
  cranium.castShadow = true;
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.32), hairMat);
  hairTop.position.y = 0.12;
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.31), hairMat);
  hairBack.position.set(-0.11, 0.02, 0);
  head.add(cranium, hairTop, hairBack);

  const eyeMat = new THREE.MeshBasicMaterial({ color: '#09090b' });
  const eyeLights: THREE.Mesh[] = [];
  [-0.08, 0.08].forEach((ez) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat.clone());
    eye.position.set(0.16, 0.01, ez);
    head.add(eye);
    eyeLights.push(eye);
  });

  if (cols.hat) {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.04, 12),
      new THREE.MeshStandardMaterial({ color: cols.hat, roughness: 0.85 })
    );
    brim.position.y = 0.18;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 0.14, 12),
      new THREE.MeshStandardMaterial({ color: cols.hat, roughness: 0.85 })
    );
    crown.position.y = 0.25;
    head.add(brim, crown);
  }
  body.add(head);

  // Arms
  const makeArm = (zOff: number) => {
    const arm = new THREE.Group();
    arm.position.set(0, 1.28, zOff);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.14), shirtMat);
    sleeve.position.y = -0.12;
    sleeve.castShadow = true;
    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.12), skinMat);
    fore.position.y = -0.35;
    fore.castShadow = true;
    arm.add(sleeve, fore);
    return arm;
  };
  const armL = makeArm(-0.19);
  const armR = makeArm(0.19);
  const handAnchor = new THREE.Group();
  handAnchor.position.set(0.18, -0.38, 0);
  armR.add(handAnchor);
  body.add(armL, armR);

  // Legs
  const makeLeg = (zOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.76, zOff);
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.62, 0.16), pantsMat);
    pant.position.y = -0.31;
    pant.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.17), bootMat);
    boot.position.set(0.03, -0.69, 0);
    leg.add(pant, boot);
    return leg;
  };
  const legL = makeLeg(-0.09);
  const legR = makeLeg(0.09);
  body.add(legL, legR);

  return { root, body, head, armL, armR, legL, legR, handAnchor, eyeLights };
}

export function animateHuman3DRig(
  rig: Human3DRig,
  t: number,
  moving: boolean,
  facing: 1 | -1,
  aiming = false,
  recoilT = 0,
  crouching = false
): void {
  rig.root.scale.x = facing;
  const swing = moving ? Math.sin(t * 11) * 0.55 : Math.sin(t * 2.2) * 0.04;
  rig.legL.rotation.z = swing;
  rig.legR.rotation.z = -swing;
  rig.armL.rotation.z = aiming ? 1.15 : -swing * 0.8;
  rig.armR.rotation.z = aiming ? 1.32 + recoilT * 0.35 : swing * 0.8;
  rig.body.position.y = crouching ? -0.35 : moving ? Math.abs(Math.sin(t * 11)) * 0.04 : 0;
  rig.body.rotation.z = recoilT * 0.12 - (crouching ? 0.18 : 0);
}

export function create3DPheePopRig(): PheePop3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.7 });
  const clothMat = new THREE.MeshStandardMaterial({ color: '#450a0a', roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.95 });
  const clawMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.4 });

  // Hunched horizontal spine
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.32, 0.34), clothMat);
  torso.position.set(-0.06, 0.62, 0);
  torso.rotation.z = 0.22;
  torso.castShadow = true;
  body.add(torso);

  // Tattered blood-soaked ribs/back
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.28), skinMat);
  spine.position.set(-0.04, 0.74, 0);
  spine.rotation.z = 0.22;
  body.add(spine);

  // Head + sunken eye sockets + glowing red eyes + bloody jaw + wild hair
  const head = new THREE.Group();
  head.position.set(0.42, 0.74, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.28), skinMat);
  skull.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), clawMat);
  jaw.position.set(0.11, -0.1, 0);
  head.add(skull, jaw);

  const eyeMats: THREE.MeshBasicMaterial[] = [];
  [-0.075, 0.075].forEach((ez) => {
    const em = new THREE.MeshBasicMaterial({ color: '#ff2222' });
    eyeMats.push(em);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), em);
    eye.position.set(0.16, 0.04, ez);
    head.add(eye);
  });

  // Streaming matted hair strands
  for (let i = 0; i < 4; i++) {
    const strand = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.08), hairMat);
    strand.position.set(-0.34, 0.08 - i * 0.05, (i - 1.5) * 0.07);
    strand.rotation.z = 0.15 + i * 0.05;
    head.add(strand);
  }
  body.add(head);

  const makeLimb = (x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.11), skinMat);
    upper.position.y = -0.16;
    upper.castShadow = true;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.09), skinMat);
    lower.position.set(0.08, -0.44, 0);
    lower.rotation.z = 0.35;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 4), clawMat);
    claw.position.set(0.18, -0.6, 0);
    claw.rotation.z = -1.1;
    g.add(upper, lower, claw);
    return g;
  };

  const limbFL = makeLimb(0.24, 0.56, -0.18);
  const limbFR = makeLimb(0.24, 0.56, 0.18);
  const limbBL = makeLimb(-0.32, 0.5, -0.18);
  const limbBR = makeLimb(-0.32, 0.5, 0.18);
  body.add(limbFL, limbFR, limbBL, limbBR);

  return { root, body, head, limbFL, limbFR, limbBL, limbBR, eyeMats };
}

export function animatePheePop3DRig(
  rig: PheePop3DRig,
  t: number,
  facing: 1 | -1,
  aiState: 'stalk' | 'telegraph' | 'pounce',
  stunned: boolean
): void {
  rig.root.scale.x = facing;
  if (stunned) {
    rig.body.rotation.z = -0.22;
    rig.body.position.y = 0.05;
    rig.head.rotation.z = 0.35;
    return;
  }
  if (aiState === 'telegraph') {
    // Deep crouch before pouncing!
    rig.body.position.y = -0.22 + Math.sin(t * 24) * 0.025;
    rig.body.rotation.z = 0.18;
    rig.head.rotation.z = -0.25;
    rig.limbFL.rotation.z = 0.65;
    rig.limbFR.rotation.z = 0.65;
    return;
  }
  const speed = aiState === 'pounce' ? 16 : 9;
  const s = Math.sin(t * speed) * 0.65;
  rig.body.position.y = aiState === 'pounce' ? Math.abs(Math.sin(t * speed)) * 0.28 : Math.abs(Math.sin(t * speed)) * 0.08;
  rig.body.rotation.z = aiState === 'pounce' ? -0.18 : 0;
  rig.head.rotation.z = Math.sin(t * 6) * 0.08;
  rig.limbFL.rotation.z = s;
  rig.limbFR.rotation.z = -s;
  rig.limbBL.rotation.z = -s;
  rig.limbBR.rotation.z = s;
}
