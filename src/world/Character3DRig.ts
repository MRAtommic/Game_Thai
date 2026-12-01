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
  sarong?: boolean;
}

export function create3DHumanRig(cols: HumanRigColors): Human3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: cols.skin, roughness: 0.62 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cols.shirt, roughness: 0.76 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cols.pants, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: cols.hair, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.55 });

  // Sculpted tapered torso + shoulders + hips
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.58, 12), shirtMat);
  torso.scale.set(1.0, 1.0, 0.68);
  torso.position.y = 1.06;
  torso.castShadow = true;
  torso.receiveShadow = true;
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 6, 10), shirtMat);
  shoulders.rotation.x = Math.PI / 2;
  shoulders.position.y = 1.29;
  shoulders.castShadow = true;
  body.add(torso, shoulders);

  // Belt & brass buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.06, 12), bootMat);
  belt.scale.set(1.0, 1.0, 0.7);
  belt.position.y = 0.79;
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.065, 0.08),
    new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.75, roughness: 0.25 })
  );
  buckle.position.set(0.19, 0.79, 0);
  body.add(belt, buckle);

  if (cols.bandolier) {
    const strap = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.038, 0.54, 4, 8),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 })
    );
    strap.position.set(0.03, 1.06, 0);
    strap.scale.set(1.0, 1.0, 3.6);
    strap.rotation.z = 0.48;
    body.add(strap);
  }
  if (cols.sash) {
    const sash = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.042, 0.56, 4, 8),
      new THREE.MeshStandardMaterial({ color: cols.sash, roughness: 0.75 })
    );
    sash.position.set(0.02, 1.06, 0);
    sash.scale.set(1.0, 1.0, 3.6);
    sash.rotation.z = -0.46;
    body.add(sash);
  }

  // Neck + Sculpted Rounded Head + Hair + Eyes
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.14, 10), skinMat);
  neck.position.y = 1.38;
  body.add(neck);

  const head = new THREE.Group();
  head.position.y = 1.54;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), skinMat);
  cranium.scale.set(0.95, 1.08, 0.9);
  cranium.castShadow = true;
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.178, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairCap.scale.set(0.98, 1.06, 0.94);
  hairCap.position.set(-0.015, 0.02, 0);
  hairCap.rotation.z = 0.18;
  head.add(cranium, hairCap);

  const eyeMat = new THREE.MeshBasicMaterial({ color: '#09090b' });
  const eyeLights: THREE.Mesh[] = [];
  [-0.06, 0.06].forEach((ez) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, 0.055), hairMat);
    brow.position.set(0.15, 0.055, ez);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
    sclera.position.set(0.142, 0.015, ez);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), eyeMat.clone());
    eye.position.set(0.154, 0.015, ez);
    head.add(brow, sclera, eye);
    eyeLights.push(eye);
  });
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 0.025), skinMat);
  nose.position.set(0.16, -0.015, 0);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.014, 0.065), new THREE.MeshBasicMaterial({ color: '#7c2d12' }));
  mouth.position.set(0.152, -0.075, 0);
  head.add(nose, mouth);

  if (cols.hat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: cols.hat, roughness: 0.85 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.035, 14), hatMat);
    brim.position.y = 0.14;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.16, 12), hatMat);
    crown.position.y = 0.22;
    head.add(brim, crown);
  }
  body.add(head);

  // Rounded Capsule Arms
  const makeArm = (zOff: number) => {
    const arm = new THREE.Group();
    arm.position.set(0, 1.29, zOff);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.16, 6, 8), shirtMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.18, 6, 8), skinMat);
    fore.position.y = -0.32;
    fore.castShadow = true;
    arm.add(sleeve, fore);
    return arm;
  };
  const armL = makeArm(-0.21);
  const armR = makeArm(0.21);
  const handAnchor = new THREE.Group();
  handAnchor.position.set(0.16, -0.38, 0);
  armR.add(handAnchor);
  body.add(armL, armR);

  // Rounded Capsule Legs + Boots
  const makeLeg = (zOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.76, zOff);
    const pant = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.46, 6, 10), pantsMat);
    pant.position.y = -0.32;
    pant.castShadow = true;
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.12, 6, 8), bootMat);
    boot.rotation.z = Math.PI / 2;
    boot.position.set(0.04, -0.68, 0);
    leg.add(pant, boot);
    return leg;
  };
  const legL = makeLeg(-0.095);
  const legR = makeLeg(0.095);
  body.add(legL, legR);

  if (cols.sarong) {
    const sarong = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.23, 0.56, 12),
      new THREE.MeshStandardMaterial({ color: cols.pants, roughness: 0.85 })
    );
    sarong.scale.set(0.88, 1.0, 0.72);
    sarong.position.y = 0.48;
    sarong.castShadow = true;
    const hem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.228, 0.234, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.7 })
    );
    hem.scale.set(0.88, 1.0, 0.72);
    hem.position.y = 0.22;
    body.add(sarong, hem);
  }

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

  const skinMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.68 });
  const clothMat = new THREE.MeshStandardMaterial({ color: '#450a0a', roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.95 });
  const clawMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.35 });

  // Sculpted hunched spine + ribcage
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.44, 8, 12), clothMat);
  torso.rotation.z = Math.PI / 2 + 0.22;
  torso.position.set(-0.06, 0.62, 0);
  torso.castShadow = true;
  body.add(torso);

  const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.34, 6, 10), skinMat);
  spine.rotation.z = Math.PI / 2 + 0.22;
  spine.position.set(-0.04, 0.72, 0);
  body.add(spine);

  // Gaunt Skull + Sunken Eye Sockets + Glowing Red Eyes + Bloody Jaw + Streaming Hair
  const head = new THREE.Group();
  head.position.set(0.42, 0.74, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), skinMat);
  skull.scale.set(0.95, 1.12, 0.85);
  skull.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.08, 6, 8), clawMat);
  jaw.position.set(0.1, -0.1, 0);
  head.add(skull, jaw);

  const eyeMats: THREE.MeshBasicMaterial[] = [];
  [-0.065, 0.065].forEach((ez) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), hairMat);
    socket.position.set(0.135, 0.035, ez);
    const em = new THREE.MeshBasicMaterial({ color: '#ff2222' });
    eyeMats.push(em);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), em);
    eye.position.set(0.155, 0.035, ez);
    head.add(socket, eye);
  });

  for (let i = 0; i < 5; i++) {
    const strand = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.62, 6), hairMat);
    strand.rotation.z = Math.PI / 2 + 0.14 + i * 0.05;
    strand.position.set(-0.34, 0.09 - i * 0.045, (i - 2) * 0.055);
    head.add(strand);
  }
  body.add(head);

  const makeLimb = (x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 6, 8), skinMat);
    upper.position.y = -0.16;
    upper.castShadow = true;
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.26, 6, 8), skinMat);
    lower.position.set(0.08, -0.44, 0);
    lower.rotation.z = 0.35;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 5), clawMat);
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
