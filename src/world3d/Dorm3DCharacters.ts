import * as THREE from 'three';
import { create3DHumanRig, Human3DRig } from '../world/Character3DRig';

export interface Player3DRig {
  human: Human3DRig;
  flashlightProp: THREE.Group;
  firstPersonArm: THREE.Group;
  fpFlashlightProp: THREE.Group;
}

export interface Prim3DRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  hairBack: THREE.Group;
  eyeLeftMat: THREE.MeshBasicMaterial;
  eyeRightMat: THREE.MeshBasicMaterial;
  screamMouth: THREE.Mesh;
  auraLight: THREE.PointLight;
}

function buildFlashlightMesh(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.024, 0.2, 10),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 })
  );
  body.rotation.x = Math.PI / 2;
  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.028, 0.055, 10),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.3, metalness: 0.85 })
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = 0.11;
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.03, 10),
    new THREE.MeshBasicMaterial({ color: '#fff4d2' })
  );
  lens.position.z = 0.139;
  g.add(body, bezel, lens);
  return g;
}

/** Builds the player 3D rig (3P full body + 1P viewmodel arm with 3D flashlight). */
export function create3DPlayerRig(): Player3DRig {
  const human = create3DHumanRig({
    skin: '#deb08a',
    shirt: '#d9dee7',
    pants: '#1c2434',
    hair: '#14171f',
    sash: '#4e3b27',
  });
  // Orient rig so +Z is forward in 3D space (Character3DRig faces +X by default)
  human.body.rotation.y = -Math.PI / 2;

  const flashlightProp = buildFlashlightMesh();
  flashlightProp.position.set(0.02, -0.02, 0.06);
  human.handAnchor.add(flashlightProp);

  // First-person subtle right forearm + hand + flashlight anchored to camera
  const firstPersonArm = new THREE.Group();
  const sleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.046, 0.22, 6, 8),
    new THREE.MeshStandardMaterial({ color: '#cfd6e2', roughness: 0.78 })
  );
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, -0.02, 0.12);
  const hand = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#deb08a', roughness: 0.65 })
  );
  hand.position.set(0, -0.01, -0.02);
  const fpFlashlightProp = buildFlashlightMesh();
  fpFlashlightProp.scale.setScalar(0.68);
  fpFlashlightProp.rotation.y = Math.PI; // lens faces -Z (camera forward)
  fpFlashlightProp.position.set(0, 0.01, -0.06);
  firstPersonArm.add(sleeve, hand, fpFlashlightProp);

  return { human, flashlightProp, firstPersonArm, fpFlashlightProp };
}

export function create3DUncleRig(): Human3DRig {
  const rig = create3DHumanRig({
    skin: '#c48f68',
    shirt: '#37506d',
    pants: '#1a2230',
    hair: '#3a3f47',
    hat: '#243447',
  });
  return rig;
}

export function create3DTomRig(): Human3DRig {
  const rig = create3DHumanRig({
    skin: '#d9a780',
    shirt: '#5c2128',
    pants: '#222b3d',
    hair: '#14171f',
  });
  return rig;
}

/**
 * Builds a terrifying, uncanny 3D Thai ghost rig for Prim (Room 304 spirit)
 * with crooked neck, hollow eye sockets, blood streaks, tangled hair & clawed arms.
 */
