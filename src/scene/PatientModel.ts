import * as THREE from 'three';
import type { TargetZone, TargetZoneId, ToolId } from '../types';

export interface PatientController {
  group: THREE.Group;
  zones: Record<TargetZoneId, TargetZone>;
  cuffVisual: THREE.Mesh;
  setAppearance: (skinColor: number, hairColor: number, gownColor: number) => void;
  update: (elapsed: number, activeToolId: ToolId | null, measuringZone: TargetZoneId | null, progress: number, measuredTools: Set<ToolId>) => void;
}

function createProgressRingMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uProgress;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r < 0.55 || r > 0.96) discard;
        float angle = atan(p.y, p.x);
        float normAngle = mod(1.5707963 - angle, 6.2831853) / 6.2831853;
        if (normAngle > uProgress) discard;
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `,
  });
}

export function buildPatient(scene: THREE.Scene, bedCenter: THREE.Vector3): PatientController {
  const group = new THREE.Group();
  group.position.copy(bedCenter);
  scene.add(group);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72 });
  const gownMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.82 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.85 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.9 });

  // Torso (propped slightly upright at +X toward pillow)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0.28, 0.84, 0);
  torsoGroup.rotation.z = 0.08;
  group.add(torsoGroup);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.19, 0.38), gownMat);
  torsoGroup.add(torso);

  // Soft shoulder rounding
  [-0.17, 0.17].forEach((sz) => {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), gownMat);
    shoulder.position.set(0.21, 0.01, sz);
    torsoGroup.add(shoulder);
  });

  // Neck & Head (at +X = 0.70 relative to bedCenter)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 12), skinMat);
  neck.rotation.z = Math.PI / 2 - 0.18;
  neck.position.set(0.59, 0.90, 0);
  group.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0.73, 0.95, 0);
  // Slight tilt upward so face/forehead is visible from bedside
  headGroup.rotation.z = 0.28;
  group.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 18), skinMat);
  head.scale.set(1.12, 0.96, 0.92);
  headGroup.add(head);

  // Hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.118, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.rotation.z = -Math.PI * 0.38;
  hair.position.set(0.01, 0.01, 0);
  headGroup.add(hair);

  // Arms: Right arm at -Z, Left arm at +Z (closest to player!)
  // Right Arm (-Z)
  const rightUpperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.24, 6, 12), skinMat);
  rightUpperArm.rotation.z = Math.PI / 2;
  rightUpperArm.position.set(0.30, 0.83, -0.26);
  group.add(rightUpperArm);

  const rightForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.24, 6, 12), skinMat);
  rightForearm.rotation.z = Math.PI / 2;
  rightForearm.position.set(0.02, 0.81, -0.27);
  group.add(rightForearm);

  // Left Arm (+Z — facing the player)
  const leftUpperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.24, 6, 12), skinMat);
  leftUpperArm.rotation.z = Math.PI / 2;
  leftUpperArm.position.set(0.30, 0.83, 0.26);
  group.add(leftUpperArm);

  const leftForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 0.24, 6, 12), skinMat);
  leftForearm.rotation.z = Math.PI / 2;
  leftForearm.position.set(0.02, 0.81, 0.27);
  group.add(leftForearm);

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), skinMat);
  leftHand.scale.set(1.2, 0.7, 0.9);
  leftHand.position.set(-0.15, 0.80, 0.27);
  group.add(leftHand);

  // Wrapped Blood Pressure Cuff visual on Left Upper Arm (shown during/after BP measurement)
  const cuffVisual = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.062, 0.14, 18, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x1e40af,
      roughness: 0.75,
      side: THREE.DoubleSide,
    })
  );
  cuffVisual.rotation.z = Math.PI / 2;
  cuffVisual.position.set(0.30, 0.83, 0.26);
  cuffVisual.visible = false;
  group.add(cuffVisual);

  // Lower body under blanket (-X)
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.18, 0.44), blanketMat);
  lowerBody.position.set(-0.38, 0.82, 0);
  group.add(lowerBody);

  // ==================== TARGET ZONES ====================
  const createTargetZone = (
    id: TargetZoneId,
    toolId: ToolId,
    localPos: THREE.Vector3,
    ringRot: THREE.Euler,
    radius: number
  ): TargetZone => {
    const anchor = new THREE.Group();
    anchor.position.copy(localPos);
    group.add(anchor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.58, radius * 0.78, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.copy(ringRot);
    anchor.add(ring);

    const progressMat = createProgressRingMaterial(0x10b981);
    const progressRing = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.1, radius * 2.1), progressMat);
    progressRing.rotation.copy(ringRot);
    progressRing.position.y += 0.005;
    anchor.add(progressRing);

    // Invisible raycast sphere collider for comfortable ray-apply in VR & desktop
    const hitCollider = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.15, 14, 12),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    hitCollider.userData.targetZoneId = id;
    anchor.add(hitCollider);

    return {
      id,
      toolId,
      anchor,
      ring,
      progressRing,
      hitCollider,
      radius,
    };
  };

  const zones: Record<TargetZoneId, TargetZone> = {
    forehead: createTargetZone(
      'forehead',
      'thermometer',
      new THREE.Vector3(0.76, 1.07, 0.02),
      new THREE.Euler(-Math.PI / 2, 0, 0),
      0.13
    ),
    left_arm: createTargetZone(
      'left_arm',
      'bp_cuff',
      new THREE.Vector3(0.30, 0.90, 0.27),
      new THREE.Euler(-Math.PI / 2.4, 0, 0),
      0.15
    ),
    chest: createTargetZone(
      'chest',
      'heart_monitor',
      new THREE.Vector3(0.36, 0.96, 0.05),
      new THREE.Euler(-Math.PI / 2, 0, 0),
      0.15
    ),
  };

  return {
    group,
    zones,
    cuffVisual,
    setAppearance(skinColor, hairColor, gownColor) {
      skinMat.color.setHex(skinColor);
      hairMat.color.setHex(hairColor);
      gownMat.color.setHex(gownColor);
    },
    update(elapsed, activeToolId, measuringZone, progress, measuredTools) {
      // Subtle realistic breathing motion on chest
      const breath = Math.sin(elapsed * 1.55);
      torsoGroup.position.y = 0.84 + breath * 0.006;
      torsoGroup.scale.y = 1 + breath * 0.02;

      // Show BP cuff on left arm when measured or actively measuring BP
      cuffVisual.visible = measuredTools.has('bp_cuff') || measuringZone === 'left_arm';

      // Animate target rings and progress rings
      (Object.values(zones) as TargetZone[]).forEach((zone) => {
        const isTargetForHeldTool = activeToolId === zone.toolId;
        const isMeasuring = measuringZone === zone.id;
        const isDone = measuredTools.has(zone.toolId);

        const ringMat = zone.ring.material as THREE.MeshBasicMaterial;

        if (isTargetForHeldTool) {
          const pulse = 0.6 + 0.4 * Math.sin(elapsed * 5.0);
          ringMat.color.setHex(isMeasuring ? 0x10b981 : 0x38bdf8);
          ringMat.opacity = isMeasuring ? 0.9 : 0.45 + pulse * 0.35;
          const s = isMeasuring ? 1.08 : 0.95 + pulse * 0.12;
          zone.ring.scale.setScalar(s);
        } else if (isDone) {
          ringMat.color.setHex(0x10b981);
          ringMat.opacity = 0.22;
          zone.ring.scale.setScalar(0.85);
        } else {
          ringMat.opacity = 0;
        }

        const progMat = zone.progressRing.material as THREE.ShaderMaterial;
        progMat.uniforms.uProgress.value = isMeasuring ? progress : 0;
        progMat.uniforms.uOpacity.value = isMeasuring ? 0.95 : 0;
      });
    },
  };
}
