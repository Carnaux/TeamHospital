import * as THREE from 'three';
import type { MedicalTool, ToolId } from '../types';

function createMiniScreenTexture(bg: string, fg: string, line1: string, line2?: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 160, 96);

  ctx.fillStyle = fg;
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(line1, 80, line2 ? 42 : 58);

  if (line2) {
    ctx.font = 'bold 22px monospace';
    ctx.fillText(line2, 80, 76);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHeartIconTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();

  // Heart shape
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.moveTo(64, 98);
  ctx.bezierCurveTo(22, 72, 22, 36, 46, 32);
  ctx.bezierCurveTo(58, 30, 64, 42, 64, 46);
  ctx.bezierCurveTo(64, 42, 70, 30, 82, 32);
  ctx.bezierCurveTo(106, 36, 106, 72, 64, 98);
  ctx.fill();

  // White ECG line across heart
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(22, 64);
  ctx.lineTo(44, 64);
  ctx.lineTo(52, 46);
  ctx.lineTo(62, 80);
  ctx.lineTo(72, 50);
  ctx.lineTo(80, 64);
  ctx.lineTo(106, 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildThermometerMesh(): THREE.Group {
  const g = new THREE.Group();

  const whiteBodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const tealAccentMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.8 });

  // Main thermometer handle
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.14), whiteBodyMat);
  body.position.set(0, 0.02, 0.02);
  g.add(body);

  // Angled infrared/clinical sensor head
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.055), tealAccentMat);
  neck.position.set(0, 0.024, -0.068);
  neck.rotation.x = 0.25;
  g.add(neck);

  const probeTip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.04, 14), metalMat);
  probeTip.rotation.x = Math.PI / 2 + 0.25;
  probeTip.position.set(0, 0.030, -0.105);
  g.add(probeTip);

  // Glowing scanner LED ring at tip
  const sensorDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.008, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  sensorDot.position.set(0, 0.035, -0.123);
  g.add(sensorDot);

  // LCD Screen on top
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.026, 0.042),
    new THREE.MeshBasicMaterial({ map: createMiniScreenTexture('#064e3b', '#34d399', 'TEMP', '°C') })
  );
  screen.rotation.x = -Math.PI / 2;
  screen.position.set(0, 0.032, 0.01);
  g.add(screen);

  // Grab collider
  const collider = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.09, 0.24),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  collider.position.set(0, 0.03, -0.01);
  collider.userData.toolId = 'thermometer';
  g.add(collider);

  return g;
}

function buildBpCuffMesh(): THREE.Group {
  const g = new THREE.Group();

  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });

  // Rolled / curved cuff sleeve
  const cuffCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.12, 20, 1, true), cuffMat);
  cuffCylinder.rotation.z = Math.PI / 2;
  cuffCylinder.position.set(0, 0.046, -0.02);
  g.add(cuffCylinder);

  const cuffCore = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.118, 18), trimMat);
  cuffCore.rotation.z = Math.PI / 2;
  cuffCore.position.set(0, 0.046, -0.02);
  g.add(cuffCore);

  // Digital BP gauge module attached to cuff
  const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.03, 0.064), housingMat);
  gauge.position.set(0, 0.025, 0.065);
  gauge.rotation.x = -0.3;
  g.add(gauge);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.062, 0.044),
    new THREE.MeshBasicMaterial({ map: createMiniScreenTexture('#0f172a', '#60a5fa', 'PA', 'mmHg') })
  );
  screen.rotation.x = -Math.PI / 2 - 0.3;
  screen.position.set(0, 0.041, 0.061);
  g.add(screen);

  // Air hose connecting cuff to gauge
  const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.06, 8), trimMat);
  hose.rotation.x = Math.PI / 2;
  hose.position.set(0.02, 0.03, 0.025);
  g.add(hose);

  // Grab collider
  const collider = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.12, 0.22),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  collider.position.set(0, 0.05, 0.01);
  collider.userData.toolId = 'bp_cuff';
  g.add(collider);

  return g;
}