export function create3DPrimRig(): Prim3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const corpseMat = new THREE.MeshStandardMaterial({ color: '#9aa4b0', roughness: 0.72, metalness: 0.02 });
  const blouseMat = new THREE.MeshStandardMaterial({ color: '#9aa2ac', roughness: 0.88 });
  const bloodMat = new THREE.MeshStandardMaterial({ color: '#580a10', roughness: 0.42 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: '#0d111a', roughness: 0.92, side: THREE.DoubleSide });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#07080c', roughness: 0.95, side: THREE.DoubleSide });

  // Torso (soiled student blouse + dried blood stain across collar & chest)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.56, 12), blouseMat);
  torso.scale.set(1.0, 1.0, 0.68);
  torso.position.y = 1.08;
  torso.castShadow = true;
  const chestBlood = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), bloodMat);
  chestBlood.scale.set(0.85, 1.2, 0.32);
  chestBlood.position.set(0, 1.12, 0.1);
  body.add(torso, chestBlood);

  // Tattered pleated skirt fading down toward ankles
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.32, 0.76, 14, 1, true), skirtMat);
  skirt.scale.set(1.0, 1.0, 0.78);
  skirt.position.y = 0.52;
  skirt.castShadow = true;
  body.add(skirt);

  // Bare pale feet hovering slightly
  [-0.08, 0.08].forEach((fx) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.38, 5, 8), corpseMat);
    leg.position.set(fx, 0.25, 0);
    body.add(leg);
  });

  // Bruised neck with dark rope mark
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.16, 10), corpseMat);
  neck.position.y = 1.42;
  const ropeMark = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 12), bloodMat);
  ropeMark.rotation.x = Math.PI / 2;
  ropeMark.position.y = 1.41;
  body.add(neck, ropeMark);

  // Gaunt skull + hollow black sockets + pinprick glowing eyes + blood tears + screaming mouth
  const head = new THREE.Group();
  head.position.set(0, 1.59, 0.02);
  head.rotation.z = 0.24; // unsettling crooked neck tilt

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), corpseMat);
  cranium.scale.set(0.88, 1.14, 0.92);
  cranium.castShadow = true;
  head.add(cranium);

  const eyeLeftMat = new THREE.MeshBasicMaterial({ color: '#e2eefc' });
  const eyeRightMat = new THREE.MeshBasicMaterial({ color: '#e2eefc' });
  [-1, 1].forEach((side) => {
    const socket = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#06070a' })
    );
    socket.scale.set(1.0, 1.25, 0.6);
    socket.position.set(side * 0.056, 0.018, 0.13);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.013, 8, 8),
      side < 0 ? eyeLeftMat : eyeRightMat
    );
    pupil.position.set(side * 0.056, 0.018, 0.154);

    // Blood tear streak
    const tear = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.075, 0.01), bloodMat);
    tear.position.set(side * 0.056, -0.04, 0.142);
    head.add(socket, pupil, tear);
  });

  // Twisted hollow mouth (scales open wide during chase!)
  const screamMouth = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#080305' })
  );
  screamMouth.scale.set(0.85, 0.35, 0.45);
  screamMouth.position.set(0, -0.082, 0.132);
  head.add(screamMouth);

  // Tangled wet black hair curtains framing face and cascading down back
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairTop.scale.set(0.92, 1.1, 0.96);
  hairTop.position.set(0, 0.02, -0.01);
  head.add(hairTop);

  const hairBack = new THREE.Group();
  for (let i = -3; i <= 3; i++) {
    const strand = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.85 + (Math.abs(i) % 2) * 0.18, 5), hairMat);
    strand.rotation.x = Math.PI + 0.08;
    strand.position.set(i * 0.045, -0.34, -0.11);
    hairBack.add(strand);
  }
  // Messy face-covering strands
  [-0.12, 0.12].forEach((sx) => {
    const sideLock = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.55, 5), hairMat);
    sideLock.rotation.x = Math.PI;
    sideLock.position.set(sx, -0.2, 0.06);
    hairBack.add(sideLock);
  });
  const frontWisp = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.28, 4), hairMat);
  frontWisp.rotation.x = Math.PI - 0.1;
  frontWisp.position.set(-0.03, -0.02, 0.145);
  head.add(hairBack, frontWisp);

  body.add(head);

  // Elongated pale arms with dark bruised forearms & claws
  const makeGhostArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.21, 1.32, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.24, 5, 8), corpseMat);
    upper.position.y = -0.14;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.28, 5, 8), corpseMat);
    fore.position.y = -0.4;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.05), bloodMat);
    hand.position.y = -0.58;
    arm.add(upper, fore, hand);
    return arm;
  };
  const armL = makeGhostArm(-1);
  const armR = makeGhostArm(1);
  body.add(armL, armR);

  // Eerie shadow puddle beneath feet + faint horror aura light
  const shadowPuddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 16),
    new THREE.MeshBasicMaterial({ color: '#030407', transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadowPuddle.rotation.x = -Math.PI / 2;
  shadowPuddle.position.y = 0.02;
  root.add(shadowPuddle);

  const auraLight = new THREE.PointLight('#6b1822', 0, 5.5, 1.5);
  auraLight.position.set(0, 1.45, 0.35);
  root.add(auraLight);

  return { root, body, head, armL, armR, hairBack, eyeLeftMat, eyeRightMat, screamMouth, auraLight };
}

export function animatePrim3DRig(
  rig: Prim3DRig,
  clock: number,
  chasing: boolean,
  targetPos: THREE.Vector3
): void {
  const dx = targetPos.x - rig.root.position.x;
  const dz = targetPos.z - rig.root.position.z;
  if (dx * dx + dz * dz > 0.001) {
    rig.root.rotation.y = Math.atan2(dx, dz);
  }

  // Unnatural twitching neck & floating sway
  const twitch = Math.sin(clock * 23) > 0.92 ? (Math.sin(clock * 67) * 0.22) : 0;
  rig.head.rotation.z = (chasing ? -0.18 : 0.26) + twitch;
  rig.head.rotation.x = chasing ? -0.12 : 0.08 + Math.sin(clock * 2.1) * 0.04;
  rig.body.position.y = (chasing ? 0.08 : 0.05) + Math.sin(clock * (chasing ? 9.5 : 2.3)) * 0.05;

  if (chasing) {
    rig.armL.rotation.x = -1.25 + Math.sin(clock * 12) * 0.25;
    rig.armR.rotation.x = -1.25 - Math.sin(clock * 12) * 0.25;
    rig.eyeLeftMat.color.set('#ff1e1e');
    rig.eyeRightMat.color.set('#ff1e1e');
    rig.screamMouth.scale.set(1.0, 1.55, 0.5);
    rig.auraLight.color.set('#b81828');
    rig.auraLight.intensity = 2.2 + Math.sin(clock * 11) * 0.6;
  } else {
    rig.armL.rotation.x = -0.12 + Math.sin(clock * 1.9) * 0.06;
    rig.armR.rotation.x = -0.12 - Math.sin(clock * 1.9) * 0.06;
    rig.eyeLeftMat.color.set('#dce8f8');
    rig.eyeRightMat.color.set('#dce8f8');
    rig.screamMouth.scale.set(0.85, 0.35, 0.45);
    rig.auraLight.color.set('#5a7ba8');
    rig.auraLight.intensity = 0.75;
  }
}
