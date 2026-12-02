import * as THREE from 'three';

export interface HospitalRoomRefs {
  group: THREE.Group;
  tableTopY: number;
  tableCenter: THREE.Vector3;
  bedCenter: THREE.Vector3;
  bedTopY: number;
  roomBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

function createFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dde6ee';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle hospital vinyl tile grid
  ctx.strokeStyle = '#c5d3e0';
  ctx.lineWidth = 4;
  const step = 128;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle speckles
  ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
  for (let i = 0; i < 180; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWallPosterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 384);

  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 512, 64);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('ALA 4B — PROTOCOLO DE SINAIS VITAIS', 22, 42);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText('Valores de Referência (Adulto)', 28, 108);

  ctx.font = '19px sans-serif';
  ctx.fillStyle = '#334155';
  const lines = [
    '• Temperatura:       36,1 °C – 37,2 °C',
    '• Pressão Arterial:  90/60 – 120/80 mmHg',
    '• Freq. Cardíaca:    60 – 100 BPM',
    '',
    '1. Pegue o instrumento na mesa',
    '2. Aplique na área destacada do paciente',
    '3. Confira a leitura no monitor ao lado',
  ];
  lines.forEach((line, idx) => {
    ctx.fillText(line, 28, 154 + idx * 32);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHospitalRoom(scene: THREE.Scene): HospitalRoomRefs {
  const group = new THREE.Group();
  scene.add(group);

  // Lighting tuned for clean Quest 2 WebXR readability
  const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0xbcd0e0, 1.15);
  hemiLight.position.set(0, 3.2, 0);
  group.add(hemiLight);

  const mainLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
  mainLight.position.set(1.8, 3.0, 1.6);
  group.add(mainLight);

  const windowFillLight = new THREE.PointLight(0xdbeafe, 0.9, 6);
  windowFillLight.position.set(-2.2, 1.8, -0.5);
  group.add(windowFillLight);

  // Room dimensions: 5.2m x 4.6m, height 3.0m
  const roomW = 5.2;
  const roomD = 4.6;
  const roomH = 3.0;

  // Floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: createFloorTexture(),
    roughness: 0.72,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), floorMat);
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // Ceiling + recessed LED panels
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = roomH;
  group.add(ceiling);

  const ledMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  [-1.0, 1.0].forEach((x) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), ledMat);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(x, roomH - 0.01, -0.2);
    group.add(panel);
  });

  // Walls
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xeaf1f6, roughness: 0.88 });
  const lowerWainscotMat = new THREE.MeshStandardMaterial({ color: 0xcbe0ec, roughness: 0.8 });
  const accentStripeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 });

  const createWall = (w: number, h: number, pos: [number, number, number], rotY: number) => {
    const wallGroup = new THREE.Group();
    wallGroup.position.set(...pos);
    wallGroup.rotation.y = rotY;

    const upper = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    upper.position.y = h / 2;
    wallGroup.add(upper);

    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(w, 1.05, 0.04), lowerWainscotMat);
    wainscot.position.set(0, 0.525, 0.02);
    wallGroup.add(wainscot);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.05), accentStripeMat);
    stripe.position.set(0, 1.07, 0.025);
    wallGroup.add(stripe);

    group.add(wallGroup);
  };

  createWall(roomW, roomH, [0, 0, -roomD / 2], 0); // Back wall
  createWall(roomW, roomH, [0, 0, roomD / 2], Math.PI); // Front wall (behind player)
  createWall(roomD, roomH, [-roomW / 2, 0, 0], Math.PI / 2); // Left wall
  createWall(roomD, roomH, [roomW / 2, 0, 0], -Math.PI / 2); // Right wall

  // Frosted Hospital Window on Left Wall
  const windowFrameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.3 });
  const windowGlassMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe });
  const winGroup = new THREE.Group();
  winGroup.position.set(-roomW / 2 + 0.03, 1.72, -0.4);
  winGroup.rotation.y = Math.PI / 2;

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.1), windowGlassMat);
  winGroup.add(glass);

  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.06, 0.06), windowFrameMat);
  frameTop.position.y = 0.56;
  const frameBot = frameTop.clone();
  frameBot.position.y = -0.56;
  const frameMid = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.12, 0.05), windowFrameMat);
  winGroup.add(frameTop, frameBot, frameMid);
  group.add(winGroup);

  // Back wall protocol poster
  const posterFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.8, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 })
  );
  posterFrame.position.set(-1.35, 1.72, -roomD / 2 + 0.04);
  const posterFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.74),
    new THREE.MeshStandardMaterial({ map: createWallPosterTexture(), roughness: 0.6 })
  );
  posterFace.position.z = 0.017;
  posterFrame.add(posterFace);
  group.add(posterFrame);

  // Headwall Medical Gas / Outlet Panel behind bed
  const headwallPanel = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.24, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
  );
  headwallPanel.position.set(-0.1, 1.38, -roomD / 2 + 0.05);
  group.add(headwallPanel);

  // ==================== HOSPITAL BED ====================
  const bedCenter = new THREE.Vector3(-0.32, 0, -0.66);
  const bedGroup = new THREE.Group();
  bedGroup.position.copy(bedCenter);
  group.add(bedGroup);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.45 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.6 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
  const headboardMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.55 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.9 });

  // Bed base & wheels
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 0.76), darkMetalMat);
  base.position.y = 0.22;
  bedGroup.add(base);

  [
    [-0.82, -0.32],
    [0.82, -0.32],
    [-0.82, 0.32],
    [0.82, 0.32],
  ].forEach(([wx, wz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 12), frameMat);
    leg.position.set(wx, 0.34, wz);
    bedGroup.add(leg);

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), darkMetalMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.05, wz);
    bedGroup.add(wheel);
  });

  // Main deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.96), frameMat);
  deck.position.y = 0.56;
  bedGroup.add(deck);

  // Mattress
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.16, 0.90), mattressMat);
  mattress.position.y = 0.68;
  bedGroup.add(mattress);

  // Headboard (at +X end, where patient's head rests) & Footboard (at -X end)
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, 0.96), headboardMat);
  headboard.position.set(1.02, 0.82, 0);
  bedGroup.add(headboard);

  const footboard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.96), headboardMat);
  footboard.position.set(-1.02, 0.74, 0);
  bedGroup.add(footboard);

  // Low side rail on far side (-Z) so near side (+Z) is completely open for reaching the patient!
  const farRail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.04), frameMat);
  farRail.position.set(0.1, 0.88, -0.47);
  bedGroup.add(farRail);
  [-0.35, 0.55].forEach((rx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 10), frameMat);
    post.position.set(rx, 0.74, -0.47);
    bedGroup.add(post);
  });

  // Pillow at +X end
  const pillow = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.10, 0.52),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })
  );
  pillow.position.set(0.75, 0.80, 0);
  pillow.rotation.z = 0.14;
  bedGroup.add(pillow);

  // Folded lower-body blanket visual edge on bed
  const blanketSheet = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.88), blanketMat);
  blanketSheet.position.set(-0.42, 0.77, 0);
  bedGroup.add(blanketSheet);

  // ==================== IV DRIP STAND ====================
  const ivStand = new THREE.Group();
  ivStand.position.set(1.02, 0, -1.16);
  group.add(ivStand);

  const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.85, 12), frameMat);
  ivPole.position.y = 0.925;
  ivStand.add(ivPole);

  const ivBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 16), darkMetalMat);
  ivBase.position.y = 0.03;
  ivStand.add(ivBase);

  const ivBag = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.18, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.82, roughness: 0.2 })
  );
  ivBag.position.set(0.08, 1.66, 0);
  ivStand.add(ivBag);

  const ivHook = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.02), frameMat);
  ivHook.position.set(0.04, 1.84, 0);
  ivStand.add(ivHook);

  // ==================== MEDICAL INSTRUMENT TABLE ====================
  const tableCenter = new THREE.Vector3(0.86, 0, 0.24);
  const tableTopY = 0.79;
  const tableGroup = new THREE.Group();
  tableGroup.position.copy(tableCenter);
  // Angle table slightly inward toward player at (0.10, 0, 0.44)
  tableGroup.rotation.y = -0.48;
  group.add(tableGroup);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ec, roughness: 0.28, metalness: 0.65 });
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.1 });

  // Table top (0.74m wide x 0.44m deep)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.035, 0.44), steelMat);
  tableTop.position.y = tableTopY - 0.0175;
  tableGroup.add(tableTop);

  // Sterile blue-white medical mat on top of table
  const sterileMat = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.008, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.85 })
  );
  sterileMat.position.y = tableTopY + 0.004;
  tableGroup.add(sterileMat);

  // Lower shelf
  const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.025, 0.38), steelMat);
  lowerShelf.position.y = 0.28;
  tableGroup.add(lowerShelf);

  // Kidney tray prop on lower shelf
  const trayProp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.14), trayMat);
  trayProp.position.set(-0.15, 0.31, 0);
  tableGroup.add(trayProp);

  // 4 table legs
  [
    [-0.33, -0.18],
    [0.33, -0.18],
    [-0.33, 0.18],
    [0.33, 0.18],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, tableTopY - 0.04, 10), steelMat);
    leg.position.set(lx, (tableTopY - 0.04) / 2 + 0.02, lz);
    tableGroup.add(leg);

    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 12), darkMetalMat);
    caster.rotation.x = Math.PI / 2;
    caster.position.set(lx, 0.028, lz);
    tableGroup.add(caster);
  });

  // Gentle floor mat next to bed showing standing position
  const standZone = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.32, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
  );
  standZone.rotation.x = -Math.PI / 2;
  standZone.position.set(0.10, 0.004, 0.44);
  group.add(standZone);

  return {
    group,
    tableTopY: tableTopY + 0.008, // Top surface of sterile mat
    tableCenter,
    bedCenter,
    bedTopY: 0.76,
    roomBounds: { minX: -2.1, maxX: 2.1, minZ: -1.8, maxZ: 1.85 },
  };
}