function buildHeartMonitorMesh(): THREE.Group {
  const g = new THREE.Group();

  const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.75 });
  const tealMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  // Circular chest acoustic / ECG sensor disc
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.024, 24), metalMat);
  disc.position.set(0, 0.015, -0.035);
  g.add(disc);

  // Glowing Heart ECG badge on top of disc
  const badge = new THREE.Mesh(
    new THREE.CircleGeometry(0.038, 24),
    new THREE.MeshBasicMaterial({ map: createHeartIconTexture() })
  );
  badge.rotation.x = -Math.PI / 2;
  badge.position.set(0, 0.028, -0.035);
  g.add(badge);

  // Ergonomic grip handle
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.085, 6, 12), tealMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0.024, 0.045);
  g.add(handle);

  // Connector collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.024, 12), darkMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.022, 0.005);
  g.add(collar);

  // Grab collider
  const collider = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.10, 0.22),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  collider.position.set(0, 0.03, 0.0);
  collider.userData.toolId = 'heart_monitor';
  g.add(collider);

  return g;
}

export function buildMedicalTools(
  scene: THREE.Scene,
  tableCenter: THREE.Vector3,
  tableTopY: number
): Record<ToolId, MedicalTool> {
  const tableRotY = -0.48;
  const tableQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tableRotY);

  const placeOnTable = (localX: number, localZ: number): THREE.Vector3 => {
    const offset = new THREE.Vector3(localX, tableTopY, localZ).applyQuaternion(tableQuat);
    return new THREE.Vector3(tableCenter.x, 0, tableCenter.z).add(offset);
  };

  const specs: Array<{
    id: ToolId;
    label: string;
    targetZone: MedicalTool['targetZone'];
    localPos: [number, number];
    meshBuilder: () => THREE.Group;
    grabOffset: THREE.Vector3;
    grabRot: THREE.Euler;
  }> = [
    {
      id: 'thermometer',
      label: 'Termômetro',
      targetZone: 'forehead',
      localPos: [-0.21, 0.0],
      meshBuilder: buildThermometerMesh,
      grabOffset: new THREE.Vector3(0, 0.01, -0.03),
      grabRot: new THREE.Euler(-0.35, 0, 0),
    },
    {
      id: 'bp_cuff',
      label: 'Medidor de Pressão',
      targetZone: 'left_arm',
      localPos: [0.0, 0.0],
      meshBuilder: buildBpCuffMesh,
      grabOffset: new THREE.Vector3(0, 0.0, -0.04),
      grabRot: new THREE.Euler(-0.2, 0, 0),
    },
    {
      id: 'heart_monitor',
      label: 'Monitor Cardíaco',
      targetZone: 'chest',
      localPos: [0.21, 0.0],
      meshBuilder: buildHeartMonitorMesh,
      grabOffset: new THREE.Vector3(0, 0.0, -0.04),
      grabRot: new THREE.Euler(-0.4, 0, 0),
    },
  ];

  const tools = {} as Record<ToolId, MedicalTool>;

  for (const spec of specs) {
    const homePos = placeOnTable(spec.localPos[0], spec.localPos[1]);
    const homeQuat = tableQuat.clone();

    const root = spec.meshBuilder();
    root.position.copy(homePos);
    root.quaternion.copy(homeQuat);
    root.userData.toolId = spec.id;
    scene.add(root);

    // Table highlight pad under each tool
    const hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.068, 0.084, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.position.copy(homePos).setY(tableTopY + 0.002);
    scene.add(hoverRing);

    tools[spec.id] = {
      id: spec.id,
      label: spec.label,
      targetZone: spec.targetZone,
      root,
      homePosition: homePos,
      homeQuaternion: homeQuat,
      hoverRing,
      grabAnchorOffset: spec.grabOffset,
      grabRotationEuler: spec.grabRot,
    };
  }

  return tools;
}
